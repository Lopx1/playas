// Cuánta gente hay en una playa a una hora. Dato oficial si existe (solo vale para ahora); si no, la estimación del servidor.
import { CONFIG } from './config.js';
import { hayCodigo, mandarMarca } from './directo/marcas.js';
import { indiceHoras, cercana } from './util.js';

export const GENTE_TEXTO = ['Gente sin dato', 'Casi vacía', 'Poca gente', 'Bastante gente', 'Mucha gente'];

/** { nivel: 0..4, indice, oficial, confianza } para la fecha pedida. */
export function genteA(p, fecha, ahora = false) {
  const est = p.gente?.estimada;
  const ix = indiceHoras(est?.horas); // más lejos que una hora y media no vale
  const k = cercana(ix, +fecha, 5400000);
  const m = k >= 0 ? ix.it[k] : null;
  const rep = ahora ? p.gente?.reporte || null : null; // lo que vio alguien hace un rato le gana a la estimación
  return { reporte: rep, nivel: rep ? rep.nivel : m ? m.nivel : 0, indice: m ? m.indice : null, confianza: est?.confianza || null, oficial: ahora ? p.gente?.oficial || null : null };
}

/** Identificador al azar de este aparato: solo sirve para que cada uno cuente una vez. */
function quienSoy() {
  const K = 'playas.quien';
  let q = null;
  try { q = localStorage.getItem(K); } catch { /* sin almacenamiento */ }
  if (!/^[0-9a-f]{32}$/.test(q || '')) {
    q = quienSoy.temp ||= [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(K, q); } catch { /* vale para esta visita */ }
  }
  return q;
}

/** Publicada sin base de marcas no hay dónde guardarlas: no se muestra el botón. */
/** En parques, shoppings y ferias solo se marca en la web publicada: el servidor de la PC guarda nada más playas. */
export const sePuedeMarcarLugar = () => CONFIG.directo && !!CONFIG.nube;
export const sePuedeMarcar = () => !CONFIG.directo || !!CONFIG.nube;

/** Manda lo que se ve en la playa. nivel 1 a 4; 0 borra lo marcado recién. */
export async function reportar(playa, nivel, original = null) {
  if (CONFIG.nube) {
    if (!hayCodigo()) throw Object.assign(new Error('falta el código'), { codigo: true });
    const { originalDe } = await import('./directo/fuentes.js');
    return mandarMarca(playa, nivel, quienSoy(), original || originalDe(playa));
  }
  const r = await fetch('api/reporte', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ playa, nivel, quien: quienSoy() }), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
}

/** Próxima hora con más gente en la costa: cuando importa elegir bien. */
export function horaPico(playas, desde, hasta) {
  const suma = new Map();
  for (const p of playas) {
    const ix = indiceHoras(p.gente?.estimada?.horas);
    for (let i = 0; i < ix.ms.length; i++) {
      const t = ix.ms[i];
      if (t >= desde && t <= hasta) suma.set(t, (suma.get(t) || 0) + ix.it[i].indice);
    }
  }
  let mejor = null;
  for (const [t, v] of suma) if (!mejor || v > mejor.v) mejor = { t, v };
  return mejor ? new Date(mejor.t) : null;
}
