// Mapa: MapLibre con estilo propio sobre los mosaicos de OpenFreeMap. Los colores salen de la altura del sol
// y se aplican con setPaintProperty, sin recargar el estilo.
import * as ml from './vendor/maplibre-gl/maplibre-gl.mjs';
import { paletaMapa, coloresNivel, SODIO, mezclaHex } from './paleta.js';
import { luces, cuboUI } from './sol.js';
import { pintarMarca, pintarLugar, LUGAR } from './iconos.js';

const LIMITES = [[-56.56, -35.03], [-55.68, -34.66]]; // de Punta Espinillo a Villa Argentina, con aire
const VISTA_INICIAL = [[-56.19, -34.945], [-55.9, -34.825]]; // de Ramírez a El Pinar
const NOMBRE = ['coalesce', ['get', 'name:es'], ['get', 'name']];
const SOLO_POLI = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
const SOLO_LINEA = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
const ZOOM_AVISOS = 11.6;
const ZOOM_FERIAS = 11.8; // las ferias de barrio son muchas: recién al acercarse
const VACIO = { type: 'FeatureCollection', features: [] };

const ATRIBUCION = [
  '<a href="https://montevideo.gub.uy" target="_blank" rel="noopener">Intendencia de Montevideo</a>',
  '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>',
];

function estilo() {
  const ancho = (a, b, c) => ['interpolate', ['exponential', 1.4], ['zoom'], 10, a, 14, b, 18, c];
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      om: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      playas: { type: 'geojson', data: 'geo/playas.geojson', promoteId: 'id' },
      rambla: { type: 'geojson', data: 'geo/rambla.geojson' },
      faroles: { type: 'geojson', data: 'geo/faroles.geojson' },
      marcas: { type: 'geojson', data: VACIO },
      lugares: { type: 'geojson', data: VACIO },
      zonas: { type: 'geojson', data: VACIO },
      eleccion: { type: 'geojson', data: VACIO },
      yo: { type: 'geojson', data: VACIO },
    },
    layers: [
      { id: 'fondo', type: 'background', paint: { 'background-color': '#ece6d4' } },
      { id: 'cobertura', type: 'fill', source: 'om', 'source-layer': 'landcover', filter: ['all', SOLO_POLI, ['match', ['get', 'class'], ['wood', 'grass', 'farmland'], true, false]], paint: { 'fill-color': '#bfc79a', 'fill-opacity': 0.55 } },
      { id: 'urbano', type: 'fill', source: 'om', 'source-layer': 'landuse', maxzoom: 16, filter: ['all', SOLO_POLI, ['match', ['get', 'class'], ['residential', 'commercial', 'industrial', 'retail'], true, false]], paint: { 'fill-color': '#e4dcc6', 'fill-opacity': 0.7 } },
      { id: 'parque', type: 'fill', source: 'om', 'source-layer': 'park', filter: SOLO_POLI, paint: { 'fill-color': '#cfd3a8', 'fill-opacity': 0.85 } },
      { id: 'agua', type: 'fill', source: 'om', 'source-layer': 'water', filter: ['all', SOLO_POLI, ['!=', ['get', 'brunnel'], 'tunnel']], paint: { 'fill-color': '#a0a47f', 'fill-antialias': true } },
      { id: 'curso', type: 'line', source: 'om', 'source-layer': 'waterway', filter: SOLO_LINEA, paint: { 'line-color': '#a0a47f', 'line-width': ancho(0.6, 1.6, 4) } },
      { id: 'edificio', type: 'fill', source: 'om', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#d6cdb4', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 16, 0.55] } },
      { id: 'calle-menor', type: 'line', source: 'om', 'source-layer': 'transportation', minzoom: 12.5, filter: ['all', SOLO_LINEA, ['match', ['get', 'class'], ['minor', 'service', 'track'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fbf8ee', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, 0.4, 16, 2, 19, 9] } },
      { id: 'calle-borde', type: 'line', source: 'om', 'source-layer': 'transportation', minzoom: 9, filter: ['all', SOLO_LINEA, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#cfc5a8', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 0.8, 13, 3.2, 16, 8, 19, 22] } },
      { id: 'calle-mayor', type: 'line', source: 'om', 'source-layer': 'transportation', minzoom: 9, filter: ['all', SOLO_LINEA, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false], ['!=', ['get', 'brunnel'], 'tunnel']], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fffdf6', 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, 0.4, 13, 2, 16, 6, 19, 18] } },
      // parques y shoppings con el color de la gente y su borde; sin dato queda solo el borde
      { id: 'zona', type: 'fill', source: 'zonas', minzoom: 10, paint: { 'fill-color': '#d6c9a4', 'fill-opacity': ['case', ['==', ['get', 'nivel'], 'g0'], 0, ['==', ['get', 'tipo'], 'shopping'], 0.55, 0.26] } },
      { id: 'zona-borde', type: 'line', source: 'zonas', minzoom: 10, layout: { 'line-join': 'round' }, paint: { 'line-color': '#4b4635', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 14, 1.8, 17, 2.6], 'line-opacity': 0.38 } },
      // la costa, tal como la ve la luz
      { id: 'arena-aire', type: 'line', source: 'playas', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 7, 12, 9, 15, 5], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 13, 1, 15, 0] } },
      { id: 'arena', type: 'fill', source: 'playas', paint: { 'fill-color': '#d9c48f', 'fill-opacity': 0.96 } },
      { id: 'arena-borde', type: 'line', source: 'playas', layout: { 'line-join': 'round' }, paint: { 'line-color': '#d9c48f', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 4, 12, 5, 17, 2], 'line-opacity': 1 } },
      { id: 'arena-contorno', type: 'line', source: 'playas', minzoom: 12, layout: { 'line-join': 'round' }, paint: { 'line-color': '#4b4635', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, 1.4, 18, 2], 'line-opacity': ['interpolate', ['linear'], ['zoom'], 12, 0, 14, 0.35] } },
      { id: 'rambla-brillo', type: 'line', source: 'rambla', filter: ['==', ['get', 'luz'], 'si'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': SODIO, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 5, 14, 14, 18, 30], 'line-blur': ['interpolate', ['linear'], ['zoom'], 9, 5, 14, 9, 18, 16], 'line-opacity': 0 } },
      { id: 'rambla-no', type: 'line', source: 'rambla', filter: ['==', ['get', 'luz'], 'no'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#b8ae93', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 14, 2.4, 18, 5] } },
      { id: 'rambla-sd', type: 'line', source: 'rambla', filter: ['==', ['get', 'luz'], 'sin_dato'], layout: { 'line-join': 'round' }, paint: { 'line-color': '#9d9478', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 14, 2, 18, 3.5], 'line-dasharray': [0.4, 2.2], 'line-opacity': 0.8 } },
      { id: 'rambla-si', type: 'line', source: 'rambla', filter: ['==', ['get', 'luz'], 'si'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#e6dcc2', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.4, 14, 3, 18, 6] } },
      { id: 'faroles-brillo', type: 'circle', source: 'faroles', minzoom: 14.5, paint: { 'circle-color': SODIO, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 14.5, 5, 18, 22], 'circle-blur': 1, 'circle-opacity': 0 } },
      { id: 'faroles', type: 'circle', source: 'faroles', minzoom: 13.5, paint: { 'circle-color': '#ffd08a', 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13.5, 0.8, 16, 2.2, 19, 4], 'circle-opacity': 0 } },
      // nombres de lugares
      { id: 'agua-nombre', type: 'symbol', source: 'om', 'source-layer': 'water_name', filter: ['has', 'name'], layout: { 'text-field': NOMBRE, 'text-font': ['Noto Sans Italic'], 'text-size': 13, 'text-letter-spacing': 0.25, 'text-max-width': 8 }, paint: { 'text-color': '#5d6140', 'text-halo-color': '#a0a47f', 'text-halo-width': 1 } },
      { id: 'calle-nombre', type: 'symbol', source: 'om', 'source-layer': 'transportation_name', minzoom: 13, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'], true, false], layout: { 'symbol-placement': 'line', 'text-field': NOMBRE, 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 13, 10, 17, 13], 'text-max-angle': 30 }, paint: { 'text-color': '#4b4635', 'text-halo-color': '#f6f1e2', 'text-halo-width': 1.4 } },
      { id: 'barrio-nombre', type: 'symbol', source: 'om', 'source-layer': 'place', minzoom: 10.5, maxzoom: 16, filter: ['match', ['get', 'class'], ['suburb', 'neighbourhood', 'quarter', 'hamlet', 'isolated_dwelling'], true, false], layout: { 'text-field': ['upcase', NOMBRE], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 11, 10, 15, 13], 'text-letter-spacing': 0.14, 'text-max-width': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }, paint: { 'text-color': '#7a6f52', 'text-halo-color': '#f6f1e2', 'text-halo-width': 1.2, 'text-opacity': 0.92 } },
      { id: 'ciudad-nombre', type: 'symbol', source: 'om', 'source-layer': 'place', minzoom: 7, filter: ['match', ['get', 'class'], ['city', 'town', 'village'], true, false], layout: { 'text-field': NOMBRE, 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 7, 11, 12, 16], 'text-max-width': 8, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 50] }, paint: { 'text-color': '#4b4635', 'text-halo-color': '#f6f1e2', 'text-halo-width': 1.6 } },
      // lo elegido: contorno entero, con un borde claro por fuera para que se lea sobre cualquier fondo
      { id: 'eleccion-luz', type: 'line', source: 'eleccion', filter: SOLO_POLI, layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 6, 15, 8], 'line-opacity': 1 } },
      { id: 'eleccion', type: 'line', source: 'eleccion', filter: SOLO_POLI, layout: { 'line-join': 'round' }, paint: { 'line-color': '#0d1b26', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 2, 15, 3] } },
      { id: 'eleccion-punto', type: 'circle', source: 'eleccion', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 20, 'circle-color': '#000', 'circle-opacity': 0, 'circle-stroke-width': 3.5, 'circle-stroke-color': '#0d1b26' } },
      // ferias, shoppings y lugares: debajo de las playas, que son lo principal
      ...[['lugares-barrio', ZOOM_FERIAS, ['==', ['get', 'lejos'], 0]], ['lugares', 9.4, ['==', ['get', 'lejos'], 1]]].map(([id, minzoom, filter]) => ({
        id, type: 'symbol', source: 'lugares', minzoom, filter,
        layout: { 'icon-image': ['concat', 'lugar-', ['get', 'tipo'], '-', ['get', 'nivel']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 9, 0.62, 12, 0.8, 15, 1], 'icon-allow-overlap': ['step', ['zoom'], false, 13, true], 'icon-padding': 1, 'symbol-sort-key': ['get', 'prio'],
          'text-field': ['step', ['zoom'], '', id === 'lugares' ? 12.5 : 14, ['get', 'nombre']], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-max-width': 9, 'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 1.15, 'text-optional': true },
        paint: { 'icon-opacity': ['case', ['==', ['get', 'cerrado'], 1], 0.42, 1], 'text-opacity': ['case', ['==', ['get', 'cerrado'], 1], 0.6, 1], 'text-color': '#0d1b26', 'text-halo-color': '#f6f1e2', 'text-halo-width': 1.5 },
      })),
      // marcadores de playas
      { id: 'sel-anillo', type: 'circle', source: 'marcas', filter: ['==', ['get', 'sel'], 1], paint: { 'circle-radius': 22, 'circle-color': '#000', 'circle-opacity': 0, 'circle-stroke-width': 3, 'circle-stroke-color': '#0d1b26' } },
      { id: 'marcas', type: 'symbol', source: 'marcas', layout: { 'icon-image': ['concat', 'nivel-', ['get', 'nivel']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 8, ['case', ['==', ['get', 'sel'], 1], 0.7, 0.5], 11, ['case', ['==', ['get', 'sel'], 1], 0.9, 0.62], 13, ['case', ['==', ['get', 'sel'], 1], 1.1, 0.85], 15, ['case', ['==', ['get', 'sel'], 1], 1.25, 1]], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'prio'] }, paint: {} },
      { id: 'nombres', type: 'symbol', source: 'marcas', layout: { 'text-field': ['get', 'nombre'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 11, 13, 13, 16, 15], 'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': ['interpolate', ['linear'], ['zoom'], 9, 0.9, 15, 1.35], 'text-max-width': 7, 'text-padding': 3, 'symbol-sort-key': ['get', 'prio'] }, paint: { 'text-color': '#0d1b26', 'text-halo-color': '#f6f1e2', 'text-halo-width': 1.8 } },
      // avisos para bañarse: recién al acercarse, para no tapar lo principal, que es la gente
      { id: 'avisos', type: 'symbol', source: 'marcas', minzoom: ZOOM_AVISOS, filter: ['match', ['get', 'banio'], ['no', 'precaucion'], true, false], layout: { 'icon-image': ['concat', 'banio-', ['get', 'banio']], 'icon-size': ['interpolate', ['linear'], ['zoom'], ZOOM_AVISOS, 0.8, 15, 1], 'icon-offset': [21, -13], 'icon-allow-overlap': true, 'symbol-sort-key': ['get', 'prio'] }, paint: {} },
      { id: 'yo-halo', type: 'circle', source: 'yo', paint: { 'circle-radius': 16, 'circle-color': '#2f6fd0', 'circle-opacity': 0.22 } },
      { id: 'yo', type: 'circle', source: 'yo', paint: { 'circle-radius': 7, 'circle-color': '#2f6fd0', 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' } },
    ],
  };
}

export class Mapa extends EventTarget {
  constructor(contenedor) {
    super();
    this.el = contenedor;
    this.map = null;
    this.ok = false;
    this.listo = false;
    this.alt = 30;
    this.cubo = null;
    this.sel = null;
    this.playas = [];
    this.relleno = { top: 56, bottom: 0, left: 0, right: 0 };
    this.formas = new Map(); // id -> geometría de playas, parques, shoppings y ferias
    this.lugarElegido = null;
    this.erroresFondo = 0;
    this.fondoVisto = false;
    this.ajusteInicial = true; // hasta que el mapa se asiente o alguien lo toque, el encuadre sigue a la hoja
  }

  iniciar() {
    try {
      this.map = new ml.Map({
        container: this.el,
        style: estilo(),
        center: [-56.045, -34.87],
        zoom: 9.7,
        maxBounds: LIMITES,
        minZoom: 8.2,
        maxZoom: 19,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: false,
        fadeDuration: 150,
        cooperativeGestures: false,
        locale: { 'AttributionControl.ToggleAttribution': 'Mostrar créditos', 'AttributionControl.MapFeedback': 'Comentarios del mapa', 'NavigationControl.ZoomIn': 'Acercar', 'NavigationControl.ZoomOut': 'Alejar' },
      });
    } catch (e) {
      console.warn('Sin mapa:', e);
      this.dispatchEvent(new CustomEvent('falla', { detail: 'webgl' }));
      return false;
    }
    const m = this.map;
    m.touchZoomRotate.disableRotation();
    const atrib = new ml.AttributionControl({ compact: true, customAttribution: ATRIBUCION });
    m.addControl(atrib, 'top-right');
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) m.addControl(new ml.NavigationControl({ showCompass: false }), 'top-right');
    this.ok = true;

    m.once('style.load', () => {
      this.listo = true;
      const c = document.querySelector('.maplibregl-ctrl-attrib'); // arranca cerrado: solo el botón de créditos
      c?.classList.remove('maplibregl-compact-show'); c?.removeAttribute('open');
      this._pintarIconos(true);
      this._aplicar(true);
      if (this.playas.length) this._datos();
      if (this.lugares) this._datosLugares();
      this._pintarEleccion();
      this._traerFormas();
      this.dispatchEvent(new Event('listo'));
    });
    m.on('idle', () => {
      if (this.ajusteInicial) { this.ajusteInicial = false; if (!this.tocado) this.encuadrarCosta(false); }
      this.dispatchEvent(new Event('reposo'));
    });
    for (const ev of ['dragstart', 'zoomstart', 'rotatestart']) m.on(ev, (e) => { if (e.originalEvent) { this.tocado = true; this.ajusteInicial = false; this.vuelo = null; } });
    const cerca = () => { const c = m.getZoom() >= ZOOM_AVISOS; if (c !== this.cerca) { this.cerca = c; this.dispatchEvent(new CustomEvent('cerca', { detail: c })); } };
    m.on('zoom', cerca); cerca();
    m.on('movestart', () => this.dispatchEvent(new Event('mueve-ini')));
    m.on('moveend', () => this.dispatchEvent(new Event('mueve-fin')));
    m.on('error', (e) => this._error(e));
    m.on('data', (e) => {
      if (e.sourceId === 'om' && e.tile) { this.fondoVisto = true; if (this.erroresFondo) { this.erroresFondo = 0; this.dispatchEvent(new CustomEvent('fondo', { detail: 'ok' })); } }
    });
    m.on('click', (e) => this._clic(e));
    m.on('mousemove', (e) => { m.getCanvas().style.cursor = this._buscar(e.point).length ? 'pointer' : ''; });
    // si el contexto de dibujo se pierde, se avisa pero la lista sigue
    m.getCanvas().addEventListener('webglcontextlost', () => this.dispatchEvent(new CustomEvent('falla', { detail: 'contexto' })));
    return true;
  }

  _error(e) {
    const src = e.sourceId || '';
    if (src === 'om' || /tiles\.openfreemap|fonts/.test(String(e.error?.message || e.error?.url || ''))) {
      this.erroresFondo++;
      if (this.erroresFondo >= 3 || !this.fondoVisto) this.dispatchEvent(new CustomEvent('fondo', { detail: 'caido' }));
    }
  }

  _buscar(punto) {
    const r = 14;
    return this.map.queryRenderedFeatures([[punto.x - r, punto.y - r], [punto.x + r, punto.y + r]], { layers: ['avisos', 'marcas', 'lugares', 'lugares-barrio', 'nombres', 'arena', 'arena-borde', 'zona'] });
  }

  _clic(e) {
    const hit = this._buscar(e.point);
    const playa = hit.find((x) => x.layer.id === 'marcas' || x.layer.id === 'avisos');
    const lugar = this._masCerca(hit.filter((x) => x.source === 'lugares'), e.point);
    if (lugar && (!playa || this._lejos(lugar, e.point) < this._lejos(playa, e.point))) {
      this.dispatchEvent(new CustomEvent('toca-lugar', { detail: String(lugar.properties.id) }));
      return;
    }
    const f = playa || hit.find((x) => x.layer.id === 'nombres') || hit.find((x) => x.source === 'playas');
    const zona = f ? null : hit.find((x) => x.layer.id === 'zona');
    if (zona) { this.dispatchEvent(new CustomEvent('toca-lugar', { detail: String(zona.properties.id) })); return; }
    const id = f && (f.properties.id || f.id);
    if (id) this.dispatchEvent(new CustomEvent('toca-playa', { detail: String(id) }));
    else this.dispatchEvent(new CustomEvent('toca-mapa', { detail: [e.lngLat.lng, e.lngLat.lat] }));
  }

  _lejos(f, punto) {
    const p = this.map.project(f.geometry.coordinates);
    return Math.hypot(p.x - punto.x, p.y - punto.y);
  }

  _masCerca(fs, punto) {
    return fs.reduce((m, f) => (!m || this._lejos(f, punto) < this._lejos(m, punto) ? f : m), null);
  }

  // ---- ferias, shoppings y lugares ----
  /** Features ya armados por lugares.js para el día y la hora elegidos. */
  setLugares(features) {
    const clave = features.map((f) => f.properties.id + f.properties.cerrado + f.properties.nivel).join() + (this.zonas ? 'z' : '');
    if (clave === this._claveLugares) return;
    this._claveLugares = clave;
    this.lugares = features;
    if (this.listo) this._datosLugares();
  }

  /** Contornos de parques y shoppings (geo/zonas.geojson); el color lo pone el lugar del mismo id. */
  setZonas(zonas) {
    this.zonas = zonas.filter((z) => z.properties.tipo !== 'feria'); // el lugar que ocupa una feria se ve solo al elegirla
    for (const z of zonas) this.formas.set(z.properties.id, z.geometry);
    this._pintarEleccion();
  }

  async _traerFormas() { // las de las playas: el dibujo las pide por su cuenta, acá hacen falta para marcar y encuadrar
    try {
      const r = await fetch('geo/playas.geojson', { signal: AbortSignal.timeout(20000) });
      for (const f of (await r.json()).features) this.formas.set(f.properties.id, f.geometry);
      this._pintarEleccion();
    } catch { /* sin contorno queda el anillo del marcador */ }
  }

  /** Marca un lugar elegido (o ninguno, y vuelve a marcarse la playa que esté abierta). */
  marcarLugar(id, punto = null) { this.lugarElegido = id ? { id, punto } : null; this._pintarEleccion(); }

  _pintarEleccion() {
    if (!this.listo) return;
    const l = this.lugarElegido, id = l?.id || this.sel;
    const g = this.formas.get(id) || (l?.punto ? { type: 'Point', coordinates: l.punto } : null);
    this.map.setLayoutProperty('sel-anillo', 'visibility', this.formas.has(this.sel) ? 'none' : 'visible'); // con contorno, el anillo sobra
    this.map.getSource('eleccion')?.setData(g ? { type: 'Feature', properties: {}, geometry: g } : VACIO);
  }

  /** Caja [oeste, sur, este, norte] de lo que ocupa una playa o un lugar, o null si solo es un punto. */
  caja(id) {
    const g = this.formas.get(id);
    if (!g) return null;
    const c = [Infinity, Infinity, -Infinity, -Infinity];
    const ver = (x) => { if (typeof x[0] === 'number') { c[0] = Math.min(c[0], x[0]); c[1] = Math.min(c[1], x[1]); c[2] = Math.max(c[2], x[0]); c[3] = Math.max(c[3], x[1]); } else x.forEach(ver); };
    ver(g.coordinates);
    return c;
  }

  _datosLugares() {
    this.map.getSource('lugares')?.setData({ type: 'FeatureCollection', features: this.lugares || [] });
    const nivel = new Map((this.lugares || []).map((f) => [f.properties.id, f.properties.nivel]));
    this.map.getSource('zonas')?.setData({ type: 'FeatureCollection', features: (this.zonas || []).filter((z) => nivel.has(z.properties.id)).map((z) => ({ ...z, properties: { ...z.properties, nivel: nivel.get(z.properties.id) } })) });
  }

  /** Cartel de un lugar. `nodo` ya viene armado con nodos de texto. */
  abrirCartel(lonlat, nodo, alCerrar, forma = null) {
    if (!this.map) return 0;
    const caja = forma && this.caja(forma); // con contorno, el cartel va por encima para no taparlo
    if (caja) lonlat = [(caja[0] + caja[2]) / 2, caja[3]];
    this.cerrarCartel();
    const c = new ml.Popup({ maxWidth: `${Math.min(316, this.el.clientWidth - this._relleno().left - 76)}px`, offset: caja ? 8 : 14, className: 'cartel', closeButton: false, focusAfterOpen: false, anchor: 'bottom' }).setLngLat(lonlat).setDOMContent(nodo).addTo(this.map);
    this.cartel = c;
    this._acomodarCartel(c);
    c.on('close', () => { if (this.cartel === c) this.cartel = null; alCerrar?.(); });
    return c.getElement()?.getBoundingClientRect().height || 0;
  }

  /** Espera a que el mapa quede quieto (la hoja puede cambiar de alto en pleno vuelo) y recién ahí acomoda. */
  _acomodarCartel(c, intentos = 25) {
    setTimeout(() => {
      if (this.cartel !== c || intentos <= 0) return;
      if (this.map.isMoving() || this.vuelo) this._acomodarCartel(c, intentos - 1);
      else this._mostrarCartel(c);
    }, 120);
  }

  /** Corre el mapa lo justo para que el cartel no quede debajo de la leyenda, los botones ni la hoja. */
  _mostrarCartel(c) {
    const el = c.getElement(), caja = this.el.getBoundingClientRect(), rel = this._relleno();
    if (!el) return;
    const arriba = Math.max(caja.top + 12, ...[...document.querySelectorAll('.leyenda:not([hidden])')].map((x) => x.getBoundingClientRect().bottom + 8));
    const abajo = caja.bottom - rel.bottom - 34; // deja a la vista el ícono al que apunta
    el.querySelector('.maplibregl-popup-content').style.maxHeight = `${Math.max(180, abajo - arriba - 12)}px`; // si no entra, se desliza adentro
    const r = el.getBoundingClientRect(), izq = caja.left + rel.left + 10, der = caja.right - 64; // a la derecha van los botones
    const dy = r.top < arriba ? r.top - arriba : r.bottom > abajo ? Math.min(r.bottom - abajo, r.top - arriba) : 0;
    const dx = r.left < izq ? r.left - izq : r.right > der ? r.right - der : 0;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) this.map.panBy([dx, dy], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260 });
  }

  acomodar() { if (this.cartel) this._acomodarCartel(this.cartel); }

  cerrarCartel() { const c = this.cartel; this.cartel = null; c?.remove(); }

  // ---- datos ----
  /** Map id -> nivel de gente (0 a 4) a la hora elegida. Solo redibuja si algo cambió. */
  setGente(niveles) {
    const clave = [...niveles].join();
    if (clave === this._claveGente) return;
    this._claveGente = clave;
    this.gente = niveles;
    if (this.listo) this._datos();
  }

  /** Map id -> nivel de baño a dibujar, o null para el de cada playa. De otro día solo se sabe que una está inhabilitada. */
  setBanios(niveles) {
    const clave = niveles ? [...niveles].join() : '';
    if (clave === (this._claveBanio || '')) return;
    this._claveBanio = clave;
    this.banios = niveles;
    if (this.listo) this._datos();
  }

  setPlayas(playas) {
    this.playas = playas;
    if (this.listo) this._datos();
  }

  _datos() {
    const m = this.map;
    const fs = this.playas.map((p) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: p.centro },
      properties: { id: p.id, nombre: p.nombre, nivel: 'g' + (this.gente?.get(p.id) || 0), banio: this.banios?.get(p.id) ?? (p.banio?.nivel || 'sin_dato'), sel: p.id === this.sel ? 1 : 0, prio: p.id === this.sel ? -1e6 : -(p.largo_m || 100) },
    }));
    m.getSource('marcas')?.setData({ type: 'FeatureCollection', features: fs });
    for (const p of this.playas) m.setFeatureState({ source: 'playas', id: p.id }, { nivel: 'g' + (this.gente?.get(p.id) || 0) });
    m.setFilter('sel-anillo', ['==', ['get', 'sel'], 1]);
  }

  seleccionar(id) {
    const antes = this.sel;
    this.sel = id;
    if (!this.listo) return;
    if (antes) this.map.setFeatureState({ source: 'playas', id: antes }, { sel: false });
    if (id) this.map.setFeatureState({ source: 'playas', id }, { sel: true });
    this._datos();
    this._pintarEleccion();
  }

  setUsuario(lonlat) {
    this.usuario = lonlat;
    this.map?.getSource('yo')?.setData(lonlat ? { type: 'Feature', geometry: { type: 'Point', coordinates: lonlat }, properties: {} } : VACIO);
  }

  // ---- luz ----
  setSol(alt) {
    this.alt = alt;
    if (this.listo) this._aplicar(false);
  }

  _pintarIconos(forzar) {
    const cubo = cuboUI(this.alt);
    if (!forzar && cubo === this.cubo) return;
    this.cubo = cubo;
    const m = this.map;
    const noche = cubo === 'noche';
    const col = coloresNivel(cubo === 'dia' ? 30 : cubo === 'tarde' ? 0 : -20);
    const borde = noche ? '#08121e' : cubo === 'tarde' ? '#fffaf6' : '#ffffff';
    const signo = { g1: noche ? '#03201a' : '#ffffff', g2: '#1d2600', g3: '#2b1500', g4: noche ? '#2e0300' : '#ffffff', g0: noche ? '#f2ecd8' : '#4a4535' };
    for (const n of Object.keys(signo)) {
      const img = pintarMarca(n, { relleno: col[n], signo: signo[n], borde, px: 28, ratio: 2 });
      const id = 'nivel-' + n;
      if (m.hasImage(id)) m.removeImage(id);
      m.addImage(id, img, { pixelRatio: 2 });
    }
    for (const tipo of Object.keys(LUGAR)) for (const n of Object.keys(signo)) {
      const id = `lugar-${tipo}-${n}`;
      if (m.hasImage(id)) m.removeImage(id);
      m.addImage(id, pintarLugar(tipo, { relleno: col[n], signo: signo[n], borde: tipo === 'especial' ? (noche ? '#f08be6' : '#a3269b') : borde, px: 24, ratio: 2 }), { pixelRatio: 2 });
    }
    for (const [n, relleno, signoN] of [['precaucion', '#ffd02e', '#2e2400'], ['no', noche ? '#ff5c62' : '#e12d39', noche ? '#2e0700' : '#ffffff']]) {
      const id = 'banio-' + n;
      if (m.hasImage(id)) m.removeImage(id);
      m.addImage(id, pintarMarca(n, { relleno, signo: signoN, borde, px: 24, ratio: 2 }), { pixelRatio: 2 });
    }
  }

  _aplicar(forzar) {
    const m = this.map, alt = this.alt;
    this._pintarIconos(false);
    const p = paletaMapa(alt), L = luces(alt), n = coloresNivel(alt);
    const k = Math.round(alt * 4) + '|' + this.cubo;
    if (!forzar && k === this._ult) return;
    this._ult = k;
    const pp = (id, prop, v) => m.setPaintProperty(id, prop, v);
    m.setPaintProperty('fondo', 'background-color', p.tierra);
    pp('cobertura', 'fill-color', p.bosque);
    pp('urbano', 'fill-color', p.urbano);
    pp('parque', 'fill-color', p.parque);
    pp('agua', 'fill-color', p.agua);
    pp('curso', 'line-color', p.agua);
    pp('edificio', 'fill-color', p.edificio);
    pp('calle-menor', 'line-color', p.calleMenor);
    pp('calle-borde', 'line-color', p.calleBorde);
    pp('calle-mayor', 'line-color', p.calleMayor);
    const colorNivel = ['match', ['feature-state', 'nivel'], 'g1', n.g1, 'g2', n.g2, 'g3', n.g3, 'g4', n.g4, n.g0];
    pp('arena', 'fill-color', colorNivel);
    pp('arena-aire', 'line-color', p.halo);
    m.setPaintProperty('arena-borde', 'line-color', colorNivel);
    pp('zona', 'fill-color', ['match', ['get', 'nivel'], 'g1', n.g1, 'g2', n.g2, 'g3', n.g3, 'g4', n.g4, n.g0]);
    for (const id of ['zona-borde', 'arena-contorno']) pp(id, 'line-color', p.texto);
    pp('rambla-no', 'line-color', p.costaNo);
    pp('rambla-sd', 'line-color', p.costaSd);
    pp('rambla-si', 'line-color', p.costaSi);
    pp('rambla-brillo', 'line-opacity', 0.62 * L);
    pp('faroles', 'circle-opacity', L);
    pp('faroles-brillo', 'circle-opacity', 0.5 * L);
    pp('agua-nombre', 'text-color', p.textoAgua);
    pp('agua-nombre', 'text-halo-color', p.agua);
    for (const id of ['calle-nombre']) { pp(id, 'text-color', p.texto); pp(id, 'text-halo-color', p.halo); }
    pp('barrio-nombre', 'text-color', p.textoBarrio);
    pp('barrio-nombre', 'text-halo-color', p.halo);
    pp('ciudad-nombre', 'text-color', p.texto);
    pp('ciudad-nombre', 'text-halo-color', p.halo);
    for (const id of ['lugares', 'lugares-barrio']) { pp(id, 'text-color', p.texto); pp(id, 'text-halo-color', p.halo); }
    pp('nombres', 'text-color', p.texto);
    pp('nombres', 'text-halo-color', p.halo);
    for (const id of ['sel-anillo', 'eleccion-punto']) pp(id, 'circle-stroke-color', alt < -4 ? '#ffffff' : '#0d1b26');
    pp('eleccion', 'line-color', alt < -4 ? '#ffffff' : '#0d1b26');
    pp('eleccion-luz', 'line-color', alt < -4 ? '#08121e' : '#ffffff');
  }

  // ---- cámara ----
  setRelleno(rel, animar = true) {
    this.relleno = { top: 56, bottom: 0, left: 0, right: 0, ...rel };
    if (!this.map) return;
    if (this.ajusteInicial && !this.tocado) { this.encuadrarCosta(false); return; }
    if (this.vuelo) { this._volar(); return; } // la hoja se remidió en pleno vuelo: seguir hacia la playa
    this.map.easeTo({ padding: this._relleno(), duration: animar ? 280 : 0, essential: true });
  }

  _relleno() {
    const alto = this.el.clientHeight || 600, r = { ...this.relleno };
    r.bottom = Math.max(0, Math.min(r.bottom, alto - r.top - 140));
    return r;
  }

  /** Vuela a un punto o, si se pasa `forma`, encuadra entero lo que ocupa. `arriba`: alto que tapa el cartel. */
  volarA(centro, { zoom = 15.2, rapido = false, forma = null, arriba = 0 } = {}) {
    if (!this.map) return;
    this.ajusteInicial = false; // un enlace directo a una playa manda sobre el encuadre inicial
    const caja = forma && this.caja(forma);
    const z = Math.max(this.map.getZoom(), zoom);
    this.vuelo = { center: caja ? [(caja[0] + caja[2]) / 2, (caja[1] + caja[3]) / 2] : centro, zoom: z, caja, arriba, rapido, hasta: performance.now() + (rapido ? 0 : 900) };
    this._volar();
  }

  _volar() {
    const v = this.vuelo, turno = (this.turnoVuelo = (this.turnoVuelo || 0) + 1);
    const falta = v.rapido ? 0 : Math.max(250, v.hasta - performance.now());
    this.map.stop(); // cierra el vuelo anterior antes de escuchar el final del nuevo
    this.map.once('moveend', () => { if (turno === this.turnoVuelo) this.vuelo = null; });
    const pad = this._relleno(), alto = this.el.clientHeight || 600;
    pad.top = Math.min(Math.max(pad.top, this._bajoLeyenda()) + v.arriba, alto - pad.bottom - 90);
    const zoom = v.caja ? Math.min(16.2, this._zoomPara(v.caja, pad, 36)) : v.zoom;
    this.map.flyTo({ center: v.center, zoom, padding: pad, duration: falta, essential: false, curve: 1.2 });
  }

  /** Hasta dónde llegan las leyendas de arriba, dentro del mapa. */
  _bajoLeyenda() {
    const y = this.el.getBoundingClientRect().top;
    return Math.max(0, ...[...document.querySelectorAll('.leyenda:not([hidden])')].map((x) => x.getBoundingClientRect().bottom - y));
  }

  /** Zoom con el que una caja entra en el área libre, con `aire` píxeles de margen en total. */
  _zoomPara([o, s, e, n], pad, aire = 28) {
    const ancho = Math.max(80, this.el.clientWidth - pad.left - pad.right - aire), alto = Math.max(50, this.el.clientHeight - pad.top - pad.bottom - aire);
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    return Math.min(Math.log2((ancho * 360) / (512 * (e - o))), Math.log2((alto * 2 * Math.PI) / (512 * (merc(n) - merc(s)))));
  }

  /** Encuadra Ramírez a El Pinar en el área que queda libre (sin hoja encima). Cuenta propia: no depende de fitBounds. */
  encuadrarCosta(animar = true) {
    if (!this.map) return;
    this.vuelo = null;
    const pad = this._relleno();
    const [[o, s], [e, n]] = VISTA_INICIAL;
    const ancho = Math.max(120, this.el.clientWidth - pad.left - pad.right - 28);
    const alto = Math.max(120, this.el.clientHeight - pad.top - pad.bottom - 20);
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    const zx = Math.log2((ancho * 360) / (512 * (e - o)));
    const zy = Math.log2((alto * 2 * Math.PI) / (512 * (merc(n) - merc(s))));
    const op = { center: [(o + e) / 2, (s + n) / 2], zoom: Math.min(zx, zy), padding: pad };
    if (animar && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.map.easeTo({ ...op, duration: 700 });
    else this.map.jumpTo(op);
  }

  centroVisible() {
    const c = this.map?.getCenter();
    return c ? [c.lng, c.lat] : null;
  }

  redimensionar() { this.map?.resize(); }
}
