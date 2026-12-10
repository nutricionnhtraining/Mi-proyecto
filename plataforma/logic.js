/* Funciones puras: cálculo nutricional, plan semanal, ISAK, importación, integridad. */
window.OMZ = (() => {
  const D = window.OMZ_DATA;
  const NUT = ['kcal', 'p', 'cho', 'fat', 'fib'];
  const NUT_L = { kcal: 'Energía', p: 'Proteína', cho: 'Carbohidratos', fat: 'Grasa', fib: 'Fibra' };
  const uid = p => p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const r1 = x => Math.round(x * 10) / 10;
  const today = () => { const d = new Date(); return ymd(d); };
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
  const dayDiff = (a, b) => Math.round((parseD(a) - parseD(b)) / 864e5);
  const toMin = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
  const fromMin = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const dowName = s => DOW[parseD(s).getDay()];

  // ── Nutrición ──────────────────────────────────────────────────────
  let customFoods = [];
  let customRecipes = [];
  const DB = new Map();           // id → alimento normalizado (BEDCA, USDA, personalizados)
  const dbStatus = { bedca: 0, usda: 0 };
  function registerFoods(list, src) {
    list.forEach(x => {
      const f = { id: x.id, name: x.name, group: x.group || x.cat || 'Sin grupo', per100: { kcal: x.v.kcal ?? null, p: x.v.p ?? null, cho: x.v.cho ?? null, fat: x.v.fat ?? null, fib: x.v.fib ?? null },
        agua: x.v.agua ?? null, pe: x.pe || 1, peMissing: x.pe === 0, source: src, ref: x.fid ? 'BEDCA f_id ' + x.fid : (x.fdc ? 'FDC ' + x.fdc + (x.ndb ? ' · NDB ' + x.ndb : '') : ''), vt: x.vt || {}, cit: x.cit || {}, eng: x.eng || '' };
      DB.set(f.id, f);
    });
    dbStatus[src === 'BEDCA' ? 'bedca' : 'usda'] = list.length;
    computeYields();
  }
  const DRY_GROUPS = /Cereales|Legumbres|Cereal Grains|Legumes/;
  function computeYields() {
    D.yieldPairs.forEach(([target, rawId, cookedId]) => {
      const t = DB.get(target), a = DB.get(rawId), b = DB.get(cookedId);
      if (!t || !a || !b || a.agua == null || b.agua == null || b.agua >= 100) return;
      const y = Math.round((100 - a.agua) / (100 - b.agua) * 100) / 100;
      if (DRY_GROUPS.test(a.group) && y < 1.5) { t.yield = null; t.yieldSrc = 'Par crudo/cocinado incoherente en la fuente (' + b.name + ': ' + b.agua + ' % de agua): factor no calculado'; return; }
      t.yield = y;
      t.yieldSrc = 'Derivado de la humedad ' + a.source + ': ' + a.name + ' (' + a.agua + ' %) → ' + b.name + ' (' + b.agua + ' %), suponiendo que se conserva la materia seca';
    });
    customFoods.forEach(f => DB.set(f.id, f));
  }
  const setCustom = (foods, recipes) => { customFoods = foods || []; customRecipes = recipes || []; customFoods.forEach(f => DB.set(f.id, f)); };
  const allFoods = () => [...DB.values()];
  const allRecipes = () => D.recipes.concat(customRecipes);
  const food = id => DB.get(id);
  const recipe = id => allRecipes().find(r => r.id === id);
  function searchFoods(q, src, limit = 40) {
    const t = norm(q); if (t.length < 2) return [];
    const words = t.split(' ');
    const out = [];
    for (const f of DB.values()) {
      if (src && src !== 'todas' && f.source !== src) continue;
      const n = norm(f.name + ' ' + (f.eng || ''));
      if (words.every(w => n.includes(w))) { out.push([n.startsWith(words[0]) ? 0 : 1, f.name.length, f]); }
    }
    return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(x => x[2]);
  }

  // gramos de porción comestible en crudo
  function rawGrams(f, g, state) {
    if (!f) return 0;
    if (state === 'cocinado') return f.yield ? g / f.yield : NaN;
    if (state === 'bruto') return g * (f.pe || 1);
    return g;
  }
  const purchaseGrams = (f, raw) => raw / (f.pe || 1);

  function zero() { const o = { missing: new Set() }; NUT.forEach(k => o[k] = 0); return o; }
  function add(a, b) { NUT.forEach(k => a[k] += b[k]); b.missing.forEach(x => a.missing.add(x)); return a; }

  function itemNut(item) {
    const out = zero();
    if (item.recipeId) {
      const r = recipe(item.recipeId);
      if (!r) { out.missing.add('receta ausente'); return out; }
      const k = (item.servings || 1) / (r.servings || 1);
      r.ingredients.forEach(ing => add(out, itemNut({ ...ing, g: ing.g * k })));
      return out;
    }
    const f = food(item.foodId);
    if (!f) { out.missing.add('alimento ausente'); return out; }
    const raw = rawGrams(f, +item.g || 0, item.state);
    if (isNaN(raw)) { out.missing.add(f.name + ' · factor de cocción ausente (use el alimento cocinado de la fuente)'); return out; }
    if (f.peMissing && item.state === 'bruto') out.missing.add(f.name + ' · porción comestible no publicada');
    NUT.forEach(k => {
      const v = f.per100[k];
      if (v == null) out.missing.add(f.name + ' · ' + NUT_L[k]); else out[k] += v * raw / 100;
    });
    return out;
  }
  const mealNut = meal => (meal.items || []).reduce((a, it) => add(a, itemNut(it)), zero());
  const dayNut = day => (day.meals || []).reduce((a, m) => add(a, mealNut(m)), zero());

  // Ingredientes planos (para lista de compra)
  function flatItems(item, mult = 1) {
    if (item.recipeId) {
      const r = recipe(item.recipeId); if (!r) return [];
      const k = (item.servings || 1) / (r.servings || 1) * mult;
      return r.ingredients.flatMap(ing => flatItems(ing, k));
    }
    return [{ ...item, g: (+item.g || 0) * mult }];
  }
  function shoppingList(plan) {
    const acc = {};
    plan.days.forEach(d => d.meals.forEach(m => m.items.forEach(it => flatItems(it).forEach(x => {
      const f = food(x.foodId); if (!f) return;
      const raw = rawGrams(f, x.g, x.state);
      acc[f.id] = acc[f.id] || { food: f, raw: 0, buy: 0 };
      acc[f.id].raw += raw; acc[f.id].buy += purchaseGrams(f, raw);
    }))));
    return Object.values(acc).sort((a, b) => a.food.group.localeCompare(b.food.group) || a.food.name.localeCompare(b.food.name));
  }

  // Intercambio: se equivale el macronutriente que más energía aporta al alimento de origen
  function keyMacro(f) {
    const v = f.per100, e = { p: (v.p || 0) * 4, cho: (v.cho || 0) * 4, fat: (v.fat || 0) * 9 };
    const k = Object.keys(e).sort((a, b) => e[b] - e[a])[0];
    return e[k] > 0 ? k : 'kcal';
  }
  function exchange(item, newFoodId) {
    const f0 = food(item.foodId), f1 = food(newFoodId);
    if (!f0 || !f1) return null;
    const key = keyMacro(f0);
    const raw0 = rawGrams(f0, +item.g, item.state);
    const a = f0.per100[key], b = f1.per100[key];
    if (!a || !b || isNaN(raw0)) return { key, error: 'Sin dato de ' + NUT_L[key] + ' en la fuente: no se puede equivaler' };
    const raw1 = raw0 * a / b;
    const newItem = { foodId: f1.id, g: Math.round(raw1), state: 'crudo' };
    const n0 = itemNut(item), n1 = itemNut(newItem);
    const delta = {}; NUT.forEach(k => delta[k] = n1[k] - n0[k]);
    return { key, newItem, delta, before: n0, after: n1 };
  }
  // Alternativas: mismo grupo y fuente, ordenadas por parecido del reparto energético
  function exchangeOptions(item, limit = 12) {
    const f0 = food(item.foodId); if (!f0) return [];
    const sh = f => { const v = f.per100, t = (v.p || 0) * 4 + (v.cho || 0) * 4 + (v.fat || 0) * 9 || 1; return [(v.p || 0) * 4 / t, (v.cho || 0) * 4 / t, (v.fat || 0) * 9 / t]; };
    const s0 = sh(f0), k = keyMacro(f0);
    return allFoods().filter(f => f.id !== f0.id && f.group === f0.group && f.per100[k])
      .map(f => [sh(f).reduce((a, x, i) => a + Math.abs(x - s0[i]), 0) + 0.5 * Math.abs(Math.log(((f.per100.kcal || 1) / (f0.per100.kcal || 1)))), f]).sort((a, b) => a[0] - b[0]).slice(0, limit).map(x => x[1]);
  }

  // ── Plan semanal ───────────────────────────────────────────────────
  function targetsFor(tplKey, kg) {
    const t = D.dayTemplates[tplKey] || D.dayTemplates.suave;
    const cho = Math.round(t.cho * kg), p = Math.round(t.p * kg), fat = Math.round(t.fat * kg);
    return { kcal: Math.round(cho * 4 + p * 4 + fat * 9), p, cho, fat, fib: 30, base: tplKey + ' · ' + t.cho + '/' + t.p + '/' + t.fat + ' g/kg' };
  }
  function makeDay(date, tplKey, kg) {
    const t = D.dayTemplates[tplKey];
    return { date, template: tplKey, label: '', sessions: [], targets: targetsFor(tplKey, kg),
      strategy: { pre: '', intra: '', post: '', hidratacion: '', suplementacion: '' },
      meals: t.meals.map(([name, time]) => ({ id: uid('m'), name, time, items: [], alternatives: '' })) };
  }
  // Etiquetas MD respecto al partido
  function mdLabel(date, matchDate) {
    if (!matchDate) return '';
    const d = dayDiff(date, matchDate);
    return d === 0 ? 'MD' : (d > 0 ? 'MD+' + d : 'MD' + d);
  }
  const MD_TPL = { '-4': 'exigente', '-3': 'exigente', '-2': 'suave', '-1': 'suave', '0': 'partido', '1': 'recuperacion', '2': 'descanso' };
  function footballWeek(start, matchDate, kickoff, kg) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, i);
      const off = dayDiff(date, matchDate);
      const tpl = MD_TPL[String(off)] || (off < -4 ? 'exigente' : 'descanso');
      const d = makeDay(date, tpl, kg);
      d.label = mdLabel(date, matchDate);
      if (off === 0) d.sessions = [{ type: 'partido', time: kickoff, dur: 105, priority: true }];
      else if (tpl === 'exigente' || tpl === 'suave') d.sessions = [{ type: tpl === 'exigente' ? 'campo exigente' : 'campo suave', time: '11:00', dur: 90, priority: false }];
      days.push(d);
    }
    return days;
  }
  // Ajusta las comidas del día de partido al nuevo horario y devuelve avisos
  function retimeMatch(plan, newKick) {
    const old = plan.kickoff; plan.kickoff = newKick;
    const md = plan.days.find(d => d.date === plan.matchDate);
    if (md) md.sessions.forEach(s => { if (s.type === 'partido') s.time = newKick; });
    plan.flags = matchFlags(plan).map(f => ({ ...f, id: uid('f'), revisado: false, motivo: 'Partido ' + old + ' → ' + newKick }));
    return plan.flags;
  }
  function matchFlags(plan) {
    const out = [];
    if (!plan.matchDate || !plan.kickoff) return out;
    const K = toMin(plan.kickoff), end = K + 105;
    plan.days.forEach((d, di) => {
      const off = dayDiff(d.date, plan.matchDate);
      d.meals.forEach(m => {
        const t = toMin(m.time), n = m.name.toLowerCase();
        if (off === 0) {
          if (n.includes('comida pre')) { const gap = K - t; if (gap < 180 || gap > 240) out.push({ day: di, meal: m.id, msg: m.name + ' a las ' + m.time + ': conviene 3–4 h antes del partido (' + fromMin(K - 240) + '–' + fromMin(K - 180) + ')', sugerida: fromMin(K - 210) }); }
          else if (n.includes('snack pre')) { const gap = K - t; if (gap < 60 || gap > 90) out.push({ day: di, meal: m.id, msg: m.name + ' a las ' + m.time + ': conviene 60–90 min antes (' + fromMin(K - 90) + '–' + fromMin(K - 60) + ')', sugerida: fromMin(K - 75) }); }
          else if (n.includes('post')) { if (t < end || t > end + 60) out.push({ day: di, meal: m.id, msg: m.name + ' a las ' + m.time + ': conviene en la hora siguiente al final (' + fromMin(end) + '–' + fromMin(end + 60) + ')', sugerida: fromMin(end + 20) }); }
          else if (t > K - 60 && t < end) out.push({ day: di, meal: m.id, msg: m.name + ' a las ' + m.time + ' coincide con el partido o su calentamiento', sugerida: n.includes('cena') ? fromMin(end + 60) : '' });
          else if (n.includes('cena') && end > 21 * 60 && t < end + 30) out.push({ day: di, meal: m.id, msg: 'Cena a las ' + m.time + ' antes de terminar el partido: revisar si se une a la recuperación', sugerida: fromMin(end + 60) });
        }
        if (off === 1 && n.includes('desayuno') && end > 22 * 60) out.push({ day: di, meal: m.id, msg: 'Partido tardío: revisar desayuno de MD+1 (sueño y recuperación)', sugerida: '' });
      });
      if (off === 0) { const st = d.strategy; if (st.pre || st.post) out.push({ day: di, meal: null, msg: 'Estrategia pre/post del día de partido: revisar tiempos con el nuevo horario', sugerida: '' }); }
    });
    return out;
  }
  // Híbridos: prioridad fuerza/resistencia dentro del día
  function hybridNotes(day) {
    const s = (day.sessions || []).slice().sort((a, b) => toMin(a.time) - toMin(b.time));
    if (s.length < 2) return [];
    const pr = s.find(x => x.priority);
    const notes = ['Orden: ' + s.map(x => x.type + ' ' + x.time).join(' → ')];
    if (pr) notes.push('Prioridad: ' + pr.type + '. Ajustar pre e intra para llegar con energía a esta sesión.');
    const gap = toMin(s[1].time) - (toMin(s[0].time) + (s[0].dur || 60));
    if (gap < 240) notes.push('Menos de 4 h entre sesiones (' + gap + ' min): recuperación rápida de carbohidrato y proteína entre ambas.');
    return notes;
  }

  function diffPlans(a, b) {
    const out = [];
    if (!a) return ['Primera versión del plan'];
    if (a.kickoff !== b.kickoff) out.push('Hora de partido: ' + (a.kickoff || '—') + ' → ' + (b.kickoff || '—'));
    b.days.forEach((d, i) => {
      const o = a.days[i]; if (!o) { out.push(d.date + ': día nuevo'); return; }
      const tag = dowName(d.date) + ' ' + d.date.slice(5);
      if (o.template !== d.template) out.push(tag + ': plantilla ' + o.template + ' → ' + d.template);
      NUT.forEach(k => { if ((o.targets[k] || 0) !== (d.targets[k] || 0)) out.push(tag + ': objetivo ' + NUT_L[k] + ' ' + o.targets[k] + ' → ' + d.targets[k]); });
      d.meals.forEach(m => {
        const om = o.meals.find(x => x.id === m.id);
        if (!om) { out.push(tag + ': comida nueva «' + m.name + '»'); return; }
        if (om.time !== m.time) out.push(tag + ': ' + m.name + ' ' + om.time + ' → ' + m.time);
        const sig = x => JSON.stringify(x.items);
        if (sig(om) !== sig(m)) out.push(tag + ': cambian alimentos/cantidades en ' + m.name);
      });
      o.meals.forEach(m => { if (!d.meals.find(x => x.id === m.id)) out.push(tag + ': se elimina «' + m.name + '»'); });
      ['pre', 'intra', 'post', 'hidratacion', 'suplementacion'].forEach(k => { if ((o.strategy[k] || '') !== (d.strategy[k] || '')) out.push(tag + ': estrategia ' + k + ' modificada'); });
    });
    return out.length ? out : ['Sin cambios de contenido'];
  }

  // ── ISAK ───────────────────────────────────────────────────────────
  const measure = id => D.measures.find(m => m.id === id);
  const landmark = id => D.landmarks.find(l => l.id === id);
  function tol(m, proto) { return m.unit === 'mm' ? proto.tolPliegues : proto.tolOtros; }
  // Diferencia T1–T2, denominador explícito: media de T1 y T2
  function t12(t1, t2) {
    if (t1 == null || t2 == null || t1 === '' || t2 === '') return null;
    t1 = +t1; t2 = +t2; const mean = (t1 + t2) / 2;
    return { abs: Math.abs(t1 - t2), signed: t2 - t1, mean, rel: mean ? Math.abs(t1 - t2) / mean * 100 : null, denom: 'media(T1,T2) = ' + r1(mean * 100) / 100 };
  }
  function needsT3(mId, t1, t2, proto) {
    const d = t12(t1, t2); if (!d) return false;
    return d.rel > tol(measure(mId), proto);
  }
  function finalValue(e) {
    const v = [e.t1, e.t2, e.t3].filter(x => x !== '' && x != null).map(Number);
    if (e.status === 'importado') return e.final;
    if (v.length === 3) return v.sort((a, b) => a - b)[1];
    if (v.length === 2) return (v[0] + v[1]) / 2;
    return v.length === 1 ? v[0] : null;
  }
  function sums(val, cfg) {
    const out = {};
    Object.entries(cfg.sums).forEach(([k, ids]) => {
      const vals = ids.map(id => { const e = val.measures[id]; return e ? (e.status === 'importado' ? e.final : finalValue(e)) : null; });
      const miss = ids.filter((id, i) => vals[i] == null || vals[i] === '');
      out[k] = miss.length ? { value: null, missing: miss } : { value: vals.reduce((a, b) => a + +b, 0), missing: [] };
    });
    return out;
  }
  // ETM (error técnico de medida) = sqrt(Σd² / 2n); %ETM = ETM / media × 100
  function tem(pairs) {
    const n = pairs.length; if (!n) return null;
    const s = pairs.reduce((a, [x, y]) => a + (x - y) ** 2, 0);
    const mean = pairs.reduce((a, [x, y]) => a + x + y, 0) / (2 * n);
    const t = Math.sqrt(s / (2 * n));
    return { n, tem: t, rel: mean ? t / mean * 100 : null, mean };
  }
  function intraPairs(vals, mId, observer, proto) {
    return vals.filter(v => v.observer === observer && v.protocol === proto && v.measures[mId])
      .map(v => v.measures[mId]).filter(e => e.status !== 'importado' && e.t1 !== '' && e.t2 !== '' && e.t1 != null && e.t2 != null)
      .map(e => [+e.t1, +e.t2]);
  }
  function interPairs(vals, mId, obsA, obsB) {
    const out = [];
    vals.filter(v => v.observer === obsA).forEach(a => {
      const b = vals.find(v => v.observer === obsB && v.athleteId === a.athleteId && v.date === a.date && v.protocol === a.protocol);
      if (!b) return;
      const ea = a.measures[mId], eb = b.measures[mId];
      const fa = ea && finalValue(ea), fb = eb && finalValue(eb);
      if (fa != null && fb != null && ea.status !== 'importado' && eb.status !== 'importado') out.push([+fa, +fb]);
    });
    return out;
  }
  function temStatus(val) {
    const has = Object.values(val.measures).filter(e => e.t1 != null && e.t1 !== '' && e.t2 != null && e.t2 !== '').length;
    const missing = [];
    if (!has) missing.push('Esta valoración no tiene pares T1–T2 (solo valores finales): no aporta pares al ETM intraobservador.');
    if (!val.observer) missing.push('Falta el observador.');
    if (!val.protocol) missing.push('Falta la versión de protocolo.');
    missing.push('Para ETM interobservador hace falta otra valoración del mismo deportista, misma fecha y protocolo, por otro observador.');
    return { pairs: has, missing };
  }

  // ── Importación xlsx (formato largo o ancho) ───────────────────────
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  const ALIASES = (() => {
    const m = {};
    D.measures.forEach(x => { m[norm(x.name)] = x.id; m[norm(x.id)] = x.id; });
    Object.assign(m, { 'body mass': 'masa', 'mass': 'masa', 'stretch stature': 'talla', 'stature': 'talla', 'sitting height': 'talla_sentado', 'arm span': 'envergadura',
      'triceps': 'pl_triceps', 'subscapular': 'pl_subescapular', 'biceps': 'pl_biceps', 'iliac crest': 'pl_cresta', 'supraspinale': 'pl_supraespinal', 'abdominal': 'pl_abdominal', 'front thigh': 'pl_muslo', 'medial calf': 'pl_pantorrilla',
      'arm relaxed': 'pe_brazo_rel', 'arm flexed and tensed': 'pe_brazo_flex', 'waist': 'pe_cintura', 'gluteal': 'pe_cadera', 'hips': 'pe_cadera', 'calf': 'pe_pantorrilla', 'humerus': 'di_humero', 'femur': 'di_femur' });
    return m;
  })();
  const matchMeasure = h => ALIASES[norm(h)] || null;
  // rows: array de objetos (cabecera → valor). Devuelve valoraciones agrupadas por deportista+fecha.
  function parseRows(rows, fileName) {
    const groups = {};
    const keyOf = r => { const ks = Object.keys(r); const f = re => ks.find(k => re.test(norm(k))); return { name: f(/^(nombre|name|athlete|deportista|subject)/), date: f(/^(fecha|date)/), meas: f(/^(medida|measure|variable)/), t1: f(/^t1|trial 1|toma 1/), t2: f(/^t2|trial 2|toma 2/), t3: f(/^t3|trial 3|toma 3/), fin: f(/^(final|valor|value|mean|media)/), obs: f(/^(observador|observer|anthropometrist)/) }; };
    rows.forEach((r, i) => {
      const k = keyOf(r);
      const name = String(r[k.name] || '').trim(); if (!name) return;
      let date = r[k.date]; if (date instanceof Date) date = ymd(date); date = String(date || '').slice(0, 10);
      const gk = name + '|' + date;
      const g = groups[gk] = groups[gk] || { name, date, observer: k.obs ? String(r[k.obs] || '') : '', rows: [], measures: {} };
      g.rows.push(i + 2);
      const put = (mid, fin) => { g.measures[mid] = fin === '' || fin == null ? { status: 'ausente', final: null } : { status: 'importado', final: +fin }; };
      if (k.meas) { const mid = matchMeasure(r[k.meas]); if (mid) put(mid, r[k.fin]); }
      else Object.keys(r).forEach(h => { const mid = matchMeasure(h); if (mid) put(mid, r[h]); });
    });
    return Object.values(groups).map(g => ({ ...g, importKey: hash(fileName + '|' + g.name + '|' + g.date + '|' + JSON.stringify(g.measures)) }));
  }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

  // ── Integridad de vínculos ─────────────────────────────────────────
  function integrity(recs) {
    const by = k => recs.filter(r => r.kind === k);
    const ath = new Set(by('ath').map(a => a.id));
    const issues = [];
    ['intake', 'plan', 'val', 'seg', 'rev', 'ficha72', 'msg'].forEach(k => by(k).forEach(r => { if (!ath.has(r.athleteId)) issues.push(k + ' ' + r.id + ' apunta a un deportista inexistente'); }));
    by('ath').forEach(a => { const v = by('plan').filter(p => p.athleteId === a.id && p.status === 'vigente'); if (v.length > 1) issues.push(a.name + ': ' + v.length + ' planes vigentes'); });
    const keys = {}; by('val').filter(v => v.import).forEach(v => { keys[v.import.key] = (keys[v.import.key] || 0) + 1; });
    Object.entries(keys).forEach(([k, n]) => { if (n > 1) issues.push('Importación duplicada (clave ' + k + ') ×' + n); });
    const ids = new Set(recs.map(r => r.id));
    by('rev').forEach(r => { if (r.planId && !ids.has(r.planId)) issues.push('Revisión ' + r.id + ': plan inexistente'); (r.valIds || []).forEach(v => { if (!ids.has(v)) issues.push('Revisión ' + r.id + ': valoración inexistente'); }); });
    const counts = {}; recs.forEach(r => counts[r.kind] = (counts[r.kind] || 0) + 1);
    return { ok: !issues.length, issues, counts };
  }

  return { DB, dbStatus, registerFoods, searchFoods, keyMacro, norm, NUT, NUT_L, uid, r1, today, ymd, parseD, addDays, dayDiff, toMin, fromMin, dowName, setCustom, allFoods, allRecipes, food, recipe,
    rawGrams, purchaseGrams, itemNut, mealNut, dayNut, shoppingList, exchange, exchangeOptions, targetsFor, makeDay, mdLabel, footballWeek,
    retimeMatch, matchFlags, hybridNotes, diffPlans, measure, landmark, tol, t12, needsT3, finalValue, sums, tem, intraPairs, interPairs, temStatus,
    parseRows, matchMeasure, hash, integrity };
})();
