const { chromium, devices } = require('playwright');
const fs = require('fs'); const URL = 'http://localhost:8765/';
const out = []; const log = (...a) => { const s = a.join(' '); out.push(s); console.log(s); };
const ok = (c, m) => log(c ? 'PASS' : 'FAIL', m);
async function run(ctxOpts, tag) {
  const b = await chromium.launch(); const ctx = await b.newContext({ ...ctxOpts, acceptDownloads: true }); const p = await ctx.newPage(); p.setDefaultTimeout(15000);
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const shot = n => p.screenshot({ path: `${tag}_${n}.png`, fullPage: false });
  await p.goto(URL + '#deportistas'); await p.waitForFunction(() => /BEDCA \d+/.test(document.body.innerText) || document.querySelector('[data-act=seed]'), null, { timeout: 15000 }).catch(() => {});
  await p.click('[data-act=seed]'); await p.waitForTimeout(500);
  // 1 · Semana de fútbol
  await p.goto(URL + '#planificacion'); await p.waitForSelector('text=/BEDCA 969/', { timeout: 20000 });
  await p.click('form[data-form=newWeek] button[type=submit]'); await p.waitForSelector('text=Aprobar y publicar');
  await shot('1a_borrador');
  const k0 = await p.inputValue('#kick'); await p.fill('#kick', '21:00'); await p.click('form[data-form=kick] button');
  await p.waitForSelector('text=/Comidas y estrategias a revisar \\(\\d+ pendientes\\)/');
  const flagsTxt = await p.innerText('.card:has-text("Comidas y estrategias a revisar")'); const nflags = (flagsTxt.match(/Revisado/g) || []).length;
  ok(nflags > 0, `1 cambio de hora ${k0}→21:00 genera ${nflags} avisos`);
  await shot('1b_avisos');
  const pubDisabled = await p.isDisabled('[data-act=publish]'); ok(pubDisabled, '1 no se puede publicar con avisos pendientes');
  for (let i = 0; i < 12 && await p.locator('[data-act=applySug]').count(); i++) { await p.locator('[data-act=applySug]').first().click(); await p.waitForTimeout(300); }
  for (let i = 0; i < 12 && await p.locator('input[data-act=flagOk]:not(:checked)').count(); i++) { await p.locator('input[data-act=flagOk]:not(:checked)').first().click(); await p.waitForTimeout(300); }
  ok(await p.locator('input[data-act=flagOk]:not(:checked)').count() === 0, '1 todos los avisos revisados');
  const md = await p.innerText('.chips [aria-pressed=true]'); log('  día abierto:', md.replace(/\n/g, ' '));
  const times = await p.$$eval('.meal-h input[type=time]', a => a.map(x => x.value)); log('  horas MD:', times.join(' '));
  await p.fill('#p_reason', 'Plan inicial de la semana · partido movido a las 21:00'); await p.press('#p_reason', 'Tab');
  await p.waitForTimeout(200); await p.click('#approveOk'); await p.waitForTimeout(300);
  ok(!(await p.isDisabled('[data-act=publish]')), '1 publicar habilitado tras revisar avisos, motivo y aprobación');
  await p.click('[data-act=publish]'); await p.waitForSelector('text=/Vigente v1/');
  ok(true, '1 plan v1 publicado');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=pdf]')]);
  const pdfPath = `${tag}_plan_v1.pdf`; await dl.saveAs(pdfPath); const pdf = fs.readFileSync(pdfPath);
  ok(pdf.slice(0, 5).toString() === '%PDF-' && pdf.length > 3000, `1 PDF descargado (${pdf.length} bytes)`);
  // 2 · Cambio de ración, intercambio y lista de compra
  await p.click('[data-act=draftFromVigente]'); await p.waitForSelector('text=Aprobar y publicar v2');
  await p.click('.chips button >> nth=0');
  const totalBefore = await p.innerText('.meter >> nth=0');
  const shopBefore = await p.innerText('.card:has-text("Lista de la compra")');
  const g = p.locator('.item input[aria-label=Gramos]').first(); const nameItem = await p.locator('.item .nm').first().innerText();
  const g0 = await g.inputValue(); await g.fill(String(Number(g0) + 50)); await g.press('Tab'); await p.waitForTimeout(400);
  const totalAfter = await p.innerText('.meter >> nth=0');
  ok(totalBefore !== totalAfter, `2 recálculo al cambiar ración (${nameItem.split('\n')[0]} ${g0}→${Number(g0) + 50} g): «${totalBefore.replace(/\n/g, ' ')}» → «${totalAfter.replace(/\n/g, ' ')}»`);
  await p.click('details:has-text("Lista de la compra") summary'); const shopAfter = await p.innerText('.card:has-text("Lista de la compra")');
  ok(shopBefore !== shopAfter, '2 la lista de compra cambia con la ración');
  await p.locator('[data-act=exch]').first().click(); await p.waitForSelector('#modal:not([hidden]) table');
  const exRow = await p.locator('#modal tbody tr').first().innerText(); log('  intercambio:', exRow.replace(/\s+/g, ' '));
  await shot('2a_intercambio');
  await p.locator('#modal [data-act=applyEx]').first().click(); await p.waitForTimeout(400);
  const alt = (await p.$$eval('.meal input[id^=alt_]', a => a.map(x => x.value))).find(v => /Antes:/.test(v)) || ''; ok(/Antes:/.test(alt), '2 intercambio aplicado y anotado como alternativa: ' + alt);
  const totalEx = await p.innerText('.meter >> nth=0'); log('  total tras intercambio:', totalEx.replace(/\n/g, ' '));
  // 3 · Tríceps del atlas a T2
  await p.goto(URL + '#isak'); await p.click('[data-act=isakTab][data-k=campo]'); await p.selectOption('#c_m', 'pl_triceps');
  await p.click('[data-act=step][data-i="1"]'); await p.waitForSelector('#atlasBox canvas', { timeout: 10000 });
  for (let i = 0; i < 5; i++) { await p.click(`[data-act=routeStep][data-i="${i}"]`); await p.waitForTimeout(250); }
  const sel = () => p.$eval('.atlas-labels [data-sel]', e => e.textContent + '@' + e.style.transform);
  const s0 = await sel(); await shot('3a_atlas_piel');
  for (const l of ['organos', 'musculo', 'adiposo', 'piel']) await p.click(`input[data-act=layerOn][data-id=${l}]`);
  await p.waitForTimeout(300); const s1 = await sel(); await shot('3b_atlas_esqueleto');
  for (const l of ['organos', 'musculo', 'adiposo', 'piel']) await p.click(`input[data-act=layerOn][data-id=${l}]`);
  await p.waitForTimeout(300); const s2 = await sel();
  ok(s0 === s1 && s1 === s2 && s0.startsWith('Sitio pliegue tríceps'), `3 punto y cámara se mantienen al pasar de piel a esqueleto y volver (${s0})`);
  await p.click('[data-act=routeStep][data-i="5"]'); await p.waitForSelector('#c_t1');
  await p.fill('#c_t1', '10.2'); await p.press('#c_t1', 'Tab'); await p.fill('#c_t2', '10.4'); await p.press('#c_t2', 'Tab');
  const im = await p.getAttribute('#c_t1', 'inputmode'); ok(im === 'decimal', '3 teclado numérico en T1/T2 (inputmode=decimal)');
  await p.click('[data-act=step][data-i="3"]'); const comp = await p.innerText('.card:has-text("Comprobar")'); log('  comprobar:', comp.replace(/\n/g, ' · '));
  ok(/denominador: media\(T1,T2\)/.test(comp), '3 diferencia relativa con denominador explícito');
  await p.click('[data-act=step][data-i="4"]'); await p.click('[data-act=saveMeasure]'); await p.waitForTimeout(400);
  const ctxT = await p.innerText('.ctx'); ok(/Sesión \d{4}-\d{2}-\d{2}/.test(ctxT.replace(/\n/g, ' ')), '3 T1 y T2 guardados en la sesión: ' + ctxT.replace(/\n/g, ' '));
  // 4 · Importación sin duplicados
  await p.click('[data-act=isakTab][data-k=importar]');
  await p.setInputFiles('#impFile', __dirname + '/Individual_Measurements_sintetico.xlsx'); await p.waitForSelector('[data-act=doImport]');
  await p.click('[data-act=doImport]'); await p.waitForSelector('text=/Resultado: 2 añadidas/');
  await p.setInputFiles('#impFile', __dirname + '/Individual_Measurements_sintetico.xlsx'); await p.waitForSelector('text=Ya importada · se omite');
  await p.click('[data-act=doImport]'); await p.waitForSelector('text=/Resultado: 0 añadidas, 2 omitidas/');
  const integ = await p.innerText('text=/Integridad después/'); ok(/sin incidencias/.test(integ), '4 reimportación: 0 añadidas, 2 omitidas, ' + integ);
  await p.click('[data-act=pickAthlete]'); await p.click('#modal >> text=Jugadora sintetica D'); await p.click('[data-act=isakTab][data-k=historico]');
  await p.locator('[data-act=openVal]').first().click(); await p.waitForSelector('text=Procedencia');
  const vd = await p.innerText('.two > div >> nth=0'); 
  ok(/Individual_Measurements_sintetico\.xlsx/.test(vd) && /Dato ausente/.test(vd) && /Importado/.test(vd), '4 valoración importada conserva procedencia, Importado y Dato ausente');
  ok(/Qué falta para calcular ETM/.test(vd) && /no tiene pares T1–T2/.test(vd), '4 muestra qué falta para ETM');
  const nVals = (await p.$$('[data-act=openVal]')).length; ok(nVals === 1, '4 una sola valoración para D (sin repeticiones)');
  await shot('4_importada');
  // 5 · Revisión que conecta plan, acción y valoración
  await p.click('[data-act=pickAthlete]'); await p.click('#modal >> text=Jugador sintético A');
  await p.goto(URL + '#seguimiento'); await p.waitForSelector('form[data-form=rev]');
  const valOpt = await p.$$eval('#r_val option', o => o.map(x => x.value).filter(Boolean)); await p.selectOption('#r_val', valOpt[0]);
  const fOpt = await p.$$eval('#r_seg option', o => o.map(x => x.value).filter(Boolean)); await p.selectOption('#r_seg', fOpt[0]);
  await p.fill('#r_adj', 'Subir CHO de MD-1 en 40 g'); await p.fill('#r_jus', 'Llega con fatiga al final del partido según ejecución reportada');
  await p.click('form[data-form=rev] input[name=aprobado]'); await p.click('form[data-form=rev] input[name=borrador]');
  await p.click('form[data-form=rev] button[type=submit]'); await p.waitForSelector('text=/Revisiones \\(1\\)/');
  await p.click('details:has-text("ajuste aprobado") summary'); const rv = await p.innerText('details:has-text("ajuste aprobado")');
  ok(/Plan: v\d/.test(rv) && /Valoración: \d{4}/.test(rv) && /Acción: Llevar batido/.test(rv), '5 revisión vinculada: ' + rv.replace(/\n/g, ' · '));
  await shot('5_revision');
  await p.goto(URL + '#planificacion'); const dr = await p.innerText('#p_reason'); ok(/Revisión .*Subir CHO/.test(await p.inputValue('#p_reason')), '5 borrador creado con el motivo de la revisión');
  await p.goto(URL + '#ajustes'); const integ2 = await p.innerText('.card:has-text("Vínculos entre registros")'); ok(/Sin incidencias/.test(integ2), '5 integridad: ' + integ2.replace(/\n/g, ' '));
  await p.goto(URL + '#hoy'); await p.waitForTimeout(300); await shot('6_hoy'); const hoy = await p.innerText('main'); ok(/Plan B acordado/.test(hoy), '5 ficha de hoy disponible');
  await p.reload(); await p.waitForTimeout(800); await p.goto(URL + '#isak'); await p.click('[data-act=isakTab][data-k=historico]'); const hist = await p.innerText('main'); ok(/Valoraciones \(\d+\)/.test(hist), '5 histórico persiste tras recargar');
  ok(errs.length === 0, 'sin errores de consola ' + JSON.stringify(errs));
  await b.close();
}
(async () => {
  const which = process.argv[2] || 'desk';
  if (which === 'desk') await run({ viewport: { width: 1280, height: 900 } }, 'desk');
  else await run({ ...devices['iPhone 13'] }, 'iphone');
  fs.writeFileSync(which + '_result.txt', out.join('\n'));
})().catch(e => { console.error('ERROR', e); process.exit(1); });
