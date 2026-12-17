import json, numpy as np
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = os.path.join(BASE, 'pull')
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
d = json.load(open(f'{S}/pose.json')); fps = d['fps']
P = np.array(d['frames']); N = len(P)

def smooth(a, w=5):
    k = np.ones(w) / w
    pad = np.pad(a, [(w // 2, w // 2)] + [(0, 0)] * (a.ndim - 1), mode='edge')
    return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, pad)
P[:, :, :2] = smooth(P[:, :, :2], 5)

# filmed from behind: image-left = his left. Assign sides by image x every frame.
def side(jL, jR):
    a, b = P[:, jL, :2], P[:, jR, :2]
    swap = a[:, 0] > b[:, 0]
    L = np.where(swap[:, None], b, a); R = np.where(swap[:, None], a, b)
    return L, R
g = {}
for n, (jl, jr) in dict(ear=(7, 8), sh=(11, 12), el=(13, 14), wr=(15, 16), hip=(23, 24), kn=(25, 26), an=(27, 28)).items():
    g[n + 'L'], g[n + 'R'] = side(jl, jr)

def ang(a, c, e):
    v1, v2 = a - c, e - c
    cs = (v1 * v2).sum(1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1))
    return np.degrees(np.arccos(np.clip(cs, -1, 1)))
elL = ang(g['shL'], g['elL'], g['wrL']); elR = ang(g['shR'], g['elR'], g['wrR'])
knL = ang(g['hipL'], g['knL'], g['anL']); knR = ang(g['hipR'], g['knR'], g['anR'])
def line_ang(a, b): v = b - a; return np.degrees(np.arctan2(v[:, 1], v[:, 0]))
tilt = line_ang(g['shL'], g['shR']) - line_ang(g['wrL'], g['wrR'])   # shoulders vs bar (removes camera angle)
shc = (g['shL'] + g['shR']) / 2; hipc = (g['hipL'] + g['hipR']) / 2; wrc = (g['wrL'] + g['wrR']) / 2
earc = (g['earL'] + g['earR']) / 2

# scale from height (ALTURA_MM): ear -> ankle along the body segments (knees may be bent) ~ 0.89 H
seg = (np.linalg.norm(earc - shc, axis=1) + np.linalg.norm(shc - hipc, axis=1)
       + (np.linalg.norm(g['hipL'] - g['knL'], axis=1) + np.linalg.norm(g['hipR'] - g['knR'], axis=1)) / 2
       + (np.linalg.norm(g['knL'] - g['anL'], axis=1) + np.linalg.norm(g['knR'] - g['anR'], axis=1)) / 2)
ALTURA_MM = float(os.environ.get('ALTURA_MM', 1800))
mm_px = 0.89 * ALTURA_MM / np.median(seg)

sy = shc[:, 1]
vel = -np.gradient(sy) * fps * mm_px / 1000
lat = (hipc[:, 0] - wrc[:, 0]) * mm_px / 10          # hips left/right of the hands, cm
ear_over = (wrc[:, 1] - earc[:, 1]) * mm_px / 10       # + = ears above the bar, cm
knmean = (knL + knR) / 2

bots = [i for i in range(N) if sy[i] == sy[max(0, i - 12):i + 13].max() and sy[i] > np.percentile(sy, 70)]
tops = [i for i in range(N) if sy[i] == sy[max(0, i - 12):i + 13].min() and sy[i] < np.percentile(sy, 30)]
reps = []
for t in tops:
    b0 = max([b for b in bots if b < t], default=None); b1 = min([b for b in bots if b > t], default=None)
    if b0 is None: continue
    last = b1 is None or b1 >= N - 4
    reps.append(dict(bottom=int(b0), top=int(t), next_bottom=int(b1) if b1 is not None else int(N - 1), last=last))

checks_def = [
    ('C1', 'Brazos estirados abajo', 'los dos codos >= 160 grados'),
    ('C2', 'Barbilla sobre la barra', 'orejas >= 6 cm por encima de la barra'),
    ('C3', 'Bajada controlada', 'bajada >= 1,0 s'),
    ('C4', 'Velocidad mantenida', 'pierde <= 30% respecto a la mejor rep'),
    ('C5', 'Hombros nivelados', 'inclinacion respecto a la barra <= 5 grados'),
    ('C6', 'Sin desplazamiento lateral', 'cadera se mueve <= 5 cm a los lados'),
    ('C7', 'Sin patada', 'rodillas cambian <= 20 grados al subir'),
    ('C8', 'Recorrido completo', 'subida >= 90% de la mejor rep'),
]
def grade(v, lo, hi, m):
    if lo <= v <= hi: return 1.0
    return 0.5 if (lo - v if v < lo else v - hi) <= m else 0.0

rows = []
for r in reps:
    b, t, nb = r['bottom'], r['top'], r['next_bottom']
    cw = slice(b, t + 1); bw = slice(max(0, b - 2), b + 3); tw = slice(max(0, t - 2), t + 3)
    rom = (sy[b] - sy[t]) * mm_px / 10
    m = dict(rom_cm=rom, t_conc=(t - b) / fps, t_ecc=(nb - t) / fps if not r['last'] else float('nan'),
             v_mean=rom / 100 / ((t - b) / fps), v_peak=float(vel[cw].max()),
             elL_bot=float(elL[bw].mean()), elR_bot=float(elR[bw].mean()),
             elL_top=float(elL[tw].mean()), elR_top=float(elR[tw].mean()),
             ear_over=float(ear_over[tw].max()),
             el_asym=float(np.mean(np.abs(elL[cw] - elR[cw]))), head_off=float(np.mean(earc[tw, 0] - wrc[tw, 0]) * mm_px / 10), tilt_max=float(np.max(np.abs(tilt[cw]))),
             lat_range=float(lat[b:nb + 1].max() - lat[b:nb + 1].min()),
             kick=float(knmean[cw].max() - knmean[cw].min()))
    rows.append({**r, **m})
best = max(r['rom_cm'] for r in rows); vbest = max(r['v_mean'] for r in rows)
for r in rows:
    ch = {
        'C1': grade(min(r['elL_bot'], r['elR_bot']), 160, 181, 8),
        'C2': grade(r['ear_over'], 6, 99, 3),
        'C3': grade(r['t_ecc'], 1.0, 99, 0.3) if not np.isnan(r['t_ecc']) else 1.0,
        'C4': grade((vbest - r['v_mean']) / vbest * 100, -1, 30, 10), 'C5': grade(r['tilt_max'], 0, 5, 3),
        'C6': grade(r['lat_range'], 0, 5, 2), 'C7': grade(r['kick'], 0, 20, 10),
        'C8': grade(r['rom_cm'] / best * 100, 90, 101, 5),
    }
    r['checks'] = ch; r['score'] = round(sum(ch.values()) / 8 * 100)
    for k, v in list(r.items()):
        if isinstance(v, float): r[k] = round(v, 2)
vb = max(r['v_mean'] for r in rows)
loss = (vb - rows[-1]['v_mean']) / vb * 100
json.dump(dict(fps=fps, mm_px=mm_px, reps=rows, speed_loss_pct=round(loss, 1), checks_def=checks_def,
               series=dict(elL=elL.tolist(), elR=elR.tolist(), tilt=tilt.tolist(), lat=lat.tolist(), vel=vel.tolist(),
                           sy=sy.tolist(), ear_over=ear_over.tolist(), kn=knmean.tolist()),
               side={k: v.tolist() for k, v in g.items()}), open(f'{S}/metrics.json', 'w'), allow_nan=True)
print('mm/px', round(mm_px, 2), 'reps', len(rows), 'loss', round(loss, 1))
for r in rows:
    print({k: v for k, v in r.items() if k != 'checks'}); print('   ', r['checks'])
