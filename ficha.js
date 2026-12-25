// Ficha de playa: todo se arma con nodos de texto (nada de innerHTML con datos de la API).
import { genteA, GENTE_TEXTO, sePuedeMarcar } from './gente.js';
import { h, hhmm, hace, etiquetaDia, n0, n1, redondeo, parseFecha, puntoCardinal, numeroDia, diaEnCriollo, indiceHoras, kmTexto } from './util.js';
import { icono, marcaNivel, marcaLugar, bandera, lampara, BANDERA_TEXTO } from './iconos.js';
import { climaA, horasDe, ZONAS } from './datos.js';
import { alturaSol, cuboUI, FASE_TEXTO, fase } from './sol.js';
import { LUZ_TEXTO } from './lista.js';
import { banioA } from './dia.js';
import { textoGente } from './lugares.js';

const LIMITE_ENTERO = 500, LIMITE_MEDIA = 200;

export function iconoClima(codigo, noche) {
  const c = Number(codigo);
  if (c >= 95) return icono('tormenta');
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return icono('lluvia');
  if (c === 45 || c === 48) return icono('niebla');
  if (c === 3) return icono('nube');
  if (c === 2) return icono(noche ? 'nube' : 'solnube');
  return icono(noche ? 'luna' : 'sol');
}

export function flechaViento(grados, tam = 16) {
  const s = icono('flecha', { tam, clase: 'viento' });
  s.style.transform = `rotate(${Math.round(((grados ?? 0) + 180) % 360)}deg)`; // el dato es de dónde viene: la flecha va hacia donde sopla
  return s;
}
export const textoViento = (v, dir) => `${n0(v)} km/h${dir != null ? ' del ' + puntoCardinal(dir) : ''}`;

function seccion(titulo, nota, ...hijos) {
  const id = 'sec-' + Math.random().toString(36).slice(2, 7);
  return h('section', { clase: 'sec', 'aria-labelledby': id },
    h('div', { clase: 'sec-cab' }, h('h3', { id, clase: 'sec-titulo' }, titulo), nota ? h('span', { clase: 'sec-nota' }, nota) : null),
    ...hijos);
}

/** Lo que dice la cabecera de la ficha: el baño hoy; de otro día, la gente a esa hora (salvo la inhabilitada, que lo está siempre). */
export function resumenFicha(p, { otroDia, fecha }) {
  if (otroDia && !p.inhabilitada) {
    const n = genteA(p, fecha, false).nivel;
    return { nivel: 'g' + n, marca: 'g' + n, texto: GENTE_TEXTO[n] };
  }
  const b = banioA(p, otroDia);
  return { nivel: b.nivel, marca: b.nivel, texto: b.titulo };
}

/** Las horas de una lista que caen en el día elegido; hoy, desde la hora actual (la de hace menos de una hora incluida). */
function horasDelDia(lista, ctx) {
  const ix = indiceHoras(lista), dia = numeroDia(+ctx.fecha), desde = ctx.otroDia ? -Infinity : Date.now() - 3600000;
  const out = [];
  for (let i = 0; i < ix.ms.length && out.length < 24; i++) if (ix.ms[i] > desde && numeroDia(ix.ms[i]) === dia) out.push({ x: ix.it[i], ms: ix.ms[i] });
  return out;
}

function bloqueGente(p, ctx) {
  const g = genteA(p, ctx.fecha, ctx.ahora), est = p.gente?.estimada;
  if (!g.nivel && !g.oficial) return h('p', { clase: 'gente gente-sin' }, 'Cantidad de gente: sin dato');
  const horas = horasDelDia(est?.horas, ctx);
  let elegida = 0, md = Infinity;
  horas.forEach((x, i) => { const d = Math.abs(x.ms - ctx.fecha); if (d < md) { md = d; elegida = i; } });
  const barras = horas.map(({ x, ms }, i) => {
    const t = new Date(ms), hh = hhmm(t).slice(0, 2);
    const b = h('button', { type: 'button', clase: 'gb' + (i === elegida ? ' es-sel' : ''), dataset: { gente: x.nivel }, estilo: { '--a': `${Math.max(5, Math.sqrt(x.indice) * 100).toFixed(0)}%` },
      'aria-label': `${etiquetaDia(t)} ${hhmm(t)}: ${GENTE_TEXTO[x.nivel].toLowerCase()}`, 'aria-pressed': String(i === elegida) },
      h('span', { clase: 'gb-barra' }), h('span', { clase: 'gb-h' }, Number(hh) % 4 === 0 ? hh : ''));
    b.addEventListener('click', () => ctx.irAHora(t));
    return b;
  });
  const origen = g.oficial ? 'Dato oficial de la Intendencia.'
    : g.reporte ? `Lo marcó ${g.reporte.personas === 1 ? 'alguien' : g.reporte.personas + ' personas'} en la playa, ${hace(new Date(g.reporte.hora))}. Las barras son la estimación.`
    : !est ? ''
    : est.base === 'uso' ? `Estimación, no un conteo: según seis veranos de viajes en ómnibus, la basura de la playa, la hora, el día y el clima.${g.confianza === 'baja' ? ' Acá es menos precisa.' : ''}`
      : p.departamento === 'Montevideo' ? 'Estimación poco precisa: no hay datos de uso propios, se calcula como la playa vecina.'
      : 'Estimación poco precisa: en Canelones no hay datos de uso, se calcula por la población cercana, la hora, el día y el clima.';
  return h('section', { clase: 'gente gente-con', dataset: { gente: g.nivel }, 'aria-label': 'Cantidad de gente' },
    h('div', { clase: 'gente-cab' }, marcaNivel('g' + g.nivel, { tam: 44 }),
      h('div', null, h('span', { clase: 'gente-rotulo' }, ctx.ahora ? 'Gente ahora' : `Gente · ${etiquetaDia(ctx.fecha)} ${hhmm(ctx.fecha)}`),
        h('strong', { clase: 'gente-detalle' }, g.oficial?.detalle || GENTE_TEXTO[g.nivel]))),
    barras.length ? h('div', { clase: 'gente-barras', role: 'group', 'aria-label': 'Gente estimada por hora' }, ...barras) : null,
    h('p', { clase: 'gente-nota' }, origen));
}

/** "¿Estás ahí?": lo que marca la gente corrige la estimación. */
export function bloqueReporte(p, ctx) {
  if (ctx.otroDia || !sePuedeMarcar()) return null; // lo que se ve en la playa es de ahora
  const mio = ctx.miReporte;
  const botones = [1, 2, 3, 4].map((n) => {
    const b = h('button', { type: 'button', clase: `rep-b rep-b${n}`, dataset: { gente: n }, 'aria-pressed': String((mio?.nivel ?? mio?.quiso) === n) },
      marcaNivel('g' + n, { tam: 30 }), h('span', null, ['', 'Vacía', 'Poca', 'Bastante', 'Mucha'][n]));
    b.disabled = !!mio?.enviando;
    b.addEventListener('click', () => ctx.alReportar(p.id, n));
    return b;
  });
  let pie = null;
  if (mio?.pideCodigo) pie = formCodigo(p, ctx, mio);
  else if (mio?.error) pie = h('p', { clase: 'rep-pie rep-error', role: 'alert' }, 'No se pudo mandar. Tocá de nuevo.');
  else if (mio?.enviando) pie = h('p', { clase: 'rep-pie' }, 'Mandando…');
  else if (mio) {
    const x = h('button', { type: 'button', clase: 'rep-borrar' }, 'Borrar');
    x.addEventListener('click', () => ctx.alReportar(p.id, 0));
    pie = h('p', { clase: 'rep-pie' }, 'Gracias, ya lo ven todos. ', x);
  }
  return h('section', { clase: 'reporte', 'aria-labelledby': 'rep-t' },
    h('h3', { id: 'rep-t', clase: 'rep-t' }, '¿Estás ahí? ¿Cuánta gente hay ahora?'),
    h('div', { clase: 'rep-fila', role: 'group', 'aria-labelledby': 'rep-t' }, ...botones), pie);
}

/** La primera vez que alguien marca: el código que le pasó el grupo. */
function formCodigo(p, ctx, mio) {
  const campo = h('input', { id: 'rep-codigo', clase: 'rep-codigo', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '60' });
  campo.value = mio.texto || '';
  campo.addEventListener('input', () => { mio.texto = campo.value; }); // la ficha se vuelve a armar cada tanto
  const f = h('form', { clase: 'rep-form' },
    h('label', { for: 'rep-codigo' }, mio.equivocado ? 'Ese código no es. Fijate y probá de nuevo:' : 'Para marcar, poné el código del grupo (una sola vez):'),
    h('div', { clase: 'rep-form-fila' }, campo, h('button', { type: 'submit', clase: 'boton' }, 'Marcar')));
  f.addEventListener('submit', (e) => { e.preventDefault(); ctx.alCodigo(p.id, campo.value); });
  return f;
}

function hero(p, ctx) {
  if (ctx.otroDia && !p.inhabilitada) {
    return h('section', { clase: 'hero hero-otro', 'aria-label': 'Estado para bañarse' },
      h('div', { clase: 'hero-texto' },
        h('h3', { clase: 'hero-titulo' }, 'Bañarse: se sabe ese día'),
        h('p', { clase: 'hero-motivo' }, `Los guardavidas ponen la bandera en el día. Lo de hoy no sirve para ${diaEnCriollo(ctx.fecha)}.`)));
  }
  const futuro = !ctx.ahora;
  return h('section', { clase: 'hero', dataset: { nivel: p.banio.nivel }, 'aria-label': 'Estado para bañarse' },
    marcaNivel(p.banio.nivel, { tam: 44, clase: 'hero-marca' }),
    h('div', { clase: 'hero-texto' },
      h('h3', { clase: 'hero-titulo' }, p.banio.titulo),
      p.banio.motivo ? h('p', { clase: 'hero-motivo' }, p.banio.motivo) : null,
      h('p', { clase: 'hero-nota' }, notaBanio(p, ctx, futuro))));
}

function filaCasilla(g) {
  const c = g.base;
  const flags = [];
  if (c.bandera) flags.push(bandera(c.bandera, { tam: 34 }));
  if (c.sanitaria) flags.push(bandera('sanitaria', { tam: 34 }));
  if (!flags.length) flags.push(h('span', { clase: 'bandera-vacia', 'aria-hidden': 'true' }));
  const partes = [];
  if (c.bandera) partes.push(`Bandera ${BANDERA_TEXTO[c.bandera]?.toLowerCase() || c.bandera}`);
  if (c.sanitaria) partes.push('Sanitaria' + (c.causa ? `: ${String(c.causa).toLowerCase()}` : ''));
  return h('li', { clase: 'casilla' + (c.vigente ? '' : ' vencida') },
    h('span', { clase: 'casilla-flags' }, ...flags),
    h('span', { clase: 'casilla-texto' },
      h('span', { clase: 'casilla-nombre' }, g.nombres.join(', ') || 'Casilla'),
      h('span', { clase: 'casilla-det' }, (partes.join(' · ') || 'Sin bandera') + (c.vigente ? '' : ' · vencida'))));
}

/** De dónde sale el estado de baño, sin hacer pasar por bandera lo que no lo es. */
function notaBanio(p, ctx, futuro) {
  if (p.inhabilitada) return 'La Intendencia la mantiene inhabilitada todo el año.';
  const base = !p.casillas.length ? 'Sin banderas oficiales en esta playa'
    : p.casillas.some((c) => c.vigente) ? 'Según las banderas de ahora'
      : 'Sin guardavidas a esta hora';
  if (futuro) return `${base}. Es de ahora, no un pronóstico.`;
  return base;
}

/** Casillas con la misma bandera se juntan en una fila. */
function agrupar(casillas) {
  const m = new Map();
  for (const c of casillas) {
    const k = [c.bandera, !!c.sanitaria, c.causa, !!c.vigente].join('|');
    if (!m.has(k)) m.set(k, { base: c, nombres: [] });
    if (c.nombre) m.get(k).nombres.push(c.nombre);
  }
  return [...m.values()];
}

function banderas(p, ctx) {
  const nota = ctx.ahora ? null : 'siguen siendo de ahora';
  const cuerpo = p.casillas.length
    ? h('ul', { clase: 'casillas' }, ...agrupar(p.casillas).map(filaCasilla))
    : h('p', { clase: 'sec-vacio' }, p.departamento === 'Montevideo' ? 'Sin casillas de guardavidas con bandera ahora.' : 'Esta playa no tiene banderas oficiales.');
  return seccion('Banderas de ahora', nota, cuerpo);
}

function tiraClima(p, ctx) {
  const dia = numeroDia(+ctx.fecha), desde = ctx.otroDia ? -Infinity : Date.now() - 3600000;
  const horas = horasDe(ctx.estado, p.zona).filter((x) => +x.t > desde && numeroDia(+x.t) === dia).slice(0, 24);
  if (!horas.length) return seccion('Clima por hora', null, h('p', { clase: 'sec-vacio' }, 'Sin pronóstico para esta zona.'));
  let elegida = 0, md = Infinity;
  horas.forEach((x, i) => { const d = Math.abs(x.t - ctx.fecha); if (d < md) { md = d; elegida = i; } });
  const cols = horas.map((x, i) => {
    const alt = alturaSol(x.t);
    const lluvia = Number(x.lluvia_prob);
    const b = h('button', { type: 'button', clase: 'hcol' + (i === elegida ? ' es-sel' : ''), dataset: { luz: cuboUI(alt), t: x.t.toISOString() },
      'aria-label': `${etiquetaDia(x.t)} ${hhmm(x.t)}: ${n0(x.temp)} grados${lluvia >= 10 ? `, ${n0(lluvia)} % de lluvia` : ''}`, 'aria-pressed': String(i === elegida) },
      h('span', { clase: 'hcol-h' }, hhmm(x.t).slice(0, 2) + (hhmm(x.t).slice(0, 2) === '00' ? ' h' : '')),
      iconoClima(x.codigo, alt < -1),
      h('span', { clase: 'hcol-t' }, `${n0(x.temp)}°`),
      h('span', { clase: 'hcol-ll' + (lluvia >= 10 ? '' : ' nada') }, lluvia >= 10 ? `${n0(lluvia)}%` : '·'));
    b.addEventListener('click', () => ctx.irAHora(x.t));
    return b;
  });
  const sel = climaA(ctx.estado, p.zona, ctx.fecha);
  const resumen = sel
    ? h('p', { clase: 'clima-resumen' }, flechaViento(sel.viento_dir, 14), `Viento ${textoViento(sel.viento, sel.viento_dir)}`, sel.rafagas ? `, ráfagas ${n0(sel.rafagas)}` : '', ` · UV ${redondeo(sel.uv ?? 0)}`)
    : null;
  return seccion('Clima por hora', ZONAS[p.zona] || null, h('div', { clase: 'tira', role: 'group', 'aria-label': 'Clima por hora, deslizá para ver más', tabindex: '0' }, ...cols), resumen);
}

/** Número o NaN. Number(null) da 0 y haría pasar un dato faltante por un cero. */
const num = (x) => (x == null || x === '' ? NaN : Number(x));

function agua(p, ctx) {
  const a = p.agua;
  if (!a) return seccion('Agua', null, h('p', { clase: 'sec-vacio' }, 'Sin muestras de agua para esta playa.'));
  const fecha = parseFecha(a.fecha);
  const dias = fecha ? Math.floor((Date.now() - fecha) / 86400000) : null;
  const e = num(a.enterococos), media = num(a.media_5), mediaPasa = media > LIMITE_MEDIA;
  const max = Math.max(LIMITE_ENTERO * 2, e * 1.15);
  const pasa = Number.isFinite(e) && e > LIMITE_ENTERO;
  const filas = [];
  filas.push(h('p', { clase: 'agua-fecha' }, fecha ? `Muestra de ${hace(fecha)}` : 'Fecha de muestra sin dato',
    dias != null && dias > 7 ? h('span', { clase: 'agua-vieja' }, ` · tiene ${dias} días: ya no cuenta para decidir`) : null));
  if (Number.isFinite(e)) {
    filas.push(h('p', { clase: 'agua-valor' + (pasa ? ' pasa' : '') },
      h('strong', null, n0(e)), ' enterococos por 100 ml. ', pasa ? `Pasa el límite de ${LIMITE_ENTERO}${ctx.otroDia ? '.' : ': mejor no bañarse.'}` : `El límite por muestra es ${LIMITE_ENTERO}.`));
    filas.push(h('div', { clase: 'medidor', role: 'img', 'aria-label': `${n0(e)} de un límite de ${LIMITE_ENTERO}` },
      h('span', { clase: 'medidor-barra' + (pasa ? ' pasa' : ''), estilo: { '--p': `${Math.min(100, (e / max) * 100)}%` } }),
      h('span', { clase: 'medidor-limite', estilo: { '--p': `${(LIMITE_ENTERO / max) * 100}%` } }, h('i', null, `${LIMITE_ENTERO}`))));
  }
  if (Number.isFinite(media)) filas.push(h('p', { clase: 'agua-det' }, `Promedio de las últimas 5 muestras: ${n0(media)}. `, mediaPasa ? h('strong', null, `Pasa el límite de ${LIMITE_MEDIA}.`) : `El límite es ${LIMITE_MEDIA}.`));
  const extra = [];
  if (a.cianobacterias) extra.push(`Cianobacterias: ${String(a.cianobacterias).toLowerCase()}`);
  if (Number.isFinite(num(a.temp))) extra.push(`Agua a ${n1(a.temp)}°`);
  if (extra.length) filas.push(h('p', { clase: 'agua-det' }, extra.join(' · ')));
  return seccion('Agua', ctx.otroDia ? 'última muestra, no es de ese día' : null, ...filas);
}

function luz(p, ctx) {
  const l = p.luz, pct = Number.isFinite(num(l.rambla_pct)) ? num(l.rambla_pct) : null;
  const f = fase(ctx.fecha);
  const noche = f.id === 'noche' || f.id === 'atardecer' && f.alt < 0;
  const hora = `${ctx.ahora ? 'Ahora' : `${etiquetaDia(ctx.fecha)} ${hhmm(ctx.fecha)}`} es ${FASE_TEXTO[f.id]}`;
  let linea;
  if (l.rambla === 'si') linea = noche ? 'La rambla va a estar iluminada.' : 'De noche la rambla está iluminada.';
  else if (l.rambla === 'parcial') linea = noche ? 'La rambla tiene luz en partes; hay tramos oscuros.' : 'De noche la rambla tiene luz solo en partes.';
  else if (l.rambla === 'no') linea = noche ? 'La rambla va a estar oscura.' : 'De noche la rambla queda a oscuras.';
  else linea = 'No sabemos si hay luz en la rambla.';
  return seccion('Luz', null,
    h('p', { clase: 'luz-linea' }, lampara(l.rambla, { tam: 22 }), h('span', null, h('strong', null, `Rambla: ${LUZ_TEXTO[l.rambla]?.toLowerCase() || 'sin dato'}`), pct != null ? ` (${n0(pct)} % del frente con luz)` : '')),
    pct != null ? h('div', { clase: 'medidor luzbar', role: 'img', 'aria-label': `${n0(pct)} % con luz` }, h('span', { clase: 'medidor-barra luz', estilo: { '--p': `${pct}%` } })) : null,
    h('p', { clase: 'luz-det' }, `${hora}. ${linea}`),
    h('p', { clase: 'luz-det' }, l.arena === 'si' ? 'La arena tiene luz.' : 'Luz en la arena: sin dato.'));
}

const SERV = [['banio', 'banio', 'Baños'], ['ducha', 'ducha', 'Duchas'], ['agua', 'grifo', 'Agua potable'], ['estacionamiento', 'estacionar', 'Estacionamiento']];
function servicios(p) {
  const s = p.servicios || {};
  return seccion('Servicios cerca', 'según OpenStreetMap',
    h('ul', { clase: 'servicios' }, ...SERV.map(([k, ic, nom]) => {
      const n = Number(s[k]) || 0;
      return h('li', { clase: 'serv' + (n ? '' : ' nada') }, icono(ic, { tam: 22 }), h('span', { clase: 'serv-n' }, n ? n0(n) : '—'), h('span', { clase: 'serv-nom' }, nom));
    })));
}

/** Ferias, shoppings y lugares a menos de 1,5 km, con lo que pasa a la hora elegida. */
function cerca(ctx) {
  if (!ctx.cerca?.length) return null;
  return seccion('Cerca de la playa', ctx.ahora ? null : `${etiquetaDia(ctx.fecha)} ${hhmm(ctx.fecha)}`,
    h('ul', { clase: 'cerca' }, ...ctx.cerca.map(({ l, m, e, nivel, pocoPrecisa }) => {
      const dentro = [marcaLugar(l.tipo, { tam: 28, nivel }), h('span', { clase: 'cerca-n' }, h('strong', null, l.nombre), h('small', { dataset: { estado: e.estado } }, [nivel ? textoGente(l, GENTE_TEXTO[nivel]) + (pocoPrecisa ? ' (poco precisa)' : '') : null, e.texto || l.cuando || (l.tipo === 'parque' && !nivel ? 'Gente sin dato' : null)].filter(Boolean).join(' · ') || 'Sin horario')), h('span', { clase: 'cerca-m' }, kmTexto(m))];
      if (!ctx.abrirLugar) return h('li', null, h('div', { clase: 'cerca-b' }, ...dentro));
      const b = h('button', { type: 'button', clase: 'cerca-b' }, ...dentro);
      b.addEventListener('click', () => ctx.abrirLugar(l.id));
      return h('li', null, b);
    })));
}

/** Arma el cuerpo de la ficha. ctx: { estado, fecha, ahora, irAHora } */
export function cuerpoFicha(p, ctx) {
  const dest = `https://www.google.com/maps/dir/?api=1&destination=${p.centro[1]},${p.centro[0]}`;
  return h('div', { clase: 'ficha' },
    bloqueGente(p, ctx),
    bloqueReporte(p, ctx),
    hero(p, ctx),
    h('div', { clase: 'acciones' },
      h('a', { clase: 'boton primario', href: dest, target: '_blank', rel: 'noopener noreferrer' }, icono('ruta', { tam: 20 }), 'Cómo llegar'),
      h('button', { type: 'button', clase: 'boton', dataset: { accion: 'volver' } }, icono('atras', { tam: 18 }), 'Volver')),
    ctx.otroDia ? null : banderas(p, ctx), tiraClima(p, ctx), agua(p, ctx), luz(p, ctx), servicios(p), cerca(ctx));
}
