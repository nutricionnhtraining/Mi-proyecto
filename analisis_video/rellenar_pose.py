"""Limpia y rellena una pose.json: descarta fotogramas sin detección o con un cuerpo imposible
(hombro por debajo de la cadera, cadera por debajo de la rodilla) e interpola linealmente.

Uso: python rellenar_pose.py POSE_ENTRADA.json POSE_SALIDA.json [ZOOM OFFX OFFY W H]
  Si el seguimiento se hizo sobre un recorte ampliado (ffmpeg crop=..:..:OFFX:OFFY,scale=ZOOM*),
  pasa ZOOM OFFX OFFY y el tamaño W H del clip original para devolver las coordenadas a ese clip.
"""
import json, sys, numpy as np

d = json.load(open(sys.argv[1])); F = d['frames']; N = len(F)
zoom, ox, oy = (float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])) if len(sys.argv) > 5 else (1.0, 0.0, 0.0)
W, H = (int(sys.argv[6]), int(sys.argv[7])) if len(sys.argv) > 7 else (d['W'], d['H'])
mg = 60 * zoom  # márgenes en px del clip analizado
bad = []
for i, f in enumerate(F):
    if f is None: bad.append(i); continue
    a = np.array(f); sy = a[[11, 12], 1].mean(); hy = a[[23, 24], 1].mean(); ky = a[[25, 26], 1].mean()
    if not (sy < hy - mg and hy < ky + mg * 2 / 3): bad.append(i)
ok = [i for i in range(N) if i not in bad]
A = np.array([F[i] for i in ok], float)
A[:, :, 0] = A[:, :, 0] / zoom + ox; A[:, :, 1] = A[:, :, 1] / zoom + oy
out = np.empty((N, 33, 3))
for j in range(33):
    for k in range(3): out[:, j, k] = np.interp(range(N), ok, A[:, j, k])
json.dump({'fps': d['fps'], 'W': W, 'H': H, 'frames': out.tolist()}, open(sys.argv[2], 'w'))
print('rellenados', len(bad), 'de', N)
