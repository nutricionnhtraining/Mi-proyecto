"""Cargar en la base lo que ya existe: planificaciones de Drive, chats de WhatsApp, pagos de Carga Fuerte."""
import csv
import json
import re
import unicodedata
from datetime import datetime
from pathlib import Path

from .db import ahora, cliente_por_codigo


def _sin_tildes(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


# ---------------------------------------------------------------- Drive

_CODIGO = re.compile(r"^(?:Pauta de\s+)?([A-ZÁÉÍÓÚÑ]{2,5})(?=[\s\-_·]|$)")
_NOMBRE_NUTRI = re.compile(r"Nutricional\s*[·|]?\s*(.+?)\s*[·|]?\s*HCF", re.I)


def leer_titulo(titulo: str) -> dict:
    """De 'YCP - Planificacion Nutricional Yago Cantero HCF_26-27' saca código, nombre, tipo y canal."""
    t = re.sub(r"\.(pdf|md|docx?)$", "", titulo, flags=re.I)
    t = re.sub(r"_+", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    llano = _sin_tildes(t).lower()

    info = {"codigo": None, "nombre": None, "tipo": "nutricion", "canal": None}
    m = _CODIGO.match(t)
    if m and _sin_tildes(m.group(1)) not in ("PLANIFICACION",):
        info["codigo"] = _sin_tildes(m.group(1))
    m = _NOMBRE_NUTRI.search(t)
    if m:
        info["nombre"] = m.group(1).strip(" ·-")
    elif "·" in t:
        ultimo = t.split("·")[-1].strip()
        if ultimo and "planific" not in _sin_tildes(ultimo).lower() and not re.search(r"\d", ultimo):
            info["nombre"] = ultimo.title()

    if "fuerza" in llano:
        info["tipo"] = "fuerza"
    elif re.search(r"\bsc\b", llano):
        info["tipo"] = "sc"
    elif "entrenamiento" in llano:
        info["tipo"] = "entrenamiento"
    if "hcf" in llano:
        info["canal"] = "HCF"
    elif "intercity" in llano:
        info["canal"] = "Intercity"
    if "eeuu" in llano:
        info["pais"] = "EEUU"
    return info


def importar_drive(con, archivo: Path) -> dict:
    """Lee un listado de Drive (JSON con una lista 'files', como lo devuelve la búsqueda de Drive)."""
    datos = json.loads(Path(archivo).read_text())
    ficheros = datos["files"] if isinstance(datos, dict) else datos
    cuenta = {"documentos": 0, "clientes_nuevos": 0, "sin_codigo": 0, "procesos": 0}
    for f in ficheros:
        if f.get("mimeType", "").endswith(".folder"):
            continue
        info = leer_titulo(f["title"])
        fecha = (f.get("createdTime") or f.get("modifiedTime") or "")[:10]
        cid = None
        if info["codigo"]:
            existia = con.execute("SELECT id FROM clientes WHERE codigo=?", (info["codigo"],)).fetchone()
            cid = cliente_por_codigo(con, info["codigo"])
            if not existia:
                cuenta["clientes_nuevos"] += 1
            actual = con.execute("SELECT nombre FROM clientes WHERE id=?", (cid,)).fetchone()["nombre"]
            if info.get("nombre") and actual and _sin_tildes(info["nombre"]).lower() != _sin_tildes(actual).lower():
                print(f"  ¡Ojo! {info['codigo']} ya es «{actual}» y «{f['title']}» habla de «{info['nombre']}»: "
                      "si son personas distintas, cámbiale el código a una con `editar`/`unir`.")
            for campo in ("nombre", "canal", "pais"):
                if info.get(campo):
                    con.execute(f"UPDATE clientes SET {campo}=? WHERE id=? AND ({campo} IS NULL OR {campo}='')",
                                (info[campo], cid))
            con.execute("""UPDATE clientes SET
                             primera_fecha = CASE WHEN primera_fecha IS NULL OR primera_fecha > ? THEN ? ELSE primera_fecha END,
                             ultima_fecha  = CASE WHEN ultima_fecha  IS NULL OR ultima_fecha  < ? THEN ? ELSE ultima_fecha END
                           WHERE id=?""", (fecha, fecha, fecha, fecha, cid))
            # Un proceso por cliente, tipo y mes (las planificaciones en 5 PDFs cuentan como una)
            mes = fecha[:7]
            existe = con.execute("SELECT id FROM procesos WHERE cliente_id=? AND tipo=? AND substr(inicio,1,7)=?",
                                 (cid, info["tipo"], mes)).fetchone()
            if not existe:
                con.execute("INSERT INTO procesos (cliente_id, tipo, titulo, inicio, valoracion, creado_en) "
                            "VALUES (?,?,?,?, 'desconocido', ?)",
                            (cid, info["tipo"], f"Planificación {info['tipo']} {mes}", fecha, ahora()))
                cuenta["procesos"] += 1
        else:
            cuenta["sin_codigo"] += 1
        cur = con.execute("INSERT OR IGNORE INTO documentos (cliente_id, fuente, tipo, titulo, url, externo_id, fecha) "
                          "VALUES (?, 'drive', ?, ?, ?, ?, ?)",
                          (cid, f.get("mimeType", "").split(".")[-1].split("/")[-1], f["title"],
                           f.get("viewUrl"), f.get("id"), fecha))
        cuenta["documentos"] += cur.rowcount
    con.commit()
    return cuenta


# ---------------------------------------------------------------- WhatsApp

# iPhone: [17/12/26, 10:03:45] Nombre: texto     Android: 17/12/26, 10:03 - Nombre: texto
_WA = re.compile(r"^\u200e?\[?(\d{1,2}/\d{1,2}/\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?)\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:-\s*)?([^:]+?):\s(.*)$",
                 re.I)


def _fecha_wa(d: str, h: str) -> str:
    dia, mes, anio = d.split("/")
    anio = int(anio) + (2000 if len(anio) == 2 else 0)
    return f"{anio:04d}-{int(mes):02d}-{int(dia):02d}T{h if h.count(':') == 2 else h + ':00'}"


def leer_whatsapp(archivo: Path) -> list[dict]:
    mensajes = []
    for linea in Path(archivo).read_text(encoding="utf-8", errors="replace").splitlines():
        m = _WA.match(linea)
        if m:
            mensajes.append({"fecha": _fecha_wa(m.group(1), m.group(2)), "autor": m.group(3).strip(),
                             "texto": m.group(4).strip()})
        elif mensajes and linea.strip():  # mensaje de varias líneas
            mensajes[-1]["texto"] += "\n" + linea.strip()
    return mensajes


def importar_whatsapp(con, archivo: Path, cliente_id: int, canal: str = "whatsapp") -> int:
    mensajes = leer_whatsapp(archivo)
    n = 0
    for m in mensajes:
        cur = con.execute("INSERT OR IGNORE INTO mensajes (cliente_id, canal, fecha, autor, texto, archivo) "
                          "VALUES (?,?,?,?,?,?)", (cliente_id, canal, m["fecha"], m["autor"], m["texto"], Path(archivo).name))
        n += cur.rowcount
    if mensajes:
        primera, ultima = mensajes[0]["fecha"][:10], mensajes[-1]["fecha"][:10]
        con.execute("""UPDATE clientes SET
                         primera_fecha = CASE WHEN primera_fecha IS NULL OR primera_fecha > ? THEN ? ELSE primera_fecha END,
                         ultima_fecha  = CASE WHEN ultima_fecha  IS NULL OR ultima_fecha  < ? THEN ? ELSE ultima_fecha END
                       WHERE id=?""", (primera, primera, ultima, ultima, cliente_id))
        con.execute("INSERT OR IGNORE INTO documentos (cliente_id, fuente, tipo, titulo, externo_id, fecha) "
                    "VALUES (?,?, 'chat', ?, ?, ?)", (cliente_id, canal, Path(archivo).name, f"{canal}:{Path(archivo).name}", ultima))
    con.commit()
    return n


# ---------------------------------------------------------------- Pagos (Carga Fuerte u otra hoja)

_CABECERAS = {
    "fecha": ("fecha", "date", "dia", "día", "f. pago", "fecha pago", "fecha de pago"),
    "importe": ("importe", "total", "cantidad", "precio", "amount", "€", "pagado", "cuota"),
    "cliente": ("cliente", "nombre", "socio", "alumno", "name", "atleta", "nombre y apellidos"),
    "concepto": ("concepto", "servicio", "producto", "descripcion", "descripción", "tarifa", "plan"),
    "via": ("metodo", "método", "forma de pago", "via", "vía", "pago"),
}


def _filas(archivo: Path, hoja: str | None):
    if archivo.suffix.lower() in (".xlsx", ".xlsm"):
        import openpyxl
        libro = openpyxl.load_workbook(archivo, data_only=True, read_only=True)
        ws = libro[hoja] if hoja else libro.worksheets[0]
        return [list(f) for f in ws.iter_rows(values_only=True)]
    with open(archivo, newline="", encoding="utf-8-sig") as fh:
        muestra = fh.read(4096)
        fh.seek(0)
        return list(csv.reader(fh, delimiter=";" if muestra.count(";") > muestra.count(",") else ","))


def _num(v):
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v)
    s = re.sub(r"[^\d,.\-]", "", str(v))
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    else:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def _fecha(v):
    if isinstance(v, datetime):
        return v.date().isoformat()
    if v is None:
        return None
    s = str(v).strip()
    for fmt in ("%d/%m/%Y", "%d/%m/%y", "%Y-%m-%d", "%d-%m-%Y", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(s[:19], fmt).date().isoformat()
        except ValueError:
            pass
    return s


def importar_pagos(con, archivo: Path, via: str, hoja: str | None = None, columnas: dict | None = None) -> dict:
    filas = [f for f in _filas(Path(archivo), hoja) if any(c not in (None, "") for c in f)]
    # La cabecera es la primera fila donde reconocemos importe y cliente
    idx, mapa = None, {}
    for i, fila in enumerate(filas[:15]):
        nombres = [_sin_tildes(str(c or "")).strip().lower() for c in fila]
        posible = {}
        for campo, claves in _CABECERAS.items():
            for j, n in enumerate(nombres):
                if n and any(_sin_tildes(k) == n or _sin_tildes(k) in n for k in claves) and j not in posible.values():
                    posible[campo] = j
                    break
        if "importe" in posible and "cliente" in posible:
            idx, mapa = i, posible
            break
    if columnas:
        mapa.update(columnas)
    if idx is None and not columnas:
        cabeceras = filas[0] if filas else []
        raise SystemExit(f"No reconozco las columnas de {archivo}. Cabeceras vistas: {cabeceras}\n"
                         "Indica cuáles son con --col-cliente, --col-importe y --col-fecha (número de columna, desde 0).")
    cuenta = {"pagos": 0, "asignados": 0, "sin_asignar": 0, "total": 0.0}
    for fila in filas[(idx or 0) + 1:]:
        get = lambda campo: fila[mapa[campo]] if campo in mapa and mapa[campo] < len(fila) else None  # noqa: E731
        importe = _num(get("importe"))
        if importe is None:
            continue
        nombre = str(get("cliente") or "").strip()
        cid = None
        if nombre:
            candidatos = con.execute("SELECT id FROM clientes WHERE lower(nombre)=lower(?) OR codigo=upper(?)",
                                     (nombre, nombre)).fetchall()
            if len(candidatos) == 1:
                cid = candidatos[0]["id"]
        con.execute("INSERT INTO pagos (cliente_id, fecha, importe, concepto, via, origen, nombre_original) "
                    "VALUES (?,?,?,?,?,?,?)",
                    (cid, _fecha(get("fecha")), importe, get("concepto"), get("via") or via, Path(archivo).name, nombre))
        cuenta["pagos"] += 1
        cuenta["total"] += importe
        cuenta["asignados" if cid else "sin_asignar"] += 1
    con.commit()
    return cuenta


def asignar_pagos(con) -> int:
    """Vuelve a intentar casar pagos sin cliente por el nombre con que venían escritos."""
    n = 0
    for p in con.execute("SELECT id, nombre_original FROM pagos WHERE cliente_id IS NULL AND nombre_original != ''").fetchall():
        c = con.execute("SELECT id FROM clientes WHERE lower(nombre)=lower(?)", (p["nombre_original"],)).fetchall()
        if len(c) == 1:
            con.execute("UPDATE pagos SET cliente_id=? WHERE id=?", (c[0]["id"], p["id"]))
            n += 1
    con.commit()
    return n
