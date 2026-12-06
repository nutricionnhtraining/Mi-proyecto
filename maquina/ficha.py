"""La ficha de cada pieza y el panel con todas: lo que te deja encima de la mesa."""
from html import escape

from .config import ACENTO, PIZARRA, SALIDA
from .db import loads

CSS = f"""
body{{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f6f7;color:#1b1f22;margin:0;padding:24px;line-height:1.45}}
main{{max-width:760px;margin:auto}}
h1{{color:{PIZARRA};margin:.2em 0}} h2{{color:{PIZARRA};border-bottom:2px solid {ACENTO};padding-bottom:4px;margin-top:2em}}
.caja{{background:#fff;border:1px solid #d9dee1;border-radius:10px;padding:16px 18px;margin:12px 0}}
.estado{{display:inline-block;background:{ACENTO};color:#fff;border-radius:99px;padding:2px 12px;font-weight:600}}
.paso{{display:flex;gap:10px;margin:6px 0}} .paso b{{color:{ACENTO};min-width:22px}}
video{{width:100%;max-width:360px;border-radius:10px;display:block;margin:auto;background:#000}}
code{{background:#eef1f2;padding:2px 6px;border-radius:4px}}
table{{border-collapse:collapse;width:100%}} td,th{{border-bottom:1px solid #e4e8ea;padding:6px;text-align:left;vertical-align:top}}
.aviso{{background:#fff7e0;border-color:#f0d58a}}
a{{color:#0a8fa1}}
"""


def _pagina(titulo: str, cuerpo: str) -> str:
    return f"<!DOCTYPE html><html lang='es'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>{escape(titulo)}</title><style>{CSS}</style></head><body><main>{cuerpo}</main></body></html>"


def escribir_ficha(con, pieza_id: int):
    p = con.execute("SELECT * FROM piezas WHERE id=?", (pieza_id,)).fetchone()
    ref = con.execute("SELECT * FROM reels WHERE shortcode=?", (p["shortcode_ref"],)).fetchone()
    des = con.execute("SELECT * FROM desmontes WHERE shortcode=?", (p["shortcode_ref"],)).fetchone()
    noche = con.execute("SELECT resumen FROM noches ORDER BY id DESC LIMIT 1").fetchone()
    guion, rondas = loads(p["guion"]), loads(p["rondas"]) or []
    analisis = loads(des["analisis"]) if des else None
    resumen = loads(noche["resumen"]) if noche else {}

    pasos = []
    if resumen.get("vistos"):
        vistos = f"{resumen['vistos']:,}".replace(",", ".")
        pasos.append(f"Vio {vistos} reels, de {resumen['creadores']} creadores")
        pasos.append(f"Se quedó con {resumen['virales']}, los que reventaron")
    if ref:
        vistas = f"{ref['vistas'] or 0:,}".replace(",", ".")
        ratio = f"{(ref['ratio'] or 0):.1f}".replace(".", ",")
        pasos.append(f"Eligió el de @{escape(ref['creador'])}: {vistas} visitas, {ratio} veces lo normal de su cuenta")
    if analisis:
        pasos.append(f"Desmontó la referencia, en {len(analisis['planos'])} planos")
    if rondas:
        notas = " → ".join(f"{r['critica']['nota']:.1f}" for r in rondas)
        pasos.append(f"Escribió el guion con tu método; crítico: {notas}")
    if p["video"]:
        pasos.append("Montó tu voz clonada, la animación y los subtítulos")

    h = [f"<p><a href='../index.html'>← Panel</a></p><h1>{escape(guion['titulo'])}</h1>",
         f"<p><span class='estado'>{escape(p['estado'])}</span> · pieza {p['id']} · {escape(p['creado_en'])}</p>"]
    h.append("<div class='caja'>" + "".join(f"<div class='paso'><b>{i}</b><span>{s}</span></div>" for i, s in enumerate(pasos, 1)) + "</div>")
    if p["video"]:
        h.append("<video controls playsinline src='reel.mp4'></video>")
    if p["estado"] == "esperando":
        h.append(f"<div class='caja'>Para aprobarla: <code>python -m maquina aprobar {p['id']}</code> (ahora) o "
                 f"<code>python -m maquina aprobar {p['id']} --a \"2026-12-08 19:30\"</code>. "
                 f"Para tirarla: <code>python -m maquina descartar {p['id']}</code></div>")
    if p["error"]:
        h.append(f"<div class='caja aviso'><b>Error:</b> {escape(p['error'])}</div>")
    if guion.get("datos_a_verificar"):
        h.append("<div class='caja aviso'><b>Comprueba antes de aprobar:</b><ul>"
                 + "".join(f"<li>{escape(d)}</li>" for d in guion["datos_a_verificar"]) + "</ul></div>")

    h.append("<h2>Guion</h2><table><tr><th>#</th><th>Voz</th><th>Pantalla</th><th>Visual</th></tr>")
    for e in guion["escenas"]:
        h.append(f"<tr><td>{e['n']}</td><td>«{escape(e['locucion'])}»</td><td>{escape(e['texto_pantalla'])}</td><td>{escape(e['visual'])}</td></tr>")
    h.append("</table>")
    h.append(f"<h2>Publicación</h2><div class='caja'>{escape(guion['caption'])}<br><br>{escape(' '.join(guion['hashtags']))}</div>")

    if rondas:
        h.append("<h2>El crítico</h2>")
        for r in rondas:
            c = r["critica"]
            filas = "".join(f"<tr><td>{escape(x['criterio'])}</td><td>{x['nota']:.1f}</td><td>{escape(x['motivo'])}</td></tr>" for x in c["notas_por_criterio"])
            h.append(f"<div class='caja'><b>Ronda {r['ronda']}: {c['nota']:.1f}</b><table>{filas}</table>"
                     + ("<p><b>Problemas:</b></p><ul>" + "".join(f"<li>{escape(x)}</li>" for x in c["problemas"]) + "</ul>" if c["problemas"] else "")
                     + "</div>")

    if analisis and ref:
        h.append(f"<h2>La referencia</h2><div class='caja'><a href='{escape(ref['url'])}'>{escape(ref['url'])}</a>"
                 f"<p><b>Gancho:</b> «{escape(analisis['gancho']['texto'])}» ({escape(analisis['gancho']['tipo'])}) — {escape(analisis['gancho']['por_que_funciona'])}</p>"
                 f"<p><b>Por qué reventó:</b> {escape(analisis['por_que_revento'])}</p>"
                 f"<p><b>Formato:</b> {escape(analisis['formato'])}</p><ol>"
                 + "".join(f"<li>{x['inicio']}–{x['fin']} s · {escape(x['que_se_ve'])} <i>({escape(x['funcion'])})</i></li>" for x in analisis["planos"])
                 + "</ol></div>")

    carpeta = SALIDA / f"pieza_{p['id']:04d}"
    carpeta.mkdir(parents=True, exist_ok=True)
    (carpeta / "ficha.html").write_text(_pagina(guion["titulo"], "".join(h)), encoding="utf-8")
    escribir_panel(con)


def escribir_panel(con):
    filas = con.execute("SELECT id, estado, nota, creado_en, guion, publicar_en FROM piezas ORDER BY id DESC").fetchall()
    noche = con.execute("SELECT * FROM noches ORDER BY id DESC LIMIT 1").fetchone()
    h = ["<h1>La máquina</h1>"]
    if noche:
        r = loads(noche["resumen"]) or {}
        h.append(f"<div class='caja'>Último turno: {escape(noche['empezo'])}<br>{r.get('vistos', 0)} reels vistos de {r.get('creadores', 0)} creadores · {r.get('virales', 0)} reventaron · {r.get('piezas', 0)} piezas nuevas</div>")
    h.append("<table><tr><th>#</th><th>Pieza</th><th>Crítico</th><th>Estado</th></tr>")
    for f in filas:
        g = loads(f["guion"]) or {"titulo": "(sin guion)"}
        estado = f["estado"] + (f" · {f['publicar_en']}" if f["publicar_en"] and f["estado"] == "programado" else "")
        h.append(f"<tr><td>{f['id']}</td><td><a href='pieza_{f['id']:04d}/ficha.html'>{escape(g['titulo'])}</a></td>"
                 f"<td>{(f['nota'] or 0):.1f}</td><td>{escape(estado)}</td></tr>")
    h.append("</table>")
    SALIDA.mkdir(parents=True, exist_ok=True)
    (SALIDA / "index.html").write_text(_pagina("La máquina", "".join(h)), encoding="utf-8")
