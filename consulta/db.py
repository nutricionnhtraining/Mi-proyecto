"""Base de datos de la consulta: clientes, lo que se hizo con cada uno, en qué quedó, pagos y carrera.

Todo vive en datos/consulta.db (fuera de git: son datos de salud y dinero de personas reales).
"""
import sqlite3
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / "datos"
SALIDA = RAIZ / "salida"

# Estados de un cliente. "perdido" = se le perdió la pista sin cerrar el proceso.
ESTADOS = ("activo", "pausa", "exito", "parcial", "fracaso", "perdido", "sin_revisar")
VALORACIONES = ("exito", "parcial", "fracaso", "desconocido", "en_curso")

ESQUEMA = """
CREATE TABLE IF NOT EXISTS clientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    codigo TEXT UNIQUE,              -- iniciales con las que nombras sus documentos (AAB, MML, LDS...)
    nombre TEXT,
    pais TEXT, ciudad TEXT,
    canal TEXT,                      -- por dónde llegó o con quién: NH Training, WE Interclinic, HCF, Carga Fuerte, Instagram...
    modalidad TEXT,                  -- presencial / online
    deporte TEXT, nivel TEXT,
    objetivo TEXT,
    contacto TEXT,                   -- teléfono / email / @
    estado TEXT DEFAULT 'sin_revisar',
    primera_fecha TEXT, ultima_fecha TEXT,
    resultado TEXT,                  -- en qué quedó, en una o dos frases
    aprendizaje TEXT,                -- qué te llevas de este caso
    notas TEXT,
    creado_en TEXT, actualizado_en TEXT
);

-- Cada bloque de trabajo con un cliente: una planificación nutricional, un plan de fuerza, una temporada...
CREATE TABLE IF NOT EXISTS procesos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    tipo TEXT,                       -- nutricion / fuerza / entrenamiento / sc / revision / otro
    titulo TEXT,
    inicio TEXT, fin TEXT,
    planteamiento TEXT,              -- qué se hizo: kcal, reparto, estructura, suplementación...
    resultado TEXT,                  -- qué pasó
    valoracion TEXT DEFAULT 'desconocido',
    creado_en TEXT
);

CREATE TABLE IF NOT EXISTS mediciones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    fecha TEXT,
    peso REAL, grasa_pct REAL, masa_muscular REAL, perimetro_cintura REAL,
    otros TEXT,                      -- JSON con lo que no encaje arriba (pliegues, RM, saltos...)
    fuente TEXT
);

CREATE TABLE IF NOT EXISTS pagos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    fecha TEXT,
    importe REAL, moneda TEXT DEFAULT 'EUR',
    concepto TEXT,
    via TEXT,                        -- Carga Fuerte, Bizum, transferencia, efectivo, Stripe...
    estado TEXT DEFAULT 'cobrado',   -- cobrado / pendiente / devuelto
    origen TEXT,                     -- de qué archivo/importación sale
    nombre_original TEXT             -- cómo venía escrito el cliente en el origen (para cuadrar luego)
);

-- Dónde está cada cosa: documentos de Drive, PDFs, chats exportados, perfiles en la plataforma...
CREATE TABLE IF NOT EXISTS documentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    fuente TEXT,                     -- drive / whatsapp / claude / chatgpt / plataforma / otro
    tipo TEXT,
    titulo TEXT, url TEXT,
    externo_id TEXT UNIQUE,          -- id de Drive u otro identificador para no duplicar
    fecha TEXT
);

-- Mensajes importados de chats (WhatsApp / WhatsApp Business exportados en .txt)
CREATE TABLE IF NOT EXISTS mensajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    canal TEXT, fecha TEXT, autor TEXT, texto TEXT,
    archivo TEXT,
    UNIQUE (archivo, fecha, autor, texto)
);

CREATE TABLE IF NOT EXISTS pendientes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER REFERENCES clientes(id),
    fecha TEXT, texto TEXT, hecho INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS gastos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT, importe REAL, moneda TEXT DEFAULT 'EUR',
    descripcion TEXT, categoria TEXT,
    negocio TEXT,                    -- Carga Fuerte, consulta, marca personal...
    pagado_por TEXT,                 -- quién lo adelantó (Óscar, Garik...)
    origen TEXT
);

-- Tu historial profesional
CREATE TABLE IF NOT EXISTS carrera (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inicio TEXT, fin TEXT,
    tipo TEXT,                       -- formacion / empleo / colaboracion / proyecto / hito
    entidad TEXT, rol TEXT,
    descripcion TEXT, logros TEXT
);
"""


def ahora() -> str:
    return datetime.now().isoformat(timespec="seconds")


def conectar(ruta: Path | None = None) -> sqlite3.Connection:
    DATOS.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(ruta or DATOS / "consulta.db")
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    con.executescript(ESQUEMA)
    _migrar(con)
    return con


# Columnas añadidas después de crear la base: se añaden solas a bases ya existentes
_COLUMNAS_NUEVAS = {
    "clientes": {"profesional": "TEXT"},   # quién lo lleva (Óscar, Garik, otro profesional de la clínica)
    "pagos": {"cobrado_por": "TEXT"},
}


def _migrar(con):
    for tabla, cols in _COLUMNAS_NUEVAS.items():
        existentes = {r["name"] for r in con.execute(f"PRAGMA table_info({tabla})")}
        for col, tipo in cols.items():
            if col not in existentes:
                con.execute(f"ALTER TABLE {tabla} ADD COLUMN {col} {tipo}")
    con.commit()


def cliente_por_codigo(con, codigo: str, crear: bool = True, **campos) -> int | None:
    codigo = codigo.strip().upper()
    fila = con.execute("SELECT id FROM clientes WHERE codigo=?", (codigo,)).fetchone()
    if fila:
        return fila["id"]
    if not crear:
        return None
    cols = ["codigo", "creado_en", "actualizado_en", *campos]
    vals = [codigo, ahora(), ahora(), *campos.values()]
    cur = con.execute(f"INSERT INTO clientes ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", vals)
    return cur.lastrowid


def buscar_cliente(con, texto: str):
    """Por código exacto, id o trozo del nombre."""
    texto = texto.strip()
    if texto.isdigit():
        return con.execute("SELECT * FROM clientes WHERE id=?", (int(texto),)).fetchone()
    fila = con.execute("SELECT * FROM clientes WHERE codigo=?", (texto.upper(),)).fetchone()
    if fila:
        return fila
    filas = con.execute("SELECT * FROM clientes WHERE nombre LIKE ?", (f"%{texto}%",)).fetchall()
    return filas[0] if len(filas) == 1 else None


def recalcular_fechas(con):
    """Primera y última fecha de cada cliente, a partir de todo lo que tiene (documentos, procesos, pagos, mensajes)."""
    fechas = """SELECT substr(f,1,10) FROM (
        SELECT fecha f FROM documentos WHERE cliente_id=clientes.id UNION ALL
        SELECT inicio FROM procesos WHERE cliente_id=clientes.id UNION ALL
        SELECT fin FROM procesos WHERE cliente_id=clientes.id UNION ALL
        SELECT fecha FROM pagos WHERE cliente_id=clientes.id UNION ALL
        SELECT fecha FROM mediciones WHERE cliente_id=clientes.id UNION ALL
        SELECT fecha FROM mensajes WHERE cliente_id=clientes.id) WHERE f IS NOT NULL AND f != ''"""
    con.execute(f"UPDATE clientes SET primera_fecha=(SELECT min(x) FROM ({fechas.replace('SELECT substr(f,1,10)', 'SELECT substr(f,1,10) x')})),"
                f" ultima_fecha=(SELECT max(x) FROM ({fechas.replace('SELECT substr(f,1,10)', 'SELECT substr(f,1,10) x')}))")
    con.commit()
