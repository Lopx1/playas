// Ferias, shoppings y lugares. Todo sale de geo/lugares.json (herramientas/armar_lugares.py): acá solo se calcula
// qué hay el día elegido y si está abierto a esa hora. No tocan la estimación de gente: las ferias de cada semana ya
// están adentro de los boletos con los que se calibró, y del resto no hay datos para medir cuánto mueven.
import { claveDiaMs, minutoDelDia, metros, numeroDeClave } from './util.js';

export const TIPOS = {
  feria: { nombre: 'Ferias de barrio' },
  especial: { nombre: 'Ferias especiales' },
  shopping: { nombre: 'Shoppings' },
  interes: { nombre: 'Para visitar' },
};
// Feriados en los que muchas ferias y comercios no abren. Si no hay un horario publicado para ese día, se dice que no se sabe.
const FERIADOS = new Set(['01-01', '05-01', '07-18', '08-25', '12-25']);
const VISPERAS = new Set(['12-24', '12-31']);

export const horaTexto = (m) => (m >= 1440 ? '24:00' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
const diaSemana = (clave) => (((numeroDeClave(clave) + 4) % 7) + 7) % 7; // 1970-01-01 fue jueves; 0 = domingo

/**
 * Qué pasa con un lugar un día: { va, tramo, dudoso }.
 * va: true/false, o null si no se sabe nada de sus días. tramo: [inicio, fin] en minutos, cada uno puede ser null.
 */
export function diaDe(l, clave) {
  if (l.excep && clave in l.excep) return { va: !!l.excep[clave], tramo: l.excep[clave], dudoso: false, especial: true };
  if (l.fechas) return { va: clave in l.fechas, tramo: l.fechas[clave] || null, dudoso: false };
  if (!l.semana) return { va: null, tramo: null, dudoso: false };
  const tramo = l.semana[diaSemana(clave)], md = clave.slice(5);
  const dudoso = !!tramo && (FERIADOS.has(md) || (l.tipo === 'shopping' && VISPERAS.has(md)));
  return { va: !!tramo, tramo, dudoso };
}

/** Estado a una fecha: { va, estado: 'abierto'|'cerrado'|'no_se'|'', texto }. Lo que no se sabe se dice. */
export function estadoLugar(l, fecha) {
  const ms = +fecha, clave = claveDiaMs(ms), min = minutoDelDia(ms);
  const { va, tramo, dudoso, especial } = diaDe(l, clave);
  const o = l.tipo === 'feria' || l.tipo === 'especial' ? 'a' : 'o'; // abierta / abierto
  if (va === null) return { va, estado: '', texto: '' };
  if (!va) return { va, estado: 'cerrado', texto: especial ? `Ese día está cerrad${o}` : 'Ese día no abre' };
  const [ini, fin] = tramo;
  if (dudoso) return { va, estado: 'no_se', texto: VISPERAS.has(clave.slice(5)) ? 'Víspera de feriado: puede cerrar antes' : 'Es feriado: puede no abrir, confirmalo' };
  if (ini != null && min < ini) return { va, estado: 'cerrado', texto: `Abre a las ${horaTexto(ini)}` };
  if (fin != null && min >= fin) return { va, estado: 'cerrado', texto: `Ya cerró, a las ${horaTexto(fin)}` };
  if (ini == null) return { va, estado: 'no_se', texto: 'Ese día va, pero no sabemos la hora' };
  if (fin == null) return { va, estado: 'abierto', texto: `Abiert${o} desde las ${horaTexto(ini)}` };
  return { va, estado: 'abierto', texto: `Abiert${o} hasta las ${horaTexto(fin)}` };
}

/** Las ferias solo existen el día que van; un shopping o un museo se ve siempre, apagado si está cerrado. */
export const seMuestra = (l, est) => (l.tipo === 'feria' || l.tipo === 'especial' ? est.va === true : true);

export function paraMapa(lugares, fecha, capas) {
  const out = [];
  for (const l of lugares) {
    if (!capas[l.tipo]) continue;
    const e = estadoLugar(l, fecha);
    if (!seMuestra(l, e)) continue;
    const lejos = l.tipo === 'especial' || l.tipo === 'shopping' || l.famosa ? 1 : 0; // se ven de lejos
    out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: l.lugar },
      properties: { id: l.id, tipo: l.tipo, nombre: l.nombre, cerrado: e.estado === 'cerrado' ? 1 : 0, lejos, prio: { especial: 0, shopping: 1, feria: 2, interes: 3 }[l.tipo] } });
  }
  return out;
}

/** Lo que hay cerca de una playa ese día, de más cerca a más lejos. */
export function cercaDe(lugares, centro, fecha, { radio = 1500, max = 5 } = {}) {
  const out = [];
  for (const l of lugares) {
    const m = metros(centro, l.lugar);
    if (m > radio) continue;
    const e = estadoLugar(l, fecha);
    if (seMuestra(l, e)) out.push({ l, m, e });
  }
  return out.sort((a, b) => a.m - b.m).slice(0, max);
}

/** Próximo día (desde `clave`, incluido) en que va una feria con fechas; null si ya terminó. */
export function proximaFecha(l, clave) {
  return Object.keys(l.fechas || {}).filter((d) => d >= clave).sort()[0] || null;
}

/** Ferias con fecha (Navidad, Reyes) que siguen o vienen: [{ l, dia }], la más próxima primero. */
export function especialesQueVienen(lugares, clave) {
  return lugares.filter((l) => l.tipo === 'especial' && l.fechas).map((l) => ({ l, dia: proximaFecha(l, clave) })).filter((x) => x.dia)
    .sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
}

export async function traerLugares() {
  const r = await fetch('geo/lugares.json', { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()).lugares;
}

// ---- qué capas quiere ver cada uno ----
const CLAVE = 'playas.capas';
export function leerCapas() {
  const c = { feria: true, especial: true, shopping: true, interes: true };
  try { const g = JSON.parse(localStorage.getItem(CLAVE) || '{}'); for (const k of Object.keys(c)) if (typeof g[k] === 'boolean') c[k] = g[k]; } catch { /* sin almacenamiento */ }
  return c;
}
export function guardarCapas(c) { try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* sin almacenamiento */ } }
