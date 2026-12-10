/* Catálogos estáticos de OMZ · ISAK Lab.
   Todo lo que no se ha contrastado con su fuente lleva verificado:false y se muestra como «pendiente». */
window.OMZ_DATA = (() => {
  // Fuentes de composición: BEDCA (foods-bedca.json) y USDA FoodData Central SR Legacy (foods-usda.json).
  // Se cargan al abrir la app. Aquí solo se fijan los alimentos base que usan plantillas y recetas.
  const SOURCES = {
    bedca: { label: 'BEDCA', full: 'Base de Datos Española de Composición de Alimentos (AESAN)', url: 'https://www.bedca.net/bdpub/', file: 'foods-bedca.json' },
    usda: { label: 'USDA', full: 'USDA FoodData Central · SR Legacy (abril 2018)', url: 'https://fdc.nal.usda.gov/', file: 'foods-usda.json' }
  };
  const staples = {
    arroz: 'bedca_2660', pasta: 'usda_169736', avena: 'bedca_1010', pan: 'bedca_2160', quinoa: 'bedca_1083',
    patata: 'bedca_2403', boniato: 'bedca_731', lentejas: 'bedca_1065', garbanzos: 'bedca_1020',
    pollo: 'usda_171077', ternera: 'bedca_1029', pavo: 'bedca_2287', salmon: 'bedca_2626', merluza: 'bedca_2347',
    atun: 'bedca_2133', huevo: 'bedca_2127', leche: 'bedca_916', yogur: 'bedca_2530', requeson: 'bedca_2517',
    platano: 'bedca_2245', manzana: 'bedca_2231', naranja: 'bedca_2235', fresa: 'bedca_2225', datil: 'bedca_2224',
    tomate: 'bedca_2421', brocoli: 'bedca_1177', espinaca: 'bedca_861', aove: 'bedca_2544', nueces: 'bedca_2202',
    aguacate: 'bedca_2216', miel: 'bedca_2643', isotonica: 'bedca_2430', whey: 'usda_173177'
  };
  const S = staples;
  // Factor crudo→cocinado derivado de la humedad de un par crudo/cocinado publicado (asume conservación de materia seca).
  // [alimento al que se aplica, crudo de referencia, cocinado de referencia]. BEDCA publica «Arroz, hervido» y
  // «Lenteja, hervida» con humedad de producto seco (4,1 % y 9,3 %): para esos dos se usa el par de USDA.
  const yieldPairs = [
    [S.arroz, 'usda_169756', 'usda_168935'], [S.pasta, S.pasta, 'usda_169737'], [S.patata, S.patata, 'bedca_2404'],
    [S.lentejas, 'usda_172420', 'usda_172421'], [S.garbanzos, S.garbanzos, 'bedca_2192'], [S.pollo, S.pollo, 'usda_171477'],
    [S.salmon, S.salmon, 'bedca_2628'], [S.brocoli, S.brocoli, 'bedca_2372']
  ];
  const foods = []; // alimentos personalizados se guardan como registros
  const recipes = [
    { id: 'r_bowl', name: 'Bol de arroz con pollo y brócoli', servings: 1, ingredients: [
      { foodId: S.arroz, g: 90, state: 'crudo' }, { foodId: S.pollo, g: 150, state: 'crudo' },
      { foodId: S.brocoli, g: 150, state: 'crudo' }, { foodId: S.aove, g: 10, state: 'crudo' }] },
    { id: 'r_porridge', name: 'Porridge de avena con plátano', servings: 1, ingredients: [
      { foodId: S.avena, g: 70, state: 'crudo' }, { foodId: S.leche, g: 250, state: 'crudo' },
      { foodId: S.platano, g: 150, state: 'bruto' }, { foodId: S.miel, g: 10, state: 'crudo' }] },
    { id: 'r_pasta', name: 'Pasta con atún y tomate', servings: 1, ingredients: [
      { foodId: S.pasta, g: 100, state: 'crudo' }, { foodId: S.atun, g: 80, state: 'crudo' },
      { foodId: S.tomate, g: 150, state: 'bruto' }, { foodId: S.aove, g: 8, state: 'crudo' }] }
  ];

  // Intercambios: se equivale el macronutriente que más energía aporta al alimento de origen.

  // Plantillas de día: base de trabajo (g/kg), no prescripción. Óscar revisa y aprueba.
  const dayTemplates = {
    descanso:      { label: 'Descanso', cho: 3, p: 1.8, fat: 1.1, meals: [['Desayuno','08:30'],['Comida','14:00'],['Merienda','17:30'],['Cena','21:00']] },
    suave:         { label: 'Sesión suave', cho: 4, p: 1.8, fat: 1.0, meals: [['Desayuno','08:00'],['Comida','14:00'],['Merienda','17:30'],['Cena','21:00']] },
    exigente:      { label: 'Sesión exigente', cho: 6, p: 1.9, fat: 1.0, meals: [['Desayuno','08:00'],['Pre-sesión','10:00'],['Post-sesión','12:30'],['Comida','14:30'],['Cena','21:00']] },
    doble:         { label: 'Doble sesión', cho: 7, p: 2.0, fat: 1.0, meals: [['Desayuno','07:30'],['Post-sesión 1','11:00'],['Comida','13:30'],['Pre-sesión 2','16:30'],['Post-sesión 2','20:00'],['Cena','21:30']] },
    partido:       { label: 'Partido', cho: 7, p: 1.8, fat: 0.9, meals: [['Desayuno','09:00'],['Comida pre-partido','13:00'],['Snack pre-partido','16:30'],['Post-partido','20:00'],['Cena','21:30']] },
    viaje:         { label: 'Viaje', cho: 5, p: 1.8, fat: 1.0, meals: [['Desayuno','08:00'],['Comida en ruta','13:30'],['Merienda','17:30'],['Cena','21:00']] },
    recuperacion:  { label: 'Recuperación', cho: 5, p: 2.0, fat: 1.0, meals: [['Desayuno','09:00'],['Comida','14:00'],['Merienda','17:30'],['Cena','21:00']] }
  };

  // ── ISAK ──────────────────────────────────────────────────────────────
  const MANUAL = { titulo: 'Manual ISAK – A5 apaisado', edicion: 'No consultada en esta versión (archivo no localizado)', verificado: false };
  const instruments = [
    { id: 'paq60', name: 'Paquímetro Cescorf 60 cm', marca: 'Cescorf', propio: true },
    { id: 'paq21', name: 'Paquímetro Cescorf 21 cm', marca: 'Cescorf', propio: true },
    { id: 'plico', name: 'Plicómetro clínico compacto Cescorf', marca: 'Cescorf', propio: true },
    { id: 'estad', name: 'Estadiómetro de bolsillo Cescorf', marca: 'Cescorf', propio: true },
    { id: 'segm', name: 'Segmómetro Cescorf', marca: 'Cescorf', propio: true },
    { id: 'cinta', name: 'Cinta antropométrica', marca: 'Pendiente', propio: false },
    { id: 'bascula', name: 'Báscula', marca: 'Pendiente', propio: false }
  ];
  const M = (id, name, group, unit, instrument, landmarks = [], extra = {}) =>
    ({ id, name, group, unit, instrument, landmarks, pagina: null, verificado: false, ...extra });
  const measures = [
    M('masa', 'Masa corporal', 'Básicas', 'kg', 'bascula'),
    M('talla', 'Talla (estatura en estiramiento)', 'Básicas', 'cm', 'estad', ['vertex']),
    M('talla_sentado', 'Talla sentado', 'Básicas', 'cm', 'estad', ['vertex']),
    M('envergadura', 'Envergadura', 'Básicas', 'cm', 'segm', ['dactylion']),
    M('pl_triceps', 'Pliegue tríceps', 'Pliegues', 'mm', 'plico', ['acromiale','radiale','mid_acr_rad','sitio_triceps'], { route: true }),
    M('pl_subescapular', 'Pliegue subescapular', 'Pliegues', 'mm', 'plico', ['subscapulare','sitio_subescapular']),
    M('pl_biceps', 'Pliegue bíceps', 'Pliegues', 'mm', 'plico', ['mid_acr_rad','sitio_biceps']),
    M('pl_cresta', 'Pliegue cresta ilíaca', 'Pliegues', 'mm', 'plico', ['iliocristale','sitio_cresta']),
    M('pl_supraespinal', 'Pliegue supraespinal', 'Pliegues', 'mm', 'plico', ['iliospinale','sitio_supraespinal']),
    M('pl_abdominal', 'Pliegue abdominal', 'Pliegues', 'mm', 'plico', ['omphalion','sitio_abdominal']),
    M('pl_muslo', 'Pliegue muslo frontal', 'Pliegues', 'mm', 'plico', ['inguinale','patellare','sitio_muslo']),
    M('pl_pantorrilla', 'Pliegue pantorrilla medial', 'Pliegues', 'mm', 'plico', ['sitio_pantorrilla']),
    M('pe_cabeza', 'Perímetro cabeza', 'Perímetros', 'cm', 'cinta', ['glabella']),
    M('pe_cuello', 'Perímetro cuello', 'Perímetros', 'cm', 'cinta'),
    M('pe_brazo_rel', 'Perímetro brazo relajado', 'Perímetros', 'cm', 'cinta', ['mid_acr_rad']),
    M('pe_brazo_flex', 'Perímetro brazo flexionado y contraído', 'Perímetros', 'cm', 'cinta'),
    M('pe_antebrazo', 'Perímetro antebrazo', 'Perímetros', 'cm', 'cinta'),
    M('pe_muneca', 'Perímetro muñeca', 'Perímetros', 'cm', 'cinta', ['stylion']),
    M('pe_torax', 'Perímetro tórax mesoesternal', 'Perímetros', 'cm', 'cinta', ['mesosternale']),
    M('pe_cintura', 'Perímetro cintura (mínima)', 'Perímetros', 'cm', 'cinta'),
    M('pe_cadera', 'Perímetro cadera (glúteo máximo)', 'Perímetros', 'cm', 'cinta'),
    M('pe_muslo1', 'Perímetro muslo (1 cm bajo glúteo)', 'Perímetros', 'cm', 'cinta', ['gluteal_fold']),
    M('pe_muslo_medio', 'Perímetro muslo medio', 'Perímetros', 'cm', 'cinta', ['trochanterion','tibiale_laterale']),
    M('pe_pantorrilla', 'Perímetro pantorrilla (máxima)', 'Perímetros', 'cm', 'cinta'),
    M('pe_tobillo', 'Perímetro tobillo (mínimo)', 'Perímetros', 'cm', 'cinta', ['sphyrion']),
    M('lo_acr_rad', 'Longitud acromial-radial', 'Longitudes', 'cm', 'segm', ['acromiale','radiale']),
    M('lo_rad_sty', 'Longitud radial-estiloidea', 'Longitudes', 'cm', 'segm', ['radiale','stylion']),
    M('lo_sty_dac', 'Longitud medioestiloidea-dactilar', 'Longitudes', 'cm', 'segm', ['mid_stylion','dactylion']),
    M('lo_ilioesp', 'Altura ilioespinal', 'Longitudes', 'cm', 'segm', ['iliospinale']),
    M('lo_trocanter', 'Altura trocantérea', 'Longitudes', 'cm', 'segm', ['trochanterion']),
    M('lo_troc_tib', 'Longitud trocantéreo-tibial lateral', 'Longitudes', 'cm', 'segm', ['trochanterion','tibiale_laterale']),
    M('lo_tib_lat', 'Altura tibial lateral', 'Longitudes', 'cm', 'segm', ['tibiale_laterale']),
    M('lo_tib_med', 'Longitud tibial medial-maleolar', 'Longitudes', 'cm', 'segm', ['tibiale_mediale','sphyrion']),
    M('lo_pie', 'Longitud del pie', 'Longitudes', 'cm', 'paq21', ['akropodion','pternion']),
    M('di_biacromial', 'Diámetro biacromial', 'Diámetros', 'cm', 'paq60', ['acromiale']),
    M('di_torax_t', 'Diámetro tórax transverso', 'Diámetros', 'cm', 'paq60', ['mesosternale']),
    M('di_torax_ap', 'Diámetro tórax anteroposterior', 'Diámetros', 'cm', 'paq60', ['mesosternale']),
    M('di_biiliocrestal', 'Diámetro biiliocrestal', 'Diámetros', 'cm', 'paq60', ['iliocristale']),
    M('di_humero', 'Diámetro húmero biepicondilar', 'Diámetros', 'cm', 'paq21'),
    M('di_femur', 'Diámetro fémur biepicondilar', 'Diámetros', 'cm', 'paq21'),
    M('di_muneca', 'Diámetro biestiloideo (muñeca)', 'Diámetros', 'cm', 'paq21', ['stylion']),
    M('di_tobillo', 'Diámetro bimaleolar (tobillo)', 'Diámetros', 'cm', 'paq21', ['sphyrion']),
    M('m43', 'Medida 43 · pendiente de identificar en el Manual A5', 'Pendientes', 'cm', null)
  ];
  measures.forEach(m => { m.tolPct = m.unit === 'mm' ? 5 : (m.unit === 'kg' ? 1 : 1); });

  // Ficha de técnica: texto general de trabajo. Todo pendiente de cotejar con el Manual A5.
  const tecnicaGrupo = {
    Pliegues: { postura: 'De pie, relajado, brazos a los lados.', tecnica: 'Pinzar con pulgar e índice en el sitio marcado, pliegue paralelo a la orientación indicada; aplicar el plicómetro a 1 cm de los dedos, perpendicular al pliegue, y leer a los 2 s.', errores: ['Pinzar demasiado lejos o cerca de la marca', 'Leer antes de 2 s o tras demasiado tiempo', 'Incluir músculo en el pliegue', 'Plicómetro inclinado respecto al pliegue'] },
    Perímetros: { postura: 'De pie, relajado.', tecnica: 'Técnica de manos cruzadas, cinta perpendicular al eje del segmento, sin comprimir la piel.', errores: ['Cinta no perpendicular', 'Compresión de tejidos', 'Lectura con la cinta torcida'] },
    Longitudes: { postura: 'De pie, segmento en posición anatómica.', tecnica: 'Segmómetro entre las marcas indicadas, paralelo al eje del segmento.', errores: ['Marcas mal localizadas', 'Segmómetro no paralelo al segmento'] },
    'Diámetros': { postura: 'Según medida.', tecnica: 'Ramas del paquímetro sobre los puntos óseos con presión firme.', errores: ['Presión insuficiente', 'Ramas no alineadas con los puntos'] },
    'Básicas': { postura: 'Según medida.', tecnica: 'Seguir el protocolo del manual.', errores: ['Calzado o ropa', 'Plano de Frankfort incorrecto'] },
    Pendientes: { postura: 'Pendiente', tecnica: 'Pendiente', errores: [] }
  };

  // 35 referencias. pos: coordenadas del modelo (x: + izquierda del sujeto, y: altura en m, z: + anterior).
  // tipo: estructura (palpable), marca (cutánea), sitio (de toma).
  const L = (id, name, region, tipo, pos, estructura = '') => ({ id, name, region, tipo, pos, estructura, pagina: null, verificado: false });
  const landmarks = [
    L('vertex', 'Vertex', 'Cabeza', 'estructura', [0, 1.76, 0], 'Punto más alto del cráneo en plano de Frankfort'),
    L('glabella', 'Glabela', 'Cabeza', 'estructura', [0, 1.66, 0.095], 'Punto medio entre cejas'),
    L('orbitale', 'Orbitale', 'Cabeza', 'estructura', [-0.032, 1.635, 0.08], 'Borde inferior de la órbita'),
    L('tragion', 'Tragion', 'Cabeza', 'estructura', [-0.075, 1.64, 0.0], 'Escotadura superior del trago'),
    L('acromiale', 'Acromiale', 'Brazo', 'estructura', [-0.205, 1.44, 0.0], 'Borde superior-lateral del acromion'),
    L('radiale', 'Radiale', 'Brazo', 'estructura', [-0.235, 1.12, 0.0], 'Borde proximal-lateral de la cabeza del radio'),
    L('mid_acr_rad', 'Punto medio acromial-radial', 'Brazo', 'marca', [-0.243, 1.28, 0.0], 'Mitad de la distancia acromiale–radiale'),
    L('sitio_triceps', 'Sitio pliegue tríceps', 'Brazo', 'sitio', [-0.24, 1.28, -0.045], 'Proyección posterior del punto medio, sobre la parte más posterior del tríceps'),
    L('sitio_biceps', 'Sitio pliegue bíceps', 'Brazo', 'sitio', [-0.24, 1.28, 0.045], 'Proyección anterior del punto medio'),
    L('stylion', 'Stylion', 'Antebrazo', 'estructura', [-0.26, 0.86, 0.0], 'Punto distal de la apófisis estiloides del radio'),
    L('mid_stylion', 'Mid-stylion', 'Antebrazo', 'marca', [-0.255, 0.855, 0.02], 'Punto medio anterior de la muñeca'),
    L('dactylion', 'Dactylion', 'Mano', 'estructura', [-0.27, 0.66, 0.0], 'Punta del dedo medio'),
    L('subscapulare', 'Subscapulare', 'Tronco', 'estructura', [-0.09, 1.2, -0.11], 'Ángulo inferior de la escápula'),
    L('sitio_subescapular', 'Sitio pliegue subescapular', 'Tronco', 'sitio', [-0.11, 1.18, -0.11], '2 cm en línea oblicua desde subscapulare'),
    L('mesosternale', 'Mesosternale', 'Tronco', 'estructura', [0, 1.28, 0.115], 'Punto medio del esternón a nivel de la 4.ª articulación condroesternal'),
    L('xiphoidale', 'Xiphoidale', 'Tronco', 'estructura', [0, 1.19, 0.115], 'Extremo inferior del esternón'),
    L('omphalion', 'Omphalion', 'Tronco', 'estructura', [0, 1.02, 0.11], 'Centro del ombligo'),
    L('sitio_abdominal', 'Sitio pliegue abdominal', 'Tronco', 'sitio', [-0.05, 1.02, 0.105], '5 cm a la derecha del omphalion'),
    L('iliocristale', 'Iliocristale', 'Pelvis', 'estructura', [-0.15, 1.04, 0.0], 'Punto más lateral de la cresta ilíaca'),
    L('sitio_cresta', 'Sitio pliegue cresta ilíaca', 'Pelvis', 'sitio', [-0.152, 1.055, 0.01], 'Inmediatamente superior a iliocristale'),
    L('iliospinale', 'Iliospinale', 'Pelvis', 'estructura', [-0.11, 0.96, 0.09], 'Espina ilíaca anterosuperior'),
    L('sitio_supraespinal', 'Sitio pliegue supraespinal', 'Pelvis', 'sitio', [-0.12, 1.03, 0.08], 'Intersección de la línea iliospinale–axila anterior con la horizontal de iliocristale'),
    L('trochanterion', 'Trochanterion', 'Muslo', 'estructura', [-0.17, 0.9, 0.0], 'Punto más superior del trocánter mayor'),
    L('inguinale', 'Pliegue inguinal (punto medio)', 'Muslo', 'marca', [-0.095, 0.85, 0.08], 'Punto medio del pliegue inguinal'),
    L('gluteal_fold', 'Pliegue glúteo', 'Muslo', 'marca', [-0.095, 0.82, -0.08], 'Pliegue glúteo'),
    L('patellare', 'Patellare', 'Rodilla', 'estructura', [-0.095, 0.5, 0.07], 'Borde superior de la rótula'),
    L('sitio_muslo', 'Sitio pliegue muslo frontal', 'Muslo', 'sitio', [-0.095, 0.675, 0.085], 'Punto medio entre inguinal y patellare'),
    L('tibiale_laterale', 'Tibiale laterale', 'Rodilla', 'estructura', [-0.135, 0.47, 0.0], 'Borde superior del cóndilo lateral de la tibia'),
    L('tibiale_mediale', 'Tibiale mediale', 'Rodilla', 'estructura', [-0.055, 0.47, 0.0], 'Borde superior del cóndilo medial de la tibia'),
    L('sitio_pantorrilla', 'Sitio pliegue pantorrilla medial', 'Pierna', 'sitio', [-0.05, 0.36, 0.0], 'Cara medial a nivel del perímetro máximo'),
    L('sphyrion', 'Sphyrion tibiale', 'Tobillo', 'estructura', [-0.06, 0.08, 0.0], 'Punto distal del maléolo medial'),
    L('pternion', 'Pternion', 'Pie', 'estructura', [-0.09, 0.02, -0.06], 'Punto más posterior del talón'),
    L('akropodion', 'Akropodion', 'Pie', 'estructura', [-0.1, 0.02, 0.19], 'Punta del dedo más largo del pie'),
    L('mid_tibia', 'Punto medio de la tibia', 'Pierna', 'marca', [-0.095, 0.28, 0.05], 'Mitad tibiale mediale–sphyrion · pendiente'),
    L('ref35', 'Referencia 35 · pendiente de identificar en el Manual A5', 'Pendiente', 'marca', [0, 0.95, -0.1], 'Pendiente')
  ];

  const protocols = [
    { id: 'ISAK-op-v1', name: 'ISAK · protocolo operativo v1', tolPliegues: 5, tolOtros: 1, t3: 'Si |T1−T2| supera la tolerancia', final: 'Media de 2 · mediana de 3', creado: '2026-12-10' }
  ];
  const sumConfigs = [
    { id: 'sum-v1', version: 1, creado: '2026-12-10',
      sums: { 'Σ6': ['pl_triceps','pl_subescapular','pl_supraespinal','pl_abdominal','pl_muslo','pl_pantorrilla'],
              'Σ8': ['pl_triceps','pl_subescapular','pl_biceps','pl_cresta','pl_supraespinal','pl_abdominal','pl_muslo','pl_pantorrilla'] },
      thresholds: { cambioRelevanteSigma8Pct: 5, minParesETM: 20 },
      equations: [] }
  ];

  const clubRoles = {
    cocina: { label: 'Cocina', fields: ['cantidades', 'etiquetado', 'restricciones'] },
    delegado: { label: 'Delegado', fields: ['confirmaciones', 'horarios'] },
    staff: { label: 'Cuerpo técnico', fields: ['horarios', 'responsables', 'confirmaciones'] }
  };

  return { SOURCES, staples, yieldPairs, foods, recipes, dayTemplates, MANUAL, instruments, measures, tecnicaGrupo, landmarks, protocols, sumConfigs, clubRoles };
})();
