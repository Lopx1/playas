// "Hoy es buen día para…": junta el clima del día con la gente estimada y dice a dónde conviene ir y a qué hora.
// Solo cuentas, sin página: también sirve para mandar avisos. Nunca recomienda un lugar sin estimación ni uno "poco preciso".
import { genteLugar, estadoLugar, climaDe, multiplicador } from './lugares.js';
import { fechaDeClave, indiceHoras, cercana } from './util.js';

const llueve = (h) => (h.lluvia_mm || 0) >= 0.3 || (h.lluvia_prob ?? 0) >= 50;
const seco = (h) => !llueve(h) && (h.lluvia_dia_mm || 0) < 5;
const LINDO = {
  playa: (h) => h.temp >= 24 && h.viento <= 30 && (h.nubes ?? 0) <= 80 && seco(h),
  parque: (h) => h.temp >= 16 && h.temp <= 30 && h.viento <= 40 && seco(h),
  calle: (h) => h.temp >= 10 && h.temp <= 31 && h.viento <= 45 && !llueve(h),
};
const PARQUES = ['pa-rodo', 'pa-roosevelt', 'pa-prado', 'pa-batlle', 'pa-rivera', 'pa-capurro'];
const MUCHO = 1.35; // desde acá la fecha llena un lugar bastante más que un día común

/** El tramo seguido más largo de horas que cumplen, [desde, hasta), de dos horas o más. */
export function tramo(horas, cumple) {
  let mejor = null, ini = null;
  for (let i = 0; i <= horas.length; i++) {
    if (i < horas.length && cumple(horas[i])) { ini ??= horas[i]; continue; }
    if (ini != null) { const fin = horas[i - 1] + 1; if (fin - ini >= 2 && (!mejor || fin - ini > mejor[1] - mejor[0])) mejor = [ini, fin]; ini = null; }
  }
  return mejor;
}
const rango = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
const clima = (hs) => {
  const t = hs.map((h) => Math.round(h.temp)), a = Math.min(...t), b = Math.max(...t);
  return a === b ? `${a}°` : `${a} a ${b}°`;
};

/**
 * { buenos: [{ id, tipo, nombre, horas: [a, b], nivel, texto }], evitar: [{ id, tipo, nombre, texto }] }
 * clave: día 'AAAA-MM-DD'. desde: primera hora que interesa (hoy, la que viene).
 */
export function ideasDelDia({ playas, lugares, datos, zonas, clave, desde = 9, hoy = false }) {
  const buenos = [], evitar = [], a = (h) => fechaDeClave(clave, h * 60 + 30), el = (id) => lugares.find((l) => l.id === id);
  const nivel = (l, h) => { const g = genteLugar(l, a(h), { ...datos, ahora: false }); return g.pocoPrecisa ? 0 : g.nivel; };
  const abierto = (l, h) => !['cerrado', 'no_se'].includes(estadoLugar(l, a(h)).estado);
  const delClima = (l, cuando) => (h) => { const c = climaDe(l, a(h), zonas); return !!c && cuando(c); };
  const sumar = (l, horas, cuando, extra) => {
    const t = tramo(horas, (h) => { const n = nivel(l, h); return n > 0 && n <= 2 && abierto(l, h) && (!cuando || delClima(l, cuando)(h)); });
    if (!t) return false;
    const hs = rango(...t), n = Math.max(...hs.map((h) => nivel(l, h))), cs = hs.map((h) => climaDe(l, a(h), zonas)).filter(Boolean);
    buenos.push({ id: l.id, tipo: l.tipo, nombre: l.nombre, horas: t, nivel: n, texto: [cs.length ? clima(cs) : null, extra].filter(Boolean).join(', ') });
    return true;
  };

  // playa: el tramo con lindo clima, y ahí la más tranquila de la rambla y la de Ciudad de la Costa, que son a las que se va.
  const horasPlaya = rango(Math.max(9, desde), 20), idx = new Map(playas.map((p) => [p.id, indiceHoras(p.gente?.estimada?.horas)]));
  const dePlaya = (p, h) => { const ix = idx.get(p.id), k = cercana(ix, +a(h), 3600000); return k >= 0 ? ix.it[k] : null; };
  const zona = { lugar: [-56.14, -34.91] }, tp = tramo(horasPlaya, delClima(zona, LINDO.playa));
  if (tp) {
    const hs = rango(...tp);
    const todas = playas.filter((p) => !p.inhabilitada && !(hoy && p.banio?.nivel === 'no' && p.banio.titulo === 'Salir de la playa')).map((p) => {
      const v = hs.map((h) => dePlaya(p, h)).filter(Boolean);
      return { p, max: v.length === hs.length ? Math.max(...v.map((x) => x.nivel)) : 9, ind: v.reduce((s, x) => s + x.indice, 0) };
    }).filter((x) => x.max <= 2).sort((x, y) => x.ind - y.ind);
    const calmas = ['rambla', 'ciudad_costa'].map((z) => todas.find((x) => x.p.zona === z)).filter(Boolean);
    if (calmas.length) {
      const nadie = hoy && calmas.every((x) => x.p.banio?.nivel === 'no');
      buenos.push({ id: calmas[0].p.id, tipo: 'playa', nombre: 'Playa', horas: tp, nivel: Math.max(...calmas.map((x) => x.max)),
        texto: `${clima(hs.map((h) => climaDe(zona, a(h), zonas)))}. Más tranquilas: ${calmas.map((x) => x.p.nombre).join(' y ')}${nadie ? '. Hoy no es apta para bañarse' : ''}` });
    }
  }
  // una feria famosa vale para el día aunque junte gente: conviene temprano
  const feria = lugares.find((l) => l.famosa && estadoLugar(l, a(10)).va);
  if (feria) sumar(feria, rango(hoy ? Math.max(7, desde) : 7, 15), LINDO.calle, 'conviene temprano');
  let parques = 0;
  for (const id of PARQUES) { if (parques < 1 && el(id) && sumar(el(id), rango(Math.max(9, desde), 20), LINDO.parque)) parques++; }
  for (const id of ['ba-centro', 'ba-reus']) {
    const l = el(id), f = l ? multiplicador(l, clave) : null;
    if (!l) continue;
    if (f.por >= MUCHO && rango(10, 18).some((h) => nivel(l, h) > 0)) evitar.push({ id, por: f.por, tipo: l.tipo, nombre: l.nombre, texto: `${f.por >= 2 ? `${Math.round(f.por)} veces la gente` : `${Math.round((f.por - 1) * 100)} % más gente`} que un día común: ${f.motivo}` });
    else sumar(l, rango(Math.max(9, desde), 18), LINDO.calle);
  }
  // shoppings: se recomiendan cuando afuera no se puede estar; se avisa cuando la fecha los llena
  const sh = lugares.filter((l) => l.tipo === 'shopping' && l.gente), fs = sh.map((l) => multiplicador(l, clave)).filter((f) => f.por >= MUCHO);
  if (fs.length > sh.length / 2) evitar.push({ id: sh[0].id, por: fs[0].por, tipo: 'shopping', nombre: 'Shoppings', texto: `mucha más gente que un día común: ${fs[0].motivo}` });
  else if (!buenos.some((b) => b.tipo === 'playa' || b.tipo === 'parque')) for (const l of sh) if (sumar(l, rango(Math.max(10, desde), 21), null, 'bajo techo')) break;
  return { buenos: buenos.slice(0, 4), evitar: evitar.sort((x, y) => y.por - x.por).slice(0, 2) };
}

/** "de 10 a 13", o "hasta las 13" si ya empezó. */
export const textoHoras = ([a, b], ahora = null) => (ahora != null && a <= ahora ? `hasta las ${b}` : `de ${a} a ${b}`);
