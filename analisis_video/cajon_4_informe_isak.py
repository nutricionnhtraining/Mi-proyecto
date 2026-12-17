import json, subprocess, numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader

import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = BASE
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
m = json.load(open(f'{S}/cajon_isak/metrics.json')); reps = m['reps']
avg = round(np.mean([r['score'] for r in reps]))

# fonts (TTF needed by reportlab -> DejaVu; Inter for chart)
pdfmetrics.registerFont(TTFont('R', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('B', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))

BG = HexColor('#121214'); CARD = HexColor('#1C1C20'); WH = HexColor('#FFFFFF'); GR = HexColor('#9A9AA2')
ACC = HexColor('#FFC400'); OK = HexColor('#2ECC71'); BAD = HexColor('#EB4034'); LINE = HexColor('#2C2C32')

# stills from coach video (rep 2: bottom, mid-pull, lockout)
stills = []
for k, f in [('En el cajón', reps[3]['bottom']), ('Salida del cajón', reps[3]['f40']), ('Bloqueo', reps[3]['lock'])]:
    p = f'{S}/cajon_isak/peek/still_{f}.jpg'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{S}/out/cajon_isak_coach.mp4', '-vf',
                    f'select=eq(n\\,{f}),crop=720:700:0:300', '-frames:v', '1', p], check=True)
    stills.append((k, p))

# chart: mean concentric bar speed per rep (one series, direct labels, no legend)
fp = fm.FontProperties(fname='/usr/share/fonts/opentype/inter/Inter-Regular.otf')
fb = fm.FontProperties(fname='/usr/share/fonts/opentype/inter/Inter-Bold.otf')
fig, ax = plt.subplots(figsize=(3.6, 2.3), dpi=300)
fig.patch.set_facecolor('#1C1C20'); ax.set_facecolor('#1C1C20')
xs = np.arange(len(reps)); vs = [r['v_mean'] for r in reps]
ax.bar(xs, vs, width=0.55, color='#C08A00', zorder=3)
for x, v in zip(xs, vs):
    ax.text(x, v + 0.02, f'{v:.2f}'.replace('.', ','), ha='center', va='bottom', color='white', fontproperties=fb, fontsize=8)
ax.set_xticks(xs, [f'Rep {i + 1}' for i in xs], fontproperties=fp, fontsize=8, color='#C8C8CE')
ax.set_ylim(0, max(vs) * 1.25); ax.set_yticks([0, 0.25, 0.5, 0.75])
ax.set_yticklabels(['0', '0,25', '0,50', '0,75'], fontproperties=fp, fontsize=7, color='#8A8A92')
ax.grid(axis='y', color='#2C2C32', lw=0.6, zorder=0)
for s in ax.spines.values(): s.set_visible(False)
ax.tick_params(length=0)
ax.set_ylabel('m/s', fontproperties=fp, fontsize=7, color='#8A8A92')
fig.tight_layout(pad=0.3); fig.savefig(f'{S}/cajon_isak/peek/chart.png', facecolor=fig.get_facecolor()); plt.close(fig)

W, H = A4
out = f'{S}/out/Informe_{CLI_F}_sentadilla_cajon_isak.pdf'
c = canvas.Canvas(out, pagesize=A4)
c.setTitle(f'Informe técnico - {CLIENTE} - Sentadilla al cajón')
c.setFillColor(BG); c.rect(0, 0, W, H, stroke=0, fill=1)
M = 36

# --- top
c.setFillColor(ACC); c.setFont('B', 8.5); c.drawString(M, H - 46, 'INFORME TÉCNICO · ANÁLISIS DE VÍDEO')
c.setFillColor(WH); c.setFont('B', 24); c.drawString(M, H - 76, CLIENTE)
c.setFillColor(GR); c.setFont('R', 10)
c.drawString(M, H - 94, os.environ.get('SUBTITULO', 'Ejercicio · N repeticiones · vista lateral'))
c.drawString(M, H - 108, f"Fecha del análisis: {HOY}" + (f"  ·  {os.environ['NOTA']}" if os.environ.get('NOTA') else ''))
# score
c.setFillColor(CARD); c.roundRect(W - M - 150, H - 120, 150, 84, 10, stroke=0, fill=1)
c.setFillColor(GR); c.setFont('B', 7.5); c.drawCentredString(W - M - 75, H - 50, 'NOTA MEDIA')
c.setFillColor(ACC); c.setFont('B', 40); c.drawCentredString(W - M - 75, H - 94, f'{avg}')
c.setFillColor(GR); c.setFont('R', 8); c.drawCentredString(W - M - 75, H - 110, 'sobre 100')
c.setStrokeColor(LINE); c.setLineWidth(1); c.line(M, H - 132, W - M, H - 132)

# --- table
y0 = H - 152
cols = [('Rep', 24), ('Nota', 30), ('Bajada', 42), ('Pausa', 38), ('Subida', 42), ('Vel. media', 54), ('Vel. pico', 50),
        ('Toque', 50), ('Tronco abajo', 58), ('Tibia abajo', 54), ('Salida*', 52)]
c.setFont('B', 7); c.setFillColor(GR); x = M
for name, w in cols: c.drawString(x, y0, name); x += w
def fmt(v, d=2): return f'{v:.{d}f}'.replace('.', ',')
rows = []
for k, r in enumerate(reps):
    rows.append([str(k + 1), str(r['score']), fmt(r['t_ecc'], 1) + ' s', fmt(r['t_pause'], 1) + ' s', fmt(r['t_conc'], 1) + ' s',
                 fmt(r['v_mean']) + ' m/s', fmt(r['v_peak']) + ' m/s', fmt(abs(r['touch'])) + ' m/s', ('—' if r.get('c4_na') else fmt(r['lean_bot'], 0) + '°'),
                 fmt(r['shin_bot'], 0) + '°', '+' + fmt(r['lean_rise'], 0) + '°'])
y = y0 - 18
for k, row in enumerate(rows):
    c.setFillColor(CARD if k % 2 == 0 else BG); c.rect(M - 4, y - 5, W - 2 * M + 8, 17, stroke=0, fill=1)
    x = M
    for j, (val, (_, w)) in enumerate(zip(row, cols)):
        if j == 1:
            sc = int(val); c.setFillColor(OK if sc >= 85 else (ACC if sc >= 70 else BAD)); c.setFont('B', 9)
        elif j == 10:
            c.setFillColor(BAD if reps[k]['lean_rise'] > 5 else WH); c.setFont('R', 8.5)
        elif j == 9:
            c.setFillColor(BAD if reps[k]['shin_bot'] > 30 else WH); c.setFont('R', 8.5)
        else:
            c.setFillColor(WH); c.setFont('R', 8.5)
        c.drawString(x, y, val); x += w
    y -= 17
c.setFillColor(GR); c.setFont('B', 8.5)
vb = max(r['v_mean'] for r in reps)
c.drawString(M, y - 2, f"Pérdida de velocidad media, mejor rep → última:  {fmt(m['speed_loss_pct'], 1)} %   ({fmt(vb)} → {fmt(reps[-1]['v_mean'])} m/s)")
c.setFont('R', 6.8)
c.drawString(M, y - 15, '* Salida: cuánto se inclina el tronco en el primer 40 % de la subida (objetivo: 5° o menos). Toque: velocidad de la cadera al tocar el cajón.')
c.drawString(M, y - 25, os.environ.get('NOTA_ESCALA', 'Barra medida en el hombro. Escala: fémur + tibia (ISAK).'))
y -= 10

# --- stills full width
yc = y - 30
sw = (W - 2 * M - 16) / 3; sh = sw * 700 / 720
for k, (lab, p) in enumerate(stills):
    xx = M + k * (sw + 8)
    c.drawImage(ImageReader(p), xx, yc - sh, width=sw, height=sh)
    c.setFillColor(HexColor('#000000')); c.rect(xx, yc - sh, sw, 18, stroke=0, fill=1)
    c.setFillColor(WH); c.setFont('B', 8); c.drawString(xx + 6, yc - sh + 6, f'Rep 4 · {lab}')
yb = yc - sh - 22
# --- bottom: strengths, main fix, drills
def para(x, y, text, w, font='R', size=8.6, col=WH, lead=11.5):
    c.setFont(font, size); c.setFillColor(col); line = ''
    for wd in text.split():
        t = (line + ' ' + wd).strip()
        if pdfmetrics.stringWidth(t, font, size) > w:
            c.drawString(x, y, line); y -= lead; line = wd
        else: line = t
    if line: c.drawString(x, y, line); y -= lead
    return y

ch_w = 190; ch_h = 150
c.setFillColor(CARD); c.roundRect(M, yb - ch_h, ch_w, ch_h + 6, 8, stroke=0, fill=1)
c.setFillColor(GR); c.setFont('B', 7); c.drawString(M + 10, yb - 10, 'VELOCIDAD MEDIA DE SUBIDA POR REP')
c.drawImage(ImageReader(f'{S}/cajon_isak/peek/chart.png'), M + 5, yb - ch_h + 6, width=ch_w - 10, height=(ch_w - 10) * 2.3 / 3.6)
XR = M + ch_w + 14; colw = W - M - XR
c.setFillColor(OK); c.setFont('B', 9); c.drawString(XR, yb, 'LO QUE HACES BIEN')
yy = yb - 16
yy = para(XR + 10, yy, '1. Buena posición abajo: tronco a 15–20° y barra a 0–4 cm del medio del pie. Tibia a 25–28°, normal para su fémur largo respecto a la tibia (1,15).', colw - 10)
yy -= 4
yy = para(XR + 10, yy, '2. Bajada controlada (1,3–1,8 s) y velocidad estable: pierdes un 22 % de la mejor a la última, sin llegar al fallo.', colw - 10)
x2 = XR; yf = yy - 10
c.setFillColor(ACC); c.setFont('B', 9); c.drawString(x2, yf, 'LO QUE MÁS TE VA A AYUDAR')
c.setFillColor(CARD); c.roundRect(x2, yf - 92, colw, 82, 8, stroke=0, fill=1)
c.setStrokeColor(ACC); c.setLineWidth(2); c.line(x2, yf - 90, x2, yf - 12)
y3 = para(x2 + 12, yf - 26, 'Para en el cajón y sal con pecho y cadera a la vez.', colw - 20, 'B', 9.5)
y3 = para(x2 + 12, y3 - 2, 'Solo paras 0,1–0,3 s: rebotas. Y al despegar el tronco se inclina 9–23° antes de que suba la barra (sube antes la cadera). Siéntate 1 s sin perder tensión y empuja con los hombros desde el primer centímetro.', colw - 20)

yd = min(yf - 92, yb - ch_h) - 22
c.setFillColor(WH); c.setFont('B', 9); c.drawString(M, yd, 'EJERCICIOS PARA LA PRÓXIMA SEMANA')
drills = [('Sentadilla al cajón con pausa', '4 × 3', 'Pausa de 2 s sentado sin soltar la tensión y salida explosiva con el pecho arriba. Carga moderada.'),
          ('Sentadilla goblet al cajón', '3 × 6', 'Mancuerna pegada al pecho para salir con el tronco recto. Bajada en 3 s.'),
          ('Sentadilla búlgara', '3 × 8 por pierna', 'Haz las mismas repeticiones con las dos piernas.')]
cw = (W - 2 * M - 16) / 3
for k, (n, sr, d) in enumerate(drills):
    xx = M + k * (cw + 8)
    c.setFillColor(CARD); c.roundRect(xx, yd - 92, cw, 80, 8, stroke=0, fill=1)
    c.setFillColor(ACC); c.setFont('B', 12); c.drawString(xx + 10, yd - 30, sr)
    ny = para(xx + 10, yd - 44, n, cw - 20, 'B', 8.4, WH, 10.5)
    para(xx + 10, ny - 1, d, cw - 20, 'R', 7.2, GR, 9.2)

# footer
c.setStrokeColor(LINE); c.line(M, 40, W - M, 40)
c.setFillColor(GR); c.setFont('R', 7.5)
c.drawString(M, 27, 'Óscar Martínez · @oscarperformance')
c.drawRightString(W - M, 27, 'Análisis de vídeo 2D: valores aproximados.')
c.showPage(); c.save()
print(out)
