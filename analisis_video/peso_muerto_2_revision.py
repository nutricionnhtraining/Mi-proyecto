import cv2, numpy as np, json
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = BASE
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
d = json.load(open(f'{S}/work/pose.json')); b = json.load(open(f'{S}/work/bar.json'))
L = dict(sh=11, el=13, wr=15, hip=23, kn=25, an=27, ear=7)
cap = cv2.VideoCapture(f'{S}/work/clip.mp4')
frames = []
while True:
    ok, f = cap.read()
    if not ok: break
    frames.append(f)
y = np.array([r[1] for r in b])
bot = int(np.argmax(y[:80])); mid = bot + int(np.argmin(np.abs(y[bot:bot+40] - (y[bot] + y[0]) / 2)))
picks = [(0, 'Arriba (inicio)'), (bot, 'Abajo (rep 1)'), (mid, 'Media subida (rep 1)')]
tiles = []
for i, lab in picks:
    f = frames[i].copy(); p = np.array(d['frames'][i])
    P = {k: tuple(int(v) for v in p[j, :2]) for k, j in L.items()}
    for a, c in [('sh', 'el'), ('el', 'wr'), ('sh', 'hip'), ('hip', 'kn'), ('kn', 'an'), ('ear', 'sh')]:
        cv2.line(f, P[a], P[c], (255, 255, 255), 8, cv2.LINE_AA)
    for k in ['sh', 'el', 'wr', 'hip', 'kn', 'an']:
        cv2.circle(f, P[k], 16, (0, 200, 255), -1, cv2.LINE_AA)
        cv2.putText(f, k, (P[k][0] + 20, P[k][1] - 10), cv2.FONT_HERSHEY_SIMPLEX, 1.4, (0, 200, 255), 3)
    bx, by = int(b[i][0]), int(b[i][1])
    cv2.drawMarker(f, (bx, by), (255, 0, 255), cv2.MARKER_CROSS, 60, 8)
    cv2.putText(f, f'{lab} - frame {i}', (30, 80), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (0, 0, 0), 10)
    cv2.putText(f, f'{lab} - frame {i}', (30, 80), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (255, 255, 255), 4)
    tiles.append(f[0:1600])
img = np.hstack(tiles)
cv2.imwrite(f'{S}/peek/check.jpg', cv2.resize(img, None, fx=0.5, fy=0.5), [cv2.IMWRITE_JPEG_QUALITY, 85])
print(picks)
