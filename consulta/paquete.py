"""Paquete para otra IA (ChatGPT, etc.): el prompt de la plataforma + tus datos SIN nombres ni contactos."""
from collections import defaultdict

from .db import DATOS, RAIZ


def escribir(con) -> str:
    l = [(RAIZ / "plataforma" / "prompt_chatgpt.md").read_text().split("---", 1)[1].strip(), "",
         "## Mis datos actuales (seudonimizados: cada cliente va por su código)", ""]
    tot = con.execute("SELECT COUNT(*) n, SUM(estado='exito') e, SUM(estado='fracaso') f, SUM(estado='perdido') p, "
                      "SUM(estado='sin_revisar') s FROM clientes").fetchone()
    l.append(f"- Clientes: {tot['n']} (éxito {tot['e']}, fracaso {tot['f']}, perdidos {tot['p']}, sin revisar {tot['s']})")
    for r in con.execute("SELECT COALESCE(via,'?') via, substr(fecha,1,4) a, SUM(importe) t, COUNT(*) n FROM pagos GROUP BY 1,2"):
        l.append(f"- Cobrado {r['a'] or 'sin fecha'} vía {r['via']}: {r['t']:.0f} € en {r['n']} pagos")
    for r in con.execute("SELECT negocio, SUM(importe) t, COUNT(*) n FROM gastos GROUP BY 1"):
        l.append(f"- Gastos {r['negocio']}: {r['t']:.0f} € en {r['n']} apuntes")
    l += ["", "| código | canal | profesional | deporte | objetivo | estado | resultado | procesos | cobrado | mediciones |",
          "|---|---|---|---|---|---|---|---|---|---|"]
    procs, pagos, meds = defaultdict(list), defaultdict(float), defaultdict(list)
    for p in con.execute("SELECT * FROM procesos ORDER BY inicio"):
        procs[p["cliente_id"]].append(f"{p['inicio'] or '?'} {p['tipo']} ({p['valoracion']})")
    for p in con.execute("SELECT cliente_id, SUM(importe) t FROM pagos GROUP BY 1"):
        pagos[p["cliente_id"]] = p["t"]
    for m in con.execute("SELECT * FROM mediciones ORDER BY fecha"):
        meds[m["cliente_id"]].append(f"{m['fecha']}: {m['peso'] or ''} kg {m['otros'] or ''}")
    limpio = lambda s: (s or "").replace("|", "/").replace("\n", " ")  # noqa: E731
    for c in con.execute("SELECT * FROM clientes ORDER BY primera_fecha"):
        l.append(f"| {c['codigo']} | {limpio(c['canal'])} | {limpio(c['profesional'])} | {limpio(c['deporte'])} | "
                 f"{limpio(c['objetivo'])} | {c['estado']} | {limpio(c['resultado'])} | {'; '.join(procs[c['id']])} | "
                 f"{pagos[c['id']]:.0f} € | {'; '.join(meds[c['id']])} |")
    l += ["", "Empieza por el punto 1 de «Cómo quiero que trabajes». Usa estos datos para el modelo de datos, para los "
          "informes que propongas (tasa de éxito por canal, ingresos, clientes perdidos) y para detectar huecos."]
    ruta = DATOS / "para_chatgpt.md"
    ruta.write_text("\n".join(l), encoding="utf-8")
    return str(ruta)
