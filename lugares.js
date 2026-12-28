// Ferias, shoppings y lugares. Todo sale de geo/lugares.json (herramientas/armar_lugares.py): acá solo se calcula
// qué hay el día elegido, si está abierto a esa hora y cuánta gente se estima. No tocan la estimación de las playas.
// La gente sale de los boletos de ómnibus (herramientas/medir_lugares.py) y va comparada con la hora más llena de ese
// mismo lugar (en los shoppings y el Barrio de los Judíos, la de diciembre antes de Navidad). Donde los boletos no alcanzan para medir, el nivel es 0: sin dato.
import { claveDiaMs, minutoDelDia, metros, numeroDeClave, indiceHoras, cercana } from './util.js';
import { demanda, reporteVigente } from './directo/calculo.js';

export const TIPOS = {
  feria: { nombre: 'Ferias de barrio' },
  especial: { nombre: 'Ferias especiales' },
  evento: { nombre: 'Eventos grandes' },
  shopping: { nombre: 'Shoppings' },
  barrio: { nombre: 'Centro y barrios' },
  parque: { nombre: 'Parques' },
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
  if (l.tipo === 'evento') return { va, estado: 'no_se', texto: ini == null ? 'Es ese día, pero no sabemos la hora' : `${min < ini ? 'Empieza' : 'Empezó'} a las ${horaTexto(ini)}` };
  if (dudoso) return { va, estado: 'no_se', texto: VISPERAS.has(clave.slice(5)) ? 'Víspera de feriado: puede cerrar antes' : 'Es feriado: puede no abrir, confirmalo' };
  if (ini != null && min < ini) return { va, estado: 'cerrado', texto: `Abre a las ${horaTexto(ini)}` };
  if (fin != null && min >= fin) return { va, estado: 'cerrado', texto: `Ya cerró, a las ${horaTexto(fin)}` };
  if (ini == null) return { va, estado: 'no_se', texto: 'Ese día va, pero no sabemos la hora' };
  if (fin == null) return { va, estado: 'abierto', texto: `Abiert${o} desde las ${horaTexto(ini)}` };
  return { va, estado: 'abierto', texto: `Abiert${o} hasta las ${horaTexto(fin)}` };
}

// ---- cuánta gente ----
const NIVELES = [[0.25, 1], [0.5, 2], [0.75, 3]]; // parte de la hora más llena; más que eso, 4
// Alrededor de Navidad y Reyes. Mismo orden que TRAMOS de medir_lugares.py; cada lugar trae sus multiplicadores por tramo: [hábil, finde].
const FIESTAS = [['12-01', '12-09', 'ya empezaron las compras de Navidad'], ['12-10', '12-19', 'compras de Navidad'], ['12-20', '12-23', 'últimos días antes de Navidad'], ['12-26', '12-26', 'día después de Navidad'],
  ['12-27', '12-30', 'entre Navidad y Año Nuevo'], ['01-02', '01-03', 'días antes de Reyes'], ['01-04', '01-05', 'días antes de Reyes'], ['01-07', '01-09', 'después de Reyes']];

// Día de la Madre, del Padre y del Niño: [mes, qué domingo]. La Cámara de Comercio a veces los corre: revisarlos cada año.
const REGALOS = [['05', 2, 'semana del Día de la Madre'], ['07', 2, 'semana del Día del Padre'], ['08', 3, 'semana del Día del Niño']];
/** Cuánta más gente por la fecha: { por: 1 = día común, motivo }. De las tres de regalos, los seis días antes; el siguiente ya es normal. */
export function multiplicador(l, clave) {
  const g = l.gente || {}, md = clave.slice(5), f = g.fiestas ? FIESTAS.findIndex(([a, b]) => md >= a && md <= b) : -1;
  if (f >= 0) return { por: g.fiestas[diaSemana(clave) % 6 ? 0 : 1][f], motivo: FIESTAS[f][2] };
  const regalo = g.regalo, d = Number(clave.slice(8)), k = REGALOS.findIndex(([m]) => m === clave.slice(5, 7));
  if (!regalo || k < 0) return { por: 1, motivo: '' };
  const primero = ((((d - diaSemana(clave) - 1) % 7) + 7) % 7) + 1, faltan = primero + 7 * (REGALOS[k][1] - 1) - d;
  return faltan >= 1 && faltan <= 6 ? { por: regalo[k], motivo: REGALOS[k][2] } : { por: 1, motivo: '' };
}

/**
 * La curva está medida en enero y febrero, cuando los shoppings tienen menos gente. De marzo a noviembre, los fines de
 * semana van más llenos (herramientas/medir_meses.py). Entre semana no se corrige: los boletos y Google no coinciden.
 */
export function factorMes(l, clave) {
  const mes = Number(clave.slice(5, 7));
  return mes >= 3 && mes <= 11 && diaSemana(clave) % 6 === 0 ? l.gente?.finde_mar_nov ?? 1 : 1;
}

/**
 * Al principio del mes, con el sueldo cobrado, se compra más que al final (herramientas/medir_dia_mes.py). En diciembre y en
 * las fechas de `multiplicador` no se aplica: esos números ya se midieron en esos mismos días.
 */
export function parteDelMes(l, clave) {
  const v = l.gente?.dia_mes?.[diaSemana(clave) % 6 ? 0 : 1], d = Number(clave.slice(8));
  if (!v || clave.slice(5, 7) === '12' || multiplicador(l, clave).motivo) return 1;
  return v[d <= 10 ? 0 : d <= 20 ? 1 : 2];
}

/** La curva junta enero y febrero, y en enero la ciudad se vacía más (herramientas/medir_enero.py). Tampoco va en las fechas especiales. */
export function eneroFebrero(l, clave) {
  const v = l.gente?.enero_febrero?.[diaSemana(clave) % 6 ? 0 : 1], mes = Number(clave.slice(5, 7));
  return !v || mes > 2 || multiplicador(l, clave).motivo ? 1 : v[mes - 1];
}

const FERIA_NOCTURNA = (md) => md >= '11-25' || md <= '01-05';
/** 'invierno' (mayo a agosto), 'medio' (marzo, abril y de setiembre a noviembre) o null en verano, que es la curva de siempre. */
export function estacionDe(clave) {
  const mes = Number(clave.slice(5, 7));
  return mes === 12 || mes < 3 ? null : mes >= 5 && mes <= 8 ? 'invierno' : 'medio';
}
/** Parte de la hora más llena para ese día y hora, con la fecha y la estación ya puestas; null si no hay medida. */
function deLaCurva(l, clave, hora, dia) {
  const g = l.gente, md = clave.slice(5), k = md === '01-06' || dia === 0 ? 2 : dia === 6 ? 1 : 0; // Reyes se mueve como un domingo
  const noche = FERIA_NOCTURNA(md) ? g.noche_feria?.[k ? 1 : 0][hora] : null;
  if (noche != null) return noche; // ya está medida en esas fechas
  if (l.tipo === 'parque' && k === 0 && estacionDe(clave)) return null; // de marzo a noviembre los boletos cuentan a los que estudian o trabajan al lado
  const v = (g.estaciones?.[estacionDe(clave)]?.[k] ?? g.curva[k])?.[hora];
  return v == null ? null : v * multiplicador(l, clave).por * factorMes(l, clave) * parteDelMes(l, clave) * eneroFebrero(l, clave);
}

/** El clima de la hora más cercana, de la zona de costa que le toca al lugar. */
export function climaDe(l, fecha, zonas) {
  const lon = l.lugar[0], z = zonas?.[lon < -56.27 ? 'oeste' : lon < -56.03 ? 'rambla' : lon < -55.88 ? 'ciudad_costa' : 'costa_oro'];
  const ix = indiceHoras(z?.horas), k = cercana(ix, +fecha, 5400000);
  return k >= 0 ? ix.it[k] : null;
}

/**
 * Cuánto cambia la gente con el clima de esa hora respecto de un día normal (1 = igual), medido por tipo de lugar en
 * medir_lugares.py. La temperatura va contra la normal de ese mes y esa hora; `lluvia_dia_mm`, lo llovido desde las 6.
 */
export function factorClima(clima, tipo, h, clave, hora) {
  const c = clima?.[tipo];
  if (!c || !h) return 1;
  const normal = clima.normal?.[String(Number(clave.slice(5, 7)))]?.[hora];
  const a = Number.isFinite(normal) && Number.isFinite(h.temp) ? Math.max(-2, Math.min(2, (h.temp - normal) / 5)) : 0; // sin salirse de lo medido
  const f = 1 + c.fijo + (c.temp || 0) * a + (c.temp2 || 0) * a * a + (c.nubes || 0) * ((h.nubes ?? 50) / 100 - 0.5) + (c.llovido || 0) * Math.sqrt(h.lluvia_dia_mm || 0);
  return Math.max(0.1, Math.min(1.5, f));
}

/**
 * Gente en un lugar: { nivel 0 a 4, indice, reporte }. 0 = sin dato, o cerrado. 1 en el índice es la hora más llena de
 * ese mismo lugar y tipo de día en un verano común (en los shoppings y el Barrio de los Judíos, de diciembre antes de Navidad), así que no sirve para comparar un lugar con otro.
 * Lo que marcó alguien hace menos de 90 minutos le gana a la estimación (solo mirando "ahora").
 * `pocoPrecisa`: la cuenta no está medida en ese lugar. En los parques en prueba se saca cuando las marcas la confirman.
 */
export function genteLugar(l, fecha, datos = {}) {
  const est = estimarLugar(l, fecha, datos);
  const rep = datos.ahora ? reporteVigente(datos.marcas?.[l.id] || [], +fecha) : null;
  if (rep) return { nivel: rep.nivel, indice: est.indice, reporte: rep, pocoPrecisa: false };
  const t = l.gente?.tipo;
  return { ...est, reporte: null, pocoPrecisa: est.nivel > 0 && (t === 'clima' || (t === 'prueba' && !datos.parquesAprobados)) };
}

function estimarLugar(l, fecha, { zonas, curvaFerias, curvaPaseos, clima } = {}) {
  const nada = { nivel: 0, indice: null }, g = l.gente;
  if (!g) return nada;
  const ms = +fecha, clave = claveDiaMs(ms), md = clave.slice(5), e = estadoLugar(l, fecha);
  if (e.estado === 'cerrado' || e.estado === 'no_se' || (g.tipo !== 'clima' && g.tipo !== 'prueba' && (FERIADOS.has(md) || VISPERAS.has(md)))) return nada;
  const hora = Math.floor(minutoDelDia(ms) / 60), dia = diaSemana(clave);
  let i = null;
  if (g.tipo === 'feria') i = curvaFerias ? curvaFerias[hora] * g.tamano * factorClima(clima, 'feria', climaDe(l, fecha, zonas), clave, hora) : null;
  else if (g.tipo === 'prueba') {
    const h = climaDe(l, fecha, zonas);
    i = curvaPaseos ? curvaPaseos[hora] * (clima?.parques?.[estacionDe(clave)]?.[hora] ?? 1) * factorClima(clima, 'parque', h, clave, hora) : null;
  } else if (g.tipo === 'clima') {
    const h = climaDe(l, fecha, zonas);
    i = h ? demanda(h) : null;
  } else {
    i = deLaCurva(l, clave, hora, dia);
    if (i != null) { // en los barrios solo hay cuenta de 9 a 22
      // entre semana el clima casi no cambia los shoppings, y los barrios ningún día: no mejoró la cuenta
      const m = l.tipo === 'barrio' ? null : l.tipo === 'parque' ? 'parque' : l.tipo === 'especial' ? 'nocturna' : dia === 0 || dia === 6 ? 'shopping' : null;
      if (m) i *= factorClima(clima, m, climaDe(l, fecha, zonas), clave, hora);
    }
  }
  if (g.iemanja && md === '02-02' && hora >= g.iemanja) i = Math.max(i ?? 0, 1); // 2 de febrero: más que su mejor hora en los seis años medidos
  if (!Number.isFinite(i)) return nada;
  return { nivel: NIVELES.find(([tope]) => i <= tope)?.[1] ?? 4, indice: Math.min(1, i) };
}

/** "Casi vacía" para una feria, "Casi vacío" para un parque o un shopping. */
export const textoGente = (l, texto) => (l.fem || l.tipo === 'feria' || l.tipo === 'especial' ? texto : texto.replace('vacía', 'vacío'));

/** De dónde sale el color, en criollo. */
export function origenGente(l) {
  const t = l.gente?.tipo;
  if (t === 'feria') return 'Estimación por la hora, el tamaño de la feria y la lluvia, según los boletos de ómnibus.';
  if (t === 'prueba') return 'Estimación por la hora en que la gente sale a pasear, la lluvia y las nubes.';
  if (t === 'clima') return 'Estimación por la hora, el día y el clima.';
  if (l.tipo === 'barrio') return `Estimación por los boletos de ómnibus, contra su hora más llena${l.gente.vara_dic ? ' de diciembre' : ''}. Entre semana cuenta también a los que salen de trabajar.`;
  if (l.tipo === 'shopping' && t) return 'Estimación por los boletos de ómnibus y el clima, comparada con su hora más llena de diciembre.';
  if (t) return `Estimación por los boletos de ómnibus y el clima, comparada con ${l.tipo === 'especial' ? 'su' : 'su propia'} hora más llena.`;
  return '';
}

/** Las ferias solo existen el día que van; un shopping o un museo se ve siempre, apagado si está cerrado. */
export const seMuestra = (l, est) => (['feria', 'especial', 'evento'].includes(l.tipo) ? est.va === true : true);

export function paraMapa(lugares, fecha, capas, datos) {
  const out = [];
  for (const l of lugares) {
    if (!capas[l.tipo]) continue;
    const e = estadoLugar(l, fecha);
    if (!seMuestra(l, e)) continue;
    const lejos = l.tipo === 'evento' || l.tipo === 'especial' || l.tipo === 'shopping' || l.tipo === 'barrio' || l.famosa ? 1 : 0; // se ven de lejos
    out.push({ type: 'Feature', geometry: { type: 'Point', coordinates: l.lugar },
      properties: { id: l.id, tipo: l.tipo, nombre: l.nombre, cerrado: e.estado === 'cerrado' ? 1 : 0, nivel: 'g' + genteLugar(l, fecha, datos).nivel, lejos, prio: { evento: -1, especial: 0, shopping: 1, barrio: 1.5, parque: 2, feria: 3, interes: 4 }[l.tipo] } });
  }
  return out;
}

/** Lo que hay cerca de una playa ese día, de más cerca a más lejos. */
export function cercaDe(lugares, centro, fecha, datos, { radio = 1500, max = 5 } = {}) {
  const out = [];
  for (const l of lugares) {
    const m = metros(centro, l.lugar);
    if (m > radio) continue;
    const e = estadoLugar(l, fecha);
    if (seMuestra(l, e)) { const g = genteLugar(l, fecha, datos); out.push({ l, m, e, nivel: g.nivel, pocoPrecisa: g.pocoPrecisa }); }
  }
  const ev = (x) => (x.l.tipo === 'evento' ? 0 : 1); // un evento grande va primero: puede llenar la zona
  return out.sort((a, b) => ev(a) - ev(b) || a.m - b.m).slice(0, max);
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
  return r.json();
}

/** Lo que resume la tarea de GitHub: eventos grandes y si la estimación de los parques ya pasó la prueba. Son extras. */
export async function traerExtras() {
  const pedir = async (n) => { try { const r = await fetch(`datos/${n}.json`, { signal: AbortSignal.timeout(20000) }); return r.ok ? await r.json() : null; } catch { return null; } };
  const [ev, pa] = await Promise.all([pedir('eventos'), pedir('parques')]);
  const valido = (e) => typeof e?.id === 'string' && typeof e.nombre === 'string' && Array.isArray(e.lugar) && e.lugar.every(Number.isFinite) && e.fechas && /^https:\/\//.test(e.url || 'https://');
  return { eventos: (Array.isArray(ev?.eventos) ? ev.eventos : []).filter(valido).map((e) => ({ ...e, tipo: 'evento' })), aprobados: pa?.aprobado === true };
}

// ---- qué capas quiere ver cada uno ----
const CLAVE = 'playas.capas';
export function leerCapas() {
  const c = { feria: true, especial: true, evento: true, shopping: true, barrio: true, parque: true, interes: true };
  try { const g = JSON.parse(localStorage.getItem(CLAVE) || '{}'); for (const k of Object.keys(c)) if (typeof g[k] === 'boolean') c[k] = g[k]; } catch { /* sin almacenamiento */ }
  return c;
}
export function guardarCapas(c) { try { localStorage.setItem(CLAVE, JSON.stringify(c)); } catch { /* sin almacenamiento */ } }
