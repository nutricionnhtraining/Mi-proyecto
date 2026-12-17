import json, numpy as np
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = BASE
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
d = json.load(open(f'{S}/work/pose.json')); b = json.load(open(f'{S}/work/bar.json'))
fps = d['fps']; N = len(d['frames'])
PLATE_MM = 450.0

# fill missing pose frames by neighbour
fr = d['frames']
for i in range(N):
    if fr[i] is None: fr[i] = fr[i - 1] if i else fr[i + 1]
P = np.array(fr)  # N x 33 x 3

def smooth(a, w=5):
    k = np.ones(w) / w
    pad = np.pad(a, [(w // 2, w // 2)] + [(0, 0)] * (a.ndim - 1), mode='edge')
    return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, pad)

P[:, :, :2] = smooth(P[:, :, :2], 5)
B = smooth(np.array([[r[0], r[1]] for r in b]), 5)
plate_px = np.median([max(r[2], r[3]) for r in b])
mm_px = PLATE_MM / plate_px

# Feet stay still and the plate hides the lower leg in many frames: fix foot points to their
# well-seen median and rebuild the knee from hip + ankle with thigh = shank (anthropometric 0.245H/0.246H)
ANK = np.array([814., 1224.]); HEEL = np.array([848., 1260.]); TOE = np.array([718., 1279.])
for i in range(N):
    P[i, 27, :2] = ANK; P[i, 29, :2] = HEEL; P[i, 31, :2] = TOE
J = dict(sh=11, el=13, wr=15, hip=23, kn=25, an=27, heel=29, toe=31)
g = {k: P[:, j, :2] for k, j in J.items()}

def ang(a, c, e):  # angle at c
    v1 = a - c; v2 = e - c
    cs = (v1 * v2).sum(1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1))
    return np.degrees(np.arccos(np.clip(cs, -1, 1)))

knee = ang(g['hip'], g['kn'], g['an'])
elbow = ang(g['sh'], g['el'], g['wr'])
hipang = ang(g['sh'], g['hip'], g['kn'])
# trunk lean from vertical; lifter faces -x, so forward lean = shoulder left of hip
dv = g['sh'] - g['hip']
lean = np.degrees(np.arctan2(-dv[:, 0], -dv[:, 1]))
midfoot = (g['heel'][:, 0] + g['toe'][:, 0]) / 2

by = B[:, 1]; bx = B[:, 0]
vel = -np.gradient(by) * fps * mm_px / 1000  # m/s, + = up

# rep segmentation
from itertools import groupby
bots = [i for i in range(5, N - 5) if by[i] == by[i - 5:i + 6].max() and by[i] > by.min() + 300]
tops = [i for i in range(0, N) if by[i] == by[max(0, i - 8):i + 9].min() and by[i] < by.min() + 80]
bots = [k for k, _ in groupby(bots)]
top_y = np.median(by[tops]) if tops else by.min()
reps = []
for k, bt in enumerate(bots):
    start = 0 if k == 0 else reps[-1]['lock']
    # lockout: first frame after bottom with bar within 15 mm of top level
    lock = next(i for i in range(bt, N) if by[i] <= top_y + 15 / mm_px)
    reps.append(dict(start=int(start), bottom=int(bt), lock=int(lock)))

checks_def = [
    ('C1', 'Bajada controlada', 'excentrica >= 1,0 s'),
    ('C2', 'Barra vertical al subir', 'desvio horizontal <= 5 cm'),
    ('C3', 'Tronco abajo (hibrido)', 'inclinacion 30-55 grados'),
    ('C4', 'Rodilla al arrancar', 'angulo 85-115 grados (ref. 98)'),
    ('C5', 'Cadera y hombros suben juntos', 'tronco +<=5 grados en 1er 40% de subida'),
    ('C6', 'Brazos estirados', 'codo >= 160 grados abajo y arriba'),
    ('C7', 'Bloqueo completo', 'rodilla y cadera >= 170 grados'),
    ('C8', 'Final vertical sin echarse atras', 'tronco entre -5 y +8 grados'),
]

def grade(val, lo, hi, margin):
    if lo <= val <= hi: return 1.0
    dist = lo - val if val < lo else val - hi
    return 0.5 if dist <= margin else 0.0

rows = []
for r in reps:
    s, bt, lk = r['start'], r['bottom'], r['lock']
    top_win = slice(lk, min(N, lk + 6))
    bot_win = slice(max(0, bt - 1), bt + 2)
    conc = slice(bt, lk + 1)
    travel_cm = (by[bt] - by[lk]) * mm_px / 10
    t_conc = (lk - bt) / fps
    t_ecc = (bt - s) / fps
    vmean = travel_cm / 100 / t_conc
    vpeak = vel[conc].max()
    m = dict(
        travel_cm=travel_cm, v_mean=vmean, v_peak=vpeak, t_rep=(lk - s) / fps, t_ecc=t_ecc, t_conc=t_conc,
        knee_bot=knee[bot_win].mean(), knee_top=knee[top_win].max(),
        elbow_bot=elbow[bot_win].mean(), elbow_top=elbow[top_win].mean(),
        hip_bot=hipang[bot_win].mean(), hip_top=hipang[top_win].max(),
        lean_bot=lean[bot_win].mean(), lean_top=lean[top_win].mean(), lean_max=lean[s:lk + 1].max(),
        bar_mid_cm=abs(bx[bt] - midfoot[bt]) * mm_px / 10,
        bar_drift_cm=(bx[conc].max() - bx[conc].min()) * mm_px / 10,
    )
    # hips shooting up: lean change during first 40% of bar travel
    tgt = by[bt] - 0.4 * (by[bt] - by[lk])
    f40 = next(i for i in range(bt, lk + 1) if by[i] <= tgt)
    m['lean_rise'] = lean[bt:f40 + 1].max() - lean[bot_win].mean()
    m['f40'] = int(f40)
    g8 = {
        'C1': grade(m['t_ecc'], 1.0, 99, 0.3),
        'C2': grade(m['bar_drift_cm'], 0, 5, 2),
        'C3': grade(m['lean_bot'], 30, 55, 5),
        'C4': grade(m['knee_bot'], 85, 115, 7),
        'C5': grade(m['lean_rise'], -99, 5, 3),
        'C6': grade(min(m['elbow_bot'], m['elbow_top']), 160, 181, 8),
        'C7': grade(min(m['knee_top'], m['hip_top']), 170, 181, 5),
        'C8': grade(m['lean_top'], -5, 8, 3),
    }
    m['checks'] = g8
    m['score'] = round(sum(g8.values()) / 8 * 100)
    rows.append({**r, **{k: (round(v, 2) if isinstance(v, float) else v) for k, v in m.items()}})

loss = (rows[0]['v_mean'] - rows[-1]['v_mean']) / rows[0]['v_mean'] * 100
out = dict(fps=fps, mm_px=mm_px, plate_px=float(plate_px), reps=rows, speed_loss_pct=round(loss, 1),
           checks_def=checks_def,
           series=dict(knee=knee.tolist(), elbow=elbow.tolist(), hip=hipang.tolist(), lean=lean.tolist(),
                       vel=vel.tolist(), bx=bx.tolist(), by=by.tolist(), midfoot=midfoot.tolist()),
           pose=P.tolist())
json.dump(out, open(f'{S}/work/metrics.json', 'w'))
print('mm/px', round(mm_px, 3), 'bots', bots, 'tops', tops)
for r in rows:
    print({k: v for k, v in r.items() if k not in ('checks',)})
    print('   ', r['checks'])
print('speed loss %', round(loss, 1))
v = np.array(d['frames'][0])[:, 2]
print('vis', P[:, [29, 31], 2].mean(0).round(2))
