import cv2, numpy as np, json
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = BASE
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
cap = cv2.VideoCapture(f'{S}/work/clip.mp4')
res = []
while True:
    ok, f = cap.read()
    if not ok: break
    hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
    m = cv2.inRange(hsv, (40, 90, 60), (85, 255, 255))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    n, lab, st, cen = cv2.connectedComponentsWithStats(m)
    if n > 1:
        k = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
        x, y, w, h, a = st[k]
        # plate centre = centre of bounding box (hub is not green)
        res.append([x + w / 2, y + h / 2, float(w), float(h), int(a)])
    else:
        res.append(None)
json.dump(res, open(f'{S}/work/bar.json', 'w'))
ws = [r[2] for r in res if r]
print(len(res), sum(r is not None for r in res), 'plate width px median', np.median(ws), 'h', np.median([r[3] for r in res if r]))
