// Colores del mapa como función de la altura del sol. Costa uruguaya: río pardo verdoso, arena, granito, luz sodio.
import { mezcla, clamp } from './util.js';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const aHex = (c) => '#' + c.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
export const mezclaHex = (a, b, t) => { const A = hex(a), B = hex(b); return aHex(A.map((x, i) => mezcla(x, B[i], t))); };

// a = altura del sol en grados. Entre claves se mezcla.
const CLAVES = [
  { a: 14, tierra: '#ece6d4', agua: '#b3a88c', parque: '#cfd3a8', bosque: '#bfc79a', urbano: '#e4dcc6', edificio: '#d6cdb4', calleMenor: '#fbf8ee', calleMayor: '#fffdf6', calleBorde: '#cfc5a8', texto: '#4b4635', halo: '#f6f1e2', textoAgua: '#564d38', textoBarrio: '#7a6f52', costaNo: '#b8ae93', costaSd: '#9d9478', costaSi: '#e6dcc2', arena: '#d9c48f' },
  { a: 4, tierra: '#efdcbc', agua: '#a39468', parque: '#cfc99b', bosque: '#bdb88c', urbano: '#e8d3b2', edificio: '#d9c2a0', calleMenor: '#fbefd8', calleMayor: '#fff6e4', calleBorde: '#cdb58f', texto: '#533d28', halo: '#f7e6c9', textoAgua: '#6a5a38', textoBarrio: '#85613d', costaNo: '#b9a07d', costaSd: '#a08c6c', costaSi: '#f2cf94', arena: '#dcbf86' },
  { a: -2, tierra: '#cfaf94', agua: '#8a7261', parque: '#a8a07e', bosque: '#968f72', urbano: '#c4a58b', edificio: '#b2937c', calleMenor: '#e3c8ac', calleMayor: '#ecd5ba', calleBorde: '#9d7e66', texto: '#3c2a22', halo: '#e2c7ac', textoAgua: '#4c3a30', textoBarrio: '#5a3f31', costaNo: '#8f735f', costaSd: '#86705f', costaSi: '#ffc582', arena: '#c4a37c' },
  { a: -8, tierra: '#3b3f4d', agua: '#2c3841', parque: '#363e43', bosque: '#313a3e', urbano: '#3f4351', edificio: '#2f3340', calleMenor: '#4c5160', calleMayor: '#5a6070', calleBorde: '#2a2d38', texto: '#d3cbb8', halo: '#2b2f3b', textoAgua: '#8fa0a6', textoBarrio: '#c9bda3', costaNo: '#2a2e38', costaSd: '#555a68', costaSi: '#ffb45a', arena: '#5d5848' },
  { a: -16, tierra: '#171c21', agua: '#0c1316', parque: '#192026', bosque: '#161d21', urbano: '#1b2127', edificio: '#13181d', calleMenor: '#262d34', calleMayor: '#313941', calleBorde: '#12161a', texto: '#b4bcc2', halo: '#12171b', textoAgua: '#6f8288', textoBarrio: '#a89d86', costaNo: '#0f1317', costaSd: '#4b535a', costaSi: '#ffa733', arena: '#3a372c' },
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
const NIVEL_DIA = { g1: '#1f8a6d', g2: '#8fb339', g3: '#f08c1e', g4: '#c22f2a', g0: '#d6c9a4' };
const NIVEL_NOCHE = { g1: '#3cc09b', g2: '#b4d45a', g3: '#ff9f3d', g4: '#f25a50', g0: '#6a6655' };
export function coloresNivel(alt) {
  const t = clamp((6 - alt) / 14, 0, 1);
  const out = {};
  for (const k of Object.keys(NIVEL_DIA)) out[k] = mezclaHex(NIVEL_DIA[k], NIVEL_NOCHE[k], t);
  return out;
}
export const SODIO = '#ffa22e';
