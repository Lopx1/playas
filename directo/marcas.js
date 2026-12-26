// Marcas de gente guardadas en Supabase. Leerlas es libre; para marcar hace falta el código del grupo.
import { CONFIG } from '../config.js';

const K = 'playas.grupo';
let codigo = null;
try { codigo = localStorage.getItem(K); } catch { /* sin almacenamiento */ }

// Enlace de invitación: .../#grupo=codigo. Se guarda y se saca de la barra de direcciones.
const inv = /^#grupo=(.{1,60})$/.exec(location.hash);
if (inv) {
  try { ponerCodigo(decodeURIComponent(inv[1])); } catch { /* enlace mal copiado */ }
  history.replaceState(null, '', location.pathname + location.search);
}

export function ponerCodigo(c) {
  codigo = c.trim().toLowerCase() || null;
  try { if (codigo) localStorage.setItem(K, codigo); else localStorage.removeItem(K); } catch { /* vale para esta visita */ }
}
export const hayCodigo = () => !!codigo;

async function rpc(nombre, datos) {
  const r = await fetch(`${CONFIG.nube.url}/rest/v1/rpc/${nombre}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONFIG.nube.clave },
    body: JSON.stringify(datos), signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

let ultimas = {};
/** Las marcas de la última lectura, también las de parques, shoppings y ferias. */
export const marcasLeidas = () => ultimas;

/** { playa: [{ hora, nivel, quien, indice, demanda }] } */
export async function leerMarcas() {
  const out = {};
  if (CONFIG.nube) for (const { playa, ...m } of await rpc('marcas_recientes', {})) (out[playa] ||= []).push(m);
  return (ultimas = out);
}

/** Anota este celu para el aviso de las 9. Los errores de código son como en mandarMarca. */
export async function anotarAviso(endpoint, p256dh, auth) {
  if (!codigo) throw Object.assign(new Error('falta el código'), { codigo: true });
  const r = await rpc('avisar_alta', { codigo, endpoint, p256dh, auth });
  if (r === 'codigo') { ponerCodigo(''); throw Object.assign(new Error('código equivocado'), { codigo: true, equivocado: true }); }
  if (r !== 'ok') throw new Error(r);
}
export const borrarAviso = (endpoint) => rpc('avisar_baja', { endpoint });

/** Guarda la marca. Si el código no es el del grupo lo olvida y lanza un error con `codigo: true`. */
export async function mandarMarca(playa, nivel, quien, { indice = null, demanda = null } = {}) {
  if (!codigo) throw Object.assign(new Error('falta el código'), { codigo: true });
  const r = await rpc('marcar', { codigo, playa, nivel, quien, indice, demanda });
  if (r === 'codigo') { ponerCodigo(''); throw Object.assign(new Error('código equivocado'), { codigo: true, equivocado: true }); }
  if (r !== 'ok') throw new Error(r);
}
