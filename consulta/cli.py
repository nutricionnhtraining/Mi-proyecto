"""Órdenes de la consulta. Uso: python -m consulta <orden> (añade -h para ver opciones)."""
import argparse
import csv
import json
from pathlib import Path

from . import importar, paquete, panel
from .db import (DATOS, recalcular_fechas, ESTADOS, SALIDA, VALORACIONES, ahora, buscar_cliente, cliente_por_codigo, conectar)

CAMPOS_CLIENTE = ("nombre", "pais", "ciudad", "canal", "profesional", "modalidad", "deporte", "nivel", "objetivo", "contacto",
                  "estado", "primera_fecha", "ultima_fecha", "resultado", "aprendizaje", "notas")


def _cliente(con, texto):
    c = buscar_cliente(con, texto)
    if not c:
        raise SystemExit(f"No encuentro un único cliente para «{texto}». Prueba con su código o su id (python -m consulta clientes).")
    return c


def _pares(lista):
    out = {}
    for par in lista or []:
        if "=" not in par:
            raise SystemExit(f"«{par}» no es campo=valor")
        k, v = par.split("=", 1)
        out[k.strip()] = v.strip()
    return out


def o_alta(args):
    con = conectar()
    campos = _pares(args.campos)
    malos = set(campos) - set(CAMPOS_CLIENTE)
    if malos:
        raise SystemExit(f"Campos desconocidos: {', '.join(malos)}. Válidos: {', '.join(CAMPOS_CLIENTE)}")
    cid = cliente_por_codigo(con, args.codigo, **campos)
    con.commit()
    print(f"Cliente {args.codigo.upper()} (id {cid})")


def o_editar(args):
    con = conectar()
    c = _cliente(con, args.cliente)
    campos = _pares(args.campos)
    if "codigo" in campos:
        CAMPOS = CAMPOS_CLIENTE + ("codigo",)
    else:
        CAMPOS = CAMPOS_CLIENTE
    for k, v in campos.items():
        if k not in CAMPOS:
            raise SystemExit(f"Campo desconocido: {k}. Válidos: {', '.join(CAMPOS)}")
        if k == "estado" and v not in ESTADOS:
            raise SystemExit(f"Estado no válido. Usa uno de: {', '.join(ESTADOS)}")
        con.execute(f"UPDATE clientes SET {k}=?, actualizado_en=? WHERE id=?", (v, ahora(), c["id"]))
    con.commit()
    print(f"{c['codigo']} actualizado: {', '.join(campos)}")


def o_unir(args):
    """Junta dos fichas que son la misma persona (p. ej. un documento sin iniciales y su código)."""
    con = conectar()
    queda, sobra = _cliente(con, args.queda), _cliente(con, args.sobra)
    for tabla in ("procesos", "mediciones", "pagos", "documentos", "mensajes", "pendientes"):
        con.execute(f"UPDATE {tabla} SET cliente_id=? WHERE cliente_id=?", (queda["id"], sobra["id"]))
    for k in CAMPOS_CLIENTE:
        if not queda[k] and sobra[k]:
            con.execute(f"UPDATE clientes SET {k}=? WHERE id=?", (sobra[k], queda["id"]))
    con.execute("DELETE FROM clientes WHERE id=?", (sobra["id"],))
    con.commit()
    print(f"{sobra['codigo']} unido a {queda['codigo']}")


def o_clientes(args):
    con = conectar()
    q = "SELECT c.*, (SELECT COALESCE(SUM(importe),0) FROM pagos p WHERE p.cliente_id=c.id) AS cobrado, " \
        "(SELECT COUNT(*) FROM procesos p WHERE p.cliente_id=c.id) AS nproc FROM clientes c"
    where, params = [], []
    if args.estado:
        where.append("estado=?"), params.append(args.estado)
    if args.canal:
        where.append("canal LIKE ?"), params.append(f"%{args.canal}%")
    if where:
        q += " WHERE " + " AND ".join(where)
    q += " ORDER BY ultima_fecha DESC"
    filas = con.execute(q, params).fetchall()
    for c in filas:
        print(f"{c['id']:>4}  {c['codigo'] or '-':<6} {(c['nombre'] or '¿?')[:26]:<26} {(c['canal'] or ''):<10} "
              f"{c['estado']:<11} {c['ultima_fecha'] or '':<10} {c['nproc']:>2} proc  {c['cobrado']:>8.2f} €")
    print(f"\n{len(filas)} clientes")


def o_ficha(args):
    con = conectar()
    print(contexto(con, _cliente(con, args.cliente)))


def contexto(con, c, mensajes: int = 40) -> str:
    """Ficha en texto, lista para pegar en Claude o ChatGPT y que completen lo que falta."""
    cid = c["id"]
    l = [f"# {c['codigo']} · {c['nombre'] or '(sin nombre)'}", ""]
    for k in CAMPOS_CLIENTE[1:]:
        l.append(f"- {k}: {c[k] or ''}")
    l += ["", "## Procesos"]
    for p in con.execute("SELECT * FROM procesos WHERE cliente_id=? ORDER BY inicio", (cid,)):
        l.append(f"- [{p['id']}] {p['inicio'] or ''}→{p['fin'] or ''} {p['tipo']} · {p['titulo']} · valoración: {p['valoracion']}")
        if p["planteamiento"]:
            l.append(f"  - planteamiento: {p['planteamiento']}")
        if p["resultado"]:
            l.append(f"  - resultado: {p['resultado']}")
    l += ["", "## Mediciones"]
    for m in con.execute("SELECT * FROM mediciones WHERE cliente_id=? ORDER BY fecha", (cid,)):
        l.append(f"- {m['fecha']}: peso {m['peso']} · grasa {m['grasa_pct']}% · músculo {m['masa_muscular']} · {m['otros'] or ''}")
    l += ["", "## Pagos"]
    for p in con.execute("SELECT * FROM pagos WHERE cliente_id=? ORDER BY fecha", (cid,)):
        l.append(f"- {p['fecha']}: {p['importe']} {p['moneda']} · {p['concepto'] or ''} · {p['via'] or ''} · {p['estado']}"
                 + (f" · cobró {p['cobrado_por']}" if p['cobrado_por'] else ""))
    l += ["", "## Documentos"]
    for d in con.execute("SELECT * FROM documentos WHERE cliente_id=? ORDER BY fecha", (cid,)):
        l.append(f"- {d['fecha']} [{d['fuente']}] {d['titulo']} {d['url'] or ''}")
    ms = con.execute("SELECT * FROM mensajes WHERE cliente_id=? ORDER BY fecha DESC LIMIT ?", (cid, mensajes)).fetchall()
    if ms:
        l += ["", f"## Últimos {len(ms)} mensajes"]
        for m in reversed(ms):
            l.append(f"- {m['fecha'][:16]} {m['autor']}: {m['texto'][:300]}")
    return "\n".join(l)


def o_proceso(args):
    con = conectar()
    c = _cliente(con, args.cliente)
    if args.valoracion and args.valoracion not in VALORACIONES:
        raise SystemExit(f"Valoración no válida: {', '.join(VALORACIONES)}")
    if args.id:
        sets = {k: v for k, v in dict(tipo=args.tipo, titulo=args.titulo, inicio=args.inicio, fin=args.fin,
                                         planteamiento=args.planteamiento, resultado=args.resultado,
                                         valoracion=args.valoracion).items() if v}
        for k, v in sets.items():
            con.execute(f"UPDATE procesos SET {k}=? WHERE id=? AND cliente_id=?", (v, args.id, c["id"]))
        print(f"Proceso {args.id} actualizado")
    else:
        cur = con.execute("INSERT INTO procesos (cliente_id, tipo, titulo, inicio, fin, planteamiento, resultado, valoracion, creado_en) "
                          "VALUES (?,?,?,?,?,?,?,?,?)",
                          (c["id"], args.tipo or "nutricion", args.titulo, args.inicio, args.fin, args.planteamiento,
                           args.resultado, args.valoracion or "desconocido", ahora()))
        print(f"Proceso {cur.lastrowid} creado para {c['codigo']}")
    con.commit()


def o_pago(args):
    con = conectar()
    c = _cliente(con, args.cliente)
    con.execute("INSERT INTO pagos (cliente_id, fecha, importe, moneda, concepto, via, estado, origen) VALUES (?,?,?,?,?,?,?, 'manual')",
                (c["id"], args.fecha, args.importe, args.moneda, args.concepto, args.via, args.estado))
    con.commit()
    print(f"Pago de {args.importe} {args.moneda} anotado a {c['codigo']}")


def o_medicion(args):
    con = conectar()
    c = _cliente(con, args.cliente)
    con.execute("INSERT INTO mediciones (cliente_id, fecha, peso, grasa_pct, masa_muscular, perimetro_cintura, otros, fuente) "
                "VALUES (?,?,?,?,?,?,?, 'manual')",
                (c["id"], args.fecha, args.peso, args.grasa, args.musculo, args.cintura,
                 json.dumps(_pares(args.otros), ensure_ascii=False) if args.otros else None))
    con.commit()
    print(f"Medición anotada a {c['codigo']}")


def o_carrera(args):
    con = conectar()
    if args.entidad:
        con.execute("INSERT INTO carrera (inicio, fin, tipo, entidad, rol, descripcion, logros) VALUES (?,?,?,?,?,?,?)",
                    (args.inicio, args.fin, args.tipo, args.entidad, args.rol, args.descripcion, args.logros))
        con.commit()
    for r in con.execute("SELECT * FROM carrera ORDER BY inicio"):
        print(f"{r['inicio'] or '?':<8}→{r['fin'] or 'hoy':<8} {r['tipo'] or '':<13} {r['entidad']} · {r['rol'] or ''}")


def o_importar_drive(args):
    con = conectar()
    for a in args.archivos:
        print(a, importar.importar_drive(con, Path(a)))


def o_importar_whatsapp(args):
    con = conectar()
    c = buscar_cliente(con, args.cliente)
    cid = c["id"] if c else cliente_por_codigo(con, args.cliente)
    n = importar.importar_whatsapp(con, Path(args.archivo), cid, args.canal)
    print(f"{n} mensajes nuevos para {args.cliente.upper()}")


def o_importar_pagos(args):
    con = conectar()
    cols = {k: v for k, v in dict(cliente=args.col_cliente, importe=args.col_importe, fecha=args.col_fecha,
                                  concepto=args.col_concepto).items() if v is not None}
    print(importar.importar_pagos(con, Path(args.archivo), args.via, args.hoja, cols))


def o_asignar_pagos(args):
    con = conectar()
    print(f"{importar.asignar_pagos(con)} pagos asignados")
    for p in con.execute("SELECT nombre_original, COUNT(*) n, SUM(importe) t FROM pagos WHERE cliente_id IS NULL "
                         "GROUP BY nombre_original ORDER BY t DESC"):
        print(f"  sin casar: {p['nombre_original'] or '(vacío)'} · {p['n']} pagos · {p['t']:.2f} €")


def o_completar(args):
    """Carga un JSON con cambios (el que te devuelvan Claude o ChatGPT a partir de una ficha)."""
    con = conectar()
    datos = json.loads(Path(args.archivo).read_text())
    for item in datos if isinstance(datos, list) else [datos]:
        if "codigo" not in item:  # gastos del negocio, sin cliente
            for g in item.get("gastos") or []:
                con.execute("INSERT INTO gastos (fecha, importe, descripcion, categoria, negocio, pagado_por, origen) "
                            "VALUES (?,?,?,?,?,?,?)", (g.get("fecha"), g.get("importe"), g.get("descripcion"),
                                                     g.get("categoria"), g.get("negocio"), g.get("pagado_por"),
                                                     g.get("origen", "ia")))
            print(f"{len(item.get('gastos') or [])} gastos cargados")
            continue
        cid = cliente_por_codigo(con, item["codigo"])
        for k, v in (item.get("cliente") or {}).items():
            if k in CAMPOS_CLIENTE and v not in (None, ""):
                con.execute(f"UPDATE clientes SET {k}=?, actualizado_en=? WHERE id=?", (v, ahora(), cid))
        for p in item.get("procesos") or []:
            if p.get("id"):
                for k in ("tipo", "titulo", "inicio", "fin", "planteamiento", "resultado", "valoracion"):
                    if p.get(k):
                        con.execute(f"UPDATE procesos SET {k}=? WHERE id=? AND cliente_id=?", (p[k], p["id"], cid))
            else:
                con.execute("INSERT INTO procesos (cliente_id, tipo, titulo, inicio, fin, planteamiento, resultado, valoracion, creado_en) "
                            "VALUES (?,?,?,?,?,?,?,?,?)", (cid, p.get("tipo"), p.get("titulo"), p.get("inicio"), p.get("fin"),
                                                         p.get("planteamiento"), p.get("resultado"),
                                                         p.get("valoracion", "desconocido"), ahora()))
        for m in item.get("mediciones") or []:
            con.execute("INSERT INTO mediciones (cliente_id, fecha, peso, grasa_pct, masa_muscular, perimetro_cintura, otros, fuente) "
                        "VALUES (?,?,?,?,?,?,?,?)", (cid, m.get("fecha"), m.get("peso"), m.get("grasa_pct"),
                                                     m.get("masa_muscular"), m.get("perimetro_cintura"),
                                                     json.dumps(m.get("otros"), ensure_ascii=False) if m.get("otros") else None,
                                                     m.get("fuente", "ia")))
        for p in item.get("pagos") or []:
            con.execute("INSERT INTO pagos (cliente_id, fecha, importe, moneda, concepto, via, estado, origen, nombre_original, cobrado_por) "
                        "VALUES (?,?,?,?,?,?,?,?,?,?)",
                        (cid, p.get("fecha"), p.get("importe"), p.get("moneda", "EUR"), p.get("concepto"),
                         p.get("via"), p.get("estado", "cobrado"), p.get("origen", "ia"), p.get("nombre_original"),
                         p.get("cobrado_por")))
        print(f"{item['codigo']} completado")
    con.commit()
    recalcular_fechas(con)


def o_revisar(args):
    """Lo que falta por completar, cliente a cliente."""
    con = conectar()
    for c in con.execute("SELECT * FROM clientes ORDER BY ultima_fecha DESC"):
        falta = [k for k in ("nombre", "canal", "objetivo", "resultado") if not c[k]]
        if c["estado"] == "sin_revisar":
            falta.append("estado")
        sin_val = con.execute("SELECT COUNT(*) FROM procesos WHERE cliente_id=? AND valoracion='desconocido'", (c["id"],)).fetchone()[0]
        if sin_val:
            falta.append(f"{sin_val} proceso(s) sin valorar")
        if not con.execute("SELECT 1 FROM pagos WHERE cliente_id=?", (c["id"],)).fetchone():
            falta.append("pagos")
        if falta:
            print(f"{c['codigo']:<6} {(c['nombre'] or '')[:24]:<24} falta: {', '.join(falta)}")


def o_exportar(args):
    con = conectar()
    destino = Path(args.carpeta or DATOS / "exportado")
    destino.mkdir(parents=True, exist_ok=True)
    for tabla in ("clientes", "procesos", "mediciones", "pagos", "documentos", "pendientes", "carrera", "gastos"):
        filas = con.execute(f"SELECT * FROM {tabla}").fetchall()
        with open(destino / f"{tabla}.csv", "w", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            w.writerow(filas[0].keys() if filas else [d[0] for d in con.execute(f"SELECT * FROM {tabla} LIMIT 0").description])
            w.writerows([tuple(f) for f in filas])
    with open(destino / "fichas.md", "w", encoding="utf-8") as fh:
        for c in con.execute("SELECT * FROM clientes ORDER BY codigo"):
            fh.write(contexto(con, c, mensajes=0) + "\n\n---\n\n")
    print(f"Exportado a {destino}")


def o_paquete(args):
    print(f"Listo para pegar en ChatGPT: {paquete.escribir(conectar())}")


def o_panel(args):
    con = conectar()
    recalcular_fechas(con)
    ruta = panel.escribir(con)
    print(f"Panel en {ruta}")


def main():
    ap = argparse.ArgumentParser(prog="python -m consulta", description=__doc__)
    sub = ap.add_subparsers(dest="orden", required=True)

    p = sub.add_parser("alta", help="dar de alta un cliente: alta LDS nombre='Laura D.' canal=Instagram")
    p.add_argument("codigo"), p.add_argument("campos", nargs="*"), p.set_defaults(f=o_alta)
    p = sub.add_parser("editar", help="cambiar campos: editar LDS estado=exito resultado='...'")
    p.add_argument("cliente"), p.add_argument("campos", nargs="+"), p.set_defaults(f=o_editar)
    p = sub.add_parser("unir", help="juntar dos fichas que son la misma persona")
    p.add_argument("queda"), p.add_argument("sobra"), p.set_defaults(f=o_unir)
    p = sub.add_parser("clientes", help="listado")
    p.add_argument("--estado", choices=ESTADOS), p.add_argument("--canal"), p.set_defaults(f=o_clientes)
    p = sub.add_parser("ficha", help="todo lo de un cliente (para leer o pegar en una IA)")
    p.add_argument("cliente"), p.set_defaults(f=o_ficha)
    p = sub.add_parser("revisar", help="qué falta por completar"); p.set_defaults(f=o_revisar)

    p = sub.add_parser("proceso", help="añadir o editar (--id) un proceso de un cliente")
    p.add_argument("cliente"); p.add_argument("--id", type=int)
    for a in ("tipo", "titulo", "inicio", "fin", "planteamiento", "resultado", "valoracion"):
        p.add_argument(f"--{a}")
    p.set_defaults(f=o_proceso)

    p = sub.add_parser("pago", help="anotar un pago")
    p.add_argument("cliente"), p.add_argument("importe", type=float)
    p.add_argument("--fecha", default=ahora()[:10]), p.add_argument("--moneda", default="EUR")
    p.add_argument("--concepto"), p.add_argument("--via"), p.add_argument("--estado", default="cobrado")
    p.set_defaults(f=o_pago)

    p = sub.add_parser("medicion", help="anotar una medición")
    p.add_argument("cliente"), p.add_argument("--fecha", default=ahora()[:10])
    p.add_argument("--peso", type=float), p.add_argument("--grasa", type=float)
    p.add_argument("--musculo", type=float), p.add_argument("--cintura", type=float)
    p.add_argument("otros", nargs="*", help="más datos como clave=valor (sentadilla_rm=120)")
    p.set_defaults(f=o_medicion)

    p = sub.add_parser("carrera", help="ver o añadir tu historial profesional")
    for a in ("inicio", "fin", "tipo", "entidad", "rol", "descripcion", "logros"):
        p.add_argument(f"--{a}")
    p.set_defaults(f=o_carrera)

    p = sub.add_parser("importar-drive", help="cargar un listado JSON de Drive")
    p.add_argument("archivos", nargs="+"), p.set_defaults(f=o_importar_drive)
    p = sub.add_parser("importar-whatsapp", help="cargar un chat exportado (.txt) a un cliente")
    p.add_argument("cliente"), p.add_argument("archivo")
    p.add_argument("--canal", default="whatsapp", help="whatsapp / whatsapp_business"), p.set_defaults(f=o_importar_whatsapp)
    p = sub.add_parser("importar-pagos", help="cargar pagos de un Excel/CSV (Carga Fuerte...)")
    p.add_argument("archivo"), p.add_argument("--via", default="Carga Fuerte"), p.add_argument("--hoja")
    for a in ("cliente", "importe", "fecha", "concepto"):
        p.add_argument(f"--col-{a}", type=int)
    p.set_defaults(f=o_importar_pagos)
    p = sub.add_parser("asignar-pagos", help="casar pagos sin cliente por nombre"); p.set_defaults(f=o_asignar_pagos)
    p = sub.add_parser("completar", help="cargar un JSON de cambios devuelto por Claude/ChatGPT")
    p.add_argument("archivo"), p.set_defaults(f=o_completar)

    p = sub.add_parser("exportar", help="CSV de todas las tablas + fichas.md")
    p.add_argument("--carpeta"), p.set_defaults(f=o_exportar)
    p = sub.add_parser("paquete", help="prompt + datos sin nombres, para pegar en ChatGPT u otra IA"); p.set_defaults(f=o_paquete)
    p = sub.add_parser("panel", help=f"panel HTML en {SALIDA}/consulta.html"); p.set_defaults(f=o_panel)

    args = ap.parse_args()
    args.f(args)
