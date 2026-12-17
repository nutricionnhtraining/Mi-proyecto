"""Seguimiento del cuerpo con MediaPipe PoseLandmarker (modelo heavy) en modo vídeo.

Uso: python track.py CLIP.mp4 POSE.json [XMIN XMAX]
  XMIN/XMAX (opcional): solo acepta poses cuya cadera esté entre esas x (px). Sirve para
  descartar a otras personas que pasan por detrás.
Guarda {'fps','W','H','frames'}: por fotograma, 33 puntos [x_px, y_px, visibilidad] o null.
"""
import cv2, numpy as np, json, sys, os
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

clip, outp = sys.argv[1], sys.argv[2]
xr = (float(sys.argv[3]), float(sys.argv[4])) if len(sys.argv) > 4 else None
MODEL = os.environ.get('POSE_MODEL', os.path.join(os.environ.get('ANALISIS_DIR', 'trabajo'), 'models', 'pose_landmarker_heavy.task'))
opts = vision.PoseLandmarkerOptions(
    base_options=mpt.BaseOptions(model_asset_path=MODEL),
    running_mode=vision.RunningMode.VIDEO, num_poses=4 if xr else 3,
    min_pose_detection_confidence=0.4, min_pose_presence_confidence=0.4, min_tracking_confidence=0.4)
lm = vision.PoseLandmarker.create_from_options(opts)
cap = cv2.VideoCapture(clip)
fps = cap.get(cv2.CAP_PROP_FPS); W = int(cap.get(3)); H = int(cap.get(4))
out = []; i = 0; prev = None
while True:
    ok, f = cap.read()
    if not ok: break
    img = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(f, cv2.COLOR_BGR2RGB))
    r = lm.detect_for_video(img, int(i * 1000 / fps))
    best = None
    for p in r.pose_landmarks:
        a = np.array([[q.x * W, q.y * H, q.visibility] for q in p])
        h = a[:, 1].max() - a[:, 1].min()
        cx = a[[23, 24], 0].mean()
        if xr and not (xr[0] < cx < xr[1]): continue
        # levantador: la pose más alta y cercana a la posición anterior
        score = h - (abs(cx - prev) * 2 if prev is not None else 0)
        if best is None or score > best[0]: best = (score, a)
    if best is not None:
        prev = best[1][[23, 24], 0].mean()
        out.append(best[1].tolist())
    else:
        out.append(None)
    i += 1
json.dump({'fps': fps, 'W': W, 'H': H, 'frames': out}, open(outp, 'w'))
print('frames', i, 'tracked', sum(o is not None for o in out))
