// Fuentes de datos en el navegador: port de parsear_casillas, url_clima y parsear_clima, y traerEstado(),
// que arma lo mismo que devuelve /api/estado del servidor sin necesitar servidor.
// Cada fuente tiene su timeout, su ultima copia buena (memoria y localStorage) y su propio reintento.
import { aHoraLocal, ajuste, armarEstado, aDt, estimacionOriginal, iso, py } from './calculo.js';

export const URL_CASILLAS = 'https://pci.montevideo.gub.uy/playas/api/casillas';
export const URL_AGUA = 'https://ckan-data.montevideo.gub.uy/dataset/b51c24fd-ee40-4eec-a84c-0c4f064859b0/resource/'
  + 'b143b5d2-5721-4efd-8ac5-9edb6e1ae3ac/download/datos_de_calidad_de_agua_en_playas.csv';
export const URL_CLIMA = 'https://api.open-meteo.com/v1/forecast';

const NOMBRES = { banderas: 'Banderas (Intendencia)', agua: 'Calidad de agua (Intendencia)', clima: 'Clima (Open-Meteo)' };
const URLS = { banderas: URL_CASILLAS, agua: URL_AGUA, clima: URL_CLIMA };
const VIGENCIA = { banderas: 5 * 60000, agua: 30 * 60000, clima: 15 * 60000 };
const REINTENTO = 60000, TIMEOUT = 15000;
const reloj = () => Date.now();

// ------------------------------------------------------------------ parseo (ports de fuentes.py)
export function parsearCasillas(obj) {
  if (typeof obj === 'string') obj = JSON.parse(obj);
  const feats = obj && typeof obj === 'object' && !Array.isArray(obj) ? obj.features : null;
  if (!py(feats)) throw new Error('casillas sin features');
  return feats.map((f) => {
    const p = py(f.properties) ? f.properties : {};
    const coords = (py(f.geometry) ? f.geometry : {}).coordinates;
    const o = (x) => x ?? null;
    return {
      id: o(p.id), nombre: o(p.name), playa: o(p.beach),
      lugar: py(coords) && coords.length >= 2 ? [coords[0], coords[1]] : null,
      bandera_cruda: o(p.safetyFlag),
      sanitaria: p.healthFlag === true || (typeof p.healthFlag === 'string' && p.healthFlag.toLowerCase() === 'true'),
      causa: py(p.healthFlagCauseDesc) ? p.healthFlagCauseDesc : null,
      causa_larga: py(p.healthFlagCauseLongDesc) ? p.healthFlagCauseLongDesc : null,
      exp_bandera: o(p.safetyFlagExpiration), exp_sanitaria: o(p.healthFlagExpiration),
      exp_ocupacion: o(p.occupationIndexExpiration),
      ocupacion: py(p.occupationIndex) ? p.occupationIndex : 0,
      ocupacion_desc: py(p.occupationIndexDesc) ? p.occupationIndexDesc : '',
      estado_equipo: o(p.deviceStatusCode),
    };
  });
}

const ACTUAL = 'temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,uv_index,precipitation,weather_code';
const HORARIO = 'temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,uv_index,precipitation_probability,precipitation,weather_code';

/** quote_plus de Python con safe=",". */
const quote = (s) => encodeURIComponent(s).replace(/[!*'()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
  .replace(/%2C/g, ',').replace(/%20/g, '+');

/** zonas: [{id, punto:[lon, lat]}] -> URL de Open-Meteo con un punto por zona. */
export function urlClima(zonas) {
  const q = [['latitude', zonas.map((z) => String(z.punto[1])).join(',')],
    ['longitude', zonas.map((z) => String(z.punto[0])).join(',')],
    ['current', ACTUAL], ['hourly', HORARIO], ['timezone', 'America/Montevideo'], ['past_days', '1'], ['forecast_days', '3']];
  return URL_CLIMA + '?' + q.map(([k, v]) => quote(k) + '=' + quote(v)).join('&');
}

/** Como h["x"][i] de Python: falla si falta la lista o el elemento. */
const en = (lista, i) => {
  if (!Array.isArray(lista) || i >= lista.length) throw new Error('Open-Meteo: faltan datos');
  return lista[i];
};

export function parsearClima(obj, zonas) {
  if (typeof obj === 'string') obj = JSON.parse(obj);
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    if (py(obj.error)) throw new Error(`Open-Meteo: ${obj.reason}`);
    obj = [obj];
  }
  if (obj.length !== zonas.length) throw new Error('Open-Meteo devolvio otra cantidad de puntos');
  const zonasOut = {};
  zonas.forEach((z, k) => {
    const c = obj[k].current, h = obj[k].hourly;
    if (!c || !h) throw new Error('Open-Meteo: falta current u hourly');
    const o = (x) => x ?? null;
    const actual = { temp: o(c.temperature_2m), sensacion: o(c.apparent_temperature), viento: o(c.wind_speed_10m),
      rafagas: o(c.wind_gusts_10m), viento_dir: o(c.wind_direction_10m), nubes: o(c.cloud_cover), uv: o(c.uv_index),
      lluvia_mm: o(c.precipitation), codigo: o(c.weather_code) };
    if (!Array.isArray(h.time)) throw new Error('Open-Meteo: falta hourly.time');
    const horas = h.time.map((t, i) => ({
      t: aHoraLocal(t), temp: en(h.temperature_2m, i), viento: en(h.wind_speed_10m, i), viento_dir: en(h.wind_direction_10m, i),
      nubes: en(h.cloud_cover, i), uv: en(h.uv_index, i), lluvia_prob: en(h.precipitation_probability, i),
      lluvia_mm: en(h.precipitation, i), codigo: en(h.weather_code, i),
    }));
    zonasOut[z.id] = { actual, horas };
  });
  return { zonas: zonasOut };
}

// ------------------------------------------------------------------ copias y fuentes
const leer = (clave) => { try { return JSON.parse(localStorage.getItem(clave) || 'null'); } catch { return null; } };
const guardar = (clave, v) => { try { localStorage.setItem(clave, JSON.stringify(v)); } catch { /* lleno o bloqueado */ } };

let base = null;            // { datos, fresca, hasta, pendiente }
let fuentes = {};           // id -> { datos, actualizado, ok, hasta, pendiente, cargada }
let ultimasMarcas = null;

/** Borra todo lo que hay en memoria (para pruebas). */
export function _reiniciar() { base = null; fuentes = {}; ultimasMarcas = null; }

async function pedirJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

/** La base de playas: se pide una vez; si falla se usa la copia guardada; si no hay ninguna, lanza. */
function traerBase() {
  if (base && base.datos && (base.fresca || reloj() < base.hasta)) return Promise.resolve(base.datos);
  if (base && base.pendiente) return base.pendiente;
  if (base && !base.datos && reloj() < base.hasta) return Promise.reject(new Error('No hay base de playas'));
  const previa = base ? base.datos : leer('playas.f.base');
  const b = base = { datos: previa, fresca: false, hasta: 0, pendiente: null };
  b.pendiente = (async () => {
    await Promise.resolve();
    try {
      const j = await pedirJson('datos/base.json');
      if (!j || !Array.isArray(j.playas) || !Array.isArray(j.zonas)) throw new Error('base invalida');
      b.datos = j; b.fresca = true;
      guardar('playas.f.base', j);
    } catch (e) {
      b.hasta = reloj() + REINTENTO;
      if (!b.datos) throw new Error('No hay base de playas: ' + (e && e.message));
    } finally { b.pendiente = null; }
    return b.datos;
  })();
  return b.pendiente;
}

function fuente(id) {
  let f = fuentes[id];
  if (!f) {
    f = fuentes[id] = { datos: null, actualizado: null, ok: false, hasta: 0, pendiente: null };
    const c = leer('playas.f.' + id);            // ultima copia buena de otra visita
    if (c && c.datos != null) { f.datos = c.datos; f.actualizado = c.actualizado ?? null; }
  }
  return f;
}

/** Pide la fuente si ya venció su vigencia (o su reintento). Nunca lanza. */
function refrescar(id, pedir) {
  const f = fuente(id);
  if (f.pendiente) return f.pendiente;
  if (reloj() < f.hasta) return Promise.resolve();
  f.pendiente = (async () => {
    await Promise.resolve();
    try {
      const r = await pedir();
      f.datos = r.datos; f.actualizado = r.actualizado; f.ok = r.ok;
      f.hasta = reloj() + VIGENCIA[id];
      guardar('playas.f.' + id, { datos: r.datos, actualizado: r.actualizado, ok: r.ok });
    } catch {
      f.ok = false;
      f.hasta = reloj() + REINTENTO;
    } finally { f.pendiente = null; }
  })();
  return f.pendiente;
}

const ahoraIso = () => new Date(reloj()).toISOString();

const pedirBanderas = async () => ({ datos: parsearCasillas(await pedirJson(URL_CASILLAS)), actualizado: ahoraIso(), ok: true });

async function pedirAgua() {
  const j = await pedirJson('datos/agua.json');
  if (!j || typeof j.datos !== 'object' || j.datos === null || Array.isArray(j.datos)) throw new Error('agua invalida');
  return { datos: j.datos, actualizado: j.actualizado ?? null, ok: j.ok === true };
}

async function pedirClima(pBase) {
  const b = await pBase;
  return { datos: parsearClima(await pedirJson(urlClima(b.zonas)), b.zonas), actualizado: ahoraIso(), ok: true };
}

async function leerMarcas(marcas) {
  if (typeof marcas !== 'function') return {};
  let corte;
  try {
    const m = await Promise.race([marcas(), new Promise((_, no) => { corte = setTimeout(() => no(new Error('marcas tardó')), TIMEOUT); })]);
    if (!m || typeof m !== 'object') throw new Error('marcas inválidas');
    return (ultimasMarcas = m);
  } catch {
    return ultimasMarcas || {};
  } finally { clearTimeout(corte); }
}

const fechaMeta = (a) => { try { return a ? iso(aDt(a)) : null; } catch { return null; } };

/** Estado crudo con la forma de /api/estado. `marcas`: async () => {playa_id: [{hora, nivel, quien, indice, demanda}]}. */
export async function traerEstado({ marcas } = {}) {
  const pBase = traerBase();
  pBase.catch(() => {});
  const [, , , , reportes] = await Promise.all([
    pBase, refrescar('banderas', pedirBanderas), refrescar('agua', pedirAgua),
    refrescar('clima', () => pedirClima(pBase)), leerMarcas(marcas)]);
  const b = await pBase, ban = fuente('banderas'), ag = fuente('agua'), cl = fuente('clima');
  if (ban.datos == null && cl.datos == null) throw new Error('Sin banderas ni clima: no hay datos');
  const correcciones = {};
  for (const [id, rs] of Object.entries(reportes)) { try { correcciones[id] = ajuste(rs); } catch { /* marcas raras: sin corrección */ } }
  const metas = [['banderas', ban], ['agua', ag], ['clima', cl]].map(([id, f]) =>
    ({ id, nombre: NOMBRES[id], actualizado: fechaMeta(f.actualizado), ok: f.ok, url: URLS[id] }));
  return armarEstado(new Date(reloj()), b, ban.datos || [], ag.datos || {}, cl.datos, metas, reportes, correcciones);
}

/** Estimacion original de una playa ahora, con la base y el clima que ya hay en memoria (para guardar con una marca). */
export function originalDe(playaId) {
  const vacio = { indice: null, demanda: null };
  const playa = base && base.datos && base.datos.playas.find((p) => p.id === playaId);
  const clima = fuentes.clima && fuentes.clima.datos;
  if (!playa || !clima) return vacio;
  try { return estimacionOriginal(playa, clima, new Date(reloj())); } catch { return vacio; }
}
