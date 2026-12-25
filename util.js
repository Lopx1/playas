// Utilidades chicas: fechas en hora de Montevideo, números, armado de DOM sin innerHTML.
export const TZ = 'America/Montevideo';

const fHora = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fDiaCorto = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, weekday: 'short', day: 'numeric' });
const fDiaLargo = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, weekday: 'long', day: 'numeric' });
const fFechaLarga = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, day: 'numeric', month: 'long' });
const fNum0 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 });
const fNum1 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export const hhmm = (d) => fHora.format(d);
export const claveDia = (d) => fDia.format(d);
export const n0 = (x) => fNum0.format(x);
export const n1 = (x) => fNum1.format(x);
export const redondeo = (x) => (Number.isInteger(x) ? n0(x) : n1(x));

/** Día en criollo: Hoy / Mañana / vie 20, comparado en hora de Montevideo. */
export function etiquetaDia(d, ref = new Date()) {
  const dif = (Date.parse(claveDia(d) + 'T00:00:00Z') - Date.parse(claveDia(ref) + 'T00:00:00Z')) / 86400000;
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Mañana';
  if (dif === -1) return 'Ayer';
  return fDiaCorto.format(d).replace('.', '');
}
/** ['sáb', '26'] para la tira de días. */
export function diaCorto(d) {
  const p = Object.fromEntries(fDiaCorto.formatToParts(d).map((x) => [x.type, x.value]));
  return [p.weekday.replace('.', ''), p.day];
}
export const fechaLarga = (d) => fFechaLarga.format(d);

// Uruguay es UTC-3 todo el año: los días se calculan con cuentas, sin pasar por Intl cuadro a cuadro.
const MENOS3 = 3 * 3600000, DIA_MS = 86400000;
/** Número de día (días desde 1970, en hora de Montevideo) de un instante en ms. */
export const numeroDia = (ms) => Math.floor((ms - MENOS3) / DIA_MS);
/** 'AAAA-MM-DD' en hora de Montevideo de un instante en ms. */
export const claveDiaMs = (ms) => new Date(numeroDia(ms) * DIA_MS).toISOString().slice(0, 10);
/** Número de día de una clave 'AAAA-MM-DD'. */
export const numeroDeClave = (clave) => Math.round(Date.parse(clave + 'T00:00:00Z') / DIA_MS);
/** Instante de una clave y un minuto del día (0 a 1439), en hora de Montevideo. */
export const fechaDeClave = (clave, min = 0) => new Date(Date.parse(clave + 'T00:00:00-03:00') + min * 60000);
/** Minuto del día (0 a 1439) de un instante en ms, en hora de Montevideo. */
export const minutoDelDia = (ms) => Math.floor(((ms - MENOS3) - numeroDia(ms) * DIA_MS) / 60000);
/** "mañana" / "el lunes 21" para decir de qué día se habla. */
export function diaEnCriollo(d, ref = new Date()) {
  return etiquetaDia(d, ref) === 'Mañana' ? 'mañana' : `el ${fDiaLargo.format(d)}`;
}

/**
 * Índice de una lista de horas [{t, ...}] ordenado por instante: { ms: [..], it: [..] }.
 * Se arma una vez por lista (queda en una caché débil, no se toca la lista) y sirve para
 * buscar la hora más cercana sin volver a parsear fechas cada vez.
 */
const INDICES = new WeakMap();
export function indiceHoras(lista) {
  if (!Array.isArray(lista)) return { ms: [], it: [] };
  let ix = INDICES.get(lista);
  if (ix) return ix;
  const pares = [];
  for (const x of lista) { const ms = Date.parse(x?.t); if (Number.isFinite(ms)) pares.push([ms, x]); }
  pares.sort((a, b) => a[0] - b[0]);
  ix = { ms: pares.map((q) => q[0]), it: pares.map((q) => q[1]) };
  INDICES.set(lista, ix);
  return ix;
}
/** Posición de la hora más cercana a `ms` dentro del índice, o -1 si está a más de `maxMs`. */
export function cercana(ix, ms, maxMs = 5400000) {
  const a = ix.ms;
  let lo = 0, hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < ms) lo = m + 1; else hi = m; }
  let mejor = -1, md = maxMs;
  for (const i of [lo - 1, lo]) {
    if (i < 0 || i >= a.length) continue;
    const d = Math.abs(a[i] - ms);
    if (d < md) { md = d; mejor = i; }
  }
  return mejor;
}

/** "hace 5 min", "hace 2 h", "ayer a las 09:29" */
export function hace(d, ref = new Date()) {
  const min = Math.round((ref - d) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  if (min < 180) return `hace ${Math.floor(min / 60)} h`;
  const dia = etiquetaDia(d, ref);
  return `${dia === 'Hoy' ? 'hoy' : dia === 'Ayer' ? 'ayer' : dia.toLowerCase()} a las ${hhmm(d)}`;
}

export function duracion(min) {
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const parseFecha = (s) => { const t = Date.parse(s); return Number.isFinite(t) ? new Date(t) : null; };

const PUNTOS = ['norte', 'nordeste', 'este', 'sudeste', 'sur', 'sudoeste', 'oeste', 'noroeste'];
export const puntoCardinal = (grados) => PUNTOS[Math.round((((grados % 360) + 360) % 360) / 45) % 8];

/** Distancia entre dos [lon, lat] en metros. */
export function metros(a, b) {
  const r = Math.PI / 180, R = 6371000;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const kmTexto = (m) => (m < 950 ? `${n0(Math.round(m / 10) * 10)} m` : `${n1(m / 1000)} km`);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export { clamp };
export const mezcla = (a, b, t) => a + (b - a) * t;

/**
 * Armado de DOM. Los textos van siempre como nodos de texto (nunca HTML),
 * así lo que venga de la API no puede inyectar nada.
 */
export function h(tag, attrs, ...hijos) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === false || v == null) continue;
      if (k === 'clase') el.className = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'estilo') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  anexar(el, hijos);
  return el;
}
export function anexar(el, hijos) {
  for (const x of hijos.flat(Infinity)) {
    if (x == null || x === false) continue;
    el.append(x instanceof Node ? x : document.createTextNode(String(x)));
  }
}
export const vaciar = (el) => { while (el.firstChild) el.firstChild.remove(); return el; };
export const raf = () => new Promise((r) => requestAnimationFrame(r));
export const reducirMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
