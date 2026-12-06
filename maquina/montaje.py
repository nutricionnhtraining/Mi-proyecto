"""Paso 5b: montar el reel vertical con animación y subtítulos palabra a palabra."""
import subprocess
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from .config import ACENTO, HANDLE, PIZARRA, opcional
from .desmontar import duracion

ANCHO, ALTO, FPS = 1080, 1920, 30
FUENTES = [
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]


def _fuente(tam: int):
    candidatas = [opcional("FUENTE_TTF")] + FUENTES
    for ruta in candidatas:
        if ruta and Path(ruta).exists():
            return ImageFont.truetype(ruta, tam)
    return ImageFont.load_default(tam)


def _rgb(hexa: str):
    hexa = hexa.lstrip("#")
    return tuple(int(hexa[i : i + 2], 16) for i in (0, 2, 4))


def fondo(texto: str, n: int, total: int, destino: Path) -> Path:
    """Fondo de escena: degradado pizarra, barra de progreso turquesa y texto grande."""
    img = Image.new("RGB", (ANCHO, ALTO))
    d = ImageDraw.Draw(img)
    arriba, abajo = _rgb("#1f2427"), _rgb(PIZARRA)
    for y in range(ALTO):
        t = y / ALTO
        d.line([(0, y), (ANCHO, y)], fill=tuple(int(arriba[i] + (abajo[i] - arriba[i]) * t) for i in range(3)))
    acento = _rgb(ACENTO)
    d.rectangle([120, 250, 120 + int((ANCHO - 240) * n / total), 262], fill=acento)

    fuente = _fuente(104)
    lineas = textwrap.wrap(texto.upper(), width=14)[:4]
    y = 420
    for linea in lineas:
        w = d.textlength(linea, font=fuente)
        d.text(((ANCHO - w) / 2, y), linea, font=fuente, fill=(255, 255, 255))
        y += 128
    d.rectangle([(ANCHO - 160) / 2, y + 30, (ANCHO + 160) / 2, y + 42], fill=acento)

    pie = _fuente(44)
    w = d.textlength(HANDLE, font=pie)
    d.text(((ANCHO - w) / 2, ALTO - 170), HANDLE, font=pie, fill=acento)
    img.save(destino)
    return destino


def clip_escena(png: Path, audio: Path, destino: Path) -> float:
    dur = duracion(audio) + 0.2
    frames = int(dur * FPS) + 1
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error",
         "-loop", "1", "-framerate", str(FPS), "-i", str(png), "-i", str(audio),
         "-filter_complex",
         f"[0]scale={ANCHO * 2}:{ALTO * 2},zoompan=z='min(1+0.0009*on,1.12)':"
         f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s={ANCHO}x{ALTO}:fps={FPS},format=yuv420p[v];"
         f"[1]apad=pad_dur=0.2,aresample=44100[a]",
         "-map", "[v]", "-map", "[a]", "-frames:v", str(frames), "-t", f"{dur:.3f}",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-c:a", "aac", "-b:a", "160k",
         str(destino)],
        check=True,
    )
    return dur


def _ass_tiempo(s: float) -> str:
    h, resto = divmod(max(s, 0), 3600)
    m, seg = divmod(resto, 60)
    return f"{int(h)}:{int(m):02d}:{seg:05.2f}"


def subtitulos_ass(palabras: list[dict], destino: Path, por_bloque: int = 3) -> Path:
    """Subtítulos palabra a palabra: bloques de 3 palabras con la que suena en turquesa."""
    r, g, b = _rgb(ACENTO)
    resaltado = f"{{\\c&H{b:02X}{g:02X}{r:02X}&}}"
    blanco = "{\\c&HFFFFFF&}"
    cab = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {ANCHO}
PlayResY: {ALTO}
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Arial,84,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,6,2,2,60,60,520,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    eventos = []
    for i in range(0, len(palabras), por_bloque):
        bloque = palabras[i : i + por_bloque]
        for j, p in enumerate(bloque):
            fin = bloque[j + 1]["inicio"] if j + 1 < len(bloque) else p["fin"] + 0.15
            partes = [
                (resaltado + q["texto"].upper() + blanco) if k == j else q["texto"].upper()
                for k, q in enumerate(bloque)
            ]
            eventos.append(f"Dialogue: 0,{_ass_tiempo(p['inicio'])},{_ass_tiempo(fin)},Sub,,0,0,0,,{' '.join(partes)}")
    destino.write_text(cab + "\n".join(eventos) + "\n", encoding="utf-8")
    return destino


def montar(escenas: list[dict], carpeta: Path) -> Path:
    """`escenas`: [{texto_pantalla, audio: Path, palabras: [...]}] -> reel.mp4"""
    clips, todas, desfase = [], [], 0.0
    for i, e in enumerate(escenas, 1):
        png = fondo(e["texto_pantalla"], i, len(escenas), carpeta / f"escena_{i:02d}.png")
        clip = carpeta / f"escena_{i:02d}.mp4"
        dur = clip_escena(png, e["audio"], clip)
        todas += [{**p, "inicio": p["inicio"] + desfase, "fin": p["fin"] + desfase} for p in e["palabras"]]
        desfase += dur
        clips.append(clip)

    lista = carpeta / "clips.txt"
    lista.write_text("".join(f"file '{c.name}'\n" for c in clips))
    unido = carpeta / "sin_subtitulos.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
                    "-i", str(lista), "-c", "copy", str(unido)], check=True, cwd=carpeta)
    ass = subtitulos_ass(todas, carpeta / "subtitulos.ass")
    final = carpeta / "reel.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", unido.name,
                    "-vf", f"subtitles={ass.name}", "-c:v", "libx264", "-preset", "medium",
                    "-crf", "20", "-c:a", "copy", "-movflags", "+faststart", final.name],
                   check=True, cwd=carpeta)
    return final
