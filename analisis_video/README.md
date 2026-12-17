# Análisis de técnica en vídeo

Scripts para analizar un vídeo de un ejercicio de fuerza:

1. Siguen el cuerpo fotograma a fotograma (MediaPipe).
2. Detectan cada repetición.
3. Puntúan cada repetición de 0 a 100 según 8 criterios.
4. Generan un vídeo con líneas, un vídeo con una repetición "fantasma" limpia y un informe en PDF de una página.

Ejercicios incluidos:
- peso muerto con barra hexagonal
- sentadilla al cajón (escala por altura o por fémur y tibia ISAK)
- dominada vista desde detrás

> Esta carpeta solo tiene código. No guardes aquí vídeos, fotos, poses ni informes de clientes:
> el `.gitignore` ya los excluye. Trabaja en la carpeta indicada por `ANALISIS_DIR`, fuera del repositorio.

## Dependencias

Sistema (Ubuntu/Debian):

```bash
sudo apt-get install -y ffmpeg libegl1 libgles2 libgl1 fonts-inter fonts-dejavu-core
```

- MediaPipe necesita `libegl1`, `libgles2` y `libgl1`, aunque no haya pantalla.
- Los vídeos usan la fuente Inter (`/usr/share/fonts/opentype/inter/`).
- Los PDF usan DejaVu (`/usr/share/fonts/truetype/dejavu/`). Si tus fuentes están en otra ruta, cambia las constantes `FB`, `FR` y `FX` y las llamadas a `TTFont`.

Python 3.11 o superior (probado con 3.13):

```bash
pip install -r requirements.txt
```

Modelo de pose: descarga `pose_landmarker_heavy.task` de MediaPipe y déjalo en `$ANALISIS_DIR/models/`, o indica su ruta con `POSE_MODEL`:

```bash
mkdir -p "$ANALISIS_DIR/models"
curl -L -o "$ANALISIS_DIR/models/pose_landmarker_heavy.task" \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task
```

Al cerrar, MediaPipe puede mostrar un `AttributeError` en `__del__`. No afecta al resultado.

## Variables de entorno

| Variable | Para qué | Ejemplo |
|---|---|---|
| `ANALISIS_DIR` | Carpeta de trabajo (por defecto `./trabajo`) | `/ruta/trabajo` |
| `CLIENTE` | Nombre en el vídeo y en el informe | `Nombre Apellido` |
| `ALTURA_MM` | Altura, para la escala de sentadilla (por altura) y dominada | `1800` |
| `FEMUR_MM`, `TIBIA_MM` | Escala ISAK: trocánter–tibial lateral y tibial medial–esfirión | `460`, `399` |
| `ETIQUETA` | Línea amarilla bajo el título del vídeo | `AL CAJÓN · 100 kg` |
| `SUBTITULO` | Línea bajo el nombre en el PDF | `Sentadilla al cajón · 100 kg · 6 repeticiones` |
| `NOTA` | Texto tras la fecha en el PDF (opcional) | `Agarre prono` |
| `NOTA_ESCALA` | Nota al pie sobre la escala (informe ISAK) | |
| `CONSEJO` | Recuadro "Consejo" del vídeo | |
| `POSE_MODEL` | Ruta al modelo si no está en `$ANALISIS_DIR/models/` | |

## Estructura de la carpeta de trabajo

Cada ejercicio lee y escribe en una subcarpeta de `ANALISIS_DIR`:

| Ejercicio | Subcarpeta | Vídeos y PDF en `out/` |
|---|---|---|
| Peso muerto hexagonal | `work/` | `coach.mp4`, `ghost.mp4`, `Informe_<cliente>_peso_muerto_hexagonal.pdf` |
| Sentadilla al cajón (altura) | `box/` | `box_coach.mp4`, `box_ghost.mp4`, `Informe_<cliente>_sentadilla_cajon.pdf` |
| Sentadilla al cajón (ISAK) | `cajon_isak/` | `cajon_isak_coach.mp4`, `cajon_isak_ghost.mp4`, `Informe_<cliente>_sentadilla_cajon_isak.pdf` |
| Dominada | `pull/` | `pull_coach.mp4`, `pull_ghost.mp4`, `Informe_<cliente>_dominada_lastre.pdf` |

En cada subcarpeta van:
- `clip.mp4`: el vídeo preparado.
- `pose.json`: la salida de `track.py`.
- `metrics.json` y `gaps.json`: los genera el análisis.
- Archivos intermedios del vídeo.

## Flujo

### 1. Preparar el clip (ffmpeg)

Recorta lo que sobre, quita la interfaz si es una grabación de pantalla y pasa a 30 fps. ffmpeg gira solo los vídeos de iPhone en vertical. Ejemplos de lo que se usó:

```bash
# Grabación de pantalla: quitar barras de la interfaz y el primer segundo
ffmpeg -ss 0.85 -i entrada.mp4 -vf "crop=1290:2292:0:252,fps=30" -an "$ANALISIS_DIR/work/clip.mp4"
# Vídeo normal del móvil
ffmpeg -i entrada.mov -vf fps=30 -an -c:v libx264 -crf 16 "$ANALISIS_DIR/cajon_isak/clip.mp4"
# Dominada: recortar a la persona y ampliar
ffmpeg -i entrada.mov -vf "crop=320:560:70:200,scale=640:1120:flags=lanczos,fps=30" -an "$ANALISIS_DIR/pull/clip.mp4"
```

### 2. Seguir el cuerpo

```bash
python track.py "$ANALISIS_DIR/<sub>/clip.mp4" "$ANALISIS_DIR/<sub>/pose.json" [XMIN XMAX]
```

- `XMIN XMAX` (opcional) solo acepta poses cuya cadera esté entre esas x en píxeles. Sirve cuando pasa gente por detrás.
- Si el disco tapa el cuerpo en el fondo de cada repetición:
  1. Vuelve a seguir sobre un recorte ampliado. Por ejemplo, `crop=360:700:200:300,scale=720:1400` es zoom 2 con desplazamiento 200,300.
  2. Limpia y rellena la pose:

```bash
python rellenar_pose.py pose_zoom.json "$ANALISIS_DIR/cajon_isak/pose.json" 2 200 300 576 1024
```

Sin argumentos de zoom, `rellenar_pose.py` solo interpola los fotogramas sin detección o imposibles.

### 3. Analizar, generar vídeos e informe

```bash
export ANALISIS_DIR=/ruta/trabajo CLIENTE="Nombre Apellido"

# Peso muerto hexagonal (escala: disco de 450 mm)
python peso_muerto_1_disco.py        # sigue el disco verde (máscara HSV) -> work/bar.json
python peso_muerto_2_revision.py     # opcional: imagen de control peek/check.jpg
python peso_muerto_3_analisis.py
python peso_muerto_4_video.py coach && python peso_muerto_4_video.py ghost
python peso_muerto_5_informe.py

# Sentadilla al cajón, escala por altura
ALTURA_MM=1800 python cajon_2_analisis_altura.py
python cajon_3_video.py coach && python cajon_3_video.py ghost
python cajon_4_informe.py

# Sentadilla al cajón, escala ISAK (más precisa)
FEMUR_MM=460 TIBIA_MM=399 python cajon_2_analisis_isak.py
python cajon_3_video_isak.py coach && python cajon_3_video_isak.py ghost
python cajon_4_informe_isak.py

# Dominada desde detrás
ALTURA_MM=1800 python dominada_1_analisis.py
python dominada_2_video.py coach && python dominada_2_video.py ghost
python dominada_3_informe.py
```

`cajon_1_disco_hough.py` fue un intento de seguir el disco negro con círculos de Hough. No funcionó y la sentadilla usa el hombro como posición de la barra. Se guarda solo como referencia.

## Qué mide cada ejercicio (8 criterios)

Cada criterio vale 1 si está dentro del rango, 0,5 si está cerca y 0 si no. Nota = suma / 8 × 100. En el vídeo: verde si es 85 o más, ámbar de 70 a 84 y rojo por debajo de 70.

### Peso muerto hexagonal
1. Bajada de 1 s o más
2. Deriva de la barra de 5 cm o menos
3. Tronco a 30–55° abajo
4. Rodilla a 85–115° abajo
5. El tronco no se inclina más de 5° en el primer 40 % del tirón
6. Codos a 160° o más
7. Bloqueo a 170° o más
8. Tronco arriba entre −5° y 8°

### Sentadilla al cajón
1. Bajada de 1,2 s o más
2. Cadera a 0,25 m/s o menos al tocar el cajón
3. Pausa de 0,3–2 s
4. Barra a 6 cm o menos del medio del pie
5. Tronco a 45° o menos
6. Tibia a 25° o menos (30° en la versión ISAK, para fémur largo respecto a la tibia)
7. El tronco no se inclina más de 5° en el primer 40 % de la subida
8. Bloqueo: rodilla a 170° o más y cadera como de pie con la barra

### Dominada desde detrás
1. Codos a 160° o más abajo
2. Orejas 6 cm o más por encima de la barra
3. Bajada de 1 s o más
4. Pérdida de velocidad de 30 % o menos frente a la mejor repetición
5. Hombros nivelados (5° o menos de diferencia)
6. Balanceo lateral de la cadera de 5 cm o menos
7. Rodillas: cambio de 20° o menos (sin kipping)
8. Recorrido del 90 % o más del mejor

## Antes de usarlo con otro cliente

- **Edita los textos del informe.** Los apartados "LO QUE HACES BIEN", "LO QUE MÁS TE VA A AYUDAR" y "EJERCICIOS PARA LA PRÓXIMA SEMANA" de cada `*_informe*.py` son los del último análisis, con sus cifras. Hay que reescribirlos con los valores de `metrics.json` de cada cliente. Haz lo mismo con el consejo del vídeo (`CONSEJO`).
- **Correcciones a mano.** Si una articulación queda tapada y un criterio sale con datos falsos, puedes anularlo en `metrics.json`: pon ese criterio a `null`, vuelve a calcular la nota con los demás y genera de nuevo los vídeos y el informe. Así se hizo con la repetición 2 de la sentadilla ISAK.
- **El mensaje de WhatsApp no tiene script.** Se escribió a mano en cada análisis a partir de las cifras del informe.

## Limitaciones

- Es análisis 2D con una sola cámara: los valores son aproximados.
- Las articulaciones tapadas por discos se estiman.
- Una cámara a ras de suelo o ladeada distorsiona los ángulos.
- Para la sentadilla y el peso muerto, graba de lado, a la altura de la cadera, a 3–4 m y con todo el cuerpo y la barra en plano.
- Para la dominada, graba centrado detrás, a la altura del pecho.
- La escala ISAK supone que fémur y tibia están en el plano de la cámara cuando la persona está de pie.
