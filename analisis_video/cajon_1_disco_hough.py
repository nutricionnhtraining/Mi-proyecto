import cv2, numpy as np, json
import os, datetime
BASE = os.environ.get('ANALISIS_DIR', 'trabajo')          # carpeta de trabajo (vídeos, poses, salidas)
CLIENTE = os.environ.get('CLIENTE', 'Nombre Apellido')
CLI_F = CLIENTE.replace(' ', '_')
HOY = datetime.date.today().strftime('%d/%m/%Y')
S = os.path.join(BASE, 'box')
for _d in ('out', 'peek', 'cajon_isak/peek'): os.makedirs(os.path.join(BASE, _d), exist_ok=True)
cap=cv2.VideoCapture(f'{S}/clip.mp4'); P=json.load(open(f'{S}/pose.json'))['frames']
res=[];prev=None;i=0
while True:
    ok,f=cap.read()
    if not ok: break
    g=cv2.medianBlur(cv2.cvtColor(f,cv2.COLOR_BGR2GRAY),5)
    c=cv2.HoughCircles(g,cv2.HOUGH_GRADIENT,dp=1.2,minDist=40,param1=100,param2=30,minRadius=65,maxRadius=100)
    best=None
    if c is not None:
        p=np.array(P[i]); wr=p[[15,16],:2].mean(0)
        for x,y,r in c[0]:
            d=np.hypot(x-wr[0],y-wr[1]) if prev is None else np.hypot(x-prev[0],y-prev[1])
            if best is None or d<best[0]: best=(d,[float(x),float(y),float(r)])
    if best and best[0]<120: prev=best[1]; res.append(best[1])
    else: res.append(None)
    i+=1
json.dump(res,open(f'{S}/bar.json','w'))
ok=[r for r in res if r]; print(len(res),len(ok),'r median',np.median([r[2] for r in ok]))
