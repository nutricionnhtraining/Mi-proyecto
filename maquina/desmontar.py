"""Paso 3: descargar el reel, transcribirlo, partirlo en planos y desmontarlo."""
import subprocess
from pathlib import Path

import httpx

from .claude import imagen_jpeg, pedir_json
from .config import WHISPER_MODELO
from .db import ahora, dumps

MAX_FOTOGRAMAS = 16

ESQUEMA_ANALISIS = {
    "type": "object",
    "additionalProperties": False,
    "required": ["idea_central", "gancho", "estructura", "planos", "formato", "cta", "por_que_revento", "como_llevarlo_a_nutricion"],
    "properties": {
        "idea_central": {"type": "string"},
        "gancho": {
            "type": "object",
            "additionalProperties": False,
            "required": ["texto", "segundos", "tipo", "por_que_funciona"],
            "properties": {
                "texto": {"type": "string"},
                "segundos": {"type": "number"},
                "tipo": {"type": "string"},
                "por_que_funciona": {"type": "string"},
            },
        },
        "estructura": {"type": "array", "items": {"type": "string"}},
        "planos": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["n", "inicio", "fin", "que_se_ve", "texto_en_pantalla", "funcion"],
                "properties": {
                    "n": {"type": "integer"},
                    "inicio": {"type": "number"},
                    "fin": {"type": "number"},
                    "que_se_ve": {"type": "string"},
                    "texto_en_pantalla": {"type": "string"},
                    "funcion": {"type": "string"},
                },
            },
        },
        "formato": {"type": "string"},
        "cta": {"type": "string"},
        "por_que_revento": {"type": "string"},
        "como_llevarlo_a_nutricion": {"type": "string"},
    },
}

SISTEMA = """Eres analista de contenido de Instagram. Desmontas reels que han tenido muchas más
visitas de lo normal para su creador, para entender por qué funcionaron y poder reutilizar
el formato (nunca copiar el contenido). Respondes en español de España.
Cuenta como plano cada corte que te indiquen. Describe lo que se ve en cada fotograma sin
inventar lo que no aparece. Si algo no se puede saber por la transcripción o las imágenes,
dilo en lugar de suponerlo."""


def descargar(url: str, destino: Path) -> Path:
    destino.parent.mkdir(parents=True, exist_ok=True)
    if url.startswith("file://"):
        from urllib.parse import unquote, urlparse
        destino.write_bytes(Path(unquote(urlparse(url).path)).read_bytes())
        return destino
    with httpx.stream("GET", url, timeout=120, follow_redirects=True) as r:
        r.raise_for_status()
        with open(destino, "wb") as f:
            for trozo in r.iter_bytes():
                f.write(trozo)
    return destino


def transcribir(video: Path) -> list[dict]:
    from faster_whisper import WhisperModel

    modelo = WhisperModel(WHISPER_MODELO, compute_type="int8")
    segmentos, _ = modelo.transcribe(str(video), vad_filter=True)
    return [{"inicio": round(s.start, 2), "fin": round(s.end, 2), "texto": s.text.strip()} for s in segmentos]


def detectar_planos(video: Path) -> list[tuple[float, float]]:
    from scenedetect import ContentDetector, detect

    escenas = detect(str(video), ContentDetector())
    if not escenas:
        dur = duracion(video)
        return [(0.0, dur)]
    return [(round(a.get_seconds(), 2), round(b.get_seconds(), 2)) for a, b in escenas]


def duracion(archivo: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(archivo)],
        capture_output=True, text=True, check=True,
    ).stdout.strip()
    return float(out)


def fotograma(video: Path, segundo: float, destino: Path) -> Path:
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-ss", f"{segundo:.2f}", "-i", str(video),
         "-frames:v", "1", "-vf", "scale=360:-2", "-q:v", "5", str(destino)],
        check=True,
    )
    return destino


def desmontar(con, reel, carpeta: Path) -> dict:
    """Devuelve el análisis del reel (y lo guarda); si ya existe, lo reutiliza."""
    previo = con.execute("SELECT analisis FROM desmontes WHERE shortcode=?", (reel["shortcode"],)).fetchone()
    if previo:
        import json
        return json.loads(previo["analisis"])

    video = carpeta / "referencia.mp4"
    if not video.exists():
        descargar(reel["video_url"], video)
    texto = transcribir(video)
    planos = detectar_planos(video)

    # Un fotograma por plano (como mucho MAX_FOTOGRAMAS, repartidos)
    paso = max(1, len(planos) // MAX_FOTOGRAMAS + (len(planos) % MAX_FOTOGRAMAS > 0))
    contenido = []
    for i, (a, b) in enumerate(planos[::paso]):
        jpg = fotograma(video, (a + b) / 2, carpeta / f"plano_{i + 1:02d}.jpg")
        contenido.append({"type": "text", "text": f"Fotograma del plano que va de {a}s a {b}s:"})
        contenido.append(imagen_jpeg(jpg))

    transcripcion = "\n".join(f"[{s['inicio']}-{s['fin']}] {s['texto']}" for s in texto) or "(sin voz)"
    cortes = "\n".join(f"Plano {i + 1}: {a}s - {b}s" for i, (a, b) in enumerate(planos))
    contenido.append({
        "type": "text",
        "text": f"""Reel de @{reel['creador']} con {reel['vistas']} visitas
({(reel['ratio'] or 0):.1f} veces lo normal de su cuenta).

Texto de la publicación:
{reel['caption']}

Transcripción con tiempos:
{transcripcion}

Cortes detectados ({len(planos)} planos):
{cortes}

Desmonta el reel: gancho, estructura, cada plano, formato, llamada a la acción, por qué crees
que reventó y cómo llevarías ese mismo formato a contenido de nutrición y entrenamiento.""",
    })
    analisis = pedir_json(SISTEMA, contenido, ESQUEMA_ANALISIS, effort="high")
    con.execute(
        "INSERT INTO desmontes VALUES (?, ?, ?, ?, ?)",
        (reel["shortcode"], dumps(texto), dumps(planos), dumps(analisis), ahora()),
    )
    con.commit()
    return analisis
