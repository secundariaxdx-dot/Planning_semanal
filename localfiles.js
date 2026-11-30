// Apuntes guardados solo en este dispositivo (en el navegador, con IndexedDB).
//
// Se usan cuando Google Drive no está activado. No se sincronizan: para tenerlos en
// todos los dispositivos hay que pasarlos a Drive (botón «Pasar a Drive»).

const DB = 'planning-semanal-files';
// Tipos que el navegador muestra sin ejecutar código (todo lo demás se descarga).
const SAFE_INLINE = /^(application\/pdf|image\/(png|jpe?g|gif|webp|avif|bmp)|text\/plain|audio\/[\w.+-]+|video\/[\w.+-]+)$/;
const STORE = 'files';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Operación cancelada'));
  });
}

export class LocalFiles {
  constructor({ onChange }) {
    this.onChange = onChange;
    this.meta = new Map(); // subjectId → [{ id, name, mimeType, size, added }]
    this.ready = this.#init();
  }

  async #init() {
    try {
      this.db = await openDb();
      const all = await tx(this.db, 'readonly', (s) => s.getAll());
      for (const f of all || []) this.#addMeta(f);
      this.onChange();
    } catch {
      this.db = null; // navegador sin IndexedDB (p. ej. ventana privada): no se pueden guardar
    }
  }

  get available() { return !!this.db; }

  #addMeta(f) {
    const list = this.meta.get(f.subjectId) || [];
    list.push({ id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, added: f.added, local: true });
    list.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
    this.meta.set(f.subjectId, list);
  }

  filesOf(subjectId) { return this.meta.get(subjectId) || []; }

  async add(fileList, subjectId) {
    await this.ready;
    if (!this.db) throw new Error('Este navegador no deja guardar archivos (¿ventana privada?). Activa Google Drive para guardarlos allí.');
    try { await navigator.storage?.persist?.(); } catch { /* opcional */ }
    let n = 0;
    for (const file of fileList) {
      const rec = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        subjectId, name: file.name, mimeType: file.type || '', size: file.size, added: Date.now(), blob: file,
      };
      try {
        await tx(this.db, 'readwrite', (s) => s.put(rec));
      } catch (e) {
        throw new Error(e?.name === 'QuotaExceededError'
          ? 'No queda espacio en el navegador para más archivos. Activa Google Drive para guardarlos allí.'
          : 'No se pudo guardar el archivo en este dispositivo.');
      }
      this.#addMeta(rec);
      n++;
      this.onChange();
    }
    return n;
  }

  async get(id) {
    await this.ready;
    return tx(this.db, 'readonly', (s) => s.get(id));
  }

  async remove(id, subjectId) {
    await this.ready;
    await tx(this.db, 'readwrite', (s) => s.delete(id));
    this.meta.set(subjectId, this.filesOf(subjectId).filter((f) => f.id !== id));
    this.onChange();
  }

  /**
   * Abre el archivo en una pestaña nueva (la pestaña se abre ya, para que el navegador no la bloquee).
   * Seguridad: solo se muestran directamente PDF, imágenes normales, texto, audio y vídeo. Cualquier
   * otro tipo (HTML, SVG, XML…) podría ejecutar código con acceso a la app, así que se descarga.
   */
  async open(id) {
    const win = window.open('', '_blank');
    try {
      const rec = await this.get(id);
      if (!rec) throw new Error('missing');
      const type = String(rec.blob.type || rec.mimeType || '').toLowerCase().split(';')[0].trim();
      const inline = SAFE_INLINE.test(type);
      const url = URL.createObjectURL(inline ? new Blob([rec.blob], { type }) : new Blob([rec.blob], { type: 'application/octet-stream' }));
      if (inline && win) {
        win.opener = null;
        win.location.href = url;
      } else {
        win?.close();
        const a = document.createElement('a');
        a.href = url;
        a.download = rec.name;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      win?.close();
      throw new Error('No se encontró el archivo en este dispositivo.');
    }
  }
}
