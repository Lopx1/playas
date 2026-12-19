// Pedido de /api/estado, copia local para cuando no hay conexión y consulta del clima por zona.
import { parseFecha, indiceHoras, cercana, numeroDia, claveDiaMs } from './util.js';
import { CONFIG } from './config.js';

const CLAVE = 'playas.ultimo';
export const ZONAS = { oeste: 'Oeste', rambla: 'Rambla', ciudad_costa: 'Ciudad de la Costa', costa_oro: 'Costa de Oro' };

function normalizar(raw) {
  if (!raw || !Array.isArray(raw.playas)) throw new Error('respuesta sin playas');
  const playas = raw.playas.map((p) => ({
    ...p,
    banio: p.banio || { nivel: 'sin_dato', titulo: 'Sin dato', motivo: 'Sin dato oficial' },
    luz: p.luz || { rambla: 'sin_dato', rambla_pct: null, arena: 'sin_dato' },
    casillas: Array.isArray(p.casillas) ? p.casillas : [],
    servicios: p.servicios || {},
    gente: p.gente || null,
  }));
  playas.sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
  // Índices por hora, una vez por pedido (quedan en una caché aparte: el raw que se guarda no se toca)
  // y días con datos: gente estimada u horas de clima.
  const dias = new Set();
  for (const p of playas) for (const ms of indiceHoras(p.gente?.estimada?.horas).ms) dias.add(numeroDia(ms));
  for (const z of Object.values(raw.clima_zonas || {})) for (const ms of indiceHoras(z?.horas).ms) dias.add(numeroDia(ms));
  const est = { ...raw, playas, fuentes: Array.isArray(raw.fuentes) ? raw.fuentes : [], generadoFecha: parseFecha(raw.generado) };
  Object.defineProperty(est, 'dias', { value: [...dias].sort((a, b) => a - b).map((n) => claveDiaMs(n * 86400000 + 12 * 3600000)), enumerable: false });
  return est;
}

async function pedirServidor() {
  const r = await fetch('api/estado', { signal: AbortSignal.timeout(15000), cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/** Sin servidor: la página junta las fuentes y calcula todo acá. */
async function pedirDirecto() {
  const [{ traerEstado }, { leerMarcas }] = await Promise.all([import('./directo/fuentes.js'), import('./directo/marcas.js')]);
  return traerEstado({ marcas: leerMarcas });
}

export class Datos extends EventTarget {
  constructor() {
    super();
    this.estado = null;       // último estado bueno
    this.sinConexion = false; // el último pedido falló
    this.error = null;
    this.cargando = true;
    this.ultimoPedido = 0;
    this._temp = null;
  }

  arrancar() {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
      if (guardado) { this.estado = normalizar(guardado); this.desdeCopia = true; }
    } catch { /* sin almacenamiento: no pasa nada */ }
    this.pedir();
    this._temp = setInterval(() => { if (document.visibilityState === 'visible') this.pedir(); }, 60000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - this.ultimoPedido > 60000) this.pedir();
    });
    addEventListener('online', () => this.pedir());
    addEventListener('offline', () => { this.sinConexion = true; this._avisar(); });
  }

  async pedir() {
    if (this._pidiendo) return;
    this._pidiendo = true;
    try {
      const raw = await (CONFIG.directo ? pedirDirecto() : pedirServidor());
      this.estado = normalizar(raw);
      this.desdeCopia = false;
      this.sinConexion = false;
      this.error = null;
      try { localStorage.setItem(CLAVE, JSON.stringify(raw)); } catch { /* lleno o bloqueado */ }
    } catch (e) {
      this.sinConexion = true;
      this.error = e;
    } finally {
      this._pidiendo = false;
      this.cargando = false;
      this.ultimoPedido = Date.now();
      this._avisar();
    }
  }

  _avisar() { this.dispatchEvent(new Event('cambio')); }
}

/** Clima de una zona a una hora. Para "ahora" usa la lectura actual; si no, la hora más cercana. */
export function climaA(estado, zona, fecha) {
  const z = estado?.clima_zonas?.[zona];
  if (!z) return null;
  const dif = fecha.getTime() - Date.now();
  if (dif < 20 * 60000 && z.ahora) return { ...z.ahora, t: new Date(), actual: true };
  const ix = indiceHoras(z.horas);
  const k = cercana(ix, +fecha, 90 * 60000 + 1); // a más de hora y media no vale
  return k >= 0 ? { ...ix.it[k], t: new Date(ix.ms[k]) } : null;
}

export function horasDe(estado, zona) {
  const z = estado?.clima_zonas?.[zona];
  const ix = indiceHoras(z?.horas);
  return ix.it.map((h, i) => ({ ...h, t: new Date(ix.ms[i]) }));
}
