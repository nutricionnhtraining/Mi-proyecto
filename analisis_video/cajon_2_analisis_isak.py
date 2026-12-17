import json, numpy as np
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = os.path.join(BASE, 'cajon_isak')
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
d = json.load(open(f'{S}/pose.json')); fps = d['fps']
P = np.array(d['frames']); N = len(P)

def smooth(a, w=5):
    k = np.ones(w) / w
    pad = np.pad(a, [(w // 2, w // 2)] + [(0, 0)] * (a.ndim - 1), mode='edge')
    return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, pad)
P[:, :, :2] = smooth(P[:, :, :2], 5)
J = dict(ear=7, sh=11, el=13, wr=15, hip=23, kn=25, an=27, heel=29, toe=31)
g = {k: P[:, j, :2] for k, j in J.items()}
hy = g['hip'][:, 1]

# scale from ISAK segments: thigh (trochanterion-tibiale laterale) + shin (tibiale mediale-sphyrion), standing frames
stand = hy < np.percentile(hy, 30)
seg = np.linalg.norm(g['hip'] - g['kn'], axis=1) + np.linalg.norm(g['kn'] - g['an'], axis=1)
FEMUR_MM = float(os.environ['FEMUR_MM']); TIBIA_MM = float(os.environ['TIBIA_MM'])
mm_px = (FEMUR_MM + TIBIA_MM) / np.median(seg[stand])
floor_y = np.median(g['heel'][stand, 1])

def ang(a, c, e):
    v1, v2 = a - c, e - c
    cs = (v1 * v2).sum(1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1))
    return np.degrees(np.arccos(np.clip(cs, -1, 1)))
knee = ang(g['hip'], g['kn'], g['an']); hip = ang(g['sh'], g['hip'], g['kn']); elbow = ang(g['sh'], g['el'], g['wr'])
dv = g['sh'] - g['hip']; lean = np.degrees(np.arctan2(-dv[:, 0], -dv[:, 1]))      # faces -x
sv = g['kn'] - g['an']; shin = np.degrees(np.arctan2(-sv[:, 0], -sv[:, 1]))        # + = knee forward
midfoot = (g['heel'][:, 0] + g['toe'][:, 0]) / 2
bx, by = g['sh'][:, 0], g['sh'][:, 1]                                                # bar ~ shoulder (bar on upper back)
vel = -np.gradient(by) * fps * mm_px / 1000
hvel = np.gradient(hy) * fps * mm_px / 1000                                         # + = hips going down

top_y = np.percentile(hy, 10)
bots = [i for i in range(10, N - 10) if hy[i] == hy[max(0, i - 15):i + 16].max() and hy[i] - top_y > 250 / mm_px]
reps = []
for bt in bots:
    ymax = hy[bt]; tol = 15 / mm_px
    c0 = bt
    while c0 > 0 and hy[c0 - 1] >= ymax - tol: c0 -= 1
    c1 = bt
    while c1 < N - 1 and hy[c1 + 1] >= ymax - tol: c1 += 1
    st = c0
    while st > 0 and hy[st - 1] > top_y + 20 / mm_px: st -= 1
    lk = c1
    while lk < N - 1 and hy[lk] > top_y + 20 / mm_px: lk += 1
    if reps and st < reps[-1]['lock']: st = reps[-1]['lock']
    reps.append(dict(start=int(st), contact=int(c0), bottom=int(bt), leave=int(c1), lock=int(lk)))

checks_def = [
    ('C1', 'Bajada controlada', 'bajada >= 1,2 s'),
    ('C2', 'Toque suave en el cajon', 'cadera <= 0,25 m/s al tocar'),
    ('C3', 'Pausa en el cajon', '0,3-2,0 s'),
    ('C4', 'Barra sobre medio pie abajo', '|barra - medio pie| <= 6 cm'),
    ('C5', 'Tronco abajo', 'inclinacion <= 45 grados'),
    ('C6', 'Espinilla abajo', '<= 30 grados (fémur largo respecto a la tibia)'),
    ('C7', 'Cadera y hombros salen juntos', 'tronco +<= 5 grados en 1er 40% de subida'),
    ('C8', 'Bloqueo completo', 'rodilla >= 170 grados y cadera como de pie (-3 grados)'),
]
def grade(v, lo, hi, m):
    if lo <= v <= hi: return 1.0
    return 0.5 if (lo - v if v < lo else v - hi) <= m else 0.0

# his own standing posture with the bar (after walk-out, before rep 1) = lockout reference
HIP_REF = float(np.percentile(hip[stand], 90))
rows = []
for r in reps:
    st, c0, bt, c1, lk = r['start'], r['contact'], r['bottom'], r['leave'], r['lock']
    bw = slice(c0, c1 + 1); tw = slice(lk, min(N, lk + 30))
    travel = (by[c1] - by[lk]) * mm_px / 10
    t_asc = (lk - c1) / fps
    tgt = by[c1] - 0.4 * (by[c1] - by[lk])
    f40 = next((i for i in range(c1, lk + 1) if by[i] <= tgt), lk)
    m = dict(
        t_ecc=(c0 - st) / fps, t_pause=(c1 - c0) / fps, t_conc=t_asc, travel_cm=travel,
        v_mean=travel / 100 / t_asc, v_peak=float(vel[c1:lk + 1].max()),
        touch=float(hvel[max(0, c0 - 3):c0 + 1].mean()),
        knee_bot=float(knee[bw].mean()), hip_bot=float(hip[bw].mean()), lean_bot=float(lean[bw].mean()),
        shin_bot=float(shin[bw].mean()), elbow_bot=float(elbow[bw].mean()),
        bar_mid_cm=float(np.mean(bx[bw] - midfoot[bw]) * mm_px / 10),
        depth_cm=float(np.mean(g['hip'][bw, 1] - g['kn'][bw, 1]) * mm_px / 10), hip_h_cm=float((floor_y - np.mean(g['hip'][bw, 1])) * mm_px / 10),
        knee_top=float(knee[tw].max()), hip_top=float(hip[tw].max()), lean_top=float(lean[tw].mean()),
        lean_rise=float(lean[c1:f40 + 1].max() - lean[bw].mean()), f40=int(f40),
    )
    ch = {
        'C1': grade(m['t_ecc'], 1.2, 99, 0.3), 'C2': grade(m['touch'], -9, 0.25, 0.1),
        'C3': grade(m['t_pause'], 0.3, 2.0, 0.2), 'C4': grade(abs(m['bar_mid_cm']), 0, 6, 2),
        'C5': grade(m['lean_bot'], -9, 45, 5), 'C6': grade(m['shin_bot'], -9, 30, 5),
        'C7': grade(m['lean_rise'], -99, 5, 3), 'C8': min(grade(m['knee_top'], 170, 181, 5), grade(m['hip_top'], HIP_REF - 3, 181, 3)),
    }
    m['checks'] = ch; m['score'] = round(sum(ch.values()) / 8 * 100)
    rows.append({**r, **{k: (round(v, 2) if isinstance(v, float) else v) for k, v in m.items()}})

vbest = max(r['v_mean'] for r in rows)
loss = (vbest - rows[-1]['v_mean']) / vbest * 100
loss_first = (rows[0]['v_mean'] - rows[-1]['v_mean']) / rows[0]['v_mean'] * 100
json.dump(dict(fps=fps, mm_px=mm_px, reps=rows, speed_loss_pct=round(loss, 1), speed_loss_first_pct=round(loss_first, 1), hip_ref=HIP_REF, checks_def=checks_def,
               series=dict(knee=knee.tolist(), hip=hip.tolist(), elbow=elbow.tolist(), lean=lean.tolist(), shin=shin.tolist(),
                           vel=vel.tolist(), bx=bx.tolist(), by=by.tolist(), hy=hy.tolist(), midfoot=midfoot.tolist()),
               pose=P.tolist()), open(f'{S}/metrics.json', 'w'))
print('hipref', HIP_REF, 'mm/px', round(mm_px, 2), 'reps', len(rows), 'loss', round(loss, 1))
for r in rows:
    print({k: v for k, v in r.items() if k not in ('checks',)})
    print('   ', r['checks'])
