{
const D = window.OMZ_DATA, O = window.OMZ, S = window.OMZStore;
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fx = (n, d = 0) => n == null || isNaN(n) ? '—' : Number(n).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const OSCAR = 'Óscar Martínez';
const VIEWS = ['deportistas', 'planificacion', 'isak', 'seguimiento', 'hoy', 'ajustes'];
const remember = (k, v) => { try { v === undefined ? (v = localStorage.getItem('omz-ui:' + k)) : localStorage.setItem('omz-ui:' + k, v); } catch { } return v; };

const st = {
  view: 'deportistas', athleteId: remember('ath') || null, day: 0, isak: 'campo', seg: 'revision', valId: null, step: 0, route: 0,
  ctx: { valId: null, measureId: 'pl_triceps', side: 'Derecho', observer: OSCAR, instrument: 'plico', protocol: 'ISAK-op-v1', t1: '', t2: '', t3: '' },
  atlas: { cam: { theta: -0.9, phi: 0.1, dist: 1.4, target: [-0.24, 1.28, 0] }, layers: Object.fromEntries(window.OMZAtlas.LAYERS.map(L => [L.id, { on: true, op: L.op }])), region: 'todo', selected: 'sitio_triceps', route: 0, view2d: false },
  consult: { step: 0, d: {} }, foodSrc: 'todas', dbLoad: 'Cargando BEDCA y USDA…', revForm: {}, imp: null
};
let atlasApi = null;

// ── Datos ────────────────────────────────────────────────────────────
const all = k => S.all(k);
const athletes = () => all('ath').sort((a, b) => a.name.localeCompare(b.name));
const cur = () => S.get(st.athleteId);
const byAth = (k, id = st.athleteId) => all(k).filter(r => r.athleteId === id);
const plansOf = id => byAth('plan', id).sort((a, b) => (b.version || 0) - (a.version || 0));
const vigente = id => plansOf(id).find(p => p.status === 'vigente');
const draftOf = id => plansOf(id).find(p => p.status === 'borrador');
const valsOf = id => byAth('val', id).sort((a, b) => a.date.localeCompare(b.date));
const cfg = () => { const c = all('cfg').sort((a, b) => b.version - a.version)[0]; return c || D.sumConfigs[0]; };
const proto = id => all('proto').concat(D.protocols).find(p => p.id === (id || st.ctx.protocol)) || D.protocols[0];
const instOf = id => ({ ...(D.instruments.find(i => i.id === id) || { id, name: id || '—' }), ...(S.get('inst_' + id) || {}) });

function syncCustom() { O.setCustom(all('food').map(f => ({ ...f })), all('recipe')); }
async function save(r, msg) {
  setSave('Guardando…', true);
  await S.put(r);
  setSave('Guardado ' + new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) + ' · ' + S.backend());
  if (msg) toast(msg);
  return r;
}
function setSave(t, dirty) { const e = $('#saveState'); e.textContent = t; e.classList.toggle('dirty', !!dirty); }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
function modal(html) { $('#modalBody').innerHTML = html; $('#modal').hidden = false; const f = $('#modalBody').querySelector('input,select,textarea,button'); f && f.focus(); }
function closeModal() { $('#modal').hidden = true; $('#modalBody').innerHTML = ''; }
async function download(name, data, type) {
  try {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (dl) { await dl.save({ filename: name, data }); toast('Archivo listo: ' + name); return true; }
  } catch (e) { if (e && e.code === 'declined') { toast('Descarga cancelada'); return false; } }
  const url = URL.createObjectURL(new Blob([data], { type: type || 'application/octet-stream' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Descargando ' + name); return true;
}
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch { modal('<h2>Copiar</h2><textarea rows="10" readonly>' + esc(text) + '</textarea><div class="row"><button data-act="closeModal">Cerrar</button></div>'); } }

// ── Router ───────────────────────────────────────────────────────────
function route() {
  const h = location.hash.slice(1);
  st.view = VIEWS.includes(h) ? h : 'deportistas';
  render();
}
function go(v) { if (location.hash.slice(1) === v) render(); else location.hash = v; }
function render() {
  if (atlasApi) { atlasApi.dispose(); atlasApi = null; }
  document.querySelectorAll('[data-v]').forEach(a => a.toggleAttribute('aria-current', a.dataset.v === st.view) || (a.dataset.v === st.view && a.setAttribute('aria-current', 'page')));
  document.querySelectorAll('[data-v]').forEach(a => { if (a.dataset.v === st.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const a = cur(); $('#athSwitch').textContent = a ? a.name : 'Elegir deportista';
  const V = { deportistas: vAthletes, planificacion: vPlan, isak: vIsak, seguimiento: vSeg, hoy: vHoy, ajustes: vSettings }[st.view];
  $('#main').innerHTML = V();
  after();
}
function after() {
  const box = $('#atlasBox');
  if (box && !st.atlas.view2d) {
    atlasApi = window.OMZAtlas.mount(box, { state: st.atlas, landmarks: D.landmarks, onSelect: id => { st.atlas.selected = id; renderLmInfo(); } });
    if (!atlasApi) { st.atlas.view2d = true; box.outerHTML = plate2d(); }
  }
  renderLmInfo();
}
const needAth = () => `<div class="empty"><p>Elige un deportista para continuar.</p><button class="primary" data-act="pickAthlete">Elegir deportista</button></div>`;

// ── Deportistas ──────────────────────────────────────────────────────
function vAthletes() {
  const list = athletes();
  if (!list.length) return `<h1>Deportistas</h1><div class="empty"><p>Aún no hay deportistas guardados en este espacio.</p><div class="row" style="justify-content:center"><button class="primary" data-act="newAthlete">Nuevo deportista</button><button data-act="seed">Cargar datos sintéticos de prueba</button></div><p class="small">Los datos sintéticos llevan la marca «sintético» y se pueden borrar desde Datos y permisos.</p></div>`;
  const a = cur();
  return `<div class="row between"><h1>${a ? esc(a.name) : 'Deportistas'}</h1><div class="row"><button data-act="newAthlete">Nuevo</button><a class="btn ghost" href="#ajustes" style="border:1px solid var(--line);color:var(--ink)">Datos y permisos</a></div></div>
  <div class="two"><div>${a ? ficha(a) : '<div class="empty">Elige un deportista de la lista.</div>'}</div>
  <div class="card soft list"><h3>Todos (${list.length})</h3>${list.map(x => `<button class="rowbtn" data-act="selAthlete" data-id="${esc(x.id)}" ${x.id === st.athleteId ? 'aria-pressed="true" style="border-color:var(--teal)"' : ''}><span><b>${esc(x.name)}</b><br><span class="small mute">${esc(sportL(x.sport))}${x.club ? ' · ' + esc(x.club) : ''}${x.synthetic ? ' · sintético' : ''}</span></span><span class="tag ${vigente(x.id) ? 'ok' : ''}">${vigente(x.id) ? 'Plan v' + vigente(x.id).version : 'Sin plan'}</span></button>`).join('')}</div></div>`;
}
const sportL = s => ({ futbol: 'Fútbol', hibrido: 'Atleta híbrido', consulta: 'Consulta' }[s] || s || '—');
function nextAction(id) {
  const f = byAth('ficha72', id).sort((a, b) => b.date.localeCompare(a.date))[0];
  const r = byAth('rev', id).sort((a, b) => b.date.localeCompare(a.date))[0];
  return { f, r };
}
function ficha(a) {
  const v = vigente(a.id), dr = draftOf(a.id), vals = valsOf(a.id), lv = vals[vals.length - 1], { f, r } = nextAction(a.id);
  const it = byAth('intake', a.id).sort((x, y) => y.date.localeCompare(x.date))[0];
  const s8 = lv ? O.sums(lv, cfg())['Σ8'] : null;
  return `<p class="row"><span class="tag teal">${esc(sportL(a.sport))}</span>${a.club ? `<span class="tag">${esc(a.club)}</span>` : ''}<span class="tag">${fx(a.kg, 1)} kg</span>${a.synthetic ? '<span class="tag warn">Datos sintéticos</span>' : ''}<button class="ghost" data-act="editAthlete">Editar ficha</button></p>
  <div class="grid">
    <div class="card"><h3>Plan vigente</h3>${v ? `<p class="big">v${v.version}</p><p class="small mute">Aprobado ${esc((v.approvedAt || '').slice(0, 10))} por ${esc(v.approvedBy)} · semana del ${esc(v.days[0].date)}</p>` : '<p class="mute">Sin plan aprobado.</p>'}${dr ? `<p><span class="tag warn">Borrador v${dr.version} en curso</span></p>` : ''}<div class="row"><button class="primary" data-act="goPlan">${dr || v ? 'Retomar plan' : 'Crear plan'}</button>${v ? '<a class="btn" href="#hoy">Ficha de hoy</a>' : ''}</div></div>
    <div class="card"><h3>Próxima acción</h3>${f ? `<p><b>${esc(f.accion)}</b></p><p class="small">Alternativa: ${esc(f.alternativa || '—')} · Momento: ${esc(f.momento || '—')}</p><p class="small mute">Revisión fijada: ${esc(f.fechaRevision)}</p>` : '<p class="mute">Sin acción acordada.</p>'}${r && r.nextDate ? `<p class="small">Próxima revisión: <b>${esc(r.nextDate)}</b></p>` : ''}<button class="primary" data-act="goRev">Registrar revisión</button></div>
    <div class="card"><h3>Última valoración ISAK</h3>${lv ? `<p class="big">${esc(lv.date)}</p><p class="small">${lv.import ? '<span class="tag">Importado</span>' : '<span class="tag ok">Campo</span>'} · ${esc(lv.observer || 'observador ausente')} · Σ8 ${s8 && s8.value != null ? fx(s8.value, 1) + ' mm' : '<span class="tag warn">incompleto</span>'}</p><button class="primary" data-act="openVal" data-id="${esc(lv.id)}">Abrir valoración</button>` : '<p class="mute">Sin valoraciones.</p>'}<button data-act="newVal">Nueva valoración</button></div>
    <div class="card"><h3>Consulta</h3>${it ? `<p class="small">${it.type === 'inicial' ? 'Consulta inicial' : 'Revisión'} · ${esc(it.date)}</p><dl class="kv"><dt>Objetivo</dt><dd>${esc(it.objetivo)}</dd><dt>Fase</dt><dd>${esc(it.fase)}</dd><dt>Cocina</dt><dd>${esc(it.cocina)}</dd><dt>Barreras</dt><dd>${esc(it.barreras)}</dd></dl>` : '<p class="mute">Sin consulta registrada.</p>'}<div class="row"><button data-act="intake" data-type="${it ? 'revision' : 'inicial'}">${it ? 'Nueva revisión (reutiliza datos)' : 'Consulta inicial'}</button></div></div>
  </div>`;
}
function athleteForm(a = {}) {
  modal(`<h2>${a.id ? 'Editar' : 'Nuevo'} deportista</h2><form data-form="athlete" data-id="${esc(a.id || '')}">
  <label for="fa_name">Nombre</label><input id="fa_name" name="name" required value="${esc(a.name || '')}">
  <div class="fields"><div><label for="fa_sport">Perfil</label><select id="fa_sport" name="sport">${['futbol', 'hibrido', 'consulta'].map(s => `<option value="${s}" ${a.sport === s ? 'selected' : ''}>${sportL(s)}</option>`).join('')}</select></div>
  <div><label for="fa_club">Club (opcional)</label><input id="fa_club" name="club" value="${esc(a.club || '')}"></div>
  <div><label for="fa_kg">Masa de referencia (kg)</label><input id="fa_kg" name="kg" inputmode="decimal" value="${esc(a.kg || '')}"></div>
  <div><label for="fa_sex">Sexo</label><select id="fa_sex" name="sex"><option value="M" ${a.sex === 'M' ? 'selected' : ''}>Masculino</option><option value="F" ${a.sex === 'F' ? 'selected' : ''}>Femenino</option></select></div>
  <div><label for="fa_birth">Fecha de nacimiento</label><input id="fa_birth" type="date" name="birth" value="${esc(a.birth || '')}"></div></div>
  <div class="row" style="margin-top:12px"><button class="primary" type="submit">Guardar</button><button type="button" class="ghost" data-act="closeModal">Cancelar</button></div></form>`);
}
const INTAKE_F = [['objetivo', 'Objetivo'], ['fase', 'Fase de temporada'], ['entrenos', 'Calendario de entrenos'], ['competicion', 'Calendario de competición'], ['horarios', 'Horarios (despertar, comidas, sueño)'], ['preferencias', 'Preferencias'], ['restricciones', 'Restricciones relevantes'], ['cocina', 'Acceso a cocina'], ['barreras', 'Barreras']];
function intakeForm(type) {
  const prev = byAth('intake').sort((x, y) => y.date.localeCompare(x.date))[0] || {};
  modal(`<h2>${type === 'inicial' ? 'Consulta inicial' : 'Revisión'}</h2>${type === 'revision' && prev.id ? `<p class="small mute">Datos traídos de la consulta del ${esc(prev.date)}. Cambia solo lo que haya variado.</p>` : ''}
  <form data-form="intake" data-type="${type}"><label for="in_date">Fecha</label><input id="in_date" type="date" name="date" value="${O.today()}">
  ${INTAKE_F.map(([k, l]) => `<label for="in_${k}">${l}</label>${k === 'fase' ? `<select id="in_${k}" name="${k}">${['Pretemporada', 'Competición', 'Transición', 'Fuera de temporada'].map(o => `<option ${prev[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : k === 'cocina' ? `<select id="in_${k}" name="${k}">${['Cocina completa', 'Cocina limitada', 'Sin cocina', 'Comedor del club o residencia'].map(o => `<option ${prev[k] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<textarea id="in_${k}" name="${k}" rows="2">${esc(prev[k] || '')}</textarea>`}`).join('')}
  <div class="row" style="margin-top:12px"><button class="primary" type="submit">Guardar consulta</button><button type="button" class="ghost" data-act="closeModal">Cancelar</button></div></form>`);
}

// ── Planificación ────────────────────────────────────────────────────
function vPlan() {
  const a = cur(); if (!a) return '<h1>Planificación</h1>' + needAth();
  const dr = draftOf(a.id), v = vigente(a.id), old = plansOf(a.id).filter(p => p.status === 'archivado');
  const head = `<div class="row between"><h1>Plan de ${esc(a.name)}</h1><div class="row">${v ? `<button data-act="pdf" data-id="${esc(v.id)}">PDF plan vigente</button><a class="btn" href="#hoy">Ficha móvil de hoy</a>` : ''}${a.club && v ? '<button data-act="club">Resumen del club</button>' : ''}</div></div>
  <p class="row small">${v ? `<span class="tag ok">Vigente v${v.version} · ${esc((v.approvedAt || '').slice(0, 10))}</span>` : '<span class="tag">Sin plan vigente</span>'}${dr ? `<span class="tag warn">Borrador v${dr.version}</span>` : ''}<span class="tag">${old.length} versiones anteriores</span><span class="mute">Base de alimentos: ${esc(st.dbLoad)}</span></p>`;
  if (!dr) return head + `<div class="grid"><div class="card"><h3>Nueva semana</h3>${newWeekForm(a)}</div>${v ? `<div class="card"><h3>Partir del plan vigente</h3><p>Crea un borrador v${v.version + 1} con el contenido de la v${v.version}. La vigente sigue entregada hasta que apruebes el borrador.</p><button class="primary" data-act="draftFromVigente">Nuevo borrador desde v${v.version}</button></div>` : ''}${versionsCard(a.id)}</div>`;
  return head + editor(dr, v) + `<div class="grid" style="margin-top:16px">${versionsCard(a.id)}</div>`;
}
function newWeekForm(a) {
  const mon = O.addDays(O.today(), (8 - O.parseD(O.today()).getDay()) % 7 || 7);
  return `<form data-form="newWeek"><div class="fields"><div><label for="nw_start">Inicio de semana</label><input id="nw_start" type="date" name="start" value="${mon}"></div>
  <div><label for="nw_mode">Tipo de semana</label><select id="nw_mode" name="mode"><option value="futbol" ${a.sport === 'futbol' ? 'selected' : ''}>Fútbol · organizada respecto al partido</option><option value="hibrido" ${a.sport === 'hibrido' ? 'selected' : ''}>Híbrido · fuerza y resistencia</option><option value="general" ${a.sport === 'consulta' ? 'selected' : ''}>General · plantilla por día</option></select></div>
  <div><label for="nw_match">Día de partido</label><input id="nw_match" type="date" name="match" value="${O.addDays(mon, 5)}"></div><div><label for="nw_kick">Hora de partido</label><input id="nw_kick" type="time" name="kick" value="18:00"></div>
  <div><label for="nw_kg">Masa (kg) para la base de cálculo</label><input id="nw_kg" name="kg" inputmode="decimal" value="${esc(a.kg || 70)}"></div></div>
  <p class="small mute">Las plantillas fijan una base en g/kg. Revisa y ajusta cada objetivo antes de aprobar.</p><button class="primary" type="submit">Crear borrador</button></form>`;
}
function versionsCard(id) {
  const ps = plansOf(id).filter(p => p.status !== 'borrador');
  if (!ps.length) return '';
  return `<div class="card"><h3>Versiones</h3>${ps.map(p => `<details><summary>v${p.version} · ${p.status === 'vigente' ? 'vigente' : 'anterior'} · ${esc((p.approvedAt || '').slice(0, 10))}</summary><p class="small"><b>Motivo:</b> ${esc(p.reason || '—')}</p><ul class="diff small">${(p.changes || []).map(c => `<li>${esc(c)}</li>`).join('')}</ul><button class="ghost" data-act="pdf" data-id="${esc(p.id)}">PDF v${p.version}</button></details>`).join('')}</div>`;
}
function editor(p, v) {
  const d = p.days[st.day] || p.days[0];
  const n = O.dayNut(d), tgt = d.targets;
  const flags = p.flags || [], pend = flags.filter(f => !f.revisado).length;
  const meters = O.NUT.map(k => { const pct = tgt[k] ? n[k] / tgt[k] * 100 : 0; return `<div class="meter"><span>${O.NUT_L[k]}</span><div class="bar"><i class="${pct > 110 ? 'over' : ''}" style="width:${Math.min(100, pct)}%"></i></div><span class="num">${fx(n[k])} / ${fx(tgt[k])} ${k === 'kcal' ? 'kcal' : 'g'}</span></div>`; }).join('');
  const notes = O.hybridNotes(d);
  return `<div class="two"><div>
  ${p.mode === 'futbol' ? `<div class="card soft"><div class="row between"><h3>Partido ${esc(O.dowName(p.matchDate))} ${esc(p.matchDate)}</h3><span class="tag teal">${esc(p.kickoff)}</span></div><form data-form="kick" class="row"><label for="kick" style="margin:0">Nueva hora</label><input id="kick" type="time" name="kick" value="${esc(p.kickoff)}" style="width:130px"><button type="submit">Cambiar hora y revisar comidas</button></form></div>` : ''}
  ${flags.length ? `<div class="card" style="margin-top:12px"><h3>Comidas y estrategias a revisar (${pend} pendientes)</h3>${flags.map(f => `<div class="flag ${f.revisado ? 'done' : ''}"><p style="margin:0 0 4px"><b>${esc(O.dowName(p.days[f.day].date))}</b> · ${esc(f.msg)}</p><p class="small mute" style="margin:0 0 6px">${esc(f.motivo || '')}${f.accion ? ' · ' + esc(f.accion) : ''}</p><div class="row">${f.sugerida && f.meal && !f.revisado ? `<button class="ghost" data-act="applySug" data-id="${esc(f.id)}">Mover a ${esc(f.sugerida)}</button>` : ''}<label class="check" style="margin:0"><input type="checkbox" data-act="flagOk" data-id="${esc(f.id)}" ${f.revisado ? 'checked' : ''}> Revisado</label></div></div>`).join('')}</div>` : ''}
  <div class="chips" role="tablist" style="margin-top:12px">${p.days.map((x, i) => `<button role="tab" data-act="day" data-i="${i}" aria-pressed="${i === st.day}"><b>${esc(O.dowName(x.date))} ${esc(x.date.slice(8))}</b><small>${esc(x.label || D.dayTemplates[x.template].label)}</small></button>`).join('')}</div>
  <div class="card" style="margin-top:8px"><div class="fields"><div><label for="d_tpl">Plantilla del día</label><select id="d_tpl" data-b="days.${st.day}.template" data-o="draft">${Object.entries(D.dayTemplates).map(([k, t]) => `<option value="${k}" ${d.template === k ? 'selected' : ''}>${t.label}</option>`).join('')}</select></div><div style="align-self:end"><button class="ghost" data-act="tplMeals">Aplicar comidas de la plantilla</button></div></div>
  <h3 style="margin-top:12px">Objetivos del día <span class="small mute">(manuales · base ${esc(tgt.base || '—')})</span></h3><div class="fields">${O.NUT.map(k => `<div><label for="t_${k}">${O.NUT_L[k]} (${k === 'kcal' ? 'kcal' : 'g'})</label><input id="t_${k}" inputmode="decimal" data-b="days.${st.day}.targets.${k}" data-o="draft" data-num value="${esc(tgt[k])}"></div>`).join('')}</div>
  <div style="margin-top:10px">${meters}</div>${n.missing.size ? `<p class="small" style="color:var(--acc)">Datos ausentes en la fuente: ${[...n.missing].map(esc).join(' · ')}</p>` : ''}
  <h3 style="margin-top:12px">Sesiones</h3>${(d.sessions || []).map((s, i) => `<div class="row" style="margin:4px 0"><input aria-label="Tipo" style="flex:2 1 140px" data-b="days.${st.day}.sessions.${i}.type" data-o="draft" value="${esc(s.type)}"><input aria-label="Hora" type="time" style="flex:1 1 100px" data-b="days.${st.day}.sessions.${i}.time" data-o="draft" value="${esc(s.time)}"><input aria-label="Minutos" inputmode="numeric" style="flex:0 1 80px" data-num data-b="days.${st.day}.sessions.${i}.dur" data-o="draft" value="${esc(s.dur)}"><label class="check" style="margin:0"><input type="checkbox" data-bool data-b="days.${st.day}.sessions.${i}.priority" data-o="draft" ${s.priority ? 'checked' : ''}> Prioridad</label><button class="ghost" data-act="delSession" data-i="${i}" aria-label="Quitar sesión">✕</button></div>`).join('') || '<p class="small mute">Sin sesiones.</p>'}
  <div class="row"><button class="ghost" data-act="addSession" data-type="fuerza">+ Fuerza</button><button class="ghost" data-act="addSession" data-type="resistencia">+ Resistencia</button><button class="ghost" data-act="addSession" data-type="campo">+ Campo</button></div>${notes.length ? `<ul class="small">${notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  <h3 style="margin-top:14px">Comidas</h3>${d.meals.slice().sort((a, b) => O.toMin(a.time) - O.toMin(b.time)).map(m => mealBlock(d, m)).join('')}
  <button data-act="addMeal">+ Comida</button>
  <h3 style="margin-top:14px">Estrategia deportiva</h3><div class="fields">${[['pre', 'Pre'], ['intra', 'Intra'], ['post', 'Post'], ['hidratacion', 'Hidratación'], ['suplementacion', 'Suplementación (si procede)']].map(([k, l]) => `<div><label for="s_${k}">${l}</label><textarea id="s_${k}" rows="2" data-b="days.${st.day}.strategy.${k}" data-o="draft">${esc(d.strategy[k])}</textarea></div>`).join('')}</div></div>
  </div><div>
  <div class="card"><h3>Entrega</h3><label for="p_planb">Plan B acordado</label><textarea id="p_planb" data-b="planB" data-o="draft">${esc(p.planB || '')}</textarea>${p.mode === 'futbol' ? `<label for="p_comp">Indicaciones de competición</label><textarea id="p_comp" data-b="competition" data-o="draft">${esc(p.competition || '')}</textarea>` : ''}
  <label for="p_reason">Motivo del cambio (obligatorio)</label><textarea id="p_reason" data-b="reason" data-o="draft">${esc(p.reason || '')}</textarea>
  <details><summary>Qué cambia respecto a la vigente</summary><ul class="diff small">${O.diffPlans(v, p).map(c => `<li>${esc(c)}</li>`).join('')}</ul></details>
  <label class="check"><input type="checkbox" id="approveOk" ${p.reviewed ? 'checked' : ''} data-bool data-b="reviewed" data-o="draft"> He revisado la pauta individual y la apruebo para entregar.</label>
  <button class="primary" data-act="publish" ${pend || !p.reviewed || !(p.reason || '').trim() ? 'disabled' : ''}>Aprobar y publicar v${p.version}</button>${pend ? `<p class="small" style="color:var(--acc)">Quedan ${pend} avisos por revisar.</p>` : ''}
  <div class="row" style="margin-top:8px"><button class="ghost" data-act="pdfDraft">PDF de borrador</button><button class="ghost warn" data-act="discardDraft">Descartar borrador</button></div></div>
  ${shopCard(p)}${foodsCard()}</div></div>`;
}
function mealBlock(d, m) {
  const n = O.mealNut(m), di = st.day, mi = d.meals.indexOf(m);
  return `<div class="meal"><div class="meal-h"><input type="time" aria-label="Hora" data-b="days.${di}.meals.${mi}.time" data-o="draft" value="${esc(m.time)}"><input aria-label="Nombre de la comida" data-b="days.${di}.meals.${mi}.name" data-o="draft" value="${esc(m.name)}"><div class="row acts"><button class="ghost" data-act="addFood" data-m="${mi}">+ Alimento</button><button class="ghost" data-act="addRecipe" data-m="${mi}">+ Receta</button><button class="ghost" data-act="delMeal" data-m="${mi}" aria-label="Quitar comida">✕</button></div></div>
  ${m.items.map((it, ii) => itemRow(it, di, mi, ii)).join('')}
  <p class="small mute" style="margin:4px 0">Subtotal: ${fx(n.kcal)} kcal · P ${fx(n.p)} · CHO ${fx(n.cho)} · G ${fx(n.fat)} · Fibra ${fx(n.fib)}${n.missing.size ? ' · <span style="color:var(--acc)">faltan ' + n.missing.size + ' datos</span>' : ''}</p>
  <label for="alt_${di}_${mi}">Alternativa</label><input id="alt_${di}_${mi}" data-b="days.${di}.meals.${mi}.alternatives" data-o="draft" value="${esc(m.alternatives || '')}"></div>`;
}
function itemRow(it, di, mi, ii) {
  const n = O.itemNut(it), p = `days.${di}.meals.${mi}.items.${ii}`;
  if (it.recipeId) { const r = O.recipe(it.recipeId); return `<div class="item"><div class="nm">${esc(r ? r.name : 'Receta no encontrada')}<small>Receta · ${fx(n.kcal)} kcal · P ${fx(n.p)} · CHO ${fx(n.cho)}</small></div><input aria-label="Raciones" inputmode="decimal" data-num data-b="${p}.servings" data-o="draft" value="${esc(it.servings || 1)}"><span class="small mute st">raciones</span><button class="ghost" data-act="delItem" data-p="${p}" aria-label="Quitar">✕</button></div>`; }
  const f = O.food(it.foodId);
  return `<div class="item"><div class="nm">${f ? esc(f.name) : '<span style="color:var(--acc)">Alimento no cargado (' + esc(it.foodId) + ')</span>'}<small>${f ? esc(f.source) + ' · ' : ''}${fx(n.kcal)} kcal · P ${fx(n.p, 1)} · CHO ${fx(n.cho, 1)} · G ${fx(n.fat, 1)}${n.missing.size ? ' · <b style="color:var(--acc)">dato ausente</b>' : ''}</small></div>
  <input aria-label="Gramos" inputmode="decimal" data-num data-b="${p}.g" data-o="draft" value="${esc(it.g)}"><select class="st" aria-label="Estado" data-b="${p}.state" data-o="draft">${[['crudo', 'g crudo'], ['cocinado', 'g cocinado'], ['bruto', 'g bruto (con desperdicio)']].map(([k, l]) => `<option value="${k}" ${it.state === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
  <div class="row"><button class="ghost" data-act="exch" data-p="${p}" aria-label="Intercambio">⇄</button><button class="ghost" data-act="delItem" data-p="${p}" aria-label="Quitar">✕</button></div></div>`;
}
function shopCard(p) {
  const L = O.shoppingList(p);
  return `<div class="card" style="margin-top:12px"><details ${st.openShop ? 'open' : ''} data-act-toggle="openShop"><summary>Lista de la compra (${L.length})</summary><div class="scroll"><table><thead><tr><th>Alimento</th><th class="num">Comestible</th><th class="num">Compra</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.food.name)}<br><span class="small mute">${esc(x.food.source)} · porción comestible ${fx(x.food.pe * 100)} %</span></td><td class="num">${fx(x.raw)} g</td><td class="num">${fx(x.buy)} g</td></tr>`).join('')}</tbody></table></div></details></div>`;
}
function foodsCard() {
  return `<div class="card" style="margin-top:12px"><h3>Alimentos, recetas y fuentes</h3><p class="small">${esc(st.dbLoad)}</p><div class="row"><button data-act="foodBrowser">Buscar alimento</button><button data-act="customFood">Alimento personalizado</button><button data-act="recipes">Recetas</button></div></div>`;
}
function foodSearchModal(target) {
  st.pick = target;
  modal(`<h2>${target ? 'Añadir alimento' : 'Buscar alimento'}</h2><div class="fields"><div><label for="fq">Buscar (español o inglés)</label><input id="fq" type="search" data-act-input="foodQ" placeholder="p. ej. arroz, pechuga, rice" autocomplete="off"></div><div><label for="fsrc">Fuente</label><select id="fsrc" data-act-change="foodSrc"><option value="todas">BEDCA + USDA + propios</option><option value="BEDCA">BEDCA</option><option value="USDA">USDA SR Legacy</option><option value="Personalizado">Personalizados</option></select></div></div><div id="fres" style="margin-top:10px"><p class="small mute">Escribe al menos 2 letras.</p></div><div class="row" style="margin-top:10px"><button class="ghost" data-act="closeModal">Cerrar</button></div>`);
}
function foodResults() {
  const q = ($('#fq') || {}).value || '', src = ($('#fsrc') || {}).value || 'todas';
  const r = O.searchFoods(q, src);
  const v = x => x == null ? '<span style="color:var(--acc)">ausente</span>' : fx(x, 1);
  $('#fres').innerHTML = r.length ? `<div class="scroll"><table><thead><tr><th>Alimento · fuente</th><th class="num">kcal</th><th class="num">P</th><th class="num">CHO</th><th class="num">G</th><th class="num">Fibra</th><th></th></tr></thead><tbody>${r.map(f => `<tr><td>${esc(f.name)}<br><span class="small mute">${esc(f.source)} · ${esc(f.ref)} · ${esc(f.group)}${f.yield ? ' · factor cocción ' + fx(f.yield, 2) : ''}</span></td><td class="num">${v(f.per100.kcal)}</td><td class="num">${v(f.per100.p)}</td><td class="num">${v(f.per100.cho)}</td><td class="num">${v(f.per100.fat)}</td><td class="num">${v(f.per100.fib)}</td><td>${st.pick ? `<button data-act="pickFood" data-id="${esc(f.id)}">Añadir</button>` : `<button class="ghost" data-act="foodInfo" data-id="${esc(f.id)}">Fuente</button>`}</td></tr>`).join('')}</tbody></table></div><p class="small mute">Valores por 100 g de porción comestible en crudo, tal como los publica la fuente.</p>` : `<p class="small mute">${q.length < 2 ? 'Escribe al menos 2 letras.' : 'Sin resultados.'}</p>`;
}
function foodInfo(id) {
  const f = O.food(id); if (!f) return;
  modal(`<h2>${esc(f.name)}</h2><p class="small">${esc(f.source === 'BEDCA' ? D.SOURCES.bedca.full : f.source === 'USDA' ? D.SOURCES.usda.full : 'Alimento personalizado')} · ${esc(f.ref)}</p><table><thead><tr><th>Nutriente</th><th class="num">por 100 g</th><th>Tipo de valor · cita</th></tr></thead><tbody>${O.NUT.map(k => `<tr><td>${O.NUT_L[k]}</td><td class="num">${f.per100[k] == null ? '<span style="color:var(--acc)">ausente</span>' : fx(f.per100[k], 1)}</td><td class="small">${esc(f.vt[k] || '')} ${esc(f.cit[k] || (f.source === 'USDA' ? 'USDA SR Legacy' : ''))}</td></tr>`).join('')}</tbody></table><p class="small">Porción comestible: ${f.peMissing ? '<b>no publicada</b>' : fx(f.pe * 100) + ' %'}${f.yield ? ' · Factor crudo→cocinado ' + fx(f.yield, 2) + '. ' + esc(f.yieldSrc) : ''}</p><button data-act="closeModal">Cerrar</button>`);
}

// ── Hoy (ficha móvil) ────────────────────────────────────────────────
function vHoy() {
  const a = cur(); if (!a) return '<div class="hoy"><h1>Hoy</h1>' + needAth() + '</div>';
  const v = vigente(a.id), { f } = nextAction(a.id);
  if (!v) return `<div class="hoy"><h1>${esc(a.name)}</h1><div class="empty">Sin plan vigente.</div></div>`;
  const t = O.today(); let d = v.days.find(x => x.date === t), note = '';
  if (!d) { d = v.days.slice().sort((x, y) => Math.abs(O.dayDiff(x.date, t)) - Math.abs(O.dayDiff(y.date, t)))[0]; note = 'Hoy no está en la semana del plan vigente: se muestra el día más cercano.'; }
  const s = d.strategy;
  return `<div class="hoy"><h1>${esc(O.dowName(d.date))} ${esc(d.date.slice(8))}${d.label ? ' · ' + esc(d.label) : ''}</h1><p class="small mute">${esc(a.name)} · plan v${v.version}${note ? ' · ' + note : ''}</p>
  ${(d.sessions || []).map(x => `<p><span class="tag teal">${esc(x.time)}</span> ${esc(x.type)}</p>`).join('')}
  ${d.meals.slice().sort((x, y) => O.toMin(x.time) - O.toMin(y.time)).map(m => `<div class="mealcard"><div class="row between"><span class="t">${esc(m.time)}</span><b>${esc(m.name)}</b></div><p>${m.items.map(it => esc(window.OMZPdf.itemText(it))).join(' · ') || '—'}</p>${m.alternatives ? `<p class="small">Alternativa: ${esc(m.alternatives)}</p>` : ''}</div>`).join('')}
  ${[['Pre', s.pre], ['Intra', s.intra], ['Post', s.post], ['Hidratación', s.hidratacion]].filter(x => x[1]).map(x => `<p><b>${x[0]}:</b> ${esc(x[1])}</p>`).join('')}
  <div class="card soft"><h3>Plan B acordado</h3><p>${esc(v.planB || 'Sin plan B registrado.')}</p></div>
  ${f ? `<div class="card" style="margin-top:10px"><h3>Acción de estas 72 h</h3><p><b>${esc(f.accion)}</b> · ${esc(f.momento)}</p><p class="small">Si no es posible: ${esc(f.alternativa)} · Revisión ${esc(f.fechaRevision)}</p></div>` : ''}
  <div class="row" style="margin-top:10px"><button data-act="copyHoy">Copiar ficha</button></div></div>`;
}

// ── ISAK ─────────────────────────────────────────────────────────────
const ISAK_TABS = [['campo', 'Campo'], ['atlas', 'Atlas'], ['historico', 'Histórico'], ['calidad', 'Calidad · ETM'], ['instrumental', 'Instrumental'], ['protocolo', 'Protocolo'], ['importar', 'Importar']];
function ctxBar() {
  const c = st.ctx, a = cur(), m = O.measure(c.measureId), v = c.valId && S.get(c.valId);
  return `<div class="ctx" aria-label="Contexto de medición"><span>Deportista <b>${esc(a ? a.name : '—')}</b></span><span>Sesión <b>${v ? esc(v.date) : 'nueva'}</b></span><span>Medida <b>${esc(m ? m.name : '—')}</b></span><span>Lado <b>${esc(c.side)}</b></span><span>Unidad <b>${esc(m ? m.unit : '')}</b></span><span>Observador <b>${esc(c.observer)}</b></span><span>Instrumento <b>${esc(instOf(c.instrument).name)}</b></span><span>Protocolo <b>${esc(c.protocol)}</b></span></div>`;
}
function vIsak() {
  return `<div class="row between"><h1>ISAK</h1><span class="small mute">${esc(D.MANUAL.titulo)} · edición: ${esc(D.MANUAL.edicion)}</span></div>
  <div class="subnav" role="tablist">${ISAK_TABS.map(([k, l]) => `<button role="tab" data-act="isakTab" data-k="${k}" aria-pressed="${st.isak === k}">${l}</button>`).join('')}</div>${ctxBar()}
  ${({ campo: vCampo, atlas: vAtlas, historico: vHist, calidad: vCal, instrumental: vInst, protocolo: vProto, importar: vImp })[st.isak]()}`;
}
const STEPS = ['Preparar', 'Palpar y marcar', 'Medir', 'Comprobar', 'Registrar'];
function vCampo() {
  if (!cur()) return needAth();
  const c = st.ctx, m = O.measure(c.measureId);
  return `<div class="steps">${STEPS.map((s, i) => `<button data-act="step" data-i="${i}" aria-pressed="${st.step === i}" class="${i < st.step ? 'done' : ''}"><b>${i + 1}</b>${s}</button>`).join('')}</div>` +
    [stepPrep, stepPalp, stepMed, stepComp, stepReg][st.step](m) +
    `<div class="row" style="margin-top:12px">${st.step ? '<button class="ghost" data-act="step" data-i="' + (st.step - 1) + '">Anterior</button>' : ''}${st.step < 4 ? '<button class="primary" data-act="step" data-i="' + (st.step + 1) + '">Siguiente</button>' : ''}</div>`;
}
function measureOptions(sel) {
  const g = {}; D.measures.forEach(m => (g[m.group] = g[m.group] || []).push(m));
  return Object.entries(g).map(([k, ms]) => `<optgroup label="${esc(k)}">${ms.map(m => `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}</optgroup>`).join('');
}
function stepPrep() {
  const vals = valsOf(st.athleteId).filter(v => !v.import), c = st.ctx;
  return `<div class="card"><div class="fields">
  <div><label for="c_val">Sesión</label><select id="c_val" data-act-change="ctxVal"><option value="">Nueva sesión (hoy)</option>${vals.map(v => `<option value="${esc(v.id)}" ${v.id === c.valId ? 'selected' : ''}>${esc(v.date)} · ${esc(v.observer)}</option>`).join('')}</select></div>
  <div><label for="c_m">Medida</label><select id="c_m" data-act-change="ctxMeasure">${measureOptions(c.measureId)}</select></div>
  <div><label for="c_side">Lado</label><select id="c_side" data-b="side" data-o="ctx">${['Derecho', 'Izquierdo'].map(s => `<option ${c.side === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
  <div><label for="c_obs">Observador</label><input id="c_obs" data-b="observer" data-o="ctx" value="${esc(c.observer)}"></div>
  <div><label for="c_inst">Instrumento</label><select id="c_inst" data-b="instrument" data-o="ctx">${D.instruments.map(i => `<option value="${i.id}" ${c.instrument === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div>
  <div><label for="c_pro">Protocolo</label><select id="c_pro" data-b="protocol" data-o="ctx">${all('proto').concat(D.protocols).map(p => `<option value="${esc(p.id)}" ${c.protocol === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div></div>
  <p class="small mute">Ofrece T3 cuando |T1−T2| supera ${proto().tolPliegues} % en pliegues o ${proto().tolOtros} % en el resto (protocolo activo).</p></div>`;
}
function measureCard(m) {
  const t = D.tecnicaGrupo[m.group] || {};
  return `<div class="card"><h3>${esc(m.name)}</h3><dl class="kv"><dt>Página del manual</dt><dd><span class="tag warn">pendiente</span></dd><dt>Material</dt><dd>${esc(instOf(m.instrument).name)}</dd><dt>Postura</dt><dd>${esc(t.postura)} <span class="tag warn">sin verificar</span></dd><dt>Técnica</dt><dd>${esc(t.tecnica)} <span class="tag warn">sin verificar</span></dd><dt>Errores frecuentes</dt><dd>${(t.errores || []).map(esc).join(' · ') || '—'}</dd><dt>Referencias</dt><dd>${m.landmarks.map(id => { const l = O.landmark(id); return `<button class="ghost" style="min-height:36px;margin:2px" data-act="lmGo" data-id="${esc(id)}">${esc(l ? l.name : id)}</button>`; }).join('') || '—'}</dd></dl></div>`;
}
const ROUTE = [['Acromiale', 'acromiale', 'Palpa el borde superior-lateral del acromion y marca.'], ['Radiale', 'radiale', 'Palpa la cabeza del radio en el borde proximal-lateral y marca.'], ['Punto medio', 'mid_acr_rad', 'Mide acromiale–radiale con el segmómetro y marca la mitad.'], ['Proyección posterior', 'sitio_triceps', 'Proyecta el punto medio a la cara posterior, sobre la parte más posterior del tríceps.'], ['Pliegue y plicómetro', 'sitio_triceps', 'Pliegue vertical, paralelo al eje del brazo; plicómetro perpendicular, a 1 cm de los dedos, lectura a los 2 s.'], ['Guardar T1 y T2', 'sitio_triceps', 'Registra T1, toma la serie completa y registra T2.']];
function routePanel() {
  return `<div class="card soft"><h3>Recorrido tríceps</h3><ol class="small">${ROUTE.map(([t, , d], i) => `<li style="${i === st.atlas.route ? 'font-weight:700' : ''}"><button class="ghost" style="min-height:36px" data-act="routeStep" data-i="${i}" aria-pressed="${i === st.atlas.route}">${t}</button> ${esc(d)}</li>`).join('')}</ol></div>`;
}
function stepPalp(m) {
  return `<div class="two"><div>${atlasBlock()}</div><div>${m.route ? routePanel() : ''}${measureCard(m)}${lmInfoBox()}</div></div>`;
}
function stepMed(m) {
  const c = st.ctx, need = O.needsT3(c.measureId, c.t1, c.t2, proto());
  const inp = k => `<div class="tval"><label for="c_${k}">${k.toUpperCase()} (${m.unit})</label><input id="c_${k}" inputmode="decimal" enterkeyhint="next" data-b="${k}" data-o="ctx" value="${esc(c[k])}"></div>`;
  return `<div class="card"><h3>${esc(m.name)} · lado ${esc(c.side).toLowerCase()}</h3><div class="fields">${inp('t1')}${inp('t2')}${need || c.t3 !== '' ? inp('t3') : ''}</div>${need ? '<p class="flag">La diferencia T1–T2 supera la tolerancia: toma T3.</p>' : ''}<p class="small mute">Cada valor se guarda al salir del campo.</p></div>`;
}
function stepComp(m) {
  const c = st.ctx, d = O.t12(c.t1, c.t2), p = proto(), tol = O.tol(m, p);
  const fin = O.finalValue({ t1: c.t1, t2: c.t2, t3: c.t3 });
  return `<div class="card"><h3>Comprobar</h3>${d ? `<dl class="kv"><dt>Diferencia absoluta</dt><dd class="num" style="text-align:left">${fx(d.abs, 2)} ${m.unit}</dd><dt>Diferencia relativa</dt><dd>${fx(d.rel, 2)} % · denominador: ${esc(d.denom)} ${m.unit}</dd><dt>Tolerancia</dt><dd>${tol} % (${esc(p.name)})</dd><dt>Estado</dt><dd>${d.rel > tol ? (c.t3 !== '' ? '<span class="tag ok">T3 registrada · mediana</span>' : '<span class="tag bad">Requiere T3</span>') : '<span class="tag ok">Dentro de tolerancia</span>'}</dd><dt>Valor final</dt><dd><b>${fx(fin, 2)} ${m.unit}</b> · ${c.t3 !== '' ? 'mediana de 3' : 'media de 2'}</dd></dl>` : '<p class="mute">Faltan T1 y T2.</p>'}</div>`;
}
function stepReg(m) {
  const c = st.ctx, v = c.valId && S.get(c.valId);
  return `<div class="card"><h3>Registrar</h3><p>Se guardará en la sesión ${v ? esc(v.date) : 'nueva de hoy'} de ${esc(cur().name)}: ${esc(m.name)}, lado ${esc(c.side).toLowerCase()}, T1 ${esc(c.t1 || '—')}, T2 ${esc(c.t2 || '—')}${c.t3 !== '' ? ', T3 ' + esc(c.t3) : ''} ${m.unit}, ${esc(instOf(c.instrument).name)}, ${esc(c.observer)}, ${esc(c.protocol)}.</p><button class="primary" data-act="saveMeasure" ${c.t1 === '' || c.t2 === '' ? 'disabled' : ''}>Guardar medida</button>${v ? `<p class="small" style="margin-top:8px">Medidas en esta sesión: ${Object.keys(v.measures).length}</p>` : ''}</div>`;
}
function atlasBlock() {
  if (st.atlas.view2d) return plate2d() + '<button class="ghost" data-act="toggle2d">Probar atlas 3D</button>';
  const L = window.OMZAtlas.LAYERS;
  return `<div class="atlas" id="atlasBox"><div class="atlas-tools"><button data-act="aRot" data-d="-0.4" aria-label="Girar a la izquierda">⟲</button><button data-act="aRot" data-d="0.4" aria-label="Girar a la derecha">⟳</button><button data-act="aZoom" data-k="0.8" aria-label="Acercar">+</button><button data-act="aZoom" data-k="1.25" aria-label="Alejar">−</button><button data-act="aFocus" aria-label="Centrar en el punto">◎</button></div></div>
  <div class="card soft" style="margin-top:8px">${L.map(l => `<div class="layer"><label class="check" style="margin:0"><input type="checkbox" data-act="layerOn" data-id="${l.id}" ${st.atlas.layers[l.id].on ? 'checked' : ''}> ${l.label}</label><span></span><input type="range" min="0" max="1" step="0.05" aria-label="Opacidad ${l.label}" data-act-input="layerOp" data-id="${l.id}" value="${st.atlas.layers[l.id].op}"></div>`).join('')}
  <div class="row"><label for="a_reg" style="margin:0">Región</label><select id="a_reg" data-act-change="region" style="width:auto">${Object.entries(window.OMZAtlas.REGIONS).map(([k, v]) => `<option value="${k}" ${st.atlas.region === k ? 'selected' : ''}>${v}</option>`).join('')}</select><button class="ghost" data-act="toggle2d">Ficha 2D</button></div>
  <div class="legend" style="margin-top:6px"><span><i style="background:#1f6feb"></i>Estructura palpable</span><span><i style="background:#ff7a00"></i>Marca cutánea</span><span><i style="background:#0a8f4e"></i>Sitio de toma</span><span><i style="background:#c2187a"></i>Contacto del instrumento</span></div>
  <p class="small mute">Geometría propia simplificada; Anatomy 3D Atlas solo como referencia visual. Derecha e izquierda se rotulan respecto al sujeto.</p></div>`;
}
function plate2d() {
  const lm = D.landmarks, W = 300, H = 560, X = x => W / 2 - x * 420, Y = y => H - 10 - y * 300;
  const body = `<ellipse cx="${W / 2}" cy="${Y(1.65)}" rx="30" ry="34"/><rect x="${W / 2 - 62}" y="${Y(1.46)}" width="124" height="${Y(0.9) - Y(1.46)}" rx="40"/><rect x="${X(-0.21) - 14}" y="${Y(1.44)}" width="28" height="${Y(0.68) - Y(1.44)}" rx="14"/><rect x="${X(0.21) - 14}" y="${Y(1.44)}" width="28" height="${Y(0.68) - Y(1.44)}" rx="14"/><rect x="${X(-0.09) - 22}" y="${Y(0.92)}" width="44" height="${Y(0.02) - Y(0.92)}" rx="20"/><rect x="${X(0.09) - 22}" y="${Y(0.92)}" width="44" height="${Y(0.02) - Y(0.92)}" rx="20"/>`;
  const col = { estructura: '#1f6feb', marca: '#ff7a00', sitio: '#0a8f4e' };
  return `<div class="plate" id="plate"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Lámina 2D anterior con referencias"><g fill="color-mix(in srgb,currentColor 10%,transparent)" stroke="currentColor" stroke-opacity=".35">${body}</g>${lm.filter(l => l.pos[2] >= -0.02).map(l => `<circle data-act="lmPick" data-id="${l.id}" cx="${X(l.pos[0])}" cy="${Y(l.pos[1])}" r="${l.id === st.atlas.selected ? 7 : 4.5}" fill="${col[l.tipo]}" stroke="#000" stroke-width="${l.id === st.atlas.selected ? 2 : 0}"/>`).join('')}<text x="${X(-0.35)}" y="24" font-size="12" text-anchor="middle" fill="currentColor">Dcha. del sujeto</text><text x="${X(0.35)}" y="24" font-size="12" text-anchor="middle" fill="currentColor">Izda. del sujeto</text></svg></div><div class="row"><button class="ghost" data-act="zoomPlate">Ampliar lámina</button></div><p class="small mute">Vista anterior. Las referencias posteriores (p. ej. sitio del tríceps) se listan al lado.</p>`;
}
function lmInfoBox() { return '<div class="card" id="lmInfo" style="margin-top:10px"></div>'; }
function renderLmInfo() {
  const box = $('#lmInfo'); if (!box) return;
  const l = O.landmark(st.atlas.selected);
  if (!l) { box.innerHTML = '<p class="mute">Toca una referencia.</p>'; return; }
  const ms = D.measures.filter(m => m.landmarks.includes(l.id));
  box.innerHTML = `<h3>${esc(l.name)}</h3><p class="small"><span class="tag">${{ estructura: 'Estructura palpable', marca: 'Marca cutánea', sitio: 'Sitio de toma' }[l.tipo]}</span> · ${esc(l.region)} · lado ${l.pos[0] < -0.02 ? 'derecho del sujeto' : l.pos[0] > 0.02 ? 'izquierdo del sujeto' : 'línea media'}</p><p>${esc(l.estructura)}</p><p class="small">Página del manual: <span class="tag warn">pendiente</span></p>${ms.length ? `<p class="small">Medidas: ${ms.map(m => `<button class="ghost" style="min-height:36px;margin:2px" data-act="useMeasure" data-id="${m.id}">${esc(m.name)}</button>`).join('')}</p>` : ''}`;
}
function vAtlas() {
  const q = st.lmQ || '';
  const list = D.landmarks.filter(l => !q || O.norm(l.name + ' ' + l.region).includes(O.norm(q)));
  return `<div class="two"><div>${atlasBlock()}</div><div>${O.measure(st.ctx.measureId).route ? routePanel() : ''}${lmInfoBox()}<div class="card" style="margin-top:10px"><label for="lmq">Buscar referencia (${D.landmarks.length})</label><input id="lmq" type="search" data-act-input="lmQ" value="${esc(q)}"><div id="lmList" style="max-height:340px;overflow:auto;margin-top:6px">${lmList(list)}</div></div></div></div>`;
}
const lmList = list => list.map(l => `<button class="rowbtn ghost" style="width:100%;justify-content:space-between;margin:3px 0" data-act="lmGo" data-id="${l.id}"><span>${esc(l.name)}</span><span class="small mute">${esc(l.region)}</span></button>`).join('');
function vHist() {
  if (!cur()) return needAth();
  const vals = valsOf(st.athleteId), c = cfg();
  const v = st.valId && S.get(st.valId);
  const series = vals.map(x => ({ date: x.date, s: O.sums(x, c)['Σ8'].value })).filter(x => x.s != null);
  return `<div class="two"><div>${v ? valDetail(v) : '<div class="empty">Elige una valoración.</div>'}</div><div><div class="card list"><h3>Valoraciones (${vals.length})</h3>${vals.slice().reverse().map(x => { const s = O.sums(x, c); return `<button class="rowbtn" data-act="openVal" data-id="${esc(x.id)}" ${x.id === st.valId ? 'style="border-color:var(--teal)"' : ''}><span><b>${esc(x.date)}</b><br><span class="small mute">${esc(x.observer || 'observador ausente')} · ${Object.keys(x.measures).length} medidas</span></span><span>${x.import ? '<span class="tag">Importado</span>' : '<span class="tag ok">Campo</span>'} <span class="small">Σ8 ${s['Σ8'].value != null ? fx(s['Σ8'].value, 1) : '—'}</span></span></button>`; }).join('') || '<p class="mute">Sin valoraciones.</p>'}</div>
  <div class="card" style="margin-top:10px"><h3>Evolución longitudinal Σ8</h3>${series.length > 1 ? spark(series) + `<ul class="small">${series.slice(1).map((x, i) => `<li>${esc(series[i].date)} → ${esc(x.date)}: ${x.s - series[i].s >= 0 ? '+' : ''}${fx(x.s - series[i].s, 1)} mm (${O.dayDiff(x.date, series[i].date)} días)</li>`).join('')}</ul><p class="small mute">Diferencias entre sesiones como evolución, no como error de medida.</p>` : '<p class="mute">Hace falta más de una sesión con Σ8 completo.</p>'}</div></div></div>`;
}
function spark(series) {
  const W = 320, H = 90, xs = series.map((_, i) => 14 + i * (W - 28) / Math.max(1, series.length - 1)), mn = Math.min(...series.map(s => s.s)), mx = Math.max(...series.map(s => s.s)), y = v => H - 18 - (v - mn) / ((mx - mn) || 1) * (H - 36);
  return `<div class="spark"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline fill="none" stroke="var(--teal)" stroke-width="2.5" points="${series.map((s, i) => xs[i] + ',' + y(s.s)).join(' ')}"/>${series.map((s, i) => `<circle cx="${xs[i]}" cy="${y(s.s)}" r="4" fill="var(--teal)"/><text x="${xs[i]}" y="${y(s.s) - 8}" font-size="11" text-anchor="middle" fill="currentColor">${fx(s.s, 1)}</text>`).join('')}</svg></div>`;
}
function valDetail(v) {
  const c = cfg(), s = O.sums(v, c), ts = O.temStatus(v);
  const rows = D.measures.filter(m => v.measures[m.id]).map(m => { const e = v.measures[m.id]; const f = e.status === 'importado' ? e.final : O.finalValue(e); return `<tr><td>${esc(m.name)}</td><td>${esc(e.side || '—')}</td><td class="num">${esc(e.t1 ?? '—')}</td><td class="num">${esc(e.t2 ?? '—')}</td><td class="num">${esc(e.t3 ?? '')}</td><td class="num">${f == null ? '—' : fx(f, 2)}</td><td>${e.status === 'ausente' ? '<span class="tag warn">Dato ausente</span>' : e.status === 'importado' ? '<span class="tag">Importado</span>' : '<span class="tag ok">Medido</span>'}</td></tr>`; }).join('');
  return `<div class="card"><h2>Valoración ${esc(v.date)}</h2>${v.import ? `<div class="card soft"><h3>Procedencia</h3><dl class="kv small"><dt>Archivo</dt><dd>${esc(v.import.file)}</dd><dt>Filas</dt><dd>${esc((v.import.rows || []).join(', '))}</dd><dt>Importado</dt><dd>${esc((v.import.at || '').slice(0, 16).replace('T', ' '))}</dd><dt>Clave</dt><dd>${esc(v.import.key)}</dd><dt>Nombre en origen</dt><dd>${esc(v.import.sourceName)}</dd></dl></div>` : ''}
  <p class="small">Observador: ${esc(v.observer || 'ausente')} · Protocolo: ${esc(v.protocol || 'ausente')} · Configuración de sumas v${c.version}</p>
  <p>${Object.entries(s).map(([k, x]) => `<span class="tag ${x.value == null ? 'warn' : 'teal'}">${k} ${x.value == null ? 'incompleto (faltan ' + x.missing.length + ')' : fx(x.value, 1) + ' mm'}</span>`).join(' ')}</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Medida</th><th>Lado</th><th class="num">T1</th><th class="num">T2</th><th class="num">T3</th><th class="num">Final</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table></div>
  <div class="card soft" style="margin-top:10px"><h3>Qué falta para calcular ETM</h3><p class="small">Pares T1–T2 en esta valoración: <b>${ts.pairs}</b></p><ul class="small">${ts.missing.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>`;
}
function vCal() {
  const vals = all('val'), c = st.cal || (st.cal = { m: 'pl_triceps', obs: OSCAR, obsB: '' }), m = O.measure(c.m), p = proto();
  const intra = O.tem(O.intraPairs(vals, c.m, c.obs, p.id));
  const observers = [...new Set(vals.map(v => v.observer).filter(Boolean))];
  const inter = c.obsB ? O.tem(O.interPairs(vals, c.m, c.obs, c.obsB)) : null;
  const min = cfg().thresholds.minParesETM;
  const refs = all('ref').filter(r => r.measureId === c.m);
  const lastV = valsOf(st.athleteId).filter(v => v.measures[c.m]).pop();
  const temBox = (t, lab) => t ? `<dl class="kv"><dt>Pares</dt><dd>${t.n}${t.n < min ? ` <span class="tag warn">menos de ${min}</span>` : ''}</dd><dt>ETM</dt><dd><b>${fx(t.tem, 3)} ${m.unit}</b></dd><dt>%ETM</dt><dd>${fx(t.rel, 2)} % (media ${fx(t.mean, 2)} ${m.unit})</dd><dt>Fórmula</dt><dd>ETM = √(Σd² / 2n); %ETM = ETM / media × 100</dd></dl>` : `<p class="mute">Sin pares comparables ${lab}.</p>`;
  return `<div class="card"><div class="fields"><div><label for="cal_m">Medida</label><select id="cal_m" data-b="m" data-o="cal">${measureOptions(c.m)}</select></div><div><label for="cal_o">Observador</label><select id="cal_o" data-b="obs" data-o="cal">${observers.map(o => `<option ${o === c.obs ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div><div><label for="cal_o2">Segundo observador</label><select id="cal_o2" data-b="obsB" data-o="cal"><option value="">—</option>${observers.filter(o => o !== c.obs).map(o => `<option ${o === c.obsB ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div></div></div>
  <div class="grid" style="margin-top:12px"><div class="card"><h3>ETM intraobservador</h3><p class="small mute">Pares T1–T2 del mismo observador y protocolo (${esc(p.id)}); se excluyen valores solo importados.</p>${temBox(intra, 'para este observador')}</div>
  <div class="card"><h3>ETM interobservador</h3><p class="small mute">Valores finales de dos observadores, mismo deportista, fecha y protocolo.</p>${c.obsB ? temBox(inter, 'entre ambos observadores') : '<p class="mute">Elige el segundo observador.</p>'}</div>
  <div class="card"><h3>Puntería</h3><p class="small mute">Exige un valor de referencia documentado.</p>${refs.length ? refs.map(r => { const f = lastV ? O.finalValue(lastV.measures[c.m]) : null; return `<p><b>${fx(r.value, 2)} ${m.unit}</b> · ${esc(r.doc)} (${esc(r.date)})${f != null ? `<br>Última medida ${fx(f, 2)} → diferencia <b>${f - r.value >= 0 ? '+' : ''}${fx(f - r.value, 2)} ${m.unit}</b>` : ''}</p>`; }).join('') : '<p class="mute">Sin referencia documentada para esta medida.</p>'}
  <form data-form="ref"><div class="fields"><div><label for="ref_v">Valor (${m.unit})</label><input id="ref_v" name="value" inputmode="decimal" required></div><div><label for="ref_d">Documento de referencia</label><input id="ref_d" name="doc" required placeholder="p. ej. criterio del instructor, curso…"></div></div><button type="submit">Añadir referencia</button></form></div></div>`;
}
function vInst() {
  return `<div class="grid">${D.instruments.map(i => { const x = instOf(i.id); const ms = D.measures.filter(m => m.instrument === i.id); return `<div class="card"><h3>${esc(i.name)}</h3><p class="small">${i.propio ? 'Unidad propia' : 'Instrumental no Cescorf'} · ${ms.length} medidas: ${ms.map(m => esc(m.name)).join(', ') || '—'}</p>
  <form data-form="inst" data-id="${i.id}"><div class="fields"><div><label>Alcance útil (ficha oficial)</label><input name="alcance" value="${esc(x.alcance || '')}" placeholder="pendiente de contrastar"></div><div><label>División de lectura</label><input name="division" value="${esc(x.division || '')}" placeholder="pendiente de contrastar"></div><div><label>Tolerancia publicada</label><input name="tolerancia" value="${esc(x.tolerancia || '')}" placeholder="pendiente de contrastar"></div><div><label>Error observado de mi unidad</label><input name="errorObs" value="${esc(x.errorObs || '')}" placeholder="valor y método"></div><div><label>Fecha de la comprobación</label><input type="date" name="errorFecha" value="${esc(x.errorFecha || '')}"></div><div><label>Ficha oficial (URL)</label><input name="url" value="${esc(x.url || '')}" placeholder="https://"></div></div><button type="submit">Guardar</button></form>${x.url && /^https:\/\//.test(x.url) ? `<p class="small"><a href="${esc(x.url)}" target="_blank" rel="noopener">Abrir ficha oficial</a></p>` : ''}</div>`; }).join('')}</div>`;
}
function vProto() {
  const c = cfg(), hist = all('cfg').sort((a, b) => b.version - a.version);
  const sk = D.measures.filter(m => m.group === 'Pliegues');
  return `<div class="grid"><div class="card"><h3>Protocolos</h3>${all('proto').concat(D.protocols).map(p => `<p><b>${esc(p.name)}</b> (${esc(p.id)})<br><span class="small">Tolerancia pliegues ${p.tolPliegues} % · resto ${p.tolOtros} % · T3: ${esc(p.t3)} · Final: ${esc(p.final)}</span></p>`).join('')}</div>
  <div class="card"><h3>Sumas, umbrales y ecuaciones · v${c.version}</h3><form data-form="cfg">${Object.entries(c.sums).map(([k, ids]) => `<fieldset style="border:1px solid var(--line);border-radius:10px;margin:6px 0"><legend>${esc(k)}</legend>${sk.map(m => `<label class="check" style="margin:2px 0"><input type="checkbox" name="${esc(k)}" value="${m.id}" ${ids.includes(m.id) ? 'checked' : ''}> ${esc(m.name)}</label>`).join('')}</fieldset>`).join('')}
  <div class="fields"><div><label for="th1">Cambio relevante Σ8 (%)</label><input id="th1" name="cambio" inputmode="decimal" value="${c.thresholds.cambioRelevanteSigma8Pct}"></div><div><label for="th2">Pares mínimos para ETM</label><input id="th2" name="minPares" inputmode="numeric" value="${c.thresholds.minParesETM}"></div></div>
  <label for="eq">Ecuaciones (una por línea, texto documentado)</label><textarea id="eq" name="eq" rows="3">${esc((c.equations || []).join('\n'))}</textarea><p class="small mute">No se incluye ninguna ecuación por defecto: añade solo las que tengas documentadas.</p><button type="submit">Guardar como v${c.version + 1}</button></form>${hist.length ? `<details><summary>Versiones (${hist.length + 1})</summary>${hist.map(h => `<p class="small">v${h.version} · ${esc(h.creado)} · ${esc(h.nota || '')}</p>`).join('')}<p class="small">v1 · configuración inicial</p></details>` : ''}</div></div>`;
}
function vImp() {
  const i = st.imp;
  return `<div class="card"><h3>Importar valoraciones (xlsx o csv)</h3><p class="small">Formato largo (Nombre, Fecha, Medida, Final) o ancho (una columna por medida). Los valores se guardan como <b>Importados</b>; las celdas vacías como <b>Dato ausente</b>. Una importación repetida no duplica registros.</p><input type="file" id="impFile" accept=".xlsx,.xls,.csv" data-act-change="impFile"></div>
  ${i ? `<div class="card" style="margin-top:12px"><h3>${esc(i.file)} · ${i.groups.length} valoraciones</h3><p class="small">Integridad antes: ${i.before.ok ? '<span class="tag ok">sin incidencias</span>' : '<span class="tag bad">' + i.before.issues.length + ' incidencias</span>'}</p><div class="scroll"><table><thead><tr><th>Nombre en origen</th><th>Fecha</th><th class="num">Medidas</th><th class="num">Ausentes</th><th>Deportista</th><th>Estado</th></tr></thead><tbody>${i.groups.map((g, k) => { const dup = all('val').some(v => v.import && v.import.key === g.importKey); const ms = Object.values(g.measures); return `<tr><td>${esc(g.name)}</td><td>${esc(g.date)}</td><td class="num">${ms.length}</td><td class="num">${ms.filter(x => x.status === 'ausente').length}</td><td><select data-act-change="impAth" data-k="${k}"><option value="__new">Crear «${esc(g.name)}»</option>${athletes().map(a => `<option value="${esc(a.id)}" ${g.athleteId === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></td><td>${dup ? '<span class="tag">Ya importada · se omite</span>' : '<span class="tag ok">Nueva</span>'}</td></tr>`; }).join('')}</tbody></table></div><button class="primary" data-act="doImport">Importar</button>${i.after ? `<p class="small">Resultado: ${i.added} añadidas, ${i.skipped} omitidas por estar ya importadas. Integridad después: ${i.after.ok ? '<span class="tag ok">sin incidencias</span>' : '<span class="tag bad">' + i.after.issues.map(esc).join(' · ') + '</span>'}</p>` : ''}</div>` : ''}`;
}

// ── Seguimiento ──────────────────────────────────────────────────────
const SEG_TABS = [['revision', 'Revisión'], ['consulta', 'Consulta guiada'], ['entre', 'Entre consultas'], ['mensajes', 'Mensajes']];
function vSeg() {
  const a = cur(); if (!a) return '<h1>Seguimiento</h1>' + needAth();
  return `<h1>Seguimiento · ${esc(a.name)}</h1><div class="subnav">${SEG_TABS.map(([k, l]) => `<button data-act="segTab" data-k="${k}" aria-pressed="${st.seg === k}">${l}</button>`).join('')}</div>` + ({ revision: vRev, consulta: vConsult, entre: vEntre, mensajes: vMsg })[st.seg]();
}
function vRev() {
  const a = cur(), v = vigente(a.id), vals = valsOf(a.id), c = cfg(), segs = byAth('seg').sort((x, y) => y.date.localeCompare(x.date)), fichas = byAth('ficha72').sort((x, y) => y.date.localeCompare(x.date));
  const ex = segs.filter(s => s.type === 'ejecucion').slice(0, 6);
  const sv = vals.map(x => ({ x, s: O.sums(x, c)['Σ8'].value })).filter(o => o.s != null);
  const last2 = sv.slice(-2), ch = last2.length === 2 ? (last2[1].s - last2[0].s) / last2[0].s * 100 : null;
  const single = sv.length === 2 || (sv.length > 2 && Math.sign(sv[sv.length - 1].s - sv[sv.length - 2].s) !== Math.sign(sv[sv.length - 2].s - sv[sv.length - 3].s));
  const f = st.revForm;
  const revs = byAth('rev').sort((x, y) => y.date.localeCompare(x.date));
  return `<div class="side3"><div class="card"><h3>Plan vigente</h3>${v ? `<p><b>v${v.version}</b> · aprobado ${esc((v.approvedAt || '').slice(0, 10))}</p><p class="small">Semana del ${esc(v.days[0].date)}${v.matchDate ? ' · partido ' + esc(v.matchDate) + ' ' + esc(v.kickoff) : ''}</p><p class="small">Media objetivo: ${fx(v.days.reduce((s, d) => s + (+d.targets.kcal || 0), 0) / 7)} kcal · CHO ${fx(v.days.reduce((s, d) => s + (+d.targets.cho || 0), 0) / 7)} g</p>` : '<p class="mute">Sin plan vigente.</p>'}</div>
  <div class="card"><h3>Ejecución reportada</h3>${ex.length ? ex.map(e => `<p class="small"><b>${esc(e.date)}</b> · ${esc(e.adherencia != null ? e.adherencia + ' %' : '')} ${esc(e.note)}</p>`).join('') : '<p class="mute">Sin reportes de ejecución.</p>'}${fichas[0] ? `<p class="small">Acción 72 h (${esc(fichas[0].date)}): ${esc(fichas[0].accion)}</p>` : ''}</div>
  <div class="card"><h3>Evolución ISAK</h3>${sv.length ? sv.slice(-3).map(o => `<p class="small"><b>${esc(o.x.date)}</b> · Σ8 ${fx(o.s, 1)} mm · ${o.x.import ? 'importado' : 'campo'}</p>`).join('') : '<p class="mute">Sin Σ8 completo.</p>'}${ch != null ? `<p class="small">Último cambio ${ch >= 0 ? '+' : ''}${fx(ch, 1)} % (umbral ${c.thresholds.cambioRelevanteSigma8Pct} %)</p>` : ''}${single && ch != null ? '<p class="flag small">Una sola variación antropométrica: revisar antes de cambiar el plan.</p>' : ''}</div></div>
  <form data-form="rev" class="card" style="margin-top:14px"><h3>Registrar revisión</h3><div class="fields"><div><label for="r_date">Fecha</label><input id="r_date" type="date" name="date" value="${O.today()}"></div>
  <div><label for="r_val">Valoración vinculada</label><select id="r_val" name="valId"><option value="">—</option>${vals.slice().reverse().map(x => `<option value="${esc(x.id)}">${esc(x.date)} · ${x.import ? 'importada' : 'campo'}</option>`).join('')}</select></div>
  <div><label for="r_seg">Acción de seguimiento vinculada</label><select id="r_seg" name="fichaId"><option value="">—</option>${fichas.map(x => `<option value="${esc(x.id)}">${esc(x.date)} · ${esc(x.accion)}</option>`).join('')}</select></div>
  <div><label for="r_next">Próxima revisión</label><input id="r_next" type="date" name="nextDate" value="${O.addDays(O.today(), 14)}"></div></div>
  <label for="r_adj">Ajuste nutricional propuesto</label><textarea id="r_adj" name="ajuste">${esc(f.ajuste || '')}</textarea><label for="r_jus">Justificación (obligatoria si hay ajuste)</label><textarea id="r_jus" name="justificacion"></textarea>
  <label class="check"><input type="checkbox" name="aprobado"> Apruebo el ajuste (${esc(OSCAR)})</label><label class="check"><input type="checkbox" name="borrador"> Crear borrador del plan con este ajuste</label>
  <button class="primary" type="submit">Guardar revisión</button></form>
  ${revs.length ? `<div class="card" style="margin-top:12px"><h3>Revisiones (${revs.length})</h3>${revs.map(r => `<details><summary>${esc(r.date)} · ${r.ajuste ? (r.aprobado ? 'ajuste aprobado' : 'ajuste sin aprobar') : 'sin ajuste'}</summary><p class="small">Plan: ${r.planId ? 'v' + esc((S.get(r.planId) || {}).version) : '—'} · Valoración: ${esc((S.get((r.valIds || [])[0]) || {}).date || '—')} · Acción: ${esc((S.get(r.fichaId) || {}).accion || '—')}</p><p class="small">${esc(r.ajuste)}${r.justificacion ? ' · Justificación: ' + esc(r.justificacion) : ''}</p>${(r.avisos || []).map(x => `<p class="small flag">${esc(x)}</p>`).join('')}</details>`).join('')}</div>` : ''}`;
}
const CSTEPS = [['ocurrido', 'Revisar lo ocurrido', '¿Qué pasó desde la última consulta? ¿Qué funcionó y qué no?'], ['barrera', 'Identificar la barrera', 'Situación concreta que lo impidió (horario, logística, apetito, entorno…).'], ['habilidad', 'Practicar una habilidad', 'Qué se ha ensayado en consulta (p. ej. montar un bol de recuperación en 5 min).'], ['accion', 'Acordar una acción', 'Acción concreta, alternativa y momento.'], ['revision', 'Fijar revisión', 'Fecha de revisión de la acción.']];
function vConsult() {
  const c = st.consult, d = c.d, s = CSTEPS[c.step];
  const body = s[0] === 'accion' ? `<label for="cs_acc">Acción</label><input id="cs_acc" data-b="accion" data-o="consult" value="${esc(d.accion || '')}"><label for="cs_alt">Alternativa</label><input id="cs_alt" data-b="alternativa" data-o="consult" value="${esc(d.alternativa || '')}"><label for="cs_mom">Momento</label><input id="cs_mom" data-b="momento" data-o="consult" value="${esc(d.momento || '')}">`
    : s[0] === 'revision' ? `<label for="cs_rev">Fecha de revisión</label><input id="cs_rev" type="date" data-b="fechaRevision" data-o="consult" value="${esc(d.fechaRevision || O.addDays(O.today(), 3))}">`
    : `<label for="cs_${s[0]}">${s[1]}</label><textarea id="cs_${s[0]}" rows="4" data-b="${s[0]}" data-o="consult">${esc(d[s[0]] || '')}</textarea>`;
  const fichas = byAth('ficha72').sort((x, y) => y.date.localeCompare(x.date));
  return `<div class="two"><div><div class="steps">${CSTEPS.map((x, i) => `<button data-act="cStep" data-i="${i}" aria-pressed="${c.step === i}"><b>${i + 1}</b>${x[1]}</button>`).join('')}</div><div class="card"><h3>${s[1]}</h3><p class="small mute">${s[2]}</p>${body}<div class="row" style="margin-top:10px">${c.step ? `<button class="ghost" data-act="cStep" data-i="${c.step - 1}">Anterior</button>` : ''}${c.step < 4 ? `<button class="primary" data-act="cStep" data-i="${c.step + 1}">Siguiente</button>` : `<button class="primary" data-act="saveFicha" ${d.accion ? '' : 'disabled'}>Generar ficha de 72 h</button>`}</div></div></div>
  <div><div class="card soft"><h3>Ficha de 72 horas</h3>${d.accion ? fichaTxt(d).split('\n').map(l => `<p class="small" style="margin:2px 0">${esc(l)}</p>`).join('') : '<p class="mute">Se genera al acordar la acción.</p>'}</div>${fichas.length ? `<div class="card" style="margin-top:10px"><h3>Fichas anteriores</h3>${fichas.map(x => `<p class="small"><b>${esc(x.date)}</b> · ${esc(x.accion)} · revisión ${esc(x.fechaRevision)} <button class="ghost" data-act="copyFicha" data-id="${esc(x.id)}">Copiar</button></p>`).join('')}</div>` : ''}</div></div>`;
}
const fichaTxt = d => `Acción: ${d.accion || ''}\nAlternativa: ${d.alternativa || ''}\nMomento: ${d.momento || ''}\nRevisión: ${d.fechaRevision || O.addDays(O.today(), 3)}\nBarrera trabajada: ${d.barrera || ''}`;
const SEG_TYPES = { oportunidad: 'Oportunidad', accion: 'Acción', barrera: 'Barrera', soporte: 'Soporte', ejecucion: 'Ejecución reportada' };
const SEG_RES = { realizada: 'Acción realizada', no_realizada: 'Acción no realizada', cancelada: 'Oportunidad cancelada', sin_respuesta: 'Falta de respuesta', na: 'No aplica' };
function vEntre() {
  const segs = byAth('seg').sort((x, y) => y.date.localeCompare(x.date));
  const cnt = k => segs.filter(s => s.result === k).length, mins = segs.reduce((s, x) => s + (+x.minutes || 0), 0), solo = segs.filter(s => s.solo === 'si').length, nuevo = segs.filter(s => s.solo && s.solo !== 'na').length;
  const fichas = byAth('ficha72');
  return `<div class="grid"><div class="card"><h3>Resumen</h3><dl class="kv"><dt>Realizadas</dt><dd>${cnt('realizada')}</dd><dt>No realizadas</dt><dd>${cnt('no_realizada')}</dd><dt>Oportunidad cancelada</dt><dd>${cnt('cancelada')}</dd><dt>Falta de respuesta</dt><dd>${cnt('sin_respuesta')}</dd><dt>Minutos de soporte</dt><dd>${mins}</dd><dt>Situación nueva sin ayuda</dt><dd>${solo} de ${nuevo}</dd></dl></div>
  <form class="card" data-form="seg"><h3>Registrar</h3><div class="fields"><div><label for="g_date">Fecha</label><input id="g_date" type="date" name="date" value="${O.today()}"></div><div><label for="g_type">Tipo</label><select id="g_type" name="type">${Object.entries(SEG_TYPES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div><div><label for="g_res">Resultado</label><select id="g_res" name="result">${Object.entries(SEG_RES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div><div><label for="g_min">Minutos de soporte</label><input id="g_min" name="minutes" inputmode="numeric" value="0"></div><div><label for="g_ad">Adherencia (%) si es ejecución</label><input id="g_ad" name="adherencia" inputmode="numeric"></div><div><label for="g_solo">¿Situación nueva resuelta sin ayuda?</label><select id="g_solo" name="solo"><option value="na">No aplica</option><option value="si">Sí</option><option value="no">No</option></select></div><div><label for="g_f">Ficha 72 h</label><select id="g_f" name="fichaId"><option value="">—</option>${fichas.map(x => `<option value="${esc(x.id)}">${esc(x.date)} · ${esc(x.accion)}</option>`).join('')}</select></div></div><label for="g_note">Nota</label><textarea id="g_note" name="note"></textarea><button class="primary" type="submit">Guardar</button></form></div>
  <div class="card" style="margin-top:12px"><h3>Registro (${segs.length})</h3><div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Tipo</th><th>Resultado</th><th class="num">Min</th><th>Sin ayuda</th><th>Nota</th></tr></thead><tbody>${segs.map(s => `<tr><td>${esc(s.date)}</td><td>${esc(SEG_TYPES[s.type])}</td><td>${esc(SEG_RES[s.result])}</td><td class="num">${esc(s.minutes)}</td><td>${esc({ si: 'Sí', no: 'No', na: '—' }[s.solo] || '—')}</td><td>${esc(s.note)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function vMsg() {
  const msgs = byAth('msg').sort((x, y) => (x.fecha || '').localeCompare(y.fecha || ''));
  const STATE = { borrador: 'Borrador', aprobado: 'Aprobado por Óscar', enviado: 'Enviado (manual)' };
  return `<p class="small">Los recordatorios y mensajes no se envían solos: se preparan aquí, Óscar los aprueba y los envía por su canal habitual.</p><form class="card" data-form="msg"><div class="fields"><div><label for="ms_f">Fecha prevista</label><input id="ms_f" type="date" name="fecha" value="${O.addDays(O.today(), 1)}"></div></div><label for="ms_t">Mensaje personalizado</label><textarea id="ms_t" name="text" required></textarea><button class="primary" type="submit">Guardar borrador</button></form>
  <div class="card" style="margin-top:12px"><h3>Mensajes (${msgs.length})</h3>${msgs.map(m => `<div class="meal"><p><b>${esc(m.fecha)}</b> · <span class="tag ${m.status === 'borrador' ? 'warn' : 'ok'}">${STATE[m.status]}</span></p><p>${esc(m.text)}</p><div class="row">${m.status === 'borrador' ? `<button data-act="msgState" data-id="${esc(m.id)}" data-s="aprobado">Aprobar</button>` : ''}${m.status === 'aprobado' ? `<button data-act="copyMsg" data-id="${esc(m.id)}">Copiar texto</button><button data-act="msgState" data-id="${esc(m.id)}" data-s="enviado">Marcar como enviado</button>` : ''}</div></div>`).join('') || '<p class="mute">Sin mensajes.</p>'}</div>`;
}

// ── Datos y permisos ─────────────────────────────────────────────────
function vSettings() {
  const ig = O.integrity(S.all());
  return `<h1>Datos y permisos</h1><div class="grid"><div class="card"><h3>Dónde se guardan</h3><p>Almacenamiento: <b>${esc(S.backend())}</b>.</p><p class="small">En la nube privada, cada registro se guarda en tu espacio personal del artefacto: solo tu cuenta lo lee y escribe. Si compartes la página, otras personas ven la aplicación vacía, no tus deportistas. Informes y exportaciones se generan desde tus datos y se descargan solo cuando lo pides.</p></div>
  <div class="card"><h3>Vínculos entre registros</h3>${ig.ok ? '<p><span class="tag ok">Sin incidencias</span></p>' : `<ul class="small">${ig.issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`}<p class="small">${Object.entries(ig.counts).map(([k, n]) => esc(k) + ' ' + n).join(' · ') || 'Sin registros'}</p></div>
  <div class="card"><h3>Copia y restauración</h3><div class="row"><button data-act="exportJson">Exportar copia (JSON)</button><label class="btn" for="restore" style="border:1px solid var(--teal)">Restaurar copia</label><input type="file" id="restore" accept=".json" data-act-change="restore" hidden></div><p class="small mute">Restaurar añade los registros que no existen y no pisa los existentes.</p></div>
  <div class="card"><h3>Fuentes de composición</h3><p class="small"><b>BEDCA</b>: ${O.dbStatus.bedca} alimentos · ${esc(D.SOURCES.bedca.full)} · <a href="${D.SOURCES.bedca.url}" target="_blank" rel="noopener">bedca.net</a></p><p class="small"><b>USDA</b>: ${O.dbStatus.usda} alimentos · ${esc(D.SOURCES.usda.full)} · <a href="${D.SOURCES.usda.url}" target="_blank" rel="noopener">fdc.nal.usda.gov</a></p><p class="small mute">Cada alimento conserva su identificador de origen, el tipo de valor y la cita por nutriente cuando la fuente la publica.</p></div>
  <div class="card"><h3>Datos sintéticos</h3><div class="row"><button data-act="seed">Cargar datos sintéticos</button><button class="warn" data-act="unseed">Borrar datos sintéticos</button></div></div></div>`;
}

// ── Acciones ─────────────────────────────────────────────────────────
function getPath(o, p) { return p.split('.').reduce((x, k) => x == null ? x : x[k], o); }
function setPath(o, p, v) { const ks = p.split('.'), last = ks.pop(); const t = ks.reduce((x, k) => x[k], o); t[last] = v; }
function objOf(name) { if (name === 'draft') return draftOf(st.athleteId) && S.get(draftOf(st.athleteId).id); return { ctx: st.ctx, consult: st.consult.d, cal: st.cal }[name]; }
async function onBind(el) {
  const name = el.dataset.o, path = el.dataset.b;
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (el.hasAttribute('data-num')) v = v === '' ? '' : Number(String(v).replace(',', '.'));
  if (name === 'ctx' && /^t[123]$/.test(path)) v = el.value === '' ? '' : String(el.value).replace(',', '.');
  if (name === 'draft') {
    const p = objOf('draft'); setPath(p, path, v);
    if (/^days\.\d+\.template$/.test(path)) { const d = getPath(p, path.replace('.template', '')); d.targets = O.targetsFor(v, p.kg); }
    if (/meals\.\d+\.time$/.test(path)) p.flags = (p.flags || []).map(f => f.meal && path.includes('.meals.') && getPath(p, path.replace('.time', '')).id === f.meal ? { ...f, revisado: false, motivo: (f.motivo || '') + ' · hora editada' } : f);
    await save(p); render(); return;
  }
  setPath(objOf(name), path, v);
  if (name === 'ctx') { setSave('Contexto guardado en esta sesión'); if (/^t[123]$/.test(path)) remember('ctx', JSON.stringify(st.ctx)); }
  if (name === 'cal' || (name === 'ctx' && !/^t[123]$/.test(path))) render();
}
const A = {
  closeModal, pickAthlete() { const l = athletes(); modal(`<h2>Deportista</h2>${l.map(a => `<button class="rowbtn" style="width:100%;justify-content:space-between;margin:4px 0;border-color:var(--line);color:var(--ink)" data-act="selAthlete" data-id="${esc(a.id)}"><span>${esc(a.name)}</span><span class="small mute">${esc(sportL(a.sport))}</span></button>`).join('') || '<p class="mute">Sin deportistas.</p>'}<div class="row"><button data-act="newAthlete">Nuevo deportista</button><button class="ghost" data-act="closeModal">Cerrar</button></div>`); },
  selAthlete(e) { st.athleteId = e.dataset.id; remember('ath', st.athleteId); st.day = 0; st.valId = null; st.ctx.valId = null; closeModal(); render(); },
  newAthlete() { athleteForm(); }, editAthlete() { athleteForm(cur()); },
  intake(e) { intakeForm(e.dataset.type); },
  goPlan() { go('planificacion'); }, goRev() { st.seg = 'revision'; go('seguimiento'); },
  openVal(e) { st.valId = e.dataset.id; st.isak = 'historico'; go('isak'); },
  newVal() { st.ctx.valId = null; st.step = 0; st.isak = 'campo'; go('isak'); },
  day(e) { st.day = +e.dataset.i; render(); },
  async draftFromVigente() { const v = vigente(st.athleteId); const p = JSON.parse(JSON.stringify(v)); Object.assign(p, { id: O.uid('plan'), status: 'borrador', version: maxVer() + 1, reason: '', reviewed: false, flags: [], approvedAt: null, approvedBy: null, parentId: v.id, createdAt: new Date().toISOString() }); await save(p, 'Borrador creado'); render(); },
  async tplMeals() { const p = objOf('draft'); const d = p.days[st.day]; const t = D.dayTemplates[d.template]; d.meals = t.meals.map(([name, time]) => ({ id: O.uid('m'), name, time, items: [], alternatives: '' })); await save(p); render(); },
  async addSession(e) { const p = objOf('draft'); p.days[st.day].sessions.push({ type: e.dataset.type, time: '18:00', dur: 60, priority: false }); await save(p); render(); },
  async delSession(e) { const p = objOf('draft'); p.days[st.day].sessions.splice(+e.dataset.i, 1); await save(p); render(); },
  async addMeal() { const p = objOf('draft'); p.days[st.day].meals.push({ id: O.uid('m'), name: 'Nueva comida', time: '12:00', items: [], alternatives: '' }); await save(p); render(); },
  async delMeal(e) { const p = objOf('draft'); p.days[st.day].meals.splice(+e.dataset.m, 1); await save(p); render(); },
  async delItem(e) { const p = objOf('draft'); const ks = e.dataset.p.split('.'); const i = +ks.pop(); getPath(p, ks.join('.')).splice(i, 1); await save(p); render(); },
  addFood(e) { foodSearchModal({ m: +e.dataset.m }); },
  foodBrowser() { foodSearchModal(null); },
  foodInfo(e) { foodInfo(e.dataset.id); },
  async pickFood(e) { const p = objOf('draft'); p.days[st.day].meals[st.pick.m].items.push({ foodId: e.dataset.id, g: 100, state: 'crudo' }); await save(p, 'Alimento añadido'); closeModal(); render(); },
  addRecipe(e) { const m = +e.dataset.m; modal(`<h2>Añadir receta</h2>${O.allRecipes().map(r => { const n = O.itemNut({ recipeId: r.id, servings: 1 }); return `<button class="rowbtn" style="width:100%;justify-content:space-between;margin:4px 0;border-color:var(--line);color:var(--ink)" data-act="pickRecipe" data-id="${esc(r.id)}" data-m="${m}"><span>${esc(r.name)}</span><span class="small">${fx(n.kcal)} kcal</span></button>`; }).join('')}<button class="ghost" data-act="closeModal">Cerrar</button>`); },
  async pickRecipe(e) { const p = objOf('draft'); p.days[st.day].meals[+e.dataset.m].items.push({ recipeId: e.dataset.id, servings: 1 }); await save(p, 'Receta añadida'); closeModal(); render(); },
  exch(e) {
    const p = objOf('draft'), it = getPath(p, e.dataset.p), f = O.food(it.foodId), opts = O.exchangeOptions(it);
    st.exPath = e.dataset.p;
    modal(`<h2>Intercambio de ${esc(f.name)}</h2><p class="small">Se equivale ${O.NUT_L[O.keyMacro(f)].toLowerCase()} (macronutriente que más energía aporta). Efecto sobre el total del día:</p><div class="scroll"><table><thead><tr><th>Alternativa</th><th class="num">g crudo</th><th class="num">Δ kcal</th><th class="num">Δ P</th><th class="num">Δ CHO</th><th class="num">Δ G</th><th></th></tr></thead><tbody>${opts.map(o => { const x = O.exchange(it, o.id); if (!x || x.error) return ''; return `<tr><td>${esc(o.name)}<br><span class="small mute">${esc(o.source)}</span></td><td class="num">${x.newItem.g}</td>${['kcal', 'p', 'cho', 'fat'].map(k => `<td class="num">${x.delta[k] >= 0 ? '+' : ''}${fx(x.delta[k], k === 'kcal' ? 0 : 1)}</td>`).join('')}<td><button data-act="applyEx" data-id="${esc(o.id)}">Usar</button></td></tr>`; }).join('')}</tbody></table></div><button class="ghost" data-act="closeModal">Cerrar</button>`);
  },
  async applyEx(e) { const p = objOf('draft'); const it = getPath(p, st.exPath); const x = O.exchange(it, e.dataset.id); const ks = st.exPath.split('.'); const meal = getPath(p, ks.slice(0, -2).join('.')); const f0 = O.food(it.foodId); meal.alternatives = (meal.alternatives ? meal.alternatives + ' · ' : '') + 'Antes: ' + f0.name + ' ' + it.g + ' g ' + it.state; setPath(p, st.exPath, x.newItem); await save(p, 'Intercambio aplicado'); closeModal(); render(); },
  async applySug(e) { const p = objOf('draft'); const f = p.flags.find(x => x.id === e.dataset.id); const m = p.days[f.day].meals.find(x => x.id === f.meal); m.time = f.sugerida; f.revisado = true; f.accion = 'Movida a ' + f.sugerida; await save(p, m.name + ' → ' + f.sugerida); render(); },
  async flagOk(e) { const p = objOf('draft'); const f = p.flags.find(x => x.id === e.dataset.id); f.revisado = e.checked; await save(p); render(); },
  async publish() {
    const p = objOf('draft'), v = vigente(st.athleteId);
    if ((p.flags || []).some(f => !f.revisado) || !p.reviewed || !(p.reason || '').trim()) return toast('Faltan revisiones o el motivo');
    p.changes = O.diffPlans(v, p); p.status = 'vigente'; p.approvedAt = new Date().toISOString(); p.approvedBy = OSCAR;
    if (v) { v.status = 'archivado'; v.supersededBy = p.id; await save(v); }
    await save(p, 'Plan v' + p.version + ' publicado'); render();
  },
  async discardDraft() { const p = draftOf(st.athleteId); modal(`<h2>Descartar borrador v${p.version}</h2><p>La versión vigente no cambia.</p><div class="row"><button class="warn" data-act="discardOk">Descartar</button><button class="ghost" data-act="closeModal">Cancelar</button></div>`); },
  async discardOk() { await S.del(draftOf(st.athleteId).id); closeModal(); render(); },
  async pdf(e) { const p = S.get(e.dataset.id); await download(`Plan_${cur().name.replace(/\W+/g, '_')}_v${p.version}.pdf`, window.OMZPdf.plan(p, cur()), 'application/pdf'); },
  async pdfDraft() { const p = objOf('draft'); await download(`BORRADOR_${cur().name.replace(/\W+/g, '_')}_v${p.version}.pdf`, window.OMZPdf.plan({ ...p, approvedBy: 'pendiente de aprobación' }, cur()), 'application/pdf'); },
  copyHoy() { copy($('#main').innerText); },
  club() { clubModal('cocina'); }, clubRole(e) { clubModal(e.value); },
  async clubConf(e) { const c = clubRec(); c.conf[e.dataset.id] = e.checked; await save(c); clubModal(st.clubRole); },
  async clubPdf() { const a = cur(); await download(`Club_${a.club.replace(/\W+/g, '_')}_${st.clubRole}.pdf`, window.OMZPdf.club(clubRows(st.clubRole), st.clubRole, a.club), 'application/pdf'); },
  customFood() { modal(`<h2>Alimento personalizado</h2><form data-form="food"><label for="cf_n">Nombre</label><input id="cf_n" name="name" required><label for="cf_src">Procedencia de los datos</label><input id="cf_src" name="origen" required placeholder="p. ej. etiqueta del producto, fecha"><div class="fields">${O.NUT.map(k => `<div><label for="cf_${k}">${O.NUT_L[k]} /100 g</label><input id="cf_${k}" name="${k}" inputmode="decimal" placeholder="vacío = ausente"></div>`).join('')}<div><label for="cf_pe">Porción comestible (%)</label><input id="cf_pe" name="pe" inputmode="decimal" value="100"></div><div><label for="cf_y">Factor crudo→cocinado</label><input id="cf_y" name="yield" inputmode="decimal" placeholder="opcional"></div></div><button class="primary" type="submit">Guardar</button> <button type="button" class="ghost" data-act="closeModal">Cancelar</button></form>`); },
  recipes() { modal(`<h2>Recetas</h2>${O.allRecipes().map(r => { const n = O.itemNut({ recipeId: r.id, servings: 1 }); return `<details><summary>${esc(r.name)} · ${fx(n.kcal)} kcal/ración</summary><ul class="small">${r.ingredients.map(i => `<li>${esc(window.OMZPdf.itemText(i))}</li>`).join('')}</ul><p class="small">P ${fx(n.p)} · CHO ${fx(n.cho)} · G ${fx(n.fat)} · Fibra ${fx(n.fib)}${n.missing.size ? ' · faltan datos' : ''}</p></details>`; }).join('')}${draftOf(st.athleteId) ? `<form data-form="recipeFromMeal"><label for="rf_m">Guardar como receta una comida del día seleccionado</label><select id="rf_m" name="m">${objOf('draft').days[st.day].meals.map((m, i) => `<option value="${i}">${esc(m.time)} ${esc(m.name)}</option>`).join('')}</select><label for="rf_n">Nombre de la receta</label><input id="rf_n" name="name" required><button type="submit">Guardar receta</button></form>` : ''}<button class="ghost" data-act="closeModal">Cerrar</button>`); },
  isakTab(e) { st.isak = e.dataset.k; render(); },
  step(e) { st.step = +e.dataset.i; render(); },
  routeStep(e) { const i = +e.dataset.i; st.atlas.route = i; st.atlas.selected = ROUTE[i][1]; if (i === 5) { st.step = 2; } if (atlasApi) { atlasApi.apply(); atlasApi.focus(st.atlas.selected); } if (i === 5 && st.view === 'isak') { st.isak = 'campo'; } render(); },
  lmGo(e) { st.atlas.selected = e.dataset.id; if (st.isak !== 'campo' || st.step !== 1) st.isak = st.isak === 'campo' ? 'campo' : 'atlas'; if (atlasApi) { atlasApi.apply(); atlasApi.focus(e.dataset.id); renderLmInfo(); } else render(); },
  lmPick(e) { st.atlas.selected = e.dataset.id; render(); },
  useMeasure(e) { st.ctx.measureId = e.dataset.id; st.ctx.instrument = O.measure(e.dataset.id).instrument || st.ctx.instrument; st.ctx.t1 = st.ctx.t2 = st.ctx.t3 = ''; render(); },
  layerOn(e) { st.atlas.layers[e.dataset.id].on = e.checked; atlasApi && atlasApi.apply(); },
  aRot(e) { atlasApi && atlasApi.rotate(+e.dataset.d); }, aZoom(e) { atlasApi && atlasApi.zoom(+e.dataset.k); }, aFocus() { atlasApi && atlasApi.focus(st.atlas.selected); },
  toggle2d() { st.atlas.view2d = !st.atlas.view2d; render(); },
  zoomPlate() { $('#plate').classList.toggle('zoom'); },
  async saveMeasure() {
    const c = st.ctx, a = cur(); let v = c.valId && S.get(c.valId);
    if (!v) { v = { kind: 'val', id: O.uid('val'), athleteId: a.id, date: O.today(), observer: c.observer, protocol: c.protocol, measures: {}, source: 'campo' }; }
    v.measures[c.measureId] = { t1: c.t1, t2: c.t2, t3: c.t3, side: c.side, instrument: c.instrument, observer: c.observer, unit: O.measure(c.measureId).unit, status: 'medido', at: new Date().toISOString() };
    await save(v, 'Medida guardada'); c.valId = v.id; c.t1 = c.t2 = c.t3 = ''; remember('ctx', JSON.stringify(c)); st.step = 0; render();
  },
  async doImport() {
    const i = st.imp; let added = 0, skipped = 0;
    for (const g of i.groups) {
      if (all('val').some(v => v.import && v.import.key === g.importKey)) { skipped++; continue; }
      let aid = g.athleteId;
      if (!aid || aid === '__new') { const ex = athletes().find(x => O.norm(x.name) === O.norm(g.name)); if (ex) aid = ex.id; else { const na = { kind: 'ath', id: O.uid('ath'), name: g.name, sport: 'consulta', kg: '', synthetic: !!i.synthetic }; await save(na); aid = na.id; } g.athleteId = aid; }
      await save({ kind: 'val', id: O.uid('val'), athleteId: aid, date: g.date, observer: g.observer || '', protocol: '', measures: g.measures, source: 'importado', synthetic: !!i.synthetic, import: { file: i.file, rows: g.rows, at: new Date().toISOString(), key: g.importKey, sourceName: g.name } });
      added++;
    }
    i.added = added; i.skipped = skipped; i.after = O.integrity(S.all()); render();
  },
  segTab(e) { st.seg = e.dataset.k; render(); },
  cStep(e) { st.consult.step = +e.dataset.i; render(); },
  async saveFicha() { const d = st.consult.d; await save({ kind: 'ficha72', id: O.uid('f72'), athleteId: st.athleteId, date: O.today(), ...d, fechaRevision: d.fechaRevision || O.addDays(O.today(), 3) }, 'Ficha de 72 h guardada'); st.consult = { step: 0, d: {} }; render(); },
  copyFicha(e) { copy(fichaTxt(S.get(e.dataset.id))); },
  async msgState(e) { const m = S.get(e.dataset.id); m.status = e.dataset.s; if (m.status === 'aprobado') { m.approvedBy = OSCAR; m.approvedAt = new Date().toISOString(); } await save(m); render(); },
  copyMsg(e) { copy(S.get(e.dataset.id).text); },
  async exportJson() { await download('omz-isak-lab-copia-' + O.today() + '.json', JSON.stringify(S.all(), null, 1), 'application/json'); },
  async seed() { await seed(); render(); },
  async unseed() { for (const r of S.all().filter(r => r.synthetic)) await S.del(r.id); if (!cur()) st.athleteId = null; toast('Datos sintéticos borrados'); render(); }
};
const CH = {
  foodSrc() { foodResults(); },
  ctxVal(e) { st.ctx.valId = e.value || null; render(); },
  ctxMeasure(e) { A.useMeasure({ dataset: { id: e.value } }); },
  region(e) { st.atlas.region = e.value; atlasApi && atlasApi.apply(); },
  clubRole(e) { clubModal(e.value); },
  impAth(e) { st.imp.groups[+e.dataset.k].athleteId = e.value; },
  async impFile(e) {
    const f = e.files[0]; if (!f) return;
    const ld = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s); });
    if (!window.XLSX) { try { await ld('https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'); } catch { } }
    if (!window.XLSX) { try { await ld('vendor/xlsx.full.min.js'); } catch { toast('No se pudo cargar el lector de xlsx'); return; } }
    const wb = window.XLSX.read(await f.arrayBuffer(), { cellDates: true });
    const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
    const groups = O.parseRows(rows, f.name);
    groups.forEach(g => { const ex = athletes().find(x => O.norm(x.name) === O.norm(g.name)); g.athleteId = ex ? ex.id : '__new'; });
    st.imp = { file: f.name, groups, before: O.integrity(S.all()), synthetic: /sintetic|synthetic/i.test(f.name) }; render();
  },
  async restore(e) { const f = e.files[0]; if (!f) return; let n = 0; try { for (const r of JSON.parse(await f.text())) { if (r && r.id && r.kind && !S.get(r.id)) { await S.put(r); n++; } } toast(n + ' registros restaurados'); } catch { toast('Archivo no válido'); } render(); }
};
const INP = {
  foodQ() { clearTimeout(INP.t); INP.t = setTimeout(foodResults, 120); },
  lmQ(e) { st.lmQ = e.value; const list = D.landmarks.filter(l => !e.value || O.norm(l.name + ' ' + l.region).includes(O.norm(e.value))); $('#lmList').innerHTML = lmList(list); },
  layerOp(e) { st.atlas.layers[e.dataset.id].op = +e.value; atlasApi && atlasApi.apply(); }
};
const FORMS = {
  async athlete(f, fd) { const id = f.dataset.id; const a = id ? S.get(id) : { kind: 'ath', id: O.uid('ath') }; Object.assign(a, { name: fd.get('name').trim(), sport: fd.get('sport'), club: fd.get('club').trim(), kg: Number(String(fd.get('kg')).replace(',', '.')) || '', sex: fd.get('sex'), birth: fd.get('birth') }); await save(a, 'Ficha guardada'); st.athleteId = a.id; remember('ath', a.id); closeModal(); render(); },
  async intake(f, fd) { const r = { kind: 'intake', id: O.uid('in'), athleteId: st.athleteId, type: f.dataset.type, date: fd.get('date') }; INTAKE_F.forEach(([k]) => r[k] = fd.get(k)); const prev = byAth('intake').sort((x, y) => y.date.localeCompare(x.date))[0]; if (prev) r.cambios = INTAKE_F.filter(([k]) => (prev[k] || '') !== (r[k] || '')).map(([, l]) => l); await save(r, r.cambios ? 'Revisión guardada · ' + r.cambios.length + ' cambios' : 'Consulta guardada'); closeModal(); render(); },
  async newWeek(f, fd) {
    const a = cur(), kg = Number(String(fd.get('kg')).replace(',', '.')) || 70, start = fd.get('start'), mode = fd.get('mode');
    let days;
    if (mode === 'futbol') days = O.footballWeek(start, fd.get('match'), fd.get('kick'), kg);
    else days = Array.from({ length: 7 }, (_, i) => { const d = O.makeDay(O.addDays(start, i), mode === 'hibrido' ? (i % 7 === 6 ? 'descanso' : i % 2 ? 'doble' : 'exigente') : 'suave', kg); if (mode === 'hibrido' && d.template === 'doble') d.sessions = [{ type: 'fuerza', time: '08:00', dur: 75, priority: true }, { type: 'resistencia', time: '18:30', dur: 60, priority: false }]; return d; });
    const p = { kind: 'plan', id: O.uid('plan'), athleteId: a.id, status: 'borrador', version: maxVer() + 1, mode, kg, days, matchDate: mode === 'futbol' ? fd.get('match') : null, kickoff: mode === 'futbol' ? fd.get('kick') : null, flags: [], reason: vigente(a.id) ? '' : 'Plan inicial', createdAt: new Date().toISOString() };
    seedMeals(p); st.day = 0; await save(p, 'Borrador creado'); render();
  },
  async kick(f, fd) { const p = objOf('draft'); const k = fd.get('kick'); if (k === p.kickoff) return; const fl = O.retimeMatch(p, k); await save(p, fl.length + ' avisos a revisar'); st.day = Math.max(0, p.days.findIndex(d => d.date === p.matchDate)); render(); },
  async food(f, fd) { const n = k => { const v = String(fd.get(k) || '').replace(',', '.'); return v === '' ? null : Number(v); }; const r = { kind: 'food', id: O.uid('food'), name: fd.get('name'), group: 'Personalizados', per100: { kcal: n('kcal'), p: n('p'), cho: n('cho'), fat: n('fat'), fib: n('fib') }, pe: (n('pe') || 100) / 100, yield: n('yield'), yieldSrc: n('yield') ? 'Factor introducido por el profesional' : '', source: 'Personalizado', ref: fd.get('origen'), vt: {}, cit: {} }; await save(r, 'Alimento guardado'); syncCustom(); closeModal(); },
  async recipeFromMeal(f, fd) { const m = objOf('draft').days[st.day].meals[+fd.get('m')]; const r = { kind: 'recipe', id: O.uid('rec'), name: fd.get('name'), servings: 1, ingredients: m.items.filter(i => i.foodId).map(i => ({ ...i })) }; await save(r, 'Receta guardada'); syncCustom(); closeModal(); },
  async ref(f, fd) { await save({ kind: 'ref', id: O.uid('ref'), measureId: st.cal.m, value: Number(String(fd.get('value')).replace(',', '.')), doc: fd.get('doc'), date: O.today() }, 'Referencia guardada'); render(); },
  async inst(f, fd) { const r = { kind: 'inst', id: 'inst_' + f.dataset.id }; ['alcance', 'division', 'tolerancia', 'errorObs', 'errorFecha', 'url'].forEach(k => r[k] = fd.get(k)); await save(r, 'Instrumento guardado'); render(); },
  async cfg(f, fd) { const c = cfg(); const sums = {}; Object.keys(c.sums).forEach(k => sums[k] = fd.getAll(k)); await save({ kind: 'cfg', id: O.uid('cfg'), version: c.version + 1, creado: O.today(), sums, thresholds: { cambioRelevanteSigma8Pct: Number(fd.get('cambio')), minParesETM: Number(fd.get('minPares')) }, equations: String(fd.get('eq') || '').split('\n').map(s => s.trim()).filter(Boolean), nota: 'Editada por ' + OSCAR }, 'Configuración v' + (c.version + 1)); render(); },
  async rev(f, fd) {
    const aj = String(fd.get('ajuste') || '').trim(), ju = String(fd.get('justificacion') || '').trim();
    if (aj && !ju) return toast('Añade la justificación del ajuste');
    const vals = valsOf(st.athleteId), c = cfg(), sv = vals.map(x => O.sums(x, c)['Σ8'].value).filter(x => x != null);
    const avisos = []; if (aj && sv.length <= 2) avisos.push('Ajuste basado en una sola variación antropométrica: revisado antes de cambiar el plan.');
    if (aj && !fd.get('aprobado')) avisos.push('Ajuste pendiente de aprobación: no se aplica al plan.');
    const v = vigente(st.athleteId);
    const r = { kind: 'rev', id: O.uid('rev'), athleteId: st.athleteId, date: fd.get('date'), planId: v ? v.id : null, valIds: fd.get('valId') ? [fd.get('valId')] : [], fichaId: fd.get('fichaId') || null, ajuste: aj, justificacion: ju, aprobado: !!fd.get('aprobado'), aprobadoPor: fd.get('aprobado') ? OSCAR : null, nextDate: fd.get('nextDate'), avisos };
    await save(r, 'Revisión guardada');
    if (aj && r.aprobado && fd.get('borrador') && v) {
      if (!draftOf(st.athleteId)) await A.draftFromVigente();
      const d = objOf('draft'), txt = 'Revisión ' + r.date + ': ' + aj + ' · ' + ju;
      d.reason = d.reason ? d.reason + '\n' + txt : txt; d.revIds = (d.revIds || []).concat(r.id); d.reviewed = false; await save(d);
      r.draftId = d.id; await save(r);
    }
    st.revForm = {}; render();
  },
  async seg(f, fd) { const r = { kind: 'seg', id: O.uid('seg'), athleteId: st.athleteId }; ['date', 'type', 'result', 'minutes', 'adherencia', 'solo', 'fichaId', 'note'].forEach(k => r[k] = fd.get(k)); r.minutes = Number(r.minutes) || 0; r.adherencia = r.adherencia === '' ? null : Number(r.adherencia); await save(r, 'Registro guardado'); render(); },
  async msg(f, fd) { await save({ kind: 'msg', id: O.uid('msg'), athleteId: st.athleteId, fecha: fd.get('fecha'), text: fd.get('text'), status: 'borrador' }, 'Borrador guardado'); render(); }
};
const maxVer = () => plansOf(st.athleteId).reduce((m, p) => Math.max(m, p.version || 0), 0);
// Comidas base para empezar a trabajar (editables)
function seedMeals(p) {
  const S_ = D.staples;
  p.days.forEach(d => d.meals.forEach(m => {
    const n = m.name.toLowerCase();
    if (n.includes('desayuno')) m.items = [{ recipeId: 'r_porridge', servings: 1 }];
    else if (n.includes('comida pre')) m.items = [{ foodId: S_.arroz, g: 100, state: 'crudo' }, { foodId: S_.pollo, g: 130, state: 'crudo' }, { foodId: S_.aove, g: 8, state: 'crudo' }];
    else if (n.includes('snack') || n.includes('pre-sesión')) m.items = [{ foodId: S_.platano, g: 150, state: 'bruto' }, { foodId: S_.pan, g: 60, state: 'crudo' }];
    else if (n.includes('post')) m.items = [{ foodId: S_.leche, g: 400, state: 'crudo' }, { foodId: S_.platano, g: 150, state: 'bruto' }];
    else if (n.includes('comida')) m.items = [{ recipeId: 'r_bowl', servings: 1 }];
    else if (n.includes('cena')) m.items = [{ foodId: S_.salmon, g: 150, state: 'bruto' }, { foodId: S_.patata, g: 300, state: 'bruto' }, { foodId: S_.brocoli, g: 150, state: 'crudo' }, { foodId: S_.aove, g: 10, state: 'crudo' }];
    else m.items = [{ foodId: S_.yogur, g: 125, state: 'crudo' }, { foodId: S_.nueces, g: 40, state: 'bruto' }];
  }));
  const md = p.days.find(d => d.date === p.matchDate);
  if (md) Object.assign(md.strategy, { pre: 'Comida rica en CHO 3–4 h antes; snack 60–90 min antes', post: 'CHO + proteína en la hora siguiente', hidratacion: 'Llegar hidratado; reponer según pérdida' });
}
// Club
const clubRec = () => S.get('club_' + O.norm(cur().club).replace(/ /g, '_')) || { kind: 'club', id: 'club_' + O.norm(cur().club).replace(/ /g, '_'), name: cur().club, conf: {}, resp: { cocina: '', delegado: '', staff: '' } };
function clubRows(role) {
  const a = cur(), mates = athletes().filter(x => x.club === a.club), c = clubRec(), R = D.clubRoles[role].fields, rows = [];
  const withPlan = mates.map(m => ({ m, p: vigente(m.id), i: byAth('intake', m.id).sort((x, y) => y.date.localeCompare(x.date))[0] }));
  if (R.includes('cantidades')) { const acc = {}; withPlan.forEach(({ p }) => p && O.shoppingList(p).forEach(x => { acc[x.food.name] = (acc[x.food.name] || 0) + x.buy; })); rows.push({ title: 'Cantidades de compra (semana, todos los planes vigentes)', lines: Object.entries(acc).sort().map(([k, v]) => k + ': ' + fx(v) + ' g') }); }
  if (R.includes('etiquetado') || R.includes('restricciones')) rows.push({ title: 'Etiquetado y restricciones por deportista', lines: withPlan.map(({ m, i }) => m.name + ' · ' + (i && i.restricciones ? i.restricciones : 'sin restricciones registradas')) });
  if (R.includes('horarios')) rows.push({ title: 'Horarios', lines: withPlan.filter(x => x.p).map(({ m, p }) => m.name + ': ' + (p.matchDate ? 'partido ' + p.matchDate + ' ' + p.kickoff + ' · ' : '') + 'plan v' + p.version) });
  if (R.includes('confirmaciones')) rows.push({ title: 'Confirmaciones', lines: withPlan.map(({ m }) => m.name + ': ' + (c.conf[m.id] ? 'confirmado' : 'pendiente')) });
  if (R.includes('responsables')) rows.push({ title: 'Responsables', lines: Object.entries(c.resp).map(([k, v]) => D.clubRoles[k].label + ': ' + (v || 'sin asignar')) });
  return rows;
}
function clubModal(role) {
  st.clubRole = role; const a = cur(), mates = athletes().filter(x => x.club === a.club), c = clubRec();
  modal(`<h2>${esc(a.club)} · resumen operativo</h2><div class="fields"><div><label for="cr">Rol</label><select id="cr" data-act-change="clubRole">${Object.entries(D.clubRoles).map(([k, r]) => `<option value="${k}" ${k === role ? 'selected' : ''}>${r.label}</option>`).join('')}</select></div></div>
  ${clubRows(role).map(r => `<h3 style="margin-top:12px">${esc(r.title)}</h3>${r.lines.map(l => `<p class="small" style="margin:2px 0">${esc(l)}</p>`).join('')}`).join('')}
  <details><summary>Confirmaciones</summary>${mates.map(m => `<label class="check"><input type="checkbox" data-act="clubConf" data-id="${esc(m.id)}" ${c.conf[m.id] ? 'checked' : ''}> ${esc(m.name)}</label>`).join('')}</details>
  <form data-form="clubResp"><details><summary>Responsables</summary>${Object.entries(D.clubRoles).map(([k, r]) => `<label for="rp_${k}">${r.label}</label><input id="rp_${k}" name="${k}" value="${esc(c.resp[k] || '')}">`).join('')}<button type="submit">Guardar responsables</button></details></form>
  <div class="row" style="margin-top:10px"><button class="primary" data-act="clubPdf">PDF para ${esc(D.clubRoles[role].label)}</button><button class="ghost" data-act="closeModal">Cerrar</button></div>`);
}
FORMS.clubResp = async (f, fd) => { const c = clubRec(); Object.keys(c.resp).forEach(k => c.resp[k] = fd.get(k)); await save(c, 'Responsables guardados'); clubModal(st.clubRole); };

// ── Datos sintéticos ─────────────────────────────────────────────────
async function seed() {
  const ids = { A: 'ath_syn_a', B: 'ath_syn_b', C: 'ath_syn_c' };
  const base = [
    { kind: 'ath', id: ids.A, name: 'Jugador sintético A', sport: 'futbol', club: 'Club Demo CF', kg: 74, sex: 'M', synthetic: true },
    { kind: 'ath', id: ids.B, name: 'Atleta híbrida sintética B', sport: 'hibrido', club: '', kg: 62, sex: 'F', synthetic: true },
    { kind: 'ath', id: ids.C, name: 'Jugador sintético C', sport: 'futbol', club: 'Club Demo CF', kg: 69, sex: 'M', synthetic: true }];
  for (const r of base) if (!S.get(r.id)) await S.put(r);
  const t = O.today(), sk = D.measures.filter(m => m.group === 'Pliegues');
  const mk = (id, aid, date, obs, shift, seed) => { let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; const measures = {}; sk.forEach((m, i) => { const v = 6 + i * 1.3 + shift; const t1 = +(v + rnd() * 0.4).toFixed(1), t2 = +(v + rnd() * 0.4 - 0.2).toFixed(1); measures[m.id] = { t1, t2, t3: '', side: 'Derecho', instrument: 'plico', observer: obs, unit: 'mm', status: 'medido' }; }); measures.masa = { t1: 74.2, t2: 74.3, t3: '', side: '—', instrument: 'bascula', unit: 'kg', status: 'medido' }; return { kind: 'val', id, athleteId: aid, date, observer: obs, protocol: 'ISAK-op-v1', measures, source: 'campo', synthetic: true }; };
  const recs = [
    { kind: 'intake', id: 'in_syn_a', athleteId: ids.A, type: 'inicial', date: O.addDays(t, -40), objetivo: 'Mantener masa magra y llegar con energía al partido', fase: 'Competición', entrenos: 'Mar-Vie 11:00 campo; Lun recuperación', competicion: 'Sábado o domingo', horarios: 'Despierta 8:00 · duerme 23:30', preferencias: 'Le gusta el arroz y el pescado', restricciones: 'Sin lactosa en pre-partido', cocina: 'Cocina limitada', barreras: 'Comidas fuera de casa los días de viaje', synthetic: true },
    { kind: 'intake', id: 'in_syn_b', athleteId: ids.B, type: 'inicial', date: O.addDays(t, -20), objetivo: 'Rendimiento en fuerza y carrera', fase: 'Pretemporada', entrenos: 'Fuerza 8:00 · resistencia 18:30', competicion: 'Prueba híbrida en 8 semanas', horarios: 'Trabaja 9–17', preferencias: 'Vegetariana flexible', restricciones: '—', cocina: 'Cocina completa', barreras: 'Poco tiempo entre sesiones', synthetic: true },
    mk('val_syn_a1', ids.A, O.addDays(t, -60), OSCAR, 1.2, 7), mk('val_syn_a2', ids.A, O.addDays(t, -30), OSCAR, 0.6, 11), mk('val_syn_a3', ids.A, O.addDays(t, -2), OSCAR, 0.2, 13),
    mk('val_syn_a3b', ids.A, O.addDays(t, -2), 'Observador 2 (sintético)', 0.35, 17), mk('val_syn_c1', ids.C, O.addDays(t, -10), OSCAR, 0.9, 19),
    { kind: 'ficha72', id: 'f72_syn_a', athleteId: ids.A, date: O.addDays(t, -2), ocurrido: 'Se saltó el post-partido en el viaje', barrera: 'No había comida en el autobús', habilidad: 'Preparar un kit de recuperación', accion: 'Llevar batido y plátano en la bolsa', alternativa: 'Comprar yogur y pan en la gasolinera', momento: 'Al terminar el partido', fechaRevision: O.addDays(t, 1), synthetic: true },
    { kind: 'seg', id: 'seg_syn_1', athleteId: ids.A, date: O.addDays(t, -1), type: 'ejecucion', result: 'realizada', minutes: 5, adherencia: 80, solo: 'na', note: 'Cumplió el plan salvo la cena del viernes', synthetic: true },
    { kind: 'seg', id: 'seg_syn_2', athleteId: ids.A, date: O.addDays(t, -1), type: 'oportunidad', result: 'cancelada', minutes: 0, solo: 'na', note: 'Se suspendió el entreno', synthetic: true },
    { kind: 'seg', id: 'seg_syn_3', athleteId: ids.A, date: t, type: 'accion', result: 'realizada', minutes: 10, solo: 'si', note: 'Resolvió solo la comida del viaje', synthetic: true },
    { kind: 'msg', id: 'msg_syn_1', athleteId: ids.A, fecha: O.addDays(t, 1), text: 'Recuerda llevar el kit de recuperación al partido.', status: 'borrador', synthetic: true }];
  for (const r of recs) if (!S.get(r.id)) await S.put(r);
  if (!st.athleteId || !S.get(st.athleteId)) { st.athleteId = ids.A; remember('ath', ids.A); }
  toast('Datos sintéticos cargados');
}

// ── Eventos ──────────────────────────────────────────────────────────
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) { if (e.target.id === 'modal') closeModal(); return; }
  if (t.tagName === 'INPUT' && t.type === 'checkbox') return;
  const f = A[t.dataset.act]; if (f) { e.preventDefault(); f(t); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.b) return onBind(t);
  if (t.type === 'checkbox' && t.dataset.act && A[t.dataset.act]) return A[t.dataset.act](t);
  if (t.dataset.actChange && CH[t.dataset.actChange]) CH[t.dataset.actChange](t);
});
document.addEventListener('input', e => { const t = e.target; if (t.dataset.actInput && INP[t.dataset.actInput]) INP[t.dataset.actInput](t); });
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); FORMS[f.dataset.form](f, new FormData(f)); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
window.addEventListener('hashchange', route);

async function loadFoods() {
  let got = 0;
  for (const [key, s] of Object.entries(D.SOURCES)) {
    try {
      const r = await fetch(s.file); const reader = r.body.getReader(); const chunks = [];
      for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; st.dbLoad = 'Cargando fuentes… ' + (got / 1048576).toFixed(1) + ' MB'; const e = document.querySelector('[data-dbload]'); if (e) e.textContent = st.dbLoad; }
      const txt = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
      O.registerFoods(JSON.parse(txt), s.label);
    } catch (e) { console.warn(key, e); }
  }
  syncCustom();
  st.dbLoad = `BEDCA ${O.dbStatus.bedca} · USDA ${O.dbStatus.usda} alimentos`;
  render();
}
(async function start() {
  try { const c = JSON.parse(remember('ctx') || 'null'); if (c) Object.assign(st.ctx, c); } catch { }
  route();
  await S.init((b, s) => setSave(b === 'nube privada' ? 'Guardado en nube privada' : 'Guardado en este navegador' + (s.startsWith('sin nube') ? '' : '')));
  syncCustom(); route();
  S.on(() => {});
  loadFoods();
})();
}
