"""Paso 1 y 2: ver los reels del nicho y quedarse con los que revientan."""
import statistics

import httpx

from .config import REELS_POR_CREADOR, UMBRAL_VIRAL, requerido
from .db import ahora

ACTOR = "apify~instagram-reel-scraper"
LOTE = 10  # creadores por llamada a Apify


def _num(item, *claves):
    for c in claves:
        v = item.get(c)
        if isinstance(v, (int, float)) and v >= 0:
            return int(v)
    return 0


def descargar_reels(creadores: list[str], por_creador: int = REELS_POR_CREADOR) -> list[dict]:
    """Pide a Apify los reels recientes de cada creador."""
    token = requerido("APIFY_TOKEN")
    url = f"https://api.apify.com/v2/acts/{ACTOR}/run-sync-get-dataset-items"
    reels = []
    for i in range(0, len(creadores), LOTE):
        lote = creadores[i : i + LOTE]
        r = httpx.post(
            url,
            params={"token": token},
            json={"username": lote, "resultsLimit": por_creador},
            timeout=httpx.Timeout(600, connect=30),
        )
        if r.status_code == 401:
            raise SystemExit("Apify rechazó APIFY_TOKEN.")
        r.raise_for_status()
        for it in r.json():
            sc = it.get("shortCode") or it.get("code")
            if not sc or it.get("error"):
                continue
            reels.append(
                {
                    "shortcode": sc,
                    "creador": (it.get("ownerUsername") or "").lower(),
                    "url": it.get("url") or f"https://www.instagram.com/reel/{sc}/",
                    "video_url": it.get("videoUrl"),
                    "caption": it.get("caption") or "",
                    "vistas": _num(it, "videoPlayCount", "videoViewCount", "playCount"),
                    "likes": _num(it, "likesCount"),
                    "comentarios": _num(it, "commentsCount"),
                    "duracion": it.get("videoDuration") or 0,
                    "publicado_en": it.get("timestamp"),
                }
            )
    return reels


def guardar(con, reels: list[dict]) -> int:
    momento = ahora()
    for r in reels:
        con.execute(
            """INSERT INTO reels (shortcode, creador, url, video_url, caption, vistas, likes,
                   comentarios, duracion, publicado_en, visto_en)
               VALUES (:shortcode, :creador, :url, :video_url, :caption, :vistas, :likes,
                   :comentarios, :duracion, :publicado_en, :visto_en)
               ON CONFLICT(shortcode) DO UPDATE SET
                   video_url=excluded.video_url, vistas=excluded.vistas, likes=excluded.likes,
                   comentarios=excluded.comentarios, visto_en=excluded.visto_en""",
            {**r, "visto_en": momento},
        )
    con.commit()
    return len(reels)


def ratios(vistas_por_creador: dict[str, list[int]]) -> dict[str, float]:
    """Mediana de visitas de cada creador (lo "normal" de su cuenta)."""
    out = {}
    for creador, vistas in vistas_por_creador.items():
        validas = [v for v in vistas if v > 0]
        if len(validas) >= 5:
            out[creador] = statistics.median(validas)
    return out


def marcar_virales(con, umbral: float = UMBRAL_VIRAL) -> int:
    filas = con.execute("SELECT shortcode, creador, vistas FROM reels").fetchall()
    por_creador: dict[str, list[int]] = {}
    for f in filas:
        por_creador.setdefault(f["creador"], []).append(f["vistas"] or 0)
    medianas = ratios(por_creador)
    for f in filas:
        mediana = medianas.get(f["creador"])
        ratio = (f["vistas"] / mediana) if mediana else None
        con.execute(
            "UPDATE reels SET ratio=?, viral=? WHERE shortcode=?",
            (ratio, int(bool(ratio and ratio >= umbral)), f["shortcode"]),
        )
    con.commit()
    return con.execute("SELECT COUNT(*) FROM reels WHERE viral=1").fetchone()[0]


def mejores_sin_usar(con, n: int):
    return con.execute(
        """SELECT * FROM reels WHERE viral=1 AND usado=0 AND video_url IS NOT NULL
           ORDER BY ratio DESC LIMIT ?""",
        (n,),
    ).fetchall()
