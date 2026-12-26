// Cámaras en vivo que su dueño publica. Solo se enlazan: la página no toma el video ni cuenta gente con él.
// de: 'antel', o quién la publica y si hay que tener cuenta o pagar. ids: playas y lugares donde aparece el enlace. Sin ids sale solo en la lista completa.
import { h } from './util.js';

const antel = (codigo, nombre, ...ids) => ({ nombre, url: `https://anteltv.com.uy/play/${codigo}`, de: 'antel', ids });
const canelones = (n, nombre, ...ids) => ({ nombre, url: `https://camaras.imcanelones.gub.uy/paginas/${n}.html`, de: 'Intendencia de Canelones, gratis', ids });
const lineup = (ruta, nombre, acceso, ...ids) => ({ nombre, url: `https://lineup.surf/es/spots/uruguay/${ruta}`, de: `Lineup, ${acceso}`, ids });
export const CAMARAS = [
  antel('2strc', 'Pocitos desde Kibón', 'pocitos'),
  antel('2sth7', 'Arena de Pocitos', 'pocitos'),
  antel('2st08', 'Acal Náutico Club', 'buceo'),
  antel('2sgqv', 'Yacht Club, puerto del Buceo', 'buceo'),
  antel('2st0y', 'Club de Pescadores', 'ramirez'),
  antel('2sss23t6', 'La Estacada', 'in-farocarretas'),
  antel('2st01', 'Intendencia', 'ba-intendencia'),
  antel('2st0r', 'Plaza del Entrevero', 'ba-centro'),
  antel('2sth3', 'Plaza Independencia', 'ba-centro', 'in-ciudadela'),
  antel('2st0z', 'Peatonal Sarandí', 'in-ciudadela'),
  antel('2sths', 'Teatro Solís', 'in-ciudadela'),
  antel('2sthl', 'Mercado del Puerto', 'in-mercadopuerto'),
  antel('2st0t', 'Mercado Agrícola', 'in-mam'),
  antel('2sth2', 'Pista de atletismo', 'pa-batlle'),
  antel('2st0p', 'Terminal Río Branco'),
  antel('2st06', 'Palacio Legislativo'),
  antel('2sthx', 'Plaza 1.º de Mayo'),
  antel('2sthq', 'Antel Arena'),
  antel('2sthw', 'Torre de Antel, norte'),
  antel('2st0k', 'Torre de Antel, sur'),
  antel('2sth4', 'Torre de Antel, este'),
  antel('2sthc', 'Torre de Antel, oeste'),
  antel('2sth9', 'Paso Molino'),
  antel('2st0g', 'Viaducto de Paso Molino'),
  antel('2sth5', 'Parque de Minas'),
  antel('2st0n', 'Casapueblo, Punta Ballena'),
  antel('2sppf', 'Playa del Rivero, Punta del Diablo'),

  canelones('03', 'Villa Argentina', 'villaargentina'),
  canelones('05', 'Parque del Plata, arroyo Solís Chico'),
  canelones('06', 'La Floresta, Prefectura'),
  canelones('07', 'La Floresta, puente'),
  lineup('montevideo/montevideo/malvin-nuevo/playa-malvin-53', 'Malvín', 'gratis con cuenta', 'malvin'),
  lineup('montevideo/montevideo/malvin/playa-brava-la-pantalla-31', 'Brava, La Pantalla', 'paga', 'brava'),
  lineup('montevideo/montevideo/malvin/playa-honda-32', 'Honda', 'paga', 'honda'),
  lineup('canelones/el-pinar/el-pinar-70', 'El Pinar', 'gratis con cuenta', 'elpinaroeste', 'elpinareste'),
  lineup('canelones/neptunia/arroyo-pando-67', 'Neptunia, arroyo Pando', 'gratis con cuenta', 'neptunia'),
  lineup('canelones/atlantida/playa-brava-1', 'Atlántida, playa Brava', 'gratis con cuenta'),
  { nombre: 'Puerto de Montevideo, acceso Maciel', url: 'https://www.terminaltcp.com.uy/camara-2/', de: 'Terminal TCP, gratis', ids: [] },
  { nombre: 'Radiomundo, Plaza Independencia', url: 'https://www.youtube.com/channel/UCuSw-epowLm6MF3hcWA3wqw/live', de: 'YouTube, gratis', ids: ['ba-centro', 'in-ciudadela'] },
  { nombre: 'Piriápolis, playa Grande', url: 'https://www.skylinewebcams.com/en/webcam/uruguay/maldonado/piriapolis/playa-grande.html', de: 'SkylineWebcams, gratis', ids: [] },
  { nombre: 'Punta del Este, La Mano', url: 'https://www.skylinewebcams.com/en/webcam/uruguay/maldonado/punta-del-este/punta-del-este-uruguay.html', de: 'SkylineWebcams, gratis', ids: [] },
  { nombre: 'Chacras de Paysandú 1', url: 'https://www.windy.com/webcams/1676540591', de: 'Windy, gratis', ids: [] },
  { nombre: 'Chacras de Paysandú 2', url: 'https://www.windy.com/webcams/1649526067', de: 'Windy, gratis', ids: [] },
  lineup('canelones/cuchilla-alta/cuchilla-alta-6', 'Cuchilla Alta', 'pide cuenta'),
  lineup('canelones/balneario-argentino/balneario-argentino-4', 'Balneario Argentino', 'pide cuenta'),
  lineup('maldonado/punta-colorada/punta-colorada-17', 'Punta Colorada', 'pide cuenta'),
  lineup('maldonado/punta-negra/punta-negra-18', 'Punta Negra', 'pide cuenta'),
  lineup('maldonado/punta-ballena/punta-del-chileno-20', 'Punta Ballena, Punta del Chileno', 'pide cuenta'),
  lineup('maldonado/punta-del-este/el-emir-23', 'Punta del Este, El Emir', 'pide cuenta'),
  lineup('maldonado/punta-del-este/los-dedos-25', 'Punta del Este, Los Dedos', 'pide cuenta'),
  lineup('maldonado/punta-del-este/los-dedos/skatepark-73', 'Punta del Este, skatepark', 'pide cuenta'),
  lineup('maldonado/punta-del-este/la-olla-76', 'Punta del Este, La Olla', 'pide cuenta'),
  lineup('maldonado/punta-del-este/brava-parada-30-55', 'Punta del Este, Brava parada 30', 'pide cuenta'),
  lineup('maldonado/punta-del-este/boca-de-la-barra-14', 'Punta del Este, boca de la Barra', 'pide cuenta'),
  lineup('maldonado/la-barra/la-martinez-62', 'La Barra, La Martínez', 'pide cuenta'),
  lineup('maldonado/la-barra/la-posta-del-cangrejo-24', 'La Barra, Posta del Cangrejo', 'pide cuenta'),
  lineup('maldonado/la-barra/montoya-65', 'La Barra, Montoya', 'pide cuenta'),
  lineup('maldonado/manantiales/bikini-12', 'Manantiales, Bikini', 'pide cuenta'),
  lineup('rocha/la-paloma/corumba-50', 'La Paloma, Corumbá', 'pide cuenta'),
  lineup('rocha/la-paloma/zanja-honda-40', 'La Paloma, Zanja Honda', 'pide cuenta'),
  lineup('rocha/la-paloma/los-botes-41', 'La Paloma, Los Botes', 'pide cuenta'),
  lineup('rocha/la-paloma/la-balconada-42', 'La Paloma, La Balconada', 'pide cuenta'),
  lineup('rocha/la-paloma/la-aguada-47', 'La Paloma, La Aguada', 'pide cuenta'),
  lineup('rocha/la-pedrera/playa-del-barco-35', 'La Pedrera, playa del Barco', 'pide cuenta'),
  lineup('rocha/la-pedrera/el-desplayado-46', 'La Pedrera, El Desplayado', 'pide cuenta'),
  lineup('rocha/punta-del-diablo/la-viuda-37', 'Punta del Diablo, La Viuda', 'pide cuenta'),
  lineup('rocha/punta-del-diablo/los-pescadores-51', 'Punta del Diablo, Los Pescadores', 'pide cuenta'),
  lineup('rocha/punta-del-diablo/el-rivero-52', 'Punta del Diablo, El Rivero', 'pide cuenta'),
];

const enlace = (c) => h('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, c.nombre);
const GRUPOS = [['antel', 'Cámaras de Antel (piden cuenta)'], ['otras', 'Otras cámaras']];
const delGrupo = (g, c) => (c.de === 'antel') === (g === 'antel');

/** Renglones con las cámaras de una playa o un lugar, Antel y las demás por separado. Vacío si no hay. */
export function camarasDe(id) {
  return GRUPOS.map(([g, titulo]) => [titulo, CAMARAS.filter((c) => c.ids.includes(id) && delGrupo(g, c))]).filter(([, cs]) => cs.length)
    .map(([titulo, cs]) => h('p', { clase: 'camaras' }, h('span', null, titulo), ...cs.flatMap((c) => [enlace(c), c.de === 'antel' ? null : h('small', null, c.de)])));
}

function desplegable(clave, titulo, cs, abiertos, alCambiar) {
  const d = h('details', { clase: 'camaras-todas' }, h('summary', null, titulo, h('small', null, String(cs.length))),
    h('ul', null, ...cs.map((c) => h('li', null, enlace(c), c.de === 'antel' ? null : h('small', null, c.de)))));
  d.open = abiertos.has(clave); // la página se vuelve a armar cada tanto: se recuerda qué estaba abierto
  d.addEventListener('toggle', () => { abiertos[d.open ? 'add' : 'delete'](clave); alCambiar?.(); });
  return d;
}

/** Las de un lugar, plegadas: en el cartel del mapa hay poco alto. */
export const camarasCartel = (id, abiertos, alCambiar) => GRUPOS.map(([g, titulo]) => [g, titulo, CAMARAS.filter((c) => c.ids.includes(id) && delGrupo(g, c))])
  .filter(([, , cs]) => cs.length).map(([g, titulo, cs]) => desplegable(`${id}-${g}`, titulo, cs, abiertos, alCambiar));

/** Todas, para el panel de capas. */
export const listaCamaras = (abiertos) => GRUPOS.map(([g, titulo]) => [g, titulo, CAMARAS.filter((c) => delGrupo(g, c))])
  .filter(([, , cs]) => cs.length).map(([g, titulo, cs]) => desplegable(g, titulo, cs, abiertos));
