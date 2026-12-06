import os
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parent.parent
load_dotenv(RAIZ / ".env")

DATOS = RAIZ / "datos"
SALIDA = RAIZ / "salida"
METODO = RAIZ / "metodo"
CREADORES = RAIZ / "config" / "creadores.txt"


def _num(nombre, defecto, tipo=float):
    valor = os.getenv(nombre, "").strip()
    return tipo(valor) if valor else defecto


def requerido(nombre: str) -> str:
    valor = os.getenv(nombre, "").strip()
    if not valor:
        raise SystemExit(f"Falta {nombre} en el archivo .env (mira .env.example).")
    return valor


def opcional(nombre: str, defecto: str = "") -> str:
    return os.getenv(nombre, "").strip() or defecto


UMBRAL_VIRAL = _num("UMBRAL_VIRAL", 5.0)
REELS_POR_CREADOR = _num("REELS_POR_CREADOR", 30, int)
PIEZAS_POR_NOCHE = _num("PIEZAS_POR_NOCHE", 1, int)
NOTA_MINIMA = _num("NOTA_MINIMA", 8.5)
RONDAS_MAX = _num("RONDAS_MAX", 3, int)
WHISPER_MODELO = opcional("WHISPER_MODELO", "small")
HANDLE = opcional("HANDLE", "@oscarperformance")
GRAPH_VERSION = opcional("GRAPH_VERSION", "v21.0")

# Colores de marca (turquesa WE Interclinic + gris pizarra)
ACENTO = "#0ebfd6"
PIZARRA = "#444e55"


def leer_creadores() -> list[str]:
    if not CREADORES.exists():
        return []
    out = []
    for linea in CREADORES.read_text(encoding="utf-8").splitlines():
        linea = linea.split("#", 1)[0].strip().lstrip("@")
        if linea:
            out.append(linea)
    return out
