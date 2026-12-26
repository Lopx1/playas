// Pegamento: hora, estado, mapa, hoja, lista y ficha.
import { h, hhmm, diaCorto, etiquetaDia, n0, redondeo, hace, vaciar, parseFecha, reducirMovimiento, metros, claveDiaMs, numeroDeClave, fechaDeClave, minutoDelDia, diaEnCriollo } from './util.js';
import { icono, marcaNivel, marcaLugar } from './iconos.js';
import { alturaSol, fase, FASE_TEXTO, luces, cuboUI, proximoCruce, UMBRAL_ATARDECE, UMBRAL_OSCURECE } from './sol.js';
import { Datos, climaA, ZONAS } from './datos.js';
import { Mapa } from './mapa.js';
import { genteA, horaPico, reportar, sePuedeMarcarLugar, GENTE_TEXTO } from './gente.js';
import { ponerCodigo, marcasLeidas } from './directo/marcas.js';
import { CONFIG } from './config.js';
import { Hoja } from './hoja.js';
import { Lista } from './lista.js';
import { cuerpoFicha, bloqueReporte, resumenFicha, iconoClima, flechaViento, textoViento } from './ficha.js';
import { banioA, avisoConfianza } from './dia.js';
import { Curva } from './curva.js';
import { iniciarAvisos } from './avisos.js';
import { ideasDelDia, textoHoras } from './ideas.js';
import { camarasCartel, listaCamaras } from './camaras.js';
import { TIPOS, traerLugares, traerExtras, paraMapa, cercaDe, estadoLugar, especialesQueVienen, diaDe, genteLugar, origenGente, textoGente, leerCapas, guardarCapas } from './lugares.js';

const $ = (id) => document.getElementById(id);
const R = {};
for (const id of ['ideas', 'curva', 'mapa', 'mapa-falla', 'mapa-falla-texto', 'encuadrar', 'capas', 'panel-capas', 'elegir', 'elegir-cancelar', 'hoja', 'cabeza', 'asa', 'aviso', 'cab-lista', 'frase', 'subfrase', 'cab-ficha', 'ficha-volver', 'ficha-nombre', 'ficha-resumen', 'dias', 'aviso-dia', 'hora', 'hora-texto', 'hora-fase', 'hora-ahora', 'clima-fila', 'scroll', 'relleno', 'panel-lista', 'contador', 'ubic', 'ubic-texto', 'ubic-mapa', 'nota-hora', 'falla', 'reintentar', 'vacio', 'sacar-filtros', 'esqueleto', 'playas', 'pie', 'panel-ficha', 'anuncio']) R[id] = $(id);

const S = {
  ahora: true,          // se mira el momento actual (el control en su primer punto, hoy)
  dia: claveDiaMs(Date.now()), // día elegido, 'AAAA-MM-DD' en hora de Montevideo
  min: 0,               // minuto del día elegido (0 a 1430, de a 10); vale cuando no es "ahora"
  deAhora: false,       // la hora salió de "ahora" al cambiar de día y nadie la tocó
  hoy: claveDiaMs(Date.now()),
  otroDia: false,       // el día elegido no es hoy: el baño y las banderas no se saben
  dias: 0,              // días de distancia con hoy
  fecha: new Date(),
  alt: 20,
  orden: 'gente',
  horaElegida: false,   // alguien (o el arranque) ya eligió qué hora mirar
  filtros: { poca: false, apta: false, luz: false },
  pos: null, ubicEstado: 'nada', // nada | buscando | fallo | ok
  elegir: false,
  sel: null,
  pushed: false,
  firmaFicha: '',
  diaFicha: '',
  firmaDias: '',
  zonaVista: 'rambla',
  lugares: [],          // ferias, shoppings y lugares para visitar
  curvaFerias: null, curvaPaseos: null, clima: null,
  parquesAprobados: false, // la estimación de los parques en prueba ya se confirmó con marcas
  marcando: false,      // el cartel abierto muestra los botones para marcar
  capas: leerCapas(),   // cuáles se ven
  cartel: null,         // id del lugar con el cartel abierto
};

const datos = new Datos();
const mapa = new Mapa(R.mapa);
const lista = new Lista({ ul: R.playas, contador: R.contador, vacio: R.vacio, anuncio: R.anuncio, alAbrir: (id) => abrirFicha(id, { origen: 'lista' }) });
const curva = new Curva(R.curva);
const hoja = new Hoja({ hoja: R.hoja, asa: R.asa, agarres: [R['cab-lista'], R['cab-ficha']], lista: R.scroll, cabeza: R.cabeza });
hoja.ir('asomada', { silencio: true });
document.documentElement.dataset.hoja = 'asomada';

const reducido = () => reducirMovimiento();

// ---------- iconos fijos ----------
R['ficha-volver'].append(icono('atras', { tam: 22 }));
$('leyenda-banio').append(...[['precaucion', 'Mejor no bañarse'], ['no', 'No bañarse']].map(([n, t]) => h('li', { dataset: { nivel: n } }, marcaNivel(n, { tam: 16 }), t)));
$('leyenda').append(...['Vacía', 'Poca', 'Bastante', 'Mucha'].map((t, i) => h('li', null, marcaNivel('g' + (i + 1), { tam: 16 }), t)));
R.encuadrar.append(icono('encuadrar', { tam: 20 }));
R.capas.append(icono('capas', { tam: 21 }));
for (let i = 0; i < 7; i++) R.esqueleto.append(h('li', { clase: 'fila esq' }, h('span', { clase: 'esq-a' }), h('span', { clase: 'esq-b' }), h('span', { clase: 'esq-c' })));

// ---------- hora y luz ----------
const CIELO = [[12, '#ffcf33'], [2, '#ff9350'], [-4, '#b0608f'], [-9, '#3f4f86'], [-14, '#24365c']];
function colorCielo(alt) {
  if (alt >= CIELO[0][0]) return CIELO[0][1];
  for (let i = 0; i < CIELO.length - 1; i++) {
    const [a, c1] = CIELO[i], [b, c2] = CIELO[i + 1];
    if (alt <= a && alt >= b) {
      const t = (a - alt) / (a - b), p = (x) => [1, 3, 5].map((k) => parseInt(x.slice(k, k + 2), 16));
      const A = p(c1), B = p(c2);
      return '#' + A.map((v, k) => Math.round(v + (B[k] - v) * t).toString(16).padStart(2, '0')).join('');
    }
  }
  return CIELO[CIELO.length - 1][1];
}
/** El cielo del tramo que cubre el control: de ahora a las 23:50 si es hoy, y de 00:00 a 23:50 si es otro día. */
let claveCielo = '';
function pintarCielo() {
  const hoy = S.dia === S.hoy;
  const clave = S.dia + (hoy ? '|' + Math.floor(Date.now() / 60000) : '');
  if (clave === claveCielo) return;
  claveCielo = clave;
  const t0 = hoy ? Date.now() : +fechaDeClave(S.dia, 0), t1 = +fechaDeClave(S.dia, 1430), N = 48, paradas = [];
  for (let i = 0; i <= N; i++) paradas.push(`${colorCielo(alturaSol(new Date(t0 + (t1 - t0) * i / N)))} ${(i / N * 100).toFixed(2)}%`);
  R.hora.style.setProperty('--cielo', `linear-gradient(90deg, ${paradas.join(', ')})`);
}

/** La gente del día elegido, hora por hora, detrás del control: de la playa abierta o de toda la costa. */
function pintarCurva() {
  const est = datos.estado;
  if (!est) return;
  const hoy = S.dia === S.hoy, p = playaPorId(S.sel);
  curva.pintar({ playas: p ? [p] : est.playas.filter((x) => !x.inhabilitada), una: !!p, dia: S.dia, desde: hoy ? Date.now() : +fechaDeClave(S.dia, 0), hasta: +fechaDeClave(S.dia, 1430), fecha: S.fecha,
    clave: [est.generado, p?.id, S.dia, hoy ? Math.floor(Date.now() / 60000) : ''].join('|') });
}

let pendiente = 0;
function programarHora() { if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; aplicarHora(); }); }

/** Primer punto del control después de ahora, en minutos del día (hoy el control arranca en "Ahora" y sigue desde ahí). */
const primeraHoy = () => (Math.floor(minutoDelDia(Date.now()) / 10) + 1) * 10;

/** Los días que se ofrecen: hoy y los que tienen estimación u horas de clima, hasta hoy + 6. Nunca un día sin datos. */
function diasOfrecidos() {
  const est = datos.estado;
  if (!est) return [];
  const n0h = numeroDeClave(S.hoy);
  return [S.hoy, ...est.dias.filter((d) => d > S.hoy && numeroDeClave(d) - n0h <= 6)];
}

/** Deja la selección coherente con el reloj y con los datos: sin día pasado, sin día sin datos, sin hora que ya pasó. */
function ajustarSeleccion() {
  S.hoy = claveDiaMs(Date.now());
  if (S.ahora) S.dia = S.hoy;
  else {
    const ofrecidos = diasOfrecidos();
    if (S.dia < S.hoy || (ofrecidos.length && !ofrecidos.includes(S.dia))) { S.ahora = true; S.dia = S.hoy; S.deAhora = false; }
    else if (S.dia === S.hoy && S.min < primeraHoy()) { S.ahora = true; S.deAhora = false; }
  }
  S.otroDia = S.dia !== S.hoy;
  S.dias = S.otroDia ? numeroDeClave(S.dia) - numeroDeClave(S.hoy) : 0;
}

/** Lleva el control a lo elegido: hoy va de "Ahora" a las 23:50 y su primer punto es "Ahora"; otro día, de 00:00 a 23:50. */
function sincronizarControl() {
  const hoy = !S.otroDia, first = primeraHoy();
  const max = hoy ? (first > 1430 ? 0 : 1 + (1430 - first) / 10) : 143;
  if (R.hora.max !== String(max)) R.hora.max = String(max);
  const v = hoy ? (S.ahora ? 0 : (S.min - first) / 10 + 1) : S.min / 10;
  if (Number(R.hora.value) !== v) R.hora.value = String(v);
  R.hora.disabled = max === 0;
  R.hora.setAttribute('aria-label', hoy ? 'Hora a mirar, de ahora a las 23:50' : `Hora a mirar, ${diaEnCriollo(S.fecha)}, de 00:00 a 23:50`);
}

function aplicarHora() {
  ajustarSeleccion();
  S.fecha = S.ahora ? new Date() : fechaDeClave(S.dia, S.min);
  const f = fase(S.fecha);
  S.alt = f.alt;
  const root = document.documentElement;
  const cubo = cuboUI(f.alt);
  if (root.dataset.luz !== cubo) {
    root.dataset.luz = cubo;
    document.querySelector('meta[name="theme-color"]').content = { dia: '#ffffff', tarde: '#fff8f7', noche: '#0e1925' }[cubo];
  }
  root.style.setProperty('--luces', luces(f.alt).toFixed(3));
  mapa.setSol(f.alt);

  pintarCielo();
  sincronizarControl();
  pintarCurva();
  pintarDias();
  R['hora-texto'].textContent = S.ahora ? 'Ahora' : hhmm(S.fecha);
  R['hora-fase'].textContent = S.ahora ? hhmm(S.fecha) : ''; // de día o de noche ya lo dicen los colores y, para lectores, el control
  R.hora.setAttribute('aria-valuetext', S.ahora ? 'Ahora' : `${etiquetaDia(S.fecha)} a las ${hhmm(S.fecha)}, ${FASE_TEXTO[f.id]}`);
  R['hora-ahora'].hidden = S.ahora || S.otroDia; // en otro día se vuelve con "Hoy"
  const aviso = avisoConfianza(S.dias);
  R['aviso-dia'].hidden = !aviso;
  R['aviso-dia'].textContent = aviso || '';
  pintarNota();
  pintarFiltroApta();
  pintarLeyendaBanio();
  pintarGente();
  pintarLugares();
  pintarFrase();
  pintarIdeas();
  pintarClima();
  pintarLista();
  if (S.sel) pintarFicha();
}

/** De otro día solo se sabe la playa inhabilitada: fuera de su ficha, la leyenda de baño parecería un pronóstico. */
function pintarLeyendaBanio() {
  const el = $('leyenda-banio');
  el.querySelector('[data-nivel="precaucion"]').hidden = S.otroDia;
  el.hidden = !mapa.cerca || (S.otroDia && !playaPorId(S.sel)?.inhabilitada);
}

function pintarNota() {
  R['nota-hora'].hidden = S.ahora || !datos.estado;
  R['nota-hora'].textContent = S.otroDia
    ? 'La gente es una estimación para ese día. El baño y las banderas se saben en el día.'
    : 'La gente es una estimación para esa hora. Las banderas y el baño son de ahora.';
}

/** El baño de hoy no sirve para otro día: ese filtro se apaga y no filtra; al volver a hoy recupera su estado. */
function pintarFiltroApta() {
  const b = document.querySelector('[data-filtro="apta"]');
  b.disabled = S.otroDia;
  b.setAttribute('aria-pressed', String(S.filtros.apta && !S.otroDia));
  if (S.otroDia) { b.title = 'El baño se sabe ese día'; b.setAttribute('aria-label', 'Apta: no disponible, el baño se sabe ese día'); }
  else { b.removeAttribute('title'); b.removeAttribute('aria-label'); }
}

// ---------- tira de días ----------
function pintarDias() {
  const lista = diasOfrecidos();
  const firma = lista.join() + '|' + S.hoy;
  if (firma !== S.firmaDias) {
    S.firmaDias = firma;
    vaciar(R.dias);
    for (const d of lista) {
      const fecha = fechaDeClave(d, 720);
      const largo = d === S.hoy ? 'Hoy' : diaEnCriollo(fecha).replace(/^el /, '');
      const [sem, num] = diaCorto(fecha);
      const b = h('button', { type: 'button', clase: 'dia', dataset: { dia: d }, 'aria-pressed': 'false', 'aria-label': largo === 'mañana' ? `Mañana, ${sem} ${num}` : largo }, h('span', { clase: 'dia-s' }, d === S.hoy ? 'hoy' : sem), h('span', { clase: 'dia-n' }, num));
      b.addEventListener('click', () => elegirDia(d));
      R.dias.append(b);
    }
    S.diaVisto = '';
  }
  R.dias.hidden = lista.length < 2;
  for (const b of R.dias.children) b.setAttribute('aria-pressed', String(b.dataset.dia === S.dia));
  if (S.diaVisto !== S.dia && !R.dias.hidden) { S.diaVisto = S.dia; mostrarDia(); }
}

/** El día elegido siempre a la vista, y si hay más a la derecha, el siguiente asoma cortado. */
function mostrarDia() {
  const c = R.dias, b = c.querySelector('[aria-pressed="true"]');
  if (!b) return;
  const izq = b.offsetLeft, der = izq + b.offsetWidth, margen = 16;
  let x = null;
  if (izq - margen < c.scrollLeft) x = Math.max(0, izq - margen - 24);
  else if (der + margen > c.scrollLeft + c.clientWidth) x = der + margen + 24 - c.clientWidth;
  if (x != null) c.scrollTo({ left: Math.max(0, x), behavior: reducido() ? 'auto' : 'smooth' });
}

/** Minuto (de a 10) con más gente en la costa ese día. */
function minutoPico(dia) {
  const ini = +fechaDeClave(dia, 0);
  const t = horaPico(datos.estado.playas.filter((p) => !p.inhabilitada), ini, ini + 86400000 - 1);
  return t ? Math.min(1430, Math.round(minutoDelDia(+t) / 10) * 10) : 14 * 60;
}

/** Cambia de día conservando la hora. Si venía de "Ahora" usa la hora actual; si cae de noche, la hora con más gente de ese día. */
function elegirDia(clave) {
  ajustarSeleccion();
  if (!datos.estado || clave === S.dia) return;
  const deAhora = S.ahora || S.deAhora;
  if (clave === S.hoy) {
    if (deAhora) S.ahora = true; // lo de hoy vuelve a "Ahora"; si la hora elegida ya pasó, ajustarSeleccion también lo hace
    S.dia = S.hoy;
    S.deAhora = false;
  } else {
    // solo desde "Ahora" se calcula la hora; después, cada cambio de día conserva la que ya había
    let min = S.ahora ? Math.min(1430, Math.round(minutoDelDia(Date.now()) / 10) * 10) : S.min;
    if (S.ahora && (min < 8 * 60 || min > 21 * 60)) min = minutoPico(clave);
    S.dia = clave; S.min = min; S.ahora = false; S.deAhora = deAhora;
  }
  S.horaElegida = true;
  aplicarHora();
  lista.anunciar(`Mirando ${S.otroDia ? diaEnCriollo(S.fecha) : 'hoy'}.`);
}

/** Pinta la arena y los marcadores según la gente a la hora elegida. */
function pintarGente() {
  const est = datos.estado;
  if (!est) return;
  mapa.setGente(new Map(est.playas.map((p) => [p.id, genteA(p, S.fecha, S.ahora).nivel])));
  mapa.setBanios(S.otroDia ? new Map(est.playas.map((p) => [p.id, banioA(p, true).nivel])) : null);
}

/** De noche todas están vacías y no hay nada que elegir: arrancar en el próximo pico. */
function elegirHoraInicial() {
  if (S.horaElegida || !datos.estado || datos.desdeCopia) return;
  S.horaElegida = true;
  const ahora = new Date();
  if (datos.estado.playas.some((p) => genteA(p, ahora, true).nivel > 1 || p.gente?.oficial)) return;
  const pico = horaPico(datos.estado.playas, +ahora, +ahora + 86400000);
  if (pico && pico - ahora > 3600000) irAHora(pico);
}

/** Va a una fecha: cambia de día si hace falta. Lo de hoy que ya pasó queda en "Ahora". */
function irAHora(fecha) {
  const ms = +fecha;
  S.dia = claveDiaMs(ms);
  S.min = Math.min(1430, Math.round(minutoDelDia(ms) / 10) * 10);
  S.ahora = false; S.deAhora = false;
  S.horaElegida = true;
  programarHora();
}

R.hora.addEventListener('input', () => {
  ajustarSeleccion();
  S.horaElegida = true; S.deAhora = false;
  const v = Number(R.hora.value);
  if (!S.otroDia) {
    if (v === 0) S.ahora = true;
    else { S.ahora = false; S.min = primeraHoy() + (v - 1) * 10; }
  } else S.min = v * 10;
  programarHora();
});
R['hora-ahora'].addEventListener('click', () => { S.horaElegida = true; S.ahora = true; S.deAhora = false; S.dia = S.hoy; aplicarHora(); R.hora.focus(); });

// ---------- frase de arriba ----------
function textoAptas(n) { return n === 0 ? 'Ninguna apta ahora' : n === 1 ? '1 apta ahora' : `${n} aptas ahora`; }

function eventosSol() {
  const ahora = new Date(), est = datos.estado;
  const api = (k) => { const d = parseFecha(est?.sol?.[k]); return d && d > ahora && d - ahora < 36 * 3600000 ? d : null; };
  return {
    atardece: api('atardece') || proximoCruce(ahora, UMBRAL_ATARDECE, 'baja'),
    oscurece: api('oscurece') || proximoCruce(ahora, UMBRAL_OSCURECE, 'baja'),
    amanece: api('manana_amanece') && api('manana_amanece') > ahora ? api('manana_amanece') : proximoCruce(ahora, UMBRAL_ATARDECE, 'sube'),
  };
}

function pintarFrase() {
  const est = datos.estado;
  if (!est) {
    R.frase.textContent = datos.cargando ? 'Buscando el estado de las playas…' : 'No llegan los datos de las playas';
    R.subfrase.textContent = datos.cargando ? '' : 'Probá de nuevo en un rato.';
    return;
  }
  const esAhora = S.ahora;
  const aptas = est.playas.filter((p) => p.banio.nivel === 'si').length;
  // la playa inhabilitada no entra: ni se recomienda ni hay a quién avisarle
  const g = est.playas.filter((p) => !p.inhabilitada).map((p) => ({ p, ...genteA(p, S.fecha, esAhora) }));
  const llenas = g.filter((x) => x.nivel >= 3).sort((x, y) => y.indice - x.indice);
  // para recomendar: cerca de lo que se está mirando, sin las del oeste salvo que se mire el oeste
  const tranquilas = g.filter((x) => x.nivel === 1 || x.nivel === 2)
    .filter((x) => x.p.zona === S.zonaVista || (S.zonaVista !== 'oeste' && ['rambla', 'ciudad_costa'].includes(x.p.zona)))
    .sort((x, y) => x.indice - y.indice).slice(0, 3).map((x) => x.p.nombre);
  const junta = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
  const partes = [];
  let principal;
  if (!g.some((x) => x.nivel)) { principal = 'Sin estimación de gente'; if (esAhora) partes.push(textoAptas(aptas)); }
  else if (llenas.length) {
    principal = `Evitá ${junta(llenas.slice(0, 2).map((x) => x.p.nombre))}`;
    if (tranquilas.length) partes.push(`Más tranquilas: ${junta(tranquilas)}`);
  } else {
    const alguna = g.some((x) => x.nivel === 2);
    principal = alguna ? 'Poca gente en toda la costa' : 'La costa está casi vacía';
    if (esAhora) {
      const ev = eventosSol(), f = fase(new Date());
      partes.push(textoAptas(aptas));
      if (f.id === 'noche') { if (ev.amanece) partes.push(`amanece a las ${hhmm(ev.amanece)}`); }
      else if (ev.oscurece) partes.push(`oscurece a las ${hhmm(ev.oscurece)}`);
    } else if (alguna && tranquilas.length) partes.push(`Más tranquilas: ${junta(tranquilas)}`);
  }
  const sub = partes.join(' · ');
  R.frase.textContent = principal;
  R.subfrase.textContent = sub;
}

// ---------- a dónde conviene ir ----------
let claveIdeas = '';
/** "Hoy es buen día para…", del día elegido. Desde las 18 lo de hoy ya no sirve para planear: se muestra mañana. */
function pintarIdeas() {
  const est = datos.estado;
  if (!est || !S.lugares.length) { R.ideas.hidden = true; claveIdeas = ''; return; }
  const horaYa = Math.floor(minutoDelDia(Date.now()) / 60), ofrecidos = diasOfrecidos();
  const dia = S.dia === S.hoy && horaYa >= 18 && ofrecidos[1] ? ofrecidos[1] : S.dia, hoy = dia === S.hoy;
  const clave = [dia, hoy ? horaYa : '', est.generado, S.lugares.length].join('|');
  if (clave === claveIdeas) return;
  claveIdeas = clave;
  const x = ideasDelDia({ playas: est.playas, lugares: S.lugares, datos: datosLugares(), zonas: est.clima_zonas, clave: dia, desde: hoy ? horaYa : 9, hoy });
  R.ideas.hidden = !x.buenos.length && !x.evitar.length;
  const cuando = diaEnCriollo(fechaDeClave(dia, 720)), Cuando = cuando[0].toUpperCase() + cuando.slice(1);
  const fila = (i, detalle, malo) => {
    const b = h('button', { type: 'button', clase: 'idea' }, i.tipo === 'playa' ? marcaNivel('g' + i.nivel, { tam: 28 }) : marcaLugar(i.tipo, { tam: 28, nivel: malo ? 4 : i.nivel }),
      h('span', { clase: 'idea-n' }, h('strong', null, i.nombre, i.horas ? h('span', null, ` ${textoHoras(i.horas, hoy ? horaYa : null)}`) : null), h('small', null, detalle)));
    b.addEventListener('click', () => {
      const ini = fechaDeClave(dia, (i.horas?.[0] ?? 15) * 60);
      if (ini > new Date()) irAHora(ini);
      if (i.tipo === 'playa') abrirFicha(i.id, { origen: 'lista' }); else abrirLugar(i.id, { volar: true });
    });
    return h('li', null, b);
  };
  R.ideas.replaceChildren(...[
    x.buenos.length ? h('h2', { id: 'ideas-t', clase: 'ideas-t' }, `${Cuando} es buen día para`) : null,
    x.buenos.length ? h('ul', null, ...x.buenos.map((i) => fila(i, i.texto))) : null,
    x.evitar.length ? h('h2', { id: x.buenos.length ? null : 'ideas-t', clase: 'ideas-t' }, 'Mejor otro día') : null,
    x.evitar.length ? h('ul', null, ...x.evitar.map((i) => fila(i, i.texto, true))) : null].filter(Boolean));
}

// ---------- clima de la zona a la vista ----------
function zonaDeVista() {
  const est = datos.estado;
  if (S.sel && est) return est.playas.find((p) => p.id === S.sel)?.zona || S.zonaVista;
  const c = mapa.ok ? mapa.centroVisible() : null;
  if (!c || !est) return S.zonaVista;
  let mejor = null, md = Infinity;
  for (const p of est.playas) { const d = metros(c, p.centro); if (d < md) { md = d; mejor = p; } }
  return mejor ? mejor.zona : S.zonaVista;
}

function pintarClima() {
  const est = datos.estado;
  const el = R['clima-fila'];
  if (!est) { vaciar(el); return; }
  S.zonaVista = zonaDeVista();
  const c = climaA(est, S.zonaVista, S.fecha);
  const alt = alturaSol(S.fecha);
  vaciar(el);
  el.append(h('span', { clase: 'clima-zona' }, ZONAS[S.zonaVista] || 'Costa'));
  if (!c) { el.append(h('span', { clase: 'clima-dato' }, 'Sin pronóstico para esa hora')); return; }
  el.append(h('span', { clase: 'clima-datos' },
    h('span', { clase: 'clima-dato' }, iconoClima(c.codigo, alt < -1), `${n0(c.temp)}°`),
    h('span', { clase: 'clima-dato', 'aria-label': `Viento ${textoViento(c.viento, c.viento_dir)}` }, flechaViento(c.viento_dir, 15), `${n0(c.viento)} km/h`),
    h('span', { clase: 'clima-dato', 'aria-label': `Índice UV ${redondeo(c.uv ?? 0)}` }, h('span', { clase: 'uv-rotulo' }, 'UV'), n0(c.uv ?? 0))));
}

// ---------- avisos y pie ----------
function pintarAvisos() {
  const est = datos.estado;
  let msg = null, tipo = '';
  if (datos.sinConexion && est) { msg = `Sin conexión. Mostrando lo de las ${hhmm(est.generadoFecha || new Date())}.`; tipo = 'red'; }
  else if (est) {
    // una falla corta no es noticia: se avisa cuando el dato ya quedó viejo para lo seguido que cambia
    const TOLERA_H = { banderas: 0.5, clima: 3, agua: 72 };
    const caidas = est.fuentes.filter((f) => {
      if (!f || f.ok !== false) return false;
      const t = parseFecha(f.actualizado);
      return !t || Date.now() - t > (TOLERA_H[f.id] ?? 1) * 3600000;
    });
    if (caidas.length) { msg = `Sin respuesta de ${caidas.map((f) => f.nombre).join(', ')}. Puede estar viejo.`; tipo = 'fuente'; }
  }
  R.aviso.hidden = !msg;
  R.aviso.dataset.tipo = tipo;
  vaciar(R.aviso);
  if (msg) R.aviso.append(icono(tipo === 'red' ? 'sinred' : 'info', { tam: 18 }), h('span', null, msg));
}

function pintarPie() {
  const est = datos.estado;
  vaciar(R.pie);
  if (!est) return;
  R.pie.append(
    h('p', { clase: 'pie-t' }, `Estado de las ${hhmm(est.generadoFecha || new Date())}${datos.sinConexion ? ' (sin conexión)' : ''}`),
    h('ul', { clase: 'pie-fuentes' }, ...est.fuentes.map((f) => {
      const t = parseFecha(f.actualizado);
      return h('li', { clase: f.ok === false ? 'caida' : '' },
        f.url ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.nombre) : f.nombre,
        h('span', null, f.ok === false ? ` · sin respuesta${t ? ' desde ' + hace(t) : ''}` : t ? ` · ${hace(t)}` : ''));
    })),
    h('p', { clase: 'pie-c' }, 'Mapa: OpenFreeMap, OpenMapTiles y OpenStreetMap. Banderas, agua y ferias: Intendencia de Montevideo. Clima: Open-Meteo. Eventos: La Gestoría Cultural.'));
}

// ---------- lista ----------
function pintarLista() {
  const est = datos.estado;
  R.esqueleto.hidden = !!est;
  R.falla.hidden = !!est || datos.cargando;
  R.playas.hidden = !est;
  R.contador.hidden = !est;
  if (!est) return;
  const n = lista.actualizar(est.playas, { orden: S.orden, filtros: S.filtros, pos: S.pos, sel: S.sel, fecha: S.fecha, ahora: S.ahora, otroDia: S.otroDia });
  R.playas.hidden = n === 0;
  if (R.vacio.hidden === false) R.esqueleto.hidden = true;
}

function pintarUbic() {
  const cerca = S.orden === 'cerca';
  R.ubic.hidden = !cerca || (S.ubicEstado === 'ok' && !S.elegir && false);
  if (!cerca) return;
  const t = { buscando: 'Buscando dónde estás…', fallo: 'No pudimos ubicarte. Puede ser que esta página no sea segura o que no diste permiso.', ok: 'Ordenadas desde donde estás.', nada: '' }[S.ubicEstado];
  R['ubic-texto'].textContent = t;
  R['ubic-mapa'].hidden = S.ubicEstado === 'buscando' || !mapa.ok;
  R['ubic-mapa'].textContent = S.ubicEstado === 'ok' ? 'Cambiar de lugar en el mapa' : 'Tocá el mapa donde estás';
}

function setOrden(o, { sinPedir = false } = {}) {
  S.orden = o;
  for (const b of document.querySelectorAll('[data-orden]')) b.setAttribute('aria-pressed', String(b.dataset.orden === o));
  if (o === 'cerca' && !S.pos && !sinPedir) pedirUbicacion();
  pintarUbic();
  pintarLista();
  lista.anunciar(o === 'cerca' ? (S.pos ? 'Ordenadas de la más cercana a la más lejana.' : 'Buscando tu ubicación.') : o === 'gente' ? 'Ordenadas de menos a más gente.' : 'Ordenadas de oeste a este.');
}

function pedirUbicacion() {
  if (!navigator.geolocation || !isSecureContext) return fallaUbic();
  S.ubicEstado = 'buscando';
  pintarUbic();
  navigator.geolocation.getCurrentPosition(
    (p) => ponerPos([p.coords.longitude, p.coords.latitude]),
    () => fallaUbic(),
    { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 });
}
function fallaUbic() {
  S.ubicEstado = 'fallo';
  pintarUbic();
  if (mapa.ok) empezarElegir();
}
function ponerPos(ll) {
  S.pos = ll; S.ubicEstado = 'ok'; S.elegir = false;
  R.elegir.hidden = true;
  mapa.setUsuario(ll);
  pintarUbic(); pintarLista();
  lista.anunciar('Ordenadas de la más cercana a la más lejana.');
}
function empezarElegir() {
  S.elegir = true;
  R.elegir.hidden = false;
  if (!hoja.lateral) hoja.ir('asomada');
}
function cancelarElegir() { S.elegir = false; R.elegir.hidden = true; }

for (const b of document.querySelectorAll('[data-orden]')) b.addEventListener('click', () => setOrden(b.dataset.orden));
for (const b of document.querySelectorAll('[data-filtro]')) b.addEventListener('click', () => {
  const k = b.dataset.filtro;
  if (b.disabled) return;
  S.filtros[k] = !S.filtros[k];
  b.setAttribute('aria-pressed', String(S.filtros[k]));
  pintarLista();
  lista.anunciar(`${R.contador.textContent}.`);
});
R['sacar-filtros'].addEventListener('click', () => {
  S.filtros.poca = S.filtros.apta = S.filtros.luz = false;
  for (const b of document.querySelectorAll('[data-filtro]')) b.setAttribute('aria-pressed', 'false');
  pintarLista();
  lista.anunciar(`Sin filtros, ${R.contador.textContent}.`);
  document.querySelector('[data-filtro="poca"]').focus();
});
R['ubic-mapa'].addEventListener('click', empezarElegir);
R['elegir-cancelar'].addEventListener('click', cancelarElegir);
R.reintentar.addEventListener('click', () => { datos.cargando = true; pintarFrase(); pintarLista(); datos.pedir(); });
R.encuadrar.addEventListener('click', () => { mapa.encuadrarCosta(); });

// ---------- ferias, shoppings y lugares ----------
/** Lo que hace falta para estimar la gente de un lugar. */
const datosLugares = () => ({ zonas: datos.estado?.clima_zonas, curvaFerias: S.curvaFerias, curvaPaseos: S.curvaPaseos, clima: S.clima, parquesAprobados: S.parquesAprobados, marcas: marcasLeidas(), ahora: S.ahora });

function pintarLugares() {
  mapa.setLugares(paraMapa(S.lugares, S.fecha, S.capas, datosLugares()));
  if (!R['panel-capas'].hidden) pintarPanelCapas();
  if (S.cartel) {
    const l = S.lugares.find((x) => x.id === S.cartel), nodo = document.querySelector('.cartel .cartel-c');
    if (l && nodo && !nodo.querySelector('input:focus')) nodo.replaceWith(cuerpoCartel(l)); // sin cortar a quien escribe el código
  }
}

function botonMarcar(l) {
  const b = h('button', { type: 'button', clase: 'boton chico cartel-m' }, miReporte(l.id)?.nivel ? 'Cambiar o borrar lo que marcaste' : '¿Estás ahí? Marcá cuánta gente hay');
  b.addEventListener('click', () => { S.marcando = true; document.querySelector('.cartel .cartel-c')?.replaceWith(cuerpoCartel(l)); mapa.acomodar(); });
  return b;
}

const camarasAbiertas = new Set(); // qué listas de cámaras dejó abiertas
function cuerpoCartel(l) {
  const e = estadoLugar(l, S.fecha);
  const cuando = S.ahora ? '' : `${etiquetaDia(S.fecha)} ${hhmm(S.fecha)}: `;
  const g = genteLugar(l, S.fecha, datosLugares()), sinHora = e.estado === 'cerrado' || l.tipo === 'evento';
  const marcar = S.ahora && e.estado !== 'cerrado' && l.tipo !== 'evento' && sePuedeMarcarLugar();
  return h('div', { clase: 'cartel-c' },
    h('p', { clase: 'cartel-t' }, marcaLugar(l.tipo, { tam: 24, nivel: g.nivel }), h('strong', null, l.nombre)),
    sinHora ? null : h('p', { clase: 'cartel-g', dataset: { gente: g.nivel } }, marcaNivel('g' + g.nivel, { tam: 18 }), textoGente(l, GENTE_TEXTO[g.nivel]), g.pocoPrecisa ? h('span', { clase: 'cartel-pp' }, 'poco precisa') : null),
    e.texto ? h('p', { clase: 'cartel-e', dataset: { estado: e.estado } }, cuando + e.texto) : null,
    g.reporte ? h('p', { clase: 'cartel-h' }, `Lo marcó ${g.reporte.personas === 1 ? 'alguien' : g.reporte.personas + ' personas'} ahí, ${hace(new Date(g.reporte.hora))}.`) : null,
    marcar && S.marcando ? bloqueReporte(l, { otroDia: false, miReporte: miReporte(l.id), alReportar, alCodigo }) : null,
    l.detalle && !S.marcando ? h('p', null, l.detalle) : null,
    l.tipo === 'evento' ? h('p', { clase: 'cartel-h' }, 'Puede juntar mucha gente y autos en la zona.') : null,
    (l.cuando || l.tipo !== 'parque') && !(l.tipo === 'barrio' && g.nivel) ? h('p', { clase: 'cartel-h' }, l.cuando || 'No tenemos su horario.') : null,
    g.nivel && !g.reporte ? h('p', { clase: 'cartel-h cartel-o' }, origenGente(l)) : null,
    S.otroDia || S.marcando || !l.maps ? null : h('p', { clase: 'cartel-p' }, h('a', { href: l.maps, target: '_blank', rel: 'noopener noreferrer' }, 'Ver gente en vivo en Google Maps')),
    marcar && !S.marcando ? botonMarcar(l) : null,
    ...(S.otroDia || S.marcando ? [] : camarasCartel(l.id, camarasAbiertas, () => mapa.acomodar())),
    marcar && S.marcando ? null : h('p', { clase: 'cartel-p' },
      h('a', { href: `https://www.google.com/maps/dir/?api=1&destination=${l.lugar[1]},${l.lugar[0]}`, target: '_blank', rel: 'noopener noreferrer' }, 'Cómo llegar'),
      l.url ? h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, `Fuente: ${l.fuente}`)
        : h('span', null, `Fuente: ${l.tipo === 'feria' ? 'Intendencia' : 'OpenStreetMap'}`)));
}

function abrirLugar(id, { volar = false } = {}) {
  const l = S.lugares.find((x) => x.id === id);
  if (!l || !mapa.ok) return;
  cerrarPanelCapas();
  S.marcando = false;
  if (!hoja.lateral && hoja.estado !== 'asomada') hoja.ir('asomada'); // que se vea entero lo elegido
  const alto = mapa.abrirCartel(l.lugar, cuerpoCartel(l), () => { if (S.cartel === id) { S.cartel = null; mapa.marcarLugar(null); } }, id);
  S.cartel = id;
  mapa.marcarLugar(id, l.lugar);
  if (volar || mapa.caja(id)) {
    mapa.relleno = relleno();
    mapa.volarA(l.lugar, { zoom: 14.6, rapido: reducido(), forma: id, arriba: alto + 16 });
  }
  lista.anunciar(`${l.nombre}. ${estadoLugar(l, S.fecha).texto}`);
}

function pintarPanelCapas() {
  const foco = R['panel-capas'].contains(document.activeElement) ? document.activeElement.dataset.capa : null;
  const cuantas = {};
  for (const f of paraMapa(S.lugares, S.fecha, { feria: true, especial: true, evento: true, shopping: true, barrio: true, parque: true, interes: true })) cuantas[f.properties.tipo] = (cuantas[f.properties.tipo] || 0) + 1;
  const dia = S.otroDia ? diaEnCriollo(S.fecha) : 'hoy';
  const feriado = S.lugares.some((l) => l.tipo === 'feria' && diaDe(l, S.dia).dudoso);
  const vienen = especialesQueVienen(S.lugares, S.hoy);
  R['panel-capas'].replaceChildren(
    h('p', { clase: 'capas-t' }, 'Qué más ver en el mapa'),
    ...Object.entries(TIPOS).map(([k, t]) => {
      const n = cuantas[k] || 0, deDia = k === 'feria' || k === 'especial' || k === 'evento';
      const b = h('button', { type: 'button', clase: 'capa', dataset: { capa: k }, 'aria-pressed': String(S.capas[k]) },
        marcaLugar(k, { tam: 26 }), h('span', { clase: 'capa-n' }, t.nombre, h('small', null, deDia ? (n ? `${n} ${dia}${k === 'feria' && feriado ? '. Es feriado: puede que no estén' : ''}` : `${k === 'evento' ? 'ninguno' : 'ninguna'} ${dia}`) : String(n))), h('span', { clase: 'capa-si', 'aria-hidden': 'true' }));
      b.addEventListener('click', () => { S.capas[k] = !S.capas[k]; guardarCapas(S.capas); pintarLugares(); });
      return b;
    }),
    h('p', { clase: 'capas-nota' }, 'El color es la gente estimada, como en las playas, pero comparada con la hora más llena de cada lugar. Sin color: sin dato. Apagado: cerrado a esa hora. Las ferias de barrio aparecen al acercar el mapa.'),
    vienen.length ? h('p', { clase: 'capas-t' }, 'Próximas ferias especiales') : null,
    ...vienen.map(({ l, dia: d }) => {
      const b = h('button', { type: 'button', clase: 'viene', dataset: { capa: l.id } }, h('strong', null, l.nombre), h('small', null, l.cuando));
      b.addEventListener('click', () => irAEspecial(l, d));
      return b;
    }),
    ...listaCamaras(camarasAbiertas));
  if (foco) R['panel-capas'].querySelector(`[data-capa="${foco}"]`)?.focus({ preventScroll: true });
}

/** Lleva el mapa al lugar y, si el día está entre los que se ofrecen, también el reloj a cuando abre. */
function irAEspecial(l, dia) {
  if (!S.capas.especial) { S.capas.especial = true; guardarCapas(S.capas); }
  if (S.sel) cerrarFicha();
  if (diasOfrecidos().includes(dia) && !(estadoLugar(l, S.fecha).estado === 'abierto')) {
    const abre = fechaDeClave(dia, l.fechas[dia]?.[0] ?? 720);
    if (abre > new Date()) irAHora(abre);
  }
  abrirLugar(l.id, { volar: true });
}

/** En el celu el panel termina donde empieza la hoja. */
function medirPanelCapas() {
  const p = R['panel-capas'];
  if (p.hidden) return;
  p.style.maxHeight = hoja.lateral ? '' : `${Math.max(180, Math.round(innerHeight - hoja.visible - p.offsetTop - 10))}px`;
}
hoja.addEventListener('medido', medirPanelCapas);
hoja.addEventListener('cambio', medirPanelCapas);

function cerrarPanelCapas() { R['panel-capas'].hidden = true; R.capas.setAttribute('aria-expanded', 'false'); }
R.capas.addEventListener('click', () => {
  const abrir = R['panel-capas'].hidden;
  if (!abrir) { cerrarPanelCapas(); return; }
  mapa.cerrarCartel();
  if (!hoja.lateral && hoja.estado !== 'asomada') hoja.ir('asomada');
  R['panel-capas'].hidden = false;
  R.capas.setAttribute('aria-expanded', 'true');
  pintarPanelCapas();
  medirPanelCapas();
});
addEventListener('pointerdown', (e) => {
  if (!R['panel-capas'].hidden && e.target instanceof Element && !e.target.closest('#panel-capas, #capas')) cerrarPanelCapas();
});
mapa.addEventListener('toca-lugar', (e) => { if (!S.elegir) abrirLugar(e.detail); });

async function cargarLugares(intento = 0) {
  try {
    const d = await traerLugares();
    S.lugares = d.lugares; S.curvaFerias = d.curva_ferias; S.curvaPaseos = d.curva_paseos; S.clima = d.clima;
  } catch {
    if (intento < 3) setTimeout(() => cargarLugares(intento + 1), 5000 * 3 ** intento); // sin esto la página sigue igual
    return;
  }
  pintarLugares();
  if (S.sel) { S.firmaFicha = ''; pintarFicha(); }
  try { // los contornos son un extra: si no llegan, quedan los íconos
    const r = await fetch('geo/zonas.geojson', { signal: AbortSignal.timeout(20000) });
    if (r.ok) { mapa.setZonas((await r.json()).features); pintarLugares(); }
  } catch { /* sin contornos */ }
  if (CONFIG.directo) {
    const x = await traerExtras();
    S.lugares = [...S.lugares, ...x.eventos]; S.parquesAprobados = x.aprobados;
    pintarLugares();
    if (S.sel) { S.firmaFicha = ''; pintarFicha(); }
  }
}

// ---------- ficha ----------
function relleno() {
  if (hoja.lateral) {
    const w = R.hoja.getBoundingClientRect().width;
    return { top: 56, bottom: 0, left: Math.round(w), right: 0 };
  }
  return { top: 56, bottom: Math.round(Math.min(hoja.visible, innerHeight * 0.7)), left: 0, right: 0 };
}

// lo que marcó este aparato, por playa; se olvida a los 30 minutos, cuando ya no se puede corregir
const mios = new Map();
function miReporte(id) {
  const m = mios.get(id);
  if (m && Date.now() - m.t > 1800000) { mios.delete(id); return null; }
  return m || null;
}
async function alReportar(id, nivel) {
  const lugar = S.lugares.find((l) => l.id === id); // parque, shopping o feria: se guarda con su propia estimación
  const original = lugar ? { indice: genteLugar(lugar, new Date(), datosLugares()).indice, demanda: null } : null;
  const repintar = () => { if (lugar) { pintarLugares(); mapa.acomodar(); } else pintarFicha(); };
  const antes = miReporte(id);
  if (antes?.enviando) return;
  mios.set(id, { nivel: nivel || antes?.nivel, t: Date.now(), enviando: true });
  repintar();
  try {
    await reportar(id, nivel, original);
    if (nivel) mios.set(id, { nivel, t: Date.now() }); else mios.delete(id);
    S.marcando = false;
    S.horaElegida = true;
    S.ahora = true; S.deAhora = false; S.dia = S.hoy; // lo marcado es de ahora: mostrarlo
    aplicarHora();
    lista.anunciar(nivel ? 'Gracias, quedó marcado.' : 'Borrado.');
    datos.pedir();
  } catch (e) {
    mios.set(id, e.codigo ? { pideCodigo: true, equivocado: !!e.equivocado, quiso: nivel, t: Date.now() }
      : { nivel: antes && !antes.error ? antes.nivel : 0, t: Date.now(), error: true });
    if (lugar || S.sel === id) repintar();
  }
}

function alCodigo(id, texto) {
  const quiso = miReporte(id)?.quiso;
  if (!texto.trim() || !quiso) return;
  ponerCodigo(texto);
  mios.delete(id);
  alReportar(id, quiso);
}

function playaPorId(id) { return datos.estado?.playas.find((p) => p.id === id) || null; }

// Sin las 168 horas de la playa: si cambian, cambió estado.generado.
function firmaDe(p) { return JSON.stringify([p.id, miReporte(p.id), datos.estado?.fuentes, S.ahora, S.dia, S.otroDia, Math.round(S.fecha / 600000), datos.estado?.generado, datos.sinConexion]); }

function pintarFicha() {
  const p = playaPorId(S.sel);
  if (!p) return;
  const firma = firmaDe(p);
  R['ficha-nombre'].textContent = p.nombre;
  vaciar(R['ficha-resumen']);
  const res = resumenFicha(p, S);
  R['ficha-resumen'].append(marcaNivel(res.marca, { tam: 16 }), h('span', null, res.texto));
  R['ficha-resumen'].dataset.nivel = res.nivel;
  if (firma === S.firmaFicha) return;
  S.firmaFicha = firma;
  const prevScroll = R.scroll.scrollTop;
  const tira = R['panel-ficha'].querySelector('.tira');
  const prevTira = tira && S.diaFicha === S.dia ? tira.scrollLeft : null; // al cambiar de día la tira arranca en la hora elegida
  S.diaFicha = S.dia;
  const foco = document.activeElement && R['panel-ficha'].contains(document.activeElement) ? (document.activeElement.dataset.accion || document.activeElement.className) : null;
  const cuerpo = cuerpoFicha(p, { estado: datos.estado, fecha: S.fecha, ahora: S.ahora, otroDia: S.otroDia, dias: S.dias, irAHora, miReporte: miReporte(p.id), alReportar, alCodigo,
    cerca: cercaDe(S.lugares, p.centro, S.fecha, datosLugares()), abrirLugar: mapa.ok ? (id) => abrirLugar(id, { volar: true }) : null });
  R['panel-ficha'].replaceChildren(cuerpo);
  cuerpo.querySelector('[data-accion="volver"]').addEventListener('click', cerrarFicha);
  R.scroll.scrollTop = prevScroll;
  const t2 = cuerpo.querySelector('.tira');
  if (t2) {
    const s = t2.querySelector('.es-sel');
    if (prevTira != null) {
      t2.scrollLeft = prevTira;
      if (s && (s.offsetLeft < t2.scrollLeft || s.offsetLeft + s.offsetWidth > t2.scrollLeft + t2.clientWidth)) t2.scrollLeft = Math.max(0, s.offsetLeft - 22);
    } else if (s) t2.scrollLeft = Math.max(0, s.offsetLeft - 22);
  }
  if (foco) { const e = cuerpo.querySelector(foco === 'volver' ? '[data-accion="volver"]' : `.${String(foco).split(' ')[0]}`); e?.focus({ preventScroll: true }); }
}

function modoFicha(on) {
  R['panel-lista'].hidden = on;
  R['panel-ficha'].hidden = !on;
  R['cab-lista'].hidden = on;
  R['cab-ficha'].hidden = !on;
  R.hoja.dataset.modo = on ? 'ficha' : 'lista';
}

function abrirFicha(id, { origen = 'lista', desdeUrl = false } = {}) {
  const p = playaPorId(id);
  if (!p) return;
  const yaAbierta = !!S.sel;
  const previo = document.activeElement;
  S.sel = id;
  S.firmaFicha = '';
  if (!desdeUrl) {
    if (yaAbierta) history.replaceState({ ficha: true }, '', '#' + id);
    else { history.pushState({ ficha: true }, '', '#' + id); S.pushed = true; }
  }
  if (!yaAbierta) S.volverA = origen === 'lista' ? previo : null;
  modoFicha(true);
  pintarFicha();
  pintarCurva();
  pintarClima();
  R.scroll.scrollTop = 0;
  document.title = `${p.nombre} · Playas del río`;
  mapa.seleccionar(id);
  pintarLeyendaBanio();
  pintarLista();
  hoja.ir(hoja.lateral ? hoja.estado : 'media', { silencio: true });
  document.documentElement.dataset.hoja = hoja.estado;
  hoja.medir();
  const rel = relleno();
  mapa.relleno = rel;
  mapa.volarA(p.centro, { zoom: 15.3, rapido: reducido(), forma: p.id });
  R['ficha-nombre'].focus({ preventScroll: true });
  lista.anunciar(`Ficha de ${p.nombre}. ${resumenFicha(p, S).texto}.`);
}

function cerrarFicha({ desdePop = false } = {}) {
  if (!S.sel) return;
  if (!desdePop) {
    if (S.pushed) { S.pushed = false; history.back(); return; } // popstate termina el cierre
    history.replaceState(null, '', location.pathname + location.search);
  }
  S.pushed = false;
  S.sel = null;
  S.firmaFicha = '';
  modoFicha(false);
  pintarCurva();
  mapa.seleccionar(null);
  pintarLeyendaBanio();
  pintarLista();
  pintarClima();
  document.title = 'Playas del río';
  hoja.medir();
  mapa.setRelleno(relleno());
  const v = S.volverA;
  S.volverA = null;
  if (v && document.contains(v)) v.focus({ preventScroll: true }); else R.asa.focus({ preventScroll: true });
}

addEventListener('popstate', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) { if (S.sel) cerrarFicha({ desdePop: true }); return; }
  if (playaPorId(id)) abrirFicha(id, { desdeUrl: true });
  else S.hashPendiente = id;
});

R['ficha-volver'].addEventListener('click', () => cerrarFicha());

addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!R['panel-capas'].hidden) { cerrarPanelCapas(); R.capas.focus(); return; }
  if (S.cartel) { mapa.cerrarCartel(); return; }
  if (S.elegir) { cancelarElegir(); return; }
  if (S.sel) { cerrarFicha(); return; }
  if (hoja.estado !== 'asomada' && !hoja.lateral) hoja.ir('asomada');
});

// ---------- mapa ----------
mapa.addEventListener('cerca', () => pintarLeyendaBanio());
mapa.addEventListener('toca-playa', (e) => { if (S.elegir) return; abrirFicha(e.detail, { origen: 'mapa' }); });
mapa.addEventListener('toca-mapa', (e) => { if (S.elegir) { ponerPos(e.detail); if (S.orden !== 'cerca') setOrden('cerca', { sinPedir: true }); } });
mapa.addEventListener('mueve-fin', () => { if (!S.sel) pintarClima(); });
mapa.addEventListener('falla', (e) => {
  R['mapa-falla'].hidden = false;
  R['mapa-falla-texto'].textContent = e.detail === 'webgl' ? 'El mapa no se puede dibujar en este navegador. La lista de playas sigue funcionando.' : 'Se cortó el dibujo del mapa. Recargá la página; la lista sigue funcionando.';
  R.encuadrar.hidden = R.capas.hidden = true;
  cerrarPanelCapas();
  document.documentElement.dataset.sinMapa = 'si';
  pintarUbic();
});
mapa.addEventListener('fondo', (e) => {
  const caido = e.detail === 'caido';
  R['mapa-falla'].hidden = !caido;
  R['mapa-falla'].classList.toggle('leve', true);
  R['mapa-falla-texto'].textContent = caido ? 'No llegan los mosaicos del mapa de fondo. La costa y la lista siguen andando.' : '';
});
mapa.addEventListener('listo', () => { if (!S.hashPendiente && !S.sel) mapa.encuadrarCosta(false); });
mapa.addEventListener('reposo', () => { document.documentElement.dataset.mapa = 'reposo'; });
mapa.addEventListener('mueve-ini', () => { document.documentElement.dataset.mapa = 'mueve'; });

hoja.addEventListener('cambio', (e) => {
  document.documentElement.dataset.hoja = e.detail.estado;
  mapa.setRelleno(relleno());
  R.encuadrar.dataset.alto = e.detail.lateral ? 'no' : 'si';
});
hoja.addEventListener('medido', () => { mapa.setRelleno(relleno(), false); mapa.redimensionar(); });

// ---------- datos ----------
function alCambiarDatos() {
  const est = datos.estado;
  document.documentElement.dataset.datos = est ? (datos.sinConexion ? 'viejos' : 'ok') : datos.cargando ? 'carga' : 'nada';
  if (est) {
    mapa.setPlayas(est.playas);
    elegirHoraInicial();
    if (S.hashPendiente && playaPorId(S.hashPendiente)) { const id = S.hashPendiente; S.hashPendiente = null; abrirFicha(id, { desdeUrl: true }); }
    else if (S.sel && !playaPorId(S.sel)) cerrarFicha();
  }
  pintarAvisos();
  pintarPie();
  aplicarHora(); // gente, frase, clima, lista, ficha, días y control con los datos nuevos
  hoja.medir();
}
datos.addEventListener('cambio', alCambiarDatos);
addEventListener('online', () => pintarAvisos());

// ---------- arranque ----------
R['cab-ficha'].hidden = true;
iniciarAvisos($('avisos'));
const hashInicial = decodeURIComponent(location.hash.slice(1));
if (hashInicial) S.hashPendiente = hashInicial;
mapa.relleno = relleno();
mapa.iniciar();
aplicarHora();
pintarCielo();
datos.arrancar();
cargarLugares();
if (datos.estado) alCambiarDatos();
// Cada minuto: si pasó la medianoche o cambió el primer punto del control, se rearma todo (un día elegido que quedó atrás vuelve a "Ahora").
let marcaReloj = '';
function revisarReloj() {
  const m = claveDiaMs(Date.now()) + '|' + primeraHoy();
  const cambio = m !== marcaReloj;
  marcaReloj = m;
  if (S.ahora || cambio) aplicarHora(); else pintarCielo();
}
setInterval(() => { if (document.visibilityState === 'visible') revisarReloj(); }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aplicarHora(); });

// ganchos para pruebas (no se usan en la página)
window.__playas = { S, mapa, hoja, datos, abrirFicha, cerrarFicha, irAHora, elegirDia, diasOfrecidos, abrirLugar };
