/* Almacén: un documento por registro. Backend db privado (data/users/<id>) o, sin él, este navegador. */
window.OMZStore = (() => {
  const LS = 'omz-isak-lab:v1';
  const recs = new Map();
  let backend = 'memoria', col = null, listeners = [];
  const emit = () => listeners.forEach(f => f());
  const lsRead = () => { try { return JSON.parse(localStorage.getItem(LS) || '[]'); } catch { return []; } };
  const lsWrite = () => { try { localStorage.setItem(LS, JSON.stringify([...recs.values()])); return true; } catch { return false; } };

  async function init(onStatus) {
    lsRead().forEach(r => recs.set(r.id, r));
    if (recs.size) backend = 'navegador';
    try { localStorage.setItem(LS + ':t', '1'); backend = 'navegador'; } catch { }
    onStatus && onStatus(backend, 'cargado');
    const c = window.claude;
    if (!c || !c.use) return backend;
    try {
      const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
      if (!db || !user) return backend;
      const id = await user.id();
      col = db.collection('data/users/' + id);
      const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000));
      const snap = await Promise.race([col.get(), timer]);
      backend = 'nube privada';
      const remote = new Map(snap.docs.map(d => [d.id, { ...d.data() }]));
      // Lo local que no está en la nube se sube (no se pierde nada al pasar al almacenamiento privado)
      for (const [k, r] of recs) if (!remote.has(k)) await col.doc(k).set(r);
      remote.forEach((r, k) => recs.set(k, r));
      lsWrite(); onStatus && onStatus(backend, 'sincronizado'); emit();
    } catch (e) { onStatus && onStatus(backend, 'sin nube: ' + (e && e.message || e)); }
    return backend;
  }
  async function put(r) {
    r.updatedAt = new Date().toISOString();
    recs.set(r.id, JSON.parse(JSON.stringify(r)));
    lsWrite();
    if (col) { try { await col.doc(r.id).set(recs.get(r.id)); } catch (e) { console.warn('db', e); } }
    emit(); return r;
  }
  async function del(id) { recs.delete(id); lsWrite(); if (col) { try { await col.doc(id).delete(); } catch { } } emit(); }
  const all = kind => [...recs.values()].filter(r => !kind || r.kind === kind);
  const get = id => { const r = recs.get(id); return r ? JSON.parse(JSON.stringify(r)) : null; };
  return { init, put, del, all, get, on: f => listeners.push(f), backend: () => backend };
})();
