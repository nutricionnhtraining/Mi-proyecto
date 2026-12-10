/* Atlas 3D de cinco capas con geometría propia (primitivas). x+ = izquierda del sujeto; el sujeto mira a +z. */
window.OMZAtlas = (() => {
  const LAYERS = [
    { id: 'esqueleto', label: 'Esqueleto', color: 0xeae4d3, scale: 0.32, op: 1 },
    { id: 'organos', label: 'Órganos', color: 0xb5485a, scale: 1, op: 1 },
    { id: 'musculo', label: 'Músculo', color: 0xa8322d, scale: 0.8, op: 1 },
    { id: 'adiposo', label: 'Adiposo subcutáneo', color: 0xf1c95b, scale: 0.92, op: 0.55 },
    { id: 'piel', label: 'Piel', color: 0xd9a988, scale: 1, op: 0.35 }
  ];
  const REGIONS = { todo: 'Todo el cuerpo', cabeza: 'Cabeza y cuello', tronco: 'Tronco y pelvis', brazo_d: 'Brazo derecho', brazo_i: 'Brazo izquierdo', pierna_d: 'Pierna derecha', pierna_i: 'Pierna izquierda' };
  const SEG = [];
  const seg = (region, a, b, r, sx = 1, sz = 1) => SEG.push({ region, a, b, r, sx, sz });
  seg('cabeza', [0, 1.62, 0], [0, 1.68, 0], 0.095, 0.95, 1.05);
  seg('cabeza', [0, 1.48, 0], [0, 1.56, 0], 0.055);
  seg('tronco', [0, 1.1, 0], [0, 1.34, 0], 0.15, 1.15, 0.72);
  seg('tronco', [0, 0.93, 0], [0, 1.03, 0], 0.15, 1.05, 0.75);
  [[-1, '_d'], [1, '_i']].forEach(([s, k]) => {
    seg('brazo' + k, [s * 0.2, 1.43, 0], [s * 0.24, 1.13, 0], 0.046);
    seg('brazo' + k, [s * 0.24, 1.12, 0], [s * 0.26, 0.87, 0], 0.037);
    seg('brazo' + k, [s * 0.26, 0.84, 0], [s * 0.27, 0.69, 0], 0.03, 1, 0.5);
    seg('pierna' + k, [s * 0.1, 0.9, 0], [s * 0.095, 0.5, 0], 0.075);
    seg('pierna' + k, [s * 0.095, 0.47, 0], [s * 0.07, 0.09, 0], 0.052);
    seg('pierna' + k, [s * 0.08, 0.035, -0.05], [s * 0.1, 0.035, 0.17], 0.035, 1, 0.8);
    seg('tronco', [s * 0.07, 1.42, 0], [s * 0.19, 1.44, 0], 0.05);
  });
  const ORGANS = [['corazón', [0.03, 1.27, 0.04], 0.05, 0xb02a3a], ['pulmón dcho.', [-0.07, 1.27, 0], 0.07, 0xd98b95], ['pulmón izdo.', [0.08, 1.27, 0], 0.065, 0xd98b95],
    ['hígado', [-0.05, 1.13, 0.02], 0.075, 0x7a2f24], ['estómago', [0.06, 1.12, 0.03], 0.05, 0xc77b6b], ['intestino', [0, 1.0, 0.03], 0.09, 0xd4a07a]];

  function webgl() { try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); } catch { return false; } }

  function mount(box, opts) {
    const T = window.THREE;
    if (!T || !webgl()) return null;
    const st = opts.state; // {cam:{theta,phi,dist,target}, layers:{id:{on,op}}, region, selected, route}
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    box.appendChild(renderer.domElement);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(35, 1, 0.01, 20);
    scene.add(new T.HemisphereLight(0xffffff, 0x445566, 0.9));
    const dl = new T.DirectionalLight(0xffffff, 0.7); dl.position.set(1, 2, 2); scene.add(dl);
    const groups = {};
    LAYERS.forEach(L => { const g = new T.Group(); g.name = L.id; scene.add(g); groups[L.id] = g; });
    const up = new T.Vector3(0, 1, 0);
    SEG.forEach(s => {
      const a = new T.Vector3(...s.a), b = new T.Vector3(...s.b), dir = b.clone().sub(a), len = dir.length();
      LAYERS.forEach(L => {
        if (L.id === 'organos') return;
        const r = s.r * L.scale;
        const geo = new T.CapsuleGeometry(r, len, 6, 14);
        const mat = new T.MeshStandardMaterial({ color: L.color, transparent: true, opacity: L.op, roughness: 0.7, depthWrite: L.id !== 'piel' && L.id !== 'adiposo' });
        const m = new T.Mesh(geo, mat);
        m.position.copy(a.clone().add(b).multiplyScalar(0.5));
        m.quaternion.setFromUnitVectors(up, dir.clone().normalize());
        m.scale.set(s.sx, 1, s.sz);
        m.userData.region = s.region;
        groups[L.id].add(m);
      });
    });
    ORGANS.forEach(([n, p, r, c]) => { const m = new T.Mesh(new T.SphereGeometry(r, 16, 12), new T.MeshStandardMaterial({ color: c, transparent: true, opacity: 1 })); m.position.set(...p); m.userData.region = 'tronco'; m.name = n; groups.organos.add(m); });

    // Marcadores de referencias: siempre visibles por encima de las capas
    const COL = { estructura: 0x1f6feb, marca: 0xff7a00, sitio: 0x0a8f4e, contacto: 0xc2187a };
    const markers = new T.Group(); scene.add(markers);
    const pickables = [];
    const top = mat => { mat.depthTest = false; mat.transparent = true; return mat; };
    opts.landmarks.forEach(l => {
      let m;
      const mat = top(new T.MeshBasicMaterial({ color: COL[l.tipo] }));
      if (l.tipo === 'sitio') m = new T.Mesh(new T.TorusGeometry(0.012, 0.003, 8, 24), mat);
      else if (l.tipo === 'marca') { m = new T.Group(); [0, Math.PI / 2].forEach(r => { const b = new T.Mesh(new T.BoxGeometry(0.024, 0.004, 0.004), mat); b.rotation.z = r + Math.PI / 4; m.add(b); }); const hit = new T.Mesh(new T.SphereGeometry(0.012), top(new T.MeshBasicMaterial({ visible: false }))); m.add(hit); }
      else m = new T.Mesh(new T.SphereGeometry(0.009, 12, 10), mat);
      m.position.set(...l.pos); m.renderOrder = 10; m.userData.lm = l.id;
      if (l.tipo === 'sitio' && l.pos[2] < 0) m.rotation.y = Math.PI;
      markers.add(m); pickables.push(m);
    });
    // Ruta tríceps: línea acromiale–radiale, orientación del pliegue y contacto del plicómetro
    const route = new T.Group(); scene.add(route);
    const lineMat = top(new T.LineBasicMaterial({ color: 0xff7a00 }));
    const P = id => new T.Vector3(...opts.landmarks.find(l => l.id === id).pos);
    const ar = new T.Line(new T.BufferGeometry().setFromPoints([P('acromiale'), P('radiale')]), lineMat); ar.renderOrder = 11; route.add(ar);
    const proj = new T.Line(new T.BufferGeometry().setFromPoints([P('mid_acr_rad'), P('sitio_triceps')]), top(new T.LineDashedMaterial({ color: 0x0a8f4e, dashSize: 0.01, gapSize: 0.006 }))); proj.computeLineDistances(); proj.renderOrder = 11; route.add(proj);
    const st3 = P('sitio_triceps');
    const fold = new T.Mesh(new T.BoxGeometry(0.004, 0.05, 0.004), top(new T.MeshBasicMaterial({ color: 0x0a8f4e }))); fold.position.copy(st3).add(new T.Vector3(0, 0, -0.008)); fold.renderOrder = 11; route.add(fold);
    const jaws = new T.Group(); [-1, 1].forEach(s => { const j = new T.Mesh(new T.BoxGeometry(0.018, 0.004, 0.012), top(new T.MeshBasicMaterial({ color: COL.contacto }))); j.position.set(st3.x + s * 0.012, st3.y - 0.01, st3.z - 0.012); j.renderOrder = 12; jaws.add(j); }); route.add(jaws);
    const ring = new T.Mesh(new T.RingGeometry(0.016, 0.021, 32), top(new T.MeshBasicMaterial({ color: 0x111111, side: T.DoubleSide }))); ring.renderOrder = 12; scene.add(ring);

    const labels = document.createElement('div'); labels.className = 'atlas-labels'; box.appendChild(labels);
    labels.innerHTML = '<span data-side="d">Derecha del sujeto</span><span data-side="i">Izquierda del sujeto</span><span data-sel></span>';

    function applyLayers() {
      LAYERS.forEach(L => { const s = st.layers[L.id]; groups[L.id].visible = s.on; groups[L.id].children.forEach(m => { m.material.opacity = s.op; m.visible = st.region === 'todo' || m.userData.region === st.region; }); });
      markers.children.forEach(m => { const l = opts.landmarks.find(x => x.id === m.userData.lm); m.visible = st.region === 'todo' || regionOfLm(l) === st.region; m.scale.setScalar(m.userData.lm === st.selected ? 1.8 : 1); });
      const r = st.route || 0;
      ar.visible = r >= 3; proj.visible = r >= 4; fold.visible = r >= 5; jaws.visible = r >= 5;
      const sel = opts.landmarks.find(l => l.id === st.selected);
      ring.visible = !!sel; if (sel) ring.position.set(...sel.pos);
      render();
    }
    function regionOfLm(l) {
      const side = l.pos[0] < -0.02 ? '_d' : (l.pos[0] > 0.02 ? '_i' : '');
      if (['Brazo', 'Antebrazo', 'Mano'].includes(l.region)) return 'brazo' + (side || '_d');
      if (['Muslo', 'Rodilla', 'Pierna', 'Tobillo', 'Pie'].includes(l.region)) return 'pierna' + (side || '_d');
      if (l.region === 'Cabeza') return 'cabeza';
      return 'tronco';
    }
    function placeCam() {
      const c = st.cam, t = new T.Vector3(...c.target);
      camera.position.set(t.x + c.dist * Math.sin(c.theta) * Math.cos(c.phi), t.y + c.dist * Math.sin(c.phi), t.z + c.dist * Math.cos(c.theta) * Math.cos(c.phi));
      camera.lookAt(t);
      ring.quaternion.copy(camera.quaternion);
    }
    function project(v) { const p = v.clone().project(camera); return [(p.x + 1) / 2 * box.clientWidth, (1 - p.y) / 2 * box.clientHeight, p.z < 1]; }
    function render() {
      const w = box.clientWidth, h = box.clientHeight || 1;
      renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
      camera.aspect = w / h; camera.updateProjectionMatrix(); placeCam();
      renderer.render(scene, camera);
      const [dx, dy] = project(new T.Vector3(-0.42, 1.55, 0)), [ix, iy] = project(new T.Vector3(0.42, 1.55, 0));
      const sd = labels.querySelector('[data-side=d]'), si = labels.querySelector('[data-side=i]'), ss = labels.querySelector('[data-sel]');
      const cx = (x, el) => Math.max(el.offsetWidth / 2 + 4, Math.min(w - el.offsetWidth / 2 - 56, x)), cy = y => Math.max(14, Math.min(h - 14, y));
      sd.style.transform = `translate(${cx(dx, sd)}px,${cy(dy)}px) translate(-50%,-50%)`; si.style.transform = `translate(${cx(ix, si)}px,${cy(iy)}px) translate(-50%,-50%)`;
      const sel = opts.landmarks.find(l => l.id === st.selected);
      if (sel) { const [sx, sy] = project(new T.Vector3(...sel.pos)); ss.textContent = sel.name; ss.style.display = ''; ss.style.transform = `translate(${sx + 14}px,${sy - 10}px)`; } else ss.style.display = 'none';
      opts.onCam && opts.onCam(st.cam);
    }
    // Interacción: arrastrar gira, rueda o pellizco amplía; toque selecciona
    const ptrs = new Map(); let moved = 0, pinch0 = 0;
    const el = renderer.domElement; el.style.touchAction = 'none';
    el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
    el.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return;
      const [px, py] = ptrs.get(e.pointerId); const dx = e.clientX - px, dy = e.clientY - py; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.abs(dx) + Math.abs(dy);
      if (ptrs.size === 1) { st.cam.theta -= dx * 0.01; st.cam.phi = Math.max(-1.3, Math.min(1.3, st.cam.phi + dy * 0.01)); }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) zoom(pinch0 / d); pinch0 = d; }
      render();
    });
    const end = e => { if (ptrs.size === 1 && moved < 6) pick(e); ptrs.delete(e.pointerId); pinch0 = 0; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', e => ptrs.delete(e.pointerId));
    el.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); render(); }, { passive: false });
    function zoom(k) { st.cam.dist = Math.max(0.25, Math.min(5, st.cam.dist * k)); }
    const ray = new T.Raycaster(); ray.params.Line = { threshold: 0.01 };
    function pick(e) {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.intersectObjects(pickables.filter(m => m.visible), true)[0];
      if (hit) { let o = hit.object; while (o && !o.userData.lm) o = o.parent; if (o) { st.selected = o.userData.lm; opts.onSelect && opts.onSelect(st.selected); applyLayers(); } }
    }
    const ro = new ResizeObserver(() => render()); ro.observe(box);
    applyLayers();
    return {
      apply: applyLayers, render,
      focus(id) { const l = opts.landmarks.find(x => x.id === id); if (!l) return; st.cam.target = l.pos.slice(); st.cam.dist = Math.min(st.cam.dist, 0.9); st.cam.theta = l.pos[2] < -0.02 ? Math.PI : (l.pos[0] < -0.15 ? -0.9 : 0); render(); },
      reset() { st.cam = { theta: 0, phi: 0.1, dist: 3.2, target: [0, 0.9, 0] }; render(); },
      rotate(d) { st.cam.theta += d; render(); }, zoom(k) { zoom(k); render(); },
      dispose() { ro.disconnect(); renderer.dispose(); box.innerHTML = ''; }
    };
  }
  return { LAYERS, REGIONS, mount, webgl };
})();
