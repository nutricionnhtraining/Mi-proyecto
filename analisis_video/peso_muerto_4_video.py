import cv2, json, sys, numpy as np, subprocess
from PIL import Image, ImageDraw, ImageFont

import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = BASE
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
MODE = sys.argv[1]  # coach | ghost
m = json.load(open(f'{S}/work/metrics.json'))
P = np.array(m['pose']); se = {k: np.array(v) for k, v in m['series'].items()}
reps = m['reps']; fps = m['fps']; mm_px = m['mm_px']; N = len(P)
X0, Y0, CW, CH = 400, 0, 853, 1600
OW, OH, VW = 1080, 1350, 720
sc = VW / CW
def T(p): return (int((p[0] - X0) * sc), int((p[1] - Y0) * sc))

FB = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
FR = '/usr/share/fonts/opentype/inter/Inter-Regular.otf'
FX = '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
def F(path, s): return ImageFont.truetype(path, s)
fB = {s: F(FB, s) for s in (16, 18, 20, 22, 26, 30, 34, 40)}
fR = {s: F(FR, s) for s in (16, 17, 18, 20, 22)}
fX = {s: F(FX, s) for s in (40, 76)}

GREEN = (46, 204, 113); RED = (235, 64, 52); WHITE = (255, 255, 255); ACC = (255, 196, 0)
GREY = (150, 150, 150); BG = (16, 16, 18)
TIP = os.environ.get('CONSEJO', 'Arranca con el pecho un poco más alto: hombros encima de las asas y tronco por debajo de 55°.')

lean, knee, hip, elbow, vel, by, bx = se['lean'], se['knee'], se['hip'], se['elbow'], se['vel'], se['by'], se['bx']
top_y = np.median([by[r['lock']] for r in reps])
near_top = by <= top_y + 30 / mm_px

def rep_at(i):
    for k, r in enumerate(reps):
        if r['start'] <= i <= r['lock']: return k
    return len(reps) - 1 if i > reps[-1]['lock'] else 0

# ---------- ghost (ideal rep with his proportions) ----------
ANK0 = P[0, 27, :2]; MID = (P[0, 29, 0] + P[0, 31, 0]) / 2
st = [i for i in range(N) if near_top[i]]
ANK = np.array([np.median(P[st, 23, 0]), ANK0[1]])  # ghost stands over mid-foot (his standing hip line)
LT = np.median(np.linalg.norm(P[:, 11, :2] - P[:, 23, :2], axis=1))
LEG = np.linalg.norm(np.median(P[st, 23, :2], 0) - ANK0); LS = LTH = LEG / 2
LA = 0.37 * (LEG + LT) * 0.9 / 0.85  # arm ~ shoulder-to-grip, scaled from his trunk+leg
NECK = np.median(P[st, 7, :2] - P[st, 11, :2], 0)

def fk(ths, kn, hp):
    """ths shank tilt fwd (deg), knee angle, hip angle -> joints (lifter faces -x)."""
    r = np.radians
    K = ANK + LS * np.array([-np.sin(r(ths)), -np.cos(r(ths))])
    phi = 180 - kn - ths            # thigh tilt backward from vertical
    H = K + LTH * np.array([np.sin(r(phi)), -np.cos(r(phi))])
    tl = 180 - hp - phi             # trunk lean forward
    Sh = H + LT * np.array([-np.sin(r(tl)), -np.cos(r(tl))])
    W = Sh + np.array([0, LA])
    c, s_ = np.cos(r(-tl)), np.sin(r(-tl))
    E = Sh + np.array([c * NECK[0] - s_ * NECK[1], s_ * NECK[0] + c * NECK[1]])
    return dict(an=ANK, kn=K, hip=H, sh=Sh, wr=W, ear=E, lean=tl)

# bottom ideal: knee 98 deg, hip 65 deg (IJES 2022), shank tilt chosen so hands sit over mid-foot
KB, HB = 98.0, 65.0
best = min(np.arange(0, 35, 0.25), key=lambda t: abs(fk(t, KB, HB)['wr'][0] - MID))
TSB = best
def ghost(i):
    k = rep_at(i); r = reps[k]
    yb, yt = by[r['bottom']], by[r['lock']]
    s = np.clip((yb - by[i]) / (yb - yt), 0, 1)
    if i < r['bottom']:  # eccentric: mirror using descent progress
        s = np.clip((yb - by[i]) / (yb - by[r['start']] + 1e-6), 0, 1)
    e = s * s * (3 - 2 * s)
    return fk(TSB * (1 - e), KB + (180 - KB) * e, HB + (180 - HB) * e), s

# biggest gap per rep (visible joints only: trunk lean and hip angle)
gaps = []
for r in reps:
    bestg = None
    for i in range(r['start'], r['lock'] + 1):
        g, _ = ghost(i)
        gh_hip = 180 - (180 - g['lean'])  # placeholder not used
        dl = lean[i] - g['lean']
        if bestg is None or abs(dl) > abs(bestg[1]): bestg = (i, dl)
    i, dl = bestg
    lab = f"Tronco {'+' if dl > 0 else '−'}{abs(dl):.0f}° {'más inclinado' if dl > 0 else 'más recto'}"
    gaps.append(dict(frame=i, d=float(dl), label=lab))
json.dump(gaps, open(f'{S}/work/gaps.json', 'w'))

# ---------- render ----------
cap = cv2.VideoCapture(f'{S}/work/clip.mp4')
outp = f'{S}/work/{MODE}_raw.mp4'
vw = cv2.VideoWriter(outp, cv2.VideoWriter_fourcc(*'mp4v'), fps, (OW, OH))

def seg_col(ok): return GREEN if ok else RED

for i in range(N):
    ok, f = cap.read()
    if not ok: break
    v = cv2.resize(f[Y0:Y0 + CH, X0:X0 + CW], (VW, OH), interpolation=cv2.INTER_AREA)
    k = rep_at(i); r = reps[k]
    p = {n: P[i, j, :2] for n, j in dict(ear=7, sh=11, el=13, wr=15, hip=23, kn=25, an=27).items()}
    conc = r['bottom'] <= i <= r['lock']
    # live form rules (same thresholds as the 8 checks)
    back_ok = lean[i] <= 55 and not (near_top[i] and conc and (lean[i] > 8 or lean[i] < -5)) \
        and not (conc and i <= r['f40'] and lean[i] - lean[r['bottom']] > 5)
    leg_ok = knee[i] >= 85 and not (i == r['lock'] and (knee[i] < 170 or hip[i] < 170))
    arm_ok = elbow[i] >= 152  # elbow is hidden by the plate: only flag clear bends
    ov = v.copy()
    # bar path (dotted) for current rep
    for j in range(r['start'], i + 1, 2):
        cv2.circle(ov, T((bx[j], by[j])), 4, (255, 255, 255), -1, cv2.LINE_AA)
    if MODE == 'ghost':
        g, _ = ghost(i)
        gl = ov.copy()
        for a, b2 in [('ear', 'sh'), ('sh', 'hip'), ('hip', 'kn'), ('kn', 'an'), ('sh', 'wr')]:
            cv2.line(gl, T(g[a]), T(g[b2]), (255, 255, 255), 16, cv2.LINE_AA)
        for n in ('sh', 'hip', 'kn', 'an', 'wr'):
            cv2.circle(gl, T(g[n]), 9, (255, 255, 255), -1, cv2.LINE_AA)
        cv2.circle(gl, T(g['ear'] + (g['ear'] - g['sh']) * 0.25), 22, (255, 255, 255), 3, cv2.LINE_AA)
        ov = cv2.addWeighted(gl, 0.6, ov, 0.4, 0)
    cols = {('ear', 'sh'): back_ok, ('sh', 'hip'): back_ok, ('hip', 'kn'): leg_ok, ('kn', 'an'): leg_ok,
            ('sh', 'el'): arm_ok, ('el', 'wr'): arm_ok}
    for (a, b2), okc in cols.items():
        c = seg_col(okc)[::-1]
        cv2.line(ov, T(p[a]), T(p[b2]), c, 7, cv2.LINE_AA)
    for n in ('sh', 'el', 'wr', 'hip', 'kn', 'an'):
        cv2.circle(ov, T(p[n]), 10, (255, 255, 255), -1, cv2.LINE_AA)
        cv2.circle(ov, T(p[n]), 10, (20, 20, 20), 2, cv2.LINE_AA)
    if MODE == 'ghost':
        for gk, gp in enumerate(gaps):
            if abs(i - gp['frame']) <= 12 and rep_at(gp['frame']) == k:
                c = T((p['sh'] + p['hip']) / 2 if True else p['hip'])
                cv2.circle(ov, c, 70, (52, 64, 235), 6, cv2.LINE_AA)
    v = ov
    # PIL layer for text
    canvas = Image.new('RGB', (OW, OH), BG)
    canvas.paste(Image.fromarray(cv2.cvtColor(v, cv2.COLOR_BGR2RGB)), (0, 0))
    d = ImageDraw.Draw(canvas)
    def tag(pt, txt):
        x, y = T(pt); x += 16; y -= 30
        w = d.textlength(txt, font=fB[20]) + 14
        d.rounded_rectangle([x, y, x + w, y + 30], 8, fill=(0, 0, 0))
        d.text((x + 7, y + 3), txt, font=fB[20], fill=WHITE)
    tag(p['el'], f'{elbow[i]:.0f}°'); tag(p['hip'], f'{hip[i]:.0f}°'); tag(p['kn'], f'{knee[i]:.0f}°')
    mx = (p['sh'] + p['hip']) / 2; tag(mx + np.array([-150, -40]), f'tronco {lean[i]:.0f}°')
    if MODE == 'ghost':
        for gp in gaps:
            if abs(i - gp['frame']) <= 12 and rep_at(gp['frame']) == k:
                x, y = T((p['sh'] + p['hip']) / 2); y -= 120; x = max(10, x - 140)
                txt = gp['label']; w = d.textlength(txt, font=fB[22]) + 20
                d.rounded_rectangle([x, y, x + w, y + 38], 10, fill=RED)
                d.text((x + 10, y + 6), txt, font=fB[22], fill=WHITE)
        d.rounded_rectangle([16, 16, 300, 56], 10, fill=(0, 0, 0))
        d.text((28, 24), 'Fantasma = repetición limpia', font=fB[18], fill=WHITE)
    # panel
    px = VW + 28
    d.rectangle([VW, 0, OW, OH], fill=BG)
    d.text((px, 40), 'PESO MUERTO', font=fX[40], fill=WHITE)
    d.text((px, 88), os.environ.get('ETIQUETA', 'BARRA HEXAGONAL'), font=fB[22], fill=ACC)
    d.text((px, 124), CLIENTE, font=fR[18], fill=GREY)
    d.line([px, 170, OW - 28, 170], fill=(50, 50, 55), width=2)
    d.text((px, 192), 'VELOCIDAD DE LA BARRA', font=fB[16], fill=GREY)
    sp = vel[i]
    num = f'{abs(sp):.2f}'.replace('.', ',')
    d.text((px, 214), num, font=fX[76], fill=WHITE)
    d.text((px + d.textlength(num, font=fX[76]) + 12, 258), 'm/s', font=fB[22], fill=GREY)
    dirt = '▲ SUBE' if sp > 0.05 else ('▼ BAJA' if sp < -0.05 else '■ PARADA')
    d.text((px, 310), dirt, font=fB[20], fill=GREEN if sp > 0.05 else GREY)
    d.line([px, 356, OW - 28, 356], fill=(50, 50, 55), width=2)
    d.text((px, 378), 'NOTA POR REPETICIÓN', font=fB[16], fill=GREY)
    for kk, rr in enumerate(reps):
        y = 410 + kk * 62
        cur = kk == k and i <= rr['lock']
        d.rounded_rectangle([px - 8, y - 6, OW - 20, y + 48], 10, fill=(40, 40, 46) if cur else BG)
        d.text((px, y + 8), f'REP {kk + 1}', font=fB[22], fill=WHITE if i >= rr['start'] else (80, 80, 80))
        if i >= rr['lock']:
            sc_ = rr['score']; c = GREEN if sc_ >= 85 else (ACC if sc_ >= 70 else RED)
            d.text((OW - 120, y + 2), f'{sc_}', font=fB[34], fill=c)
        elif cur:
            d.text((OW - 150, y + 10), 'en curso', font=fR[18], fill=GREY)
        else:
            d.text((OW - 80, y + 6), '—', font=fB[26], fill=(80, 80, 80))
    y = 410 + len(reps) * 62 + 20
    d.line([px, y, OW - 28, y], fill=(50, 50, 55), width=2)
    d.text((px, y + 20), 'LEYENDA', font=fB[16], fill=GREY)
    d.ellipse([px, y + 52, px + 14, y + 66], fill=GREEN); d.text((px + 24, y + 48), 'técnica correcta', font=fR[18], fill=WHITE)
    d.ellipse([px, y + 82, px + 14, y + 96], fill=RED); d.text((px + 24, y + 78), 'fuera de rango', font=fR[18], fill=WHITE)
    d.text((px, y + 108), '· · ·  recorrido de la barra', font=fR[18], fill=WHITE)
    if MODE == 'ghost':
        d.text((px, y + 138), '▬  fantasma (rep limpia)', font=fR[18], fill=(220, 220, 220))
    # tip box
    ty = 1090
    d.rounded_rectangle([px - 8, ty, OW - 20, OH - 70], 14, fill=(34, 30, 10), outline=ACC, width=2)
    d.text((px + 6, ty + 14), 'CONSEJO', font=fB[16], fill=ACC)
    words = TIP.split(); line = ''; yy = ty + 42
    for w_ in words:
        t = (line + ' ' + w_).strip()
        if d.textlength(t, font=fR[18]) > OW - px - 40:
            d.text((px + 6, yy), line, font=fR[18], fill=WHITE); yy += 25; line = w_
        else:
            line = t
    d.text((px + 6, yy), line, font=fR[18], fill=WHITE)
    d.text((px, OH - 50), 'Óscar Martínez · @oscarperformance', font=fR[16], fill=GREY)
    vw.write(cv2.cvtColor(np.array(canvas), cv2.COLOR_RGB2BGR))
vw.release()
final = f'{S}/out/{MODE}.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', outp, '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p',
                '-movflags', '+faststart', final], check=True)
print('ok', final, 'ghost TSB', TSB, 'gaps', gaps)
