"""Paso 6: subir el reel a Instagram (API de Instagram Graph, subida directa del archivo)."""
import time
from pathlib import Path

import httpx

from .config import GRAPH_VERSION, requerido


def _graph(ruta: str) -> str:
    return f"https://graph.facebook.com/{GRAPH_VERSION}/{ruta}"


def publicar_reel(video: Path, caption: str) -> str:
    usuario = requerido("IG_USER_ID")
    token = requerido("IG_ACCESS_TOKEN")

    # 1. Crear el contenedor con subida reanudable
    r = httpx.post(_graph(f"{usuario}/media"), data={
        "media_type": "REELS", "upload_type": "resumable",
        "caption": caption, "share_to_feed": "true", "access_token": token,
    }, timeout=60)
    r.raise_for_status()
    contenedor = r.json()["id"]

    # 2. Subir el archivo
    datos = video.read_bytes()
    r = httpx.post(
        f"https://rupload.facebook.com/ig-api-upload/{GRAPH_VERSION}/{contenedor}",
        headers={"Authorization": f"OAuth {token}", "offset": "0", "file_size": str(len(datos))},
        content=datos, timeout=600,
    )
    r.raise_for_status()

    # 3. Esperar a que Instagram lo procese
    for _ in range(60):
        estado = httpx.get(_graph(contenedor), params={"fields": "status_code,status", "access_token": token}, timeout=30).json()
        if estado.get("status_code") == "FINISHED":
            break
        if estado.get("status_code") == "ERROR":
            raise RuntimeError(f"Instagram no pudo procesar el vídeo: {estado.get('status')}")
        time.sleep(10)
    else:
        raise RuntimeError("Instagram tardó más de 10 minutos en procesar el vídeo.")

    # 4. Publicar
    r = httpx.post(_graph(f"{usuario}/media_publish"), data={"creation_id": contenedor, "access_token": token}, timeout=60)
    r.raise_for_status()
    return r.json()["id"]
