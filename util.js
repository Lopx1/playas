// Utilidades chicas: fechas en hora de Montevideo, números, armado de DOM sin innerHTML.
export const TZ = 'America/Montevideo';

const fHora = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const fDia = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fDiaCorto = new Intl.DateTimeFormat('es-UY', { timeZone: TZ, weekday: 'short', day: 'numeric' });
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
export const fechaLarga = (d) => fFechaLarga.format(d);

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
