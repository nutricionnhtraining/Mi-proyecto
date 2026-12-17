"""Panel HTML de la consulta (un solo archivo, se abre en el navegador sin servidor)."""
import html
import json

from .db import SALIDA

COLORES = {"activo": "#2bb3a3", "exito": "#1f8a4c", "parcial": "#c9a227", "fracaso": "#b54141",
           "perdido": "#7a7a7a", "pausa": "#5b7db1", "sin_revisar": "#b0b0b0"}


def escribir(con):
    clientes = []
    for c in con.execute("SELECT * FROM clientes ORDER BY ultima_fecha DESC"):
        d = dict(c)
        d["procesos"] = [dict(p) for p in con.execute("SELECT * FROM procesos WHERE cliente_id=? ORDER BY inicio", (c["id"],))]
        d["pagos"] = [dict(p) for p in con.execute("SELECT * FROM pagos WHERE cliente_id=? ORDER BY fecha", (c["id"],))]
        d["documentos"] = [dict(p) for p in con.execute("SELECT titulo,url,fecha,fuente FROM documentos WHERE cliente_id=? ORDER BY fecha", (c["id"],))]
        d["mediciones"] = [dict(p) for p in con.execute("SELECT * FROM mediciones WHERE cliente_id=? ORDER BY fecha", (c["id"],))]
        d["cobrado"] = sum(p["importe"] or 0 for p in d["pagos"] if p["estado"] == "cobrado")
        clientes.append(d)
    sin_casar = con.execute("SELECT COALESCE(SUM(importe),0) FROM pagos WHERE cliente_id IS NULL").fetchone()[0]
    gastos = con.execute("SELECT COALESCE(SUM(importe),0) FROM gastos").fetchone()[0]
    carrera = [dict(r) for r in con.execute("SELECT * FROM carrera ORDER BY inicio")]
    por_estado = {}
    for c in clientes:
        por_estado[c["estado"]] = por_estado.get(c["estado"], 0) + 1
    total = sum(c["cobrado"] for c in clientes) + sin_casar

    datos = json.dumps({"clientes": clientes, "carrera": carrera, "colores": COLORES}, ensure_ascii=False, default=str)
    chips = "".join(f'<span class="chip" style="--c:{COLORES.get(k, "#999")}">{html.escape(k)} · {v}</span>'
                    for k, v in sorted(por_estado.items(), key=lambda x: -x[1]))
    pagina = f"""<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Consulta · Óscar Martínez</title>
<style>
:root{{--fondo:#f6f7f8;--tinta:#1d2b33;--suave:#5e6b73;--linea:#e1e5e8;--acento:#2bb3a3}}
*{{box-sizing:border-box}}body{{margin:0;font:15px/1.45 system-ui,-apple-system,sans-serif;background:var(--fondo);color:var(--tinta)}}
header{{padding:24px 28px 8px}}h1{{margin:0 0 4px;font-size:22px}}.sub{{color:var(--suave)}}
.kpis{{display:flex;gap:12px;flex-wrap:wrap;padding:8px 28px}}.kpi{{background:#fff;border:1px solid var(--linea);border-radius:10px;padding:12px 16px;min-width:150px}}
.kpi b{{display:block;font-size:22px}}.chips{{padding:6px 28px}}.chip{{display:inline-block;margin:3px;padding:3px 10px;border-radius:99px;background:color-mix(in srgb,var(--c) 15%,#fff);color:var(--c);font-weight:600;font-size:13px}}
.barra{{padding:10px 28px;display:flex;gap:8px;flex-wrap:wrap}}input,select{{font:inherit;padding:7px 10px;border:1px solid var(--linea);border-radius:8px;background:#fff}}
main{{display:grid;grid-template-columns:minmax(320px,1fr) 2fr;gap:16px;padding:8px 28px 28px}}
.lista{{background:#fff;border:1px solid var(--linea);border-radius:10px;max-height:75vh;overflow:auto}}
.fila{{padding:10px 14px;border-bottom:1px solid var(--linea);cursor:pointer;display:flex;justify-content:space-between;gap:8px}}.fila:hover,.fila.sel{{background:#eef8f7}}
.cod{{font-weight:700;margin-right:6px}}.est{{font-size:12px;font-weight:600}}
.det{{background:#fff;border:1px solid var(--linea);border-radius:10px;padding:18px 22px;max-height:75vh;overflow:auto}}
.det h2{{margin:0}}.det h3{{margin:18px 0 6px;font-size:14px;text-transform:uppercase;letter-spacing:.04em;color:var(--suave)}}
.det dl{{display:grid;grid-template-columns:140px 1fr;gap:4px 12px;margin:10px 0}}.det dt{{color:var(--suave)}}
.det li{{margin:3px 0}}a{{color:var(--acento)}}.vacio{{color:var(--suave);font-style:italic}}
@media(max-width:800px){{main{{grid-template-columns:1fr}}}}
</style></head><body>
<header><h1>Consulta · Óscar Martínez</h1><div class="sub">Clientes, lo que se hizo, en qué quedó y lo cobrado</div></header>
<div class="kpis"><div class="kpi">Clientes<b>{len(clientes)}</b></div>
<div class="kpi">Procesos<b>{sum(len(c['procesos']) for c in clientes)}</b></div>
<div class="kpi">Cobrado registrado<b>{total:,.0f} €</b></div>
<div class="kpi">Gastos registrados<b>{gastos:,.0f} €</b></div>
<div class="kpi">Pagos sin casar<b>{sin_casar:,.0f} €</b></div></div>
<div class="chips">{chips}</div>
<div class="barra"><input id="q" placeholder="Buscar código o nombre" oninput="pinta()">
<select id="fe" onchange="pinta()"><option value="">Todos los estados</option>{''.join(f'<option>{k}</option>' for k in COLORES)}</select>
<select id="fc" onchange="pinta()"><option value="">Todos los canales</option></select></div>
<main><div class="lista" id="lista"></div><div class="det" id="det"><p class="vacio">Elige un cliente.</p></div></main>
<script>
const D={datos};const e=s=>String(s??'').replace(/[&<>"]/g,c=>({{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}}[c]));
const canales=[...new Set(D.clientes.map(c=>c.canal).filter(Boolean))].sort();
document.getElementById('fc').innerHTML+=canales.map(c=>`<option>${{e(c)}}</option>`).join('');
let sel=null;
function pinta(){{const q=document.getElementById('q').value.toLowerCase(),fe=document.getElementById('fe').value,fc=document.getElementById('fc').value;
document.getElementById('lista').innerHTML=D.clientes.filter(c=>(!q||(c.codigo+' '+(c.nombre||'')).toLowerCase().includes(q))&&(!fe||c.estado==fe)&&(!fc||c.canal==fc))
.map(c=>`<div class="fila ${{c.id==sel?'sel':''}}" onclick="ver(${{c.id}})"><span><span class="cod">${{e(c.codigo)}}</span>${{e(c.nombre||'')}}<br><small class="sub">${{e(c.canal||'')}} · ${{e(c.ultima_fecha||'')}}</small></span>
<span class="est" style="color:${{D.colores[c.estado]||'#999'}}">${{e(c.estado)}}<br><small class="sub">${{c.cobrado?c.cobrado.toFixed(0)+' €':''}}</small></span></div>`).join('')}}
function ver(id){{sel=id;pinta();const c=D.clientes.find(x=>x.id==id);
const campos=['pais','ciudad','canal','modalidad','deporte','nivel','objetivo','contacto','estado','primera_fecha','ultima_fecha','resultado','aprendizaje','notas'];
document.getElementById('det').innerHTML=`<h2>${{e(c.codigo)}} · ${{e(c.nombre||'(sin nombre)')}}</h2>
<dl>${{campos.map(k=>`<dt>${{k.replace('_',' ')}}</dt><dd>${{e(c[k])||'<span class=vacio>—</span>'}}</dd>`).join('')}}</dl>
<h3>Procesos</h3><ul>${{c.procesos.map(p=>`<li><b>${{e(p.inicio||'')}}</b> ${{e(p.tipo)}} · ${{e(p.titulo||'')}} · <i>${{e(p.valoracion)}}</i>${{p.planteamiento?'<br>Qué se hizo: '+e(p.planteamiento):''}}${{p.resultado?'<br>Resultado: '+e(p.resultado):''}}</li>`).join('')||'<li class=vacio>Ninguno</li>'}}</ul>
<h3>Mediciones</h3><ul>${{c.mediciones.map(m=>`<li>${{e(m.fecha)}}: ${{m.peso?m.peso+' kg':''}} ${{m.grasa_pct?m.grasa_pct+'% grasa':''}} ${{e(m.otros||'')}}</li>`).join('')||'<li class=vacio>Ninguna</li>'}}</ul>
<h3>Pagos</h3><ul>${{c.pagos.map(p=>`<li>${{e(p.fecha)}} · ${{p.importe}} ${{e(p.moneda)}} · ${{e(p.concepto||'')}} · ${{e(p.via||'')}}</li>`).join('')||'<li class=vacio>Ninguno</li>'}}</ul>
<h3>Documentos</h3><ul>${{c.documentos.map(d=>`<li>${{e(d.fecha)}} · ${{d.url?`<a href="${{e(d.url)}}" target=_blank>${{e(d.titulo)}}</a>`:e(d.titulo)}} <small class=sub>${{e(d.fuente)}}</small></li>`).join('')||'<li class=vacio>Ninguno</li>'}}</ul>`}}
pinta();
</script></body></html>"""
    SALIDA.mkdir(parents=True, exist_ok=True)
    ruta = SALIDA / "consulta.html"
    ruta.write_text(pagina, encoding="utf-8")
    return ruta
