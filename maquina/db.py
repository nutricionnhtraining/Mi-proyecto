import json
import sqlite3
from datetime import datetime

from .config import DATOS

ESQUEMA = """
CREATE TABLE IF NOT EXISTS reels (
    shortcode TEXT PRIMARY KEY,
    creador TEXT, url TEXT, video_url TEXT, caption TEXT,
    vistas INTEGER, likes INTEGER, comentarios INTEGER,
    duracion REAL, publicado_en TEXT, visto_en TEXT,
    ratio REAL, viral INTEGER DEFAULT 0, usado INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS desmontes (
    shortcode TEXT PRIMARY KEY,
    transcripcion TEXT, planos TEXT, analisis TEXT, creado_en TEXT
);
CREATE TABLE IF NOT EXISTS piezas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shortcode_ref TEXT, creado_en TEXT,
    guion TEXT, rondas TEXT, nota REAL,
    video TEXT, estado TEXT, publicar_en TEXT,
    ig_media_id TEXT, error TEXT
);
CREATE TABLE IF NOT EXISTS noches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    empezo TEXT, termino TEXT, resumen TEXT
);
"""


def ahora() -> str:
    return datetime.now().isoformat(timespec="seconds")


def conectar() -> sqlite3.Connection:
    DATOS.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DATOS / "maquina.db")
    con.row_factory = sqlite3.Row
    con.executescript(ESQUEMA)
    return con


def dumps(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


def loads(texto):
    return json.loads(texto) if texto else None
