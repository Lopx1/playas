// Pegamento: hora, estado, mapa, hoja, lista y ficha.
import { h, hhmm, etiquetaDia, n0, redondeo, duracion, hace, vaciar, parseFecha, reducirMovimiento, metros } from './util.js';
import { icono, marcaNivel } from './iconos.js';
import { alturaSol, fase, FASE_TEXTO, luces, cuboUI, proximoCruce, UMBRAL_ATARDECE, UMBRAL_OSCURECE } from './sol.js';
import { Datos, climaA, ZONAS } from './datos.js';
const ZONA_CORTA = { oeste: 'Oeste', rambla: 'Rambla', ciudad_costa: 'C. de la Costa', costa_oro: 'Costa de Oro' };
import { Mapa } from './mapa.js';
import { genteA, horaPico, reportar } from './gente.js';
import { ponerCodigo } from './directo/marcas.js';
import { Hoja } from './hoja.js';
import { Lista } from './lista.js';
import { cuerpoFicha, iconoClima, flechaViento, textoViento } from './ficha.js';

const $ = (id) => document.getElementById(id);
const R = {};
for (const id of ['mapa', 'mapa-falla', 'mapa-falla-texto', 'encuadrar', 'elegir', 'elegir-cancelar', 'hoja', 'cabeza', 'asa', 'aviso', 'cab-lista', 'frase', 'subfrase', 'cab-ficha', 'ficha-volver', 'ficha-nombre', 'ficha-resumen', 'hora', 'hora-texto', 'hora-fase', 'hora-ahora', 'clima-fila', 'scroll', 'relleno', 'panel-lista', 'contador', 'ubic', 'ubic-texto', 'ubic-mapa', 'nota-hora', 'falla', 'reintentar', 'vacio', 'sacar-filtros', 'esqueleto', 'playas', 'pie', 'panel-ficha', 'anuncio']) R[id] = $(id);

const S = {
  offset: 0,            // minutos desde ahora (0 a 1440)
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
  zonaVista: 'rambla',
};

const datos = new Datos();
const mapa = new Mapa(R.mapa);
const lista = new Lista({ ul: R.playas, contador: R.contador, vacio: R.vacio, anuncio: R.anuncio, alAbrir: (id) => abrirFicha(id, { origen: 'lista' }) });
const hoja = new Hoja({ hoja: R.hoja, asa: R.asa, agarres: [R['cab-lista'], R['cab-ficha']], lista: R.scroll, cabeza: R.cabeza });
hoja.ir('asomada', { silencio: true });
document.documentElement.dataset.hoja = 'asomada';

const reducido = () => reducirMovimiento();

// ---------- iconos fijos ----------
R['ficha-volver'].append(icono('atras', { tam: 22 }));
$('leyenda-banio').append(...[['precaucion', 'Mejor no bañarse'], ['no', 'No bañarse']].map(([n, t]) => h('li', null, marcaNivel(n, { tam: 16 }), t)));
$('leyenda').append(...['Vacía', 'Poca', 'Bastante', 'Mucha'].map((t, i) => h('li', null, marcaNivel('g' + (i + 1), { tam: 16 }), t)));
R.encuadrar.append(icono('encuadrar', { tam: 22 }));
for (let i = 0; i < 7; i++) R.esqueleto.append(h('li', { clase: 'fila esq' }, h('span', { clase: 'esq-a' }), h('span', { clase: 'esq-b' }), h('span', { clase: 'esq-c' })));

// ---------- hora y luz ----------
const CIELO = [[20, '#c4d6d2'], [8, '#e5cf9b'], [1, '#e7a14f'], [-3, '#b7663f'], [-6, '#6b4a5e'], [-10, '#2c3047'], [-16, '#121722']];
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
function pintarCielo() {
  const ahora = Date.now(), paradas = [];
  for (let m = 0; m <= 1440; m += 30) paradas.push(`${colorCielo(alturaSol(new Date(ahora + m * 60000)))} ${(m / 14.4).toFixed(2)}%`);
  R.hora.style.setProperty('--cielo', `linear-gradient(90deg, ${paradas.join(', ')})`);
}

const fechaDe = (off) => new Date(Date.now() + off * 60000);

let pendiente = 0;
function programarHora() { if (!pendiente) pendiente = requestAnimationFrame(() => { pendiente = 0; aplicarHora(); }); }

function aplicarHora() {
  S.fecha = fechaDe(S.offset);
  const f = fase(S.fecha);
  S.alt = f.alt;
  const root = document.documentElement;
  const cubo = cuboUI(f.alt);
  if (root.dataset.luz !== cubo) {
    root.dataset.luz = cubo;
    document.querySelector('meta[name="theme-color"]').content = { dia: '#f5f0e3', tarde: '#f1dcc3', noche: '#12171c' }[cubo];
  }
  root.style.setProperty('--luces', luces(f.alt).toFixed(3));
  mapa.setSol(f.alt);

  const ahora = S.offset === 0;
  R['hora-texto'].textContent = ahora ? 'Ahora' : `${etiquetaDia(S.fecha)} ${hhmm(S.fecha)}`;
  R['hora-fase'].textContent = ahora ? `${hhmm(S.fecha)} · ${FASE_TEXTO[f.id]}` : FASE_TEXTO[f.id];
  R.hora.setAttribute('aria-valuetext', ahora ? 'Ahora' : `${etiquetaDia(S.fecha)} a las ${hhmm(S.fecha)}, ${FASE_TEXTO[f.id]}`);
  R['hora-ahora'].hidden = ahora;
  R.hora.style.setProperty('--p', (S.offset / 1440 * 100).toFixed(2) + '%');
  R['nota-hora'].hidden = ahora || !datos.estado;
  pintarGente();
  pintarFrase();
  pintarClima();
  pintarLista();
  if (S.sel) pintarFicha();
}

/** Pinta la arena y los marcadores según la gente a la hora elegida. */
function pintarGente() {
  const est = datos.estado;
  if (est) mapa.setGente(new Map(est.playas.map((p) => [p.id, genteA(p, S.fecha, S.offset === 0).nivel])));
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

function irAHora(fecha) {
  const off = Math.round((fecha - Date.now()) / 600000) * 10;
  S.offset = Math.min(1440, Math.max(0, off));
  R.hora.value = S.offset;
  programarHora();
}

R.hora.addEventListener('input', () => { S.horaElegida = true; S.offset = Number(R.hora.value); programarHora(); });
R['hora-ahora'].addEventListener('click', () => { S.horaElegida = true; S.offset = 0; R.hora.value = 0; aplicarHora(); R.hora.focus(); });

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
  const pl = est.playas, esAhora = S.offset === 0;
  const aptas = pl.filter((p) => p.banio.nivel === 'si').length;
  const g = pl.map((p) => ({ p, ...genteA(p, S.fecha, esAhora) }));
  const llenas = g.filter((x) => x.nivel >= 3).sort((x, y) => y.indice - x.indice);
  // para recomendar: cerca de lo que se está mirando, sin las del oeste salvo que se mire el oeste
  const tranquilas = g.filter((x) => (x.nivel === 1 || x.nivel === 2) && !x.p.inhabilitada)
    .filter((x) => x.p.zona === S.zonaVista || (S.zonaVista !== 'oeste' && ['rambla', 'ciudad_costa'].includes(x.p.zona)))
    .sort((x, y) => x.indice - y.indice).slice(0, 3).map((x) => x.p.nombre);
  const junta = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
  const partes = [];
  let principal;
  if (!g.some((x) => x.nivel)) { principal = 'Sin estimación de gente'; partes.push(textoAptas(aptas)); }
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
  el.append(h('span', { clase: 'clima-zona', 'aria-label': ZONAS[S.zonaVista] || 'Costa' }, ZONA_CORTA[S.zonaVista] || 'Costa'));
  if (!c) { el.append(h('span', { clase: 'clima-dato' }, 'Sin pronóstico para esa hora')); return; }
  el.append(
    h('span', { clase: 'clima-dato' }, iconoClima(c.codigo, alt < -1), `${n0(c.temp)}°`),
    h('span', { clase: 'clima-dato', 'aria-label': `Viento ${textoViento(c.viento, c.viento_dir)}` }, flechaViento(c.viento_dir, 15), `${n0(c.viento)} km/h`),
    h('span', { clase: 'clima-dato', 'aria-label': `Índice UV ${redondeo(c.uv ?? 0)}` }, h('span', { clase: 'uv-rotulo' }, 'UV'), redondeo(c.uv ?? 0)));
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
    h('p', { clase: 'pie-c' }, 'Mapa: OpenFreeMap, OpenMapTiles y OpenStreetMap. Banderas y agua: Intendencia de Montevideo. Clima: Open-Meteo.'));
}

// ---------- lista ----------
function pintarLista() {
  const est = datos.estado;
  R.esqueleto.hidden = !!est;
  R.falla.hidden = !!est || datos.cargando;
  R.playas.hidden = !est;
  R.contador.hidden = !est;
  if (!est) return;
  const n = lista.actualizar(est.playas, { orden: S.orden, filtros: S.filtros, pos: S.pos, sel: S.sel, fecha: S.fecha, ahora: S.offset === 0 });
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

// ---------- ficha ----------
function relleno() {
  if (hoja.lateral) {
    const w = R.hoja.getBoundingClientRect().width;
    return { top: 56, bottom: 0, left: Math.round(w), right: 0 };
  }
  return { top: 56, bottom: Math.round(Math.min(hoja.visible, innerHeight * 0.6)), left: 0, right: 0 };
}

// lo que marcó este aparato, por playa; se olvida a los 30 minutos, cuando ya no se puede corregir
const mios = new Map();
function miReporte(id) {
  const m = mios.get(id);
  if (m && Date.now() - m.t > 1800000) { mios.delete(id); return null; }
  return m || null;
}
async function alReportar(id, nivel) {
  const antes = miReporte(id);
  if (antes?.enviando) return;
  mios.set(id, { nivel: nivel || antes?.nivel, t: Date.now(), enviando: true });
  pintarFicha();
  try {
    await reportar(id, nivel);
    if (nivel) mios.set(id, { nivel, t: Date.now() }); else mios.delete(id);
    S.horaElegida = true;
    S.offset = 0; R.hora.value = 0; // lo marcado es de ahora: mostrarlo
    aplicarHora();
    lista.anunciar(nivel ? 'Gracias, quedó marcado.' : 'Borrado.');
    datos.pedir();
  } catch (e) {
    mios.set(id, e.codigo ? { pideCodigo: true, equivocado: !!e.equivocado, quiso: nivel, t: Date.now() }
      : { nivel: antes && !antes.error ? antes.nivel : 0, t: Date.now(), error: true });
    if (S.sel === id) pintarFicha();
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

function firmaDe(p) { return JSON.stringify([p, miReporte(p.id), datos.estado?.fuentes, S.offset > 0, Math.round(S.fecha / 600000), datos.estado?.generado]); }

function pintarFicha() {
  const p = playaPorId(S.sel);
  if (!p) return;
  const firma = firmaDe(p);
  R['ficha-nombre'].textContent = p.nombre;
  vaciar(R['ficha-resumen']);
  R['ficha-resumen'].append(marcaNivel(p.banio.nivel, { tam: 16 }), h('span', null, p.banio.titulo));
  R['ficha-resumen'].dataset.nivel = p.banio.nivel;
  if (firma === S.firmaFicha) return;
  S.firmaFicha = firma;
  const prevScroll = R.scroll.scrollTop;
  const tira = R['panel-ficha'].querySelector('.tira');
  const prevTira = tira ? tira.scrollLeft : null;
  const foco = document.activeElement && R['panel-ficha'].contains(document.activeElement) ? (document.activeElement.dataset.accion || document.activeElement.className) : null;
  const cuerpo = cuerpoFicha(p, { estado: datos.estado, fecha: S.fecha, ahora: S.offset === 0, irAHora, miReporte: miReporte(p.id), alReportar, alCodigo });
  R['panel-ficha'].replaceChildren(cuerpo);
  cuerpo.querySelector('[data-accion="volver"]').addEventListener('click', cerrarFicha);
  R.scroll.scrollTop = prevScroll;
  const t2 = cuerpo.querySelector('.tira');
  if (t2) {
    if (prevTira != null) t2.scrollLeft = prevTira;
    else { const s = t2.querySelector('.es-sel'); if (s) t2.scrollLeft = Math.max(0, s.offsetLeft - 22); }
  }
  if (foco) { const e = cuerpo.querySelector(foco === 'volver' ? '[data-accion="volver"]' : `.${String(foco).split(' ')[0]}`); e?.focus({ preventScroll: true }); }
}

function modoFicha(on) {
  R['panel-lista'].hidden = on;
  R['panel-ficha'].hidden = !on;
  R['cab-lista'].hidden = on;
  R['cab-ficha'].hidden = !on;
  R['clima-fila'].hidden = on;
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
  R.scroll.scrollTop = 0;
  document.title = `${p.nombre} · Playas del río`;
  mapa.seleccionar(id);
  pintarLista();
  hoja.ir(hoja.lateral ? hoja.estado : 'media', { silencio: true });
  document.documentElement.dataset.hoja = hoja.estado;
  hoja.medir();
  const rel = relleno();
  mapa.relleno = rel;
  mapa.volarA(p.centro, { zoom: 15.3, rapido: reducido() });
  R['ficha-nombre'].focus({ preventScroll: true });
  lista.anunciar(`Ficha de ${p.nombre}. ${p.banio.titulo}.`);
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
  mapa.seleccionar(null);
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
  if (S.elegir) { cancelarElegir(); return; }
  if (S.sel) { cerrarFicha(); return; }
  if (hoja.estado !== 'asomada' && !hoja.lateral) hoja.ir('asomada');
});

// ---------- mapa ----------
mapa.addEventListener('cerca', (e) => { $('leyenda-banio').hidden = !e.detail; });
mapa.addEventListener('toca-playa', (e) => { if (S.elegir) return; abrirFicha(e.detail, { origen: 'mapa' }); });
mapa.addEventListener('toca-mapa', (e) => { if (S.elegir) { ponerPos(e.detail); if (S.orden !== 'cerca') setOrden('cerca', { sinPedir: true }); } });
mapa.addEventListener('mueve-fin', () => { if (!S.sel) pintarClima(); });
mapa.addEventListener('falla', (e) => {
  R['mapa-falla'].hidden = false;
  R['mapa-falla-texto'].textContent = e.detail === 'webgl' ? 'El mapa no se puede dibujar en este navegador. La lista de playas sigue funcionando.' : 'Se cortó el dibujo del mapa. Recargá la página; la lista sigue funcionando.';
  R.encuadrar.hidden = true;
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
    pintarGente();
    elegirHoraInicial();
    if (S.hashPendiente && playaPorId(S.hashPendiente)) { const id = S.hashPendiente; S.hashPendiente = null; abrirFicha(id, { desdeUrl: true }); }
    else if (S.sel && !playaPorId(S.sel)) cerrarFicha();
  }
  pintarAvisos();
  pintarLista();
  pintarPie();
  pintarFrase();
  pintarClima();
  if (S.sel) pintarFicha();
  R['nota-hora'].hidden = S.offset === 0 || !est;
  hoja.medir();
}
datos.addEventListener('cambio', alCambiarDatos);
addEventListener('online', () => pintarAvisos());

// ---------- arranque ----------
R['cab-ficha'].hidden = true;
const hashInicial = decodeURIComponent(location.hash.slice(1));
if (hashInicial) S.hashPendiente = hashInicial;
mapa.relleno = relleno();
mapa.iniciar();
aplicarHora();
pintarCielo();
datos.arrancar();
if (datos.estado) alCambiarDatos();
setInterval(() => { if (document.visibilityState === 'visible') { if (S.offset === 0) aplicarHora(); pintarCielo(); } }, 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { aplicarHora(); pintarCielo(); } });

// ganchos para pruebas (no se usan en la página)
window.__playas = { S, mapa, hoja, datos, abrirFicha, cerrarFicha, irAHora };
