// Pedido de /api/estado, copia local para cuando no hay conexión y consulta del clima por zona.
import { parseFecha } from './util.js';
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
  return { ...raw, playas, fuentes: Array.isArray(raw.fuentes) ? raw.fuentes : [], generadoFecha: parseFecha(raw.generado) };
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
  const horas = Array.isArray(z.horas) ? z.horas : [];
  const dif = fecha.getTime() - Date.now();
  if (dif < 20 * 60000 && z.ahora) return { ...z.ahora, t: new Date(), actual: true };
  let mejor = null, md = Infinity;
  for (const h of horas) {
    const t = parseFecha(h.t);
    if (!t) continue;
    const d = Math.abs(t - fecha);
    if (d < md) { md = d; mejor = { ...h, t }; }
  }
  return mejor && md <= 90 * 60000 ? mejor : null;
}

export function horasDe(estado, zona) {
  const z = estado?.clima_zonas?.[zona];
  return (z?.horas || []).map((h) => ({ ...h, t: parseFecha(h.t) })).filter((h) => h.t);
}
