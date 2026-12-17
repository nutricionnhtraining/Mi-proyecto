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
m = json.load(open(f'{S}/pull/metrics.json'))
se = {k: np.array(v) for k, v in m['series'].items()}; G = {k: np.array(v) for k, v in m['side'].items()}
reps = m['reps']; fps = m['fps']; mm_px = m['mm_px']; N = len(se['sy'])
for r_ in reps: r_['start'] = r_['bottom']; r_['lock'] = r_['next_bottom']
X0, Y0, CW, CH = 21, 0, 597, 1120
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
TIP = os.environ.get('CONSEJO', 'Empieza cada repetición colgado del todo: brazos estirados y 1 segundo quieto antes de tirar.')


sy, vel, tilt, lat, elL, elR, kn, ear_over = (se[k] for k in ('sy', 'vel', 'tilt', 'lat', 'elL', 'elR', 'kn', 'ear_over'))
def rep_at(i):
    for k, r in enumerate(reps):
        if r['bottom'] <= i <= r['next_bottom']: return k
    return 0 if i < reps[0]['bottom'] else len(reps) - 1
def C(n, i): return G[n][i]
shc = (G['shL'] + G['shR']) / 2; hipc = (G['hipL'] + G['hipR']) / 2; wrc = (G['wrL'] + G['wrR']) / 2; earc = (G['earL'] + G['earR']) / 2
bot_zone = sy > np.percentile(sy, 75)

# ---------- ghost: symmetric strict rep with his proportions ----------
UA = max(np.median(np.linalg.norm(G['shL'] - G['elL'], axis=1)), np.median(np.linalg.norm(G['shR'] - G['elR'], axis=1)))
FA = max(np.median(np.linalg.norm(G['elL'] - G['wrL'], axis=1)), np.median(np.linalg.norm(G['elR'] - G['wrR'], axis=1)))
SW = np.median(np.linalg.norm(G['shL'] - G['shR'], axis=1)); HW = np.median(np.linalg.norm(G['hipL'] - G['hipR'], axis=1))
TR = np.median(np.linalg.norm(shc - hipc, axis=1)); TH = np.median(np.linalg.norm(G['hipL'] - G['knL'], axis=1))
SH = np.median(np.linalg.norm(G['knL'] - G['anL'], axis=1)); NK = np.median(np.linalg.norm(earc - shc, axis=1))
def elbow_pt(sh, wr, out):
    d_ = np.linalg.norm(wr - sh); d_ = min(d_, UA + FA - 1e-3)
    u = (wr - sh) / (np.linalg.norm(wr - sh) + 1e-6); a = (UA**2 - FA**2 + d_**2) / (2 * d_); h = np.sqrt(max(UA**2 - a**2, 0))
    perp = np.array([u[1], -u[0]]); c1 = sh + a * u + h * perp; c2 = sh + a * u - h * perp
    return c1 if (c1[0] - sh[0]) * out > (c2[0] - sh[0]) * out else c2
def ghost(i):
    k = rep_at(i); r = reps[k]; b, t, nb = r['bottom'], r['top'], r['next_bottom']
    wL = np.median(G['wrL'][b:nb + 1], 0); wR = np.median(G['wrR'][b:nb + 1], 0); wc = (wL + wR) / 2
    hang = wc[1] + np.sqrt(max((UA + FA - 2) ** 2 - ((np.linalg.norm(wR - wL) - SW) / 2) ** 2, 0))
    ytop = sy[t]
    if i <= t: s = np.clip((sy[b] - sy[i]) / (sy[b] - sy[t] + 1e-6), 0, 1)
    else: s = np.clip((sy[nb] - sy[i]) / (sy[nb] - sy[t] + 1e-6), 0, 1)
    y = hang + (ytop - hang) * s
    sc_ = np.array([wc[0], y]); ux = (wR - wL) / np.linalg.norm(wR - wL)
    sL = sc_ - ux * SW / 2; sR = sc_ + ux * SW / 2
    eL = elbow_pt(sL, wL, -1); eR = elbow_pt(sR, wR, +1)
    hc = sc_ + np.array([0, TR]); hL = hc - ux * HW / 2; hR = hc + ux * HW / 2
    kL = hL + np.array([0, TH]); kR = hR + np.array([0, TH]); aL = kL + np.array([0, SH]); aR = kR + np.array([0, SH])
    return dict(shL=sL, shR=sR, elL=eL, elR=eR, wrL=wL, wrR=wR, hipL=hL, hipR=hR, knL=kL, knR=kR, anL=aL, anR=aR,
                head=sc_ - np.array([0, NK]), shc=sc_, hipc=hc)
gaps = []
for k, r in enumerate(reps):
    best = None
    for i in range(r['bottom'], r['next_bottom'] + 1):
        g = ghost(i)
        dy = (sy[i] - g['shc'][1]) * mm_px / 10            # + = his shoulders higher than the ghost (arms not straight)
        dx = (hipc[i, 0] - g['hipc'][0]) * mm_px / 10
        cand = [(abs(dy), i, 'hang', -dy), (abs(dx), i, 'lat', dx)]
        for c_ in cand:
            if best is None or c_[0] > best[0]: best = c_
    _, i, kind, val = best
    lab = f"Le faltan {abs(val):.0f} cm para colgarse del todo" if kind == 'hang' else f"Cadera {abs(val):.0f} cm a la {'derecha' if val > 0 else 'izquierda'}"
    gaps.append(dict(frame=int(i), kind=kind, d=float(val), label=lab))
json.dump(gaps, open(f'{S}/pull/gaps.json', 'w'))

cap = cv2.VideoCapture(f'{S}/pull/clip.mp4')
outp = f'{S}/pull/{MODE}_raw.mp4'
vw = cv2.VideoWriter(outp, cv2.VideoWriter_fourcc(*'mp4v'), fps, (OW, OH))
def seg_col(ok): return GREEN if ok else RED
for i in range(N):
    ok, f = cap.read()
    if not ok: break
    v = cv2.resize(f[Y0:Y0 + CH, X0:X0 + CW], (VW, OH), interpolation=cv2.INTER_AREA)
    k = rep_at(i); r = reps[k]
    p = {n: G[n][i] for n in G}
    arm_ok = not (bot_zone[i] and min(elL[i], elR[i]) < 160)
    sh_ok = abs(tilt[i]) <= 5
    lat_mid = float(np.median(lat[r['bottom']:r['next_bottom'] + 1]))
    hip_ok = abs(lat[i] - lat_mid) <= 2.5
    leg_ok = abs(kn[i] - kn[r['bottom']]) <= 20
    ov = v.copy()
    for j in range(r['bottom'], i + 1, 2):
        cv2.circle(ov, T(shc[j]), 4, (255, 255, 255), -1, cv2.LINE_AA)
    cv2.line(ov, T(p['wrL']), T(p['wrR']), (200, 200, 200), 2, cv2.LINE_AA)
    if MODE == 'ghost':
        g = ghost(i); gl = ov.copy()
        for a, b2 in [('shL', 'shR'), ('shL', 'elL'), ('elL', 'wrL'), ('shR', 'elR'), ('elR', 'wrR'), ('shc', 'hipc'),
                      ('hipL', 'hipR'), ('hipL', 'knL'), ('knL', 'anL'), ('hipR', 'knR'), ('knR', 'anR')]:
            cv2.line(gl, T(g[a]), T(g[b2]), (255, 255, 255), 12, cv2.LINE_AA)
        cv2.circle(gl, T(g['head']), int(0.55 * NK * sc), (255, 255, 255), 3, cv2.LINE_AA)
        ov = cv2.addWeighted(gl, 0.6, ov, 0.4, 0)
    segs = [('shL', 'elL', arm_ok), ('elL', 'wrL', arm_ok), ('shR', 'elR', arm_ok), ('elR', 'wrR', arm_ok), ('shL', 'shR', sh_ok),
            ('shL', 'hipL', hip_ok), ('shR', 'hipR', hip_ok), ('hipL', 'hipR', hip_ok),
            ('hipL', 'knL', leg_ok), ('knL', 'anL', leg_ok), ('hipR', 'knR', leg_ok), ('knR', 'anR', leg_ok)]
    for a, b2, okc in segs:
        cv2.line(ov, T(p[a]), T(p[b2]), seg_col(okc)[::-1], 6, cv2.LINE_AA)
    for n in ('shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'hipL', 'hipR', 'knL', 'knR', 'anL', 'anR'):
        cv2.circle(ov, T(p[n]), 8, (255, 255, 255), -1, cv2.LINE_AA); cv2.circle(ov, T(p[n]), 8, (20, 20, 20), 2, cv2.LINE_AA)
    if MODE == 'ghost':
        for gp in gaps:
            if abs(i - gp['frame']) <= 12 and rep_at(gp['frame']) == k:
                c = T(shc[i]) if gp['kind'] == 'hang' else T(hipc[i])
                cv2.circle(ov, c, 75, (52, 64, 235), 6, cv2.LINE_AA)
    v = ov
    canvas = Image.new('RGB', (OW, OH), BG)
    canvas.paste(Image.fromarray(cv2.cvtColor(v, cv2.COLOR_BGR2RGB)), (0, 0))
    d = ImageDraw.Draw(canvas)
    def tag(pt, txt, dx=16, dy=-30):
        x, y = T(pt); x += dx; y += dy
        w = d.textlength(txt, font=fB[20]) + 14
        d.rounded_rectangle([x, y, x + w, y + 30], 8, fill=(0, 0, 0))
        d.text((x + 7, y + 3), txt, font=fB[20], fill=WHITE)
    tag(p['elL'], f'{elL[i]:.0f}°', dx=-80); tag(p['elR'], f'{elR[i]:.0f}°')
    tag(hipc[i], f'hombros {tilt[i]:+.0f}°'.replace('+-', '-'), dx=-90, dy=-(hipc[i][1] - shc[i][1]) * sc - 70)
    if ear_over[i] >= 6 and sy[i] < np.percentile(sy, 25):
        tag(earc[i], 'barbilla sobre la barra ✓', dx=-120, dy=-90)
    if MODE == 'ghost':
        for gp in gaps:
            if abs(i - gp['frame']) <= 12 and rep_at(gp['frame']) == k:
                x, y = T(hipc[i]); y += 110; x = max(10, min(x - 200, VW - 420))
                txt = gp['label']; w = d.textlength(txt, font=fB[22]) + 20
                d.rounded_rectangle([x, y, x + w, y + 38], 10, fill=RED)
                d.text((x + 10, y + 6), txt, font=fB[22], fill=WHITE)
        d.rounded_rectangle([16, 16, 300, 56], 10, fill=(0, 0, 0))
        d.text((28, 24), 'Fantasma = repetición limpia', font=fB[18], fill=WHITE)
    # panel
    px = VW + 28
    d.rectangle([VW, 0, OW, OH], fill=BG)
    d.text((px, 40), 'DOMINADA', font=fX[40], fill=WHITE)
    d.text((px, 88), os.environ.get('ETIQUETA', 'CON LASTRE · DE ESPALDAS'), font=fB[22], fill=ACC)
    d.text((px, 124), CLIENTE, font=fR[18], fill=GREY)
    d.line([px, 170, OW - 28, 170], fill=(50, 50, 55), width=2)
    d.text((px, 192), 'VELOCIDAD DE SUBIDA', font=fB[16], fill=GREY)
    sp = vel[i]
    num = f'{abs(sp):.2f}'.replace('.', ',')
    d.text((px, 214), num, font=fX[76], fill=WHITE)
    d.text((px + d.textlength(num, font=fX[76]) + 12, 258), 'm/s', font=fB[22], fill=GREY)
    dirt = '▲ SUBE' if sp > 0.05 else ('▼ BAJA' if sp < -0.05 else '■ PARADA')
    d.text((px, 310), dirt, font=fB[20], fill=GREEN if sp > 0.05 else GREY)
    d.line([px, 356, OW - 28, 356], fill=(50, 50, 55), width=2)
    d.text((px, 378), 'NOTA POR REPETICIÓN', font=fB[16], fill=GREY)
    for kk, rr in enumerate(reps):
        y = 410 + kk * 56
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
    y = 410 + len(reps) * 56 + 14
    d.line([px, y, OW - 28, y], fill=(50, 50, 55), width=2)
    d.text((px, y + 20), 'LEYENDA', font=fB[16], fill=GREY)
    d.ellipse([px, y + 52, px + 14, y + 66], fill=GREEN); d.text((px + 24, y + 48), 'técnica correcta', font=fR[18], fill=WHITE)
    d.ellipse([px, y + 82, px + 14, y + 96], fill=RED); d.text((px + 24, y + 78), 'fuera de rango', font=fR[18], fill=WHITE)
    d.text((px, y + 108), '· · ·  recorrido de los hombros', font=fR[18], fill=WHITE)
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
final = f'{S}/out/pull_{MODE}.mp4'
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', outp, '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p',
                '-movflags', '+faststart', final], check=True)
print('ok', final, 'gaps', gaps)
