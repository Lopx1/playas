// Colores del mapa como función de la altura del sol. De día, tierra casi blanca y agua celeste, para que el único color fuerte sea el de la gente.
import { mezcla, clamp } from './util.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const aHex = (c) => '#' + c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
export const mezclaHex = (a, b, t) => { const A = hex(a), B = hex(b); return aHex(A.map((x, i) => mezcla(x, B[i], t))); };

// a = altura del sol en grados. Entre claves se mezcla.
const CLAVES = [
  { a: 14, tierra: '#f1f4f4', agua: '#8fcde4', parque: '#cfe8cc', bosque: '#d8ead4', urbano: '#e8ecee', edificio: '#dbe1e4', calleMenor: '#ffffff', calleMayor: '#ffffff', calleBorde: '#cfd8dc', texto: '#1c2c39', halo: '#ffffff', textoAgua: '#1d5f7d', textoBarrio: '#667684', costaNo: '#a9b5bd', costaSd: '#8d9ba5', costaSi: '#ffffff' },
  { a: 4, tierra: '#f8ebe2', agua: '#7db4d2', parque: '#dde2c3', bosque: '#e0e2c8', urbano: '#f5ddd1', edificio: '#e8cdc0', calleMenor: '#fff8f3', calleMayor: '#fffaf6', calleBorde: '#e2c2b3', texto: '#38232e', halo: '#fff3ec', textoAgua: '#1c4a68', textoBarrio: '#866562', costaNo: '#bfa399', costaSd: '#a98d88', costaSi: '#fff3dc' },
  { a: -2, tierra: '#cdbcc6', agua: '#5d79a8', parque: '#abb0ab', bosque: '#a5aba6', urbano: '#c2b0bc', edificio: '#ac99a8', calleMenor: '#e2d4da', calleMayor: '#ecdfe2', calleBorde: '#9b8798', texto: '#231829', halo: '#ddced6', textoAgua: '#0e1a38', textoBarrio: '#51414f', costaNo: '#8a7a8c', costaSd: '#7c6d80', costaSi: '#ffd09a' },
  { a: -8, tierra: '#2a3447', agua: '#16223a', parque: '#273941', bosque: '#25353d', urbano: '#2f394d', edificio: '#232c3e', calleMenor: '#3a465c', calleMayor: '#4a576f', calleBorde: '#1f2838', texto: '#dfe6ef', halo: '#1c2536', textoAgua: '#8fa7ca', textoBarrio: '#a9b5c7', costaNo: '#1c2535', costaSd: '#48546b', costaSi: '#ffc069' },
  { a: -16, tierra: '#131f2c', agua: '#08121e', parque: '#14282b', bosque: '#122428', urbano: '#172432', edificio: '#0f1924', calleMenor: '#223143', calleMayor: '#2d3e53', calleBorde: '#0d1722', texto: '#cad5e0', halo: '#0c1621', textoAgua: '#6c88a6', textoBarrio: '#8c9bac', costaNo: '#0f1924', costaSd: '#3d4b5d', costaSi: '#ffb84d' },
];
const CAMPOS = Object.keys(CLAVES[0]).filter((k) => k !== 'a');

export function paletaMapa(alt) {
  if (alt >= CLAVES[0].a) return { ...CLAVES[0] };
  const ult = CLAVES[CLAVES.length - 1];
  if (alt <= ult.a) return { ...ult };
  let i = 0;
  while (alt < CLAVES[i + 1].a) i++;
  const A = CLAVES[i], B = CLAVES[i + 1];
  const t = (A.a - alt) / (A.a - B.a);
  const s = t * t * (3 - 2 * t);
  const out = {};
  for (const k of CAMPOS) out[k] = mezclaHex(A[k], B[k], s);
  return out;
}

// Colores de la cantidad de gente en el mapa (relleno de arena y marcador). Se aclaran de noche.
const NIVEL_DIA = { g1: '#00a07a', g2: '#86b81c', g3: '#ff8412', g4: '#e12d39', g0: '#a9b5bd' };
const NIVEL_NOCHE = { g1: '#1fd1a5', g2: '#b9dc4a', g3: '#ff9d45', g4: '#ff5c62', g0: '#64758a' };
export function coloresNivel(alt) {
  const t = clamp((6 - alt) / 14, 0, 1);
  const out = {};
  for (const k of Object.keys(NIVEL_DIA)) out[k] = mezclaHex(NIVEL_DIA[k], NIVEL_NOCHE[k], t);
  return out;
}
export const SODIO = '#ffa22e';
