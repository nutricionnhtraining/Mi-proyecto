/* PDF de entrega con jsPDF (fuente Helvetica: solo caracteres latinos). */
window.OMZPdf = (() => {
  const O = () => window.OMZ;
  const clean = s => String(s == null ? '' : s).replace(/[–—]/g, '-').replace(/Σ/g, 'Suma ').replace(/[→]/g, '->').replace(/[^\x00-\xFF]/g, '');
  function doc() {
    const { jsPDF } = window.jspdf; const d = new jsPDF({ unit: 'mm', format: 'a4' });
    let y = 18; const W = 210, M = 14;
    const api = {
      d, get y() { return y; },
      need(h) { if (y + h > 284) { d.addPage(); y = 18; } },
      h1(t) { api.need(14); d.setFont('helvetica', 'bold'); d.setFontSize(17); d.text(clean(t), M, y); y += 9; },
      h2(t) { api.need(11); d.setFont('helvetica', 'bold'); d.setFontSize(12.5); d.setTextColor(11, 93, 99); d.text(clean(t), M, y); d.setTextColor(0); y += 6.5; },
      p(t, size = 10) { d.setFont('helvetica', 'normal'); d.setFontSize(size); d.splitTextToSize(clean(t), W - 2 * M).forEach(l => { api.need(5); d.text(l, M, y); y += size * 0.45; }); y += 1.5; },
      row(cols, xs, bold) { api.need(6); d.setFont('helvetica', bold ? 'bold' : 'normal'); d.setFontSize(9.5); cols.forEach((c, i) => d.text(clean(c), xs[i], y, xs[i] > 150 ? { align: 'right' } : undefined)); y += 5; },
      rule() { d.setDrawColor(200); d.line(M, y - 3, W - M, y - 3); },
      gap(h = 3) { y += h; }
    };
    return api;
  }
  const fmt = n => Math.round(n);
  function plan(planRec, athlete, opts = {}) {
    const o = O(), P = doc();
    P.h1('Plan nutricional semanal · ' + athlete.name);
    P.p('Versión ' + planRec.version + ' · aprobado por ' + (planRec.approvedBy || '—') + ' el ' + (planRec.approvedAt || '').slice(0, 10) + ' · semana del ' + planRec.days[0].date + (planRec.matchDate ? ' · partido ' + planRec.matchDate + ' ' + planRec.kickoff : ''), 9);
    P.p('Pauta individual revisada y aprobada por el profesional. Los cálculos son una base de trabajo; los valores ausentes en la fuente de composición se indican.', 8.5);
    planRec.days.forEach(d => {
      const n = o.dayNut(d);
      P.h2(o.dowName(d.date) + ' ' + d.date + (d.label ? ' · ' + d.label : '') + ' · ' + (window.OMZ_DATA.dayTemplates[d.template] || {}).label);
      P.p('Objetivo: ' + d.targets.kcal + ' kcal · P ' + d.targets.p + ' g · CHO ' + d.targets.cho + ' g · G ' + d.targets.fat + ' g · Plan: ' + fmt(n.kcal) + ' kcal · P ' + fmt(n.p) + ' · CHO ' + fmt(n.cho) + ' · G ' + fmt(n.fat) + ' · Fibra ' + fmt(n.fib) + (n.missing.size ? ' (faltan datos: ' + [...n.missing].slice(0, 3).join(', ') + ')' : ''), 8.5);
      d.meals.forEach(m => {
        P.row([m.time, m.name, m.items.map(it => itemText(it)).join(' · ') || '—'], [14, 30, 70], false);
        if (m.alternatives) P.p('   Alternativa: ' + m.alternatives, 8.5);
      });
      const s = d.strategy; const st = [['Pre', s.pre], ['Intra', s.intra], ['Post', s.post], ['Hidratación', s.hidratacion], ['Suplementación', s.suplementacion]].filter(x => x[1]);
      if (st.length) P.p(st.map(x => x[0] + ': ' + x[1]).join(' · '), 8.5);
      P.gap(1);
    });
    const recs = new Set(); planRec.days.forEach(d => d.meals.forEach(m => m.items.forEach(it => it.recipeId && recs.add(it.recipeId))));
    if (recs.size) { P.h2('Recetas'); recs.forEach(id => { const r = o.recipe(id); if (!r) return; P.p(r.name + ' (' + r.servings + ' ración): ' + r.ingredients.map(i => itemText(i)).join(', '), 9); }); }
    P.h2('Lista de la compra (peso de compra, semana)');
    o.shoppingList(planRec).forEach(x => P.row([x.food.group, x.food.name, fmt(x.buy) + ' g'], [14, 50, 196]));
    if (planRec.competition || planRec.matchDate) { P.h2('Indicaciones de competición'); P.p(planRec.competition || 'Seguir los horarios del día de partido y la estrategia pre/post indicada.'); }
    if (planRec.planB) { P.h2('Plan B acordado'); P.p(planRec.planB); }
    const Sx = window.OMZ_DATA.SOURCES; P.p('Fuentes de composición: ' + Sx.bedca.full + ' (bedca.net) y ' + Sx.usda.full + ' (fdc.nal.usda.gov). Valores por 100 g de porción comestible; los datos ausentes en la fuente se indican.', 8);
    return P.d.output('arraybuffer');
  }
  function itemText(it) {
    const o = O();
    if (it.recipeId) { const r = o.recipe(it.recipeId); return (r ? r.name : 'receta') + ' x' + (it.servings || 1); }
    const f = o.food(it.foodId); return (f ? f.name : '?') + ' ' + it.g + ' g ' + ({ crudo: 'crudo', cocinado: 'cocinado', bruto: 'bruto' }[it.state] || '');
  }
  function club(rows, role, club) {
    const P = doc(); const R = window.OMZ_DATA.clubRoles[role];
    P.h1('Resumen operativo · ' + club + ' · ' + R.label);
    P.p('Generado ' + O().today() + '. Contiene solo la información que corresponde al rol ' + R.label + '.', 9);
    rows.forEach(r => { P.h2(r.title); r.lines.forEach(l => P.p(l, 9.5)); });
    return P.d.output('arraybuffer');
  }
  return { plan, club, itemText };
})();
