"""Órdenes de la máquina. Uso: python -m maquina <orden> (añade -h para ver opciones)."""
import argparse
import traceback
from datetime import datetime
from pathlib import Path

from . import cazar, ficha
from .config import PIEZAS_POR_NOCHE, SALIDA, leer_creadores
from .db import ahora, conectar, dumps, loads


def _carpeta(pieza_id: int) -> Path:
    c = SALIDA / f"pieza_{pieza_id:04d}"
    c.mkdir(parents=True, exist_ok=True)
    return c


def hacer_pieza(con, reel, tema=None) -> int:
    """Desmonta la referencia, escribe y critica el guion, narra y monta. Deja la pieza esperando."""
    from . import desmontar, guion, montaje, voz

    cur = con.execute("INSERT INTO piezas (shortcode_ref, creado_en, estado) VALUES (?, ?, 'trabajando')",
                      (reel["shortcode"], ahora()))
    con.commit()
    pid = cur.lastrowid
    carpeta = _carpeta(pid)
    try:
        print(f"  pieza {pid}: desmontando @{reel['creador']} ({reel['url']})")
        analisis = desmontar.desmontar(con, reel, carpeta)
        print(f"  pieza {pid}: {len(analisis['planos'])} planos; escribiendo guion")
        g, rondas = guion.escribir(analisis, reel["url"], tema)
        nota = rondas[-1]["critica"]["nota"]
        con.execute("UPDATE piezas SET guion=?, rondas=?, nota=? WHERE id=?", (dumps(g), dumps(rondas), nota, pid))
        con.commit()

        print(f"  pieza {pid}: narrando con tu voz")
        escenas = []
        for e in g["escenas"]:
            audio = carpeta / f"voz_{e['n']:02d}.mp3"
            palabras = voz.narrar(e["locucion"], audio)
            escenas.append({"texto_pantalla": e["texto_pantalla"], "audio": audio, "palabras": palabras})
        print(f"  pieza {pid}: montando")
        video = montaje.montar(escenas, carpeta)
        con.execute("UPDATE piezas SET video=?, estado='esperando' WHERE id=?", (str(video), pid))
        con.execute("UPDATE reels SET usado=1 WHERE shortcode=?", (reel["shortcode"],))
        con.commit()
    except Exception as e:  # la pieza queda marcada con su error y la noche sigue
        traceback.print_exc()
        con.execute("UPDATE piezas SET estado='error', error=? WHERE id=?", (str(e), pid))
        con.commit()
    if con.execute("SELECT guion FROM piezas WHERE id=?", (pid,)).fetchone()["guion"]:
        ficha.escribir_ficha(con, pid)
    return pid


def orden_noche(args):
    con = conectar()
    creadores = leer_creadores()
    if not creadores:
        raise SystemExit("Añade cuentas a config/creadores.txt antes del primer turno.")
    empezo = ahora()
    print(f"[{empezo}] turno de madrugada: mirando {len(creadores)} creadores")
    reels = cazar.descargar_reels(creadores)
    cazar.guardar(con, reels)
    virales = cazar.marcar_virales(con)
    vistos = con.execute("SELECT COUNT(*), COUNT(DISTINCT creador) FROM reels").fetchone()
    print(f"  {vistos[0]} reels vistos en total, de {vistos[1]} creadores; {virales} reventaron")
    elegidos = cazar.mejores_sin_usar(con, args.piezas)
    resumen = {"vistos": vistos[0], "creadores": vistos[1], "virales": virales, "piezas": len(elegidos)}
    con.execute("INSERT INTO noches (empezo, resumen) VALUES (?, ?)", (empezo, dumps(resumen)))
    con.commit()
    for reel in elegidos:
        hacer_pieza(con, reel)
    con.execute("UPDATE noches SET termino=? WHERE empezo=?", (ahora(), empezo))
    con.commit()
    ficha.escribir_panel(con)
    print(f"Listo. Abre {SALIDA / 'index.html'} y aprueba lo que te guste.")


def orden_pieza(args):
    """Hace una pieza a partir de un vídeo que ya tienes (sin Apify)."""
    con = conectar()
    video = Path(args.video).resolve()
    sc = "local_" + video.stem
    con.execute(
        """INSERT OR IGNORE INTO reels (shortcode, creador, url, video_url, caption, vistas, ratio, viral, visto_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)""",
        (sc, args.creador, args.url or str(video), video.as_uri(), args.caption, args.vistas, args.ratio, ahora()),
    )
    con.commit()
    reel = con.execute("SELECT * FROM reels WHERE shortcode=?", (sc,)).fetchone()
    hacer_pieza(con, reel, args.tema)
    ficha.escribir_panel(con)


def orden_aprobar(args):
    from . import publicar

    con = conectar()
    p = con.execute("SELECT * FROM piezas WHERE id=?", (args.id,)).fetchone()
    if not p or p["estado"] not in ("esperando", "programado", "error_publicando"):
        raise SystemExit("Esa pieza no está esperando aprobación.")
    if args.a:
        cuando = datetime.strptime(args.a, "%Y-%m-%d %H:%M").isoformat(timespec="minutes")
        con.execute("UPDATE piezas SET estado='programado', publicar_en=? WHERE id=?", (cuando, args.id))
        con.commit()
        print(f"Programada para {cuando}. Se publicará con `python -m maquina publicar-pendientes`.")
    else:
        _publicar(con, p, publicar)
    ficha.escribir_ficha(con, args.id)


def _publicar(con, p, publicar):
    g = loads(p["guion"])
    caption = g["caption"] + "\n\n" + " ".join(g["hashtags"])
    try:
        media = publicar.publicar_reel(Path(p["video"]), caption)
        con.execute("UPDATE piezas SET estado='publicado', ig_media_id=?, error=NULL WHERE id=?", (media, p["id"]))
        print(f"Pieza {p['id']} publicada en Instagram ({media}).")
    except Exception as e:
        con.execute("UPDATE piezas SET estado='error_publicando', error=? WHERE id=?", (str(e), p["id"]))
        print(f"No se pudo publicar la pieza {p['id']}: {e}")
    con.commit()


def orden_publicar_pendientes(args):
    from . import publicar

    con = conectar()
    ya = datetime.now().isoformat(timespec="minutes")
    for p in con.execute("SELECT * FROM piezas WHERE estado='programado' AND publicar_en<=?", (ya,)).fetchall():
        _publicar(con, p, publicar)
        ficha.escribir_ficha(con, p["id"])


def orden_descartar(args):
    con = conectar()
    con.execute("UPDATE piezas SET estado='descartado' WHERE id=?", (args.id,))
    con.commit()
    ficha.escribir_ficha(con, args.id)
    print(f"Pieza {args.id} descartada.")


def orden_estado(args):
    con = conectar()
    for f in con.execute("SELECT id, estado, nota, publicar_en, guion FROM piezas ORDER BY id DESC LIMIT 20"):
        g = loads(f["guion"]) or {"titulo": "(sin guion)"}
        print(f"{f['id']:>4}  {f['estado']:<16} {(f['nota'] or 0):>4.1f}  {g['titulo']}  {f['publicar_en'] or ''}")
    print(f"\nPanel: {SALIDA / 'index.html'}")


def main():
    ap = argparse.ArgumentParser(prog="python -m maquina", description="La máquina de reels de @oscarperformance")
    sub = ap.add_subparsers(dest="orden", required=True)

    s = sub.add_parser("noche", help="Turno completo: ver reels, elegir, desmontar, guion, voz, montaje")
    s.add_argument("--piezas", type=int, default=PIEZAS_POR_NOCHE)
    s.set_defaults(f=orden_noche)

    s = sub.add_parser("pieza", help="Hacer una pieza a partir de un vídeo de referencia que ya tienes")
    s.add_argument("video")
    s.add_argument("--tema", help="Tema que quieres tratar (opcional)")
    s.add_argument("--creador", default="referencia")
    s.add_argument("--url", default="")
    s.add_argument("--caption", default="")
    s.add_argument("--vistas", type=int, default=0)
    s.add_argument("--ratio", type=float, default=None)
    s.set_defaults(f=orden_pieza)

    s = sub.add_parser("aprobar", help="Aprobar una pieza: publicarla ya o programarla")
    s.add_argument("id", type=int)
    s.add_argument("--a", help='Fecha y hora, p. ej. "2026-12-08 19:30"')
    s.set_defaults(f=orden_aprobar)

    s = sub.add_parser("descartar", help="Descartar una pieza")
    s.add_argument("id", type=int)
    s.set_defaults(f=orden_descartar)

    sub.add_parser("publicar-pendientes", help="Publicar las piezas programadas cuya hora ya llegó").set_defaults(f=orden_publicar_pendientes)
    sub.add_parser("estado", help="Ver las últimas piezas").set_defaults(f=orden_estado)

    args = ap.parse_args()
    args.f(args)
