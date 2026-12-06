"""Paso 5a: narrar cada escena con tu voz clonada de ElevenLabs, con tiempos por palabra."""
import base64
from pathlib import Path

import httpx

from .config import opcional, requerido


def palabras_desde_alineacion(al: dict) -> list[dict]:
    """Convierte la alineación por caracteres de ElevenLabs en palabras con inicio y fin."""
    palabras, actual, ini, fin = [], "", None, None
    for ch, a, b in zip(al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]):
        if ch.isspace():
            if actual:
                palabras.append({"texto": actual, "inicio": ini, "fin": fin})
            actual, ini = "", None
            continue
        if ini is None:
            ini = a
        actual += ch
        fin = b
    if actual:
        palabras.append({"texto": actual, "inicio": ini, "fin": fin})
    return palabras


def narrar(texto: str, destino: Path) -> list[dict]:
    voz = requerido("ELEVENLABS_VOICE_ID")
    r = httpx.post(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voz}/with-timestamps",
        params={"output_format": "mp3_44100_128"},
        headers={"xi-api-key": requerido("ELEVENLABS_API_KEY")},
        json={"text": texto, "model_id": opcional("ELEVENLABS_MODELO", "eleven_multilingual_v2")},
        timeout=180,
    )
    if r.status_code == 401:
        raise SystemExit("ElevenLabs rechazó ELEVENLABS_API_KEY.")
    r.raise_for_status()
    datos = r.json()
    destino.write_bytes(base64.b64decode(datos["audio_base64"]))
    return palabras_desde_alineacion(datos["alignment"])
