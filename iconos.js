// Íconos propios (SVG) y formas de marcador. Todo estático: no pasa texto de la API por acá.
const NS = 'http://www.w3.org/2000/svg';

// Cada ícono: lista de [etiqueta, atributos]. Caja 24x24, trazo redondeado.
const T = {
  sol: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8' }]],
  luna: [['path', { d: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z' }]],
  nube: [['path', { d: 'M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 8.6a4.9 4.9 0 0 1-.5 9.9z' }]],
  solnube: [['path', { d: 'M9 4v1.4M3.6 6.2l1 1M2.5 11.5H4M14.4 6.2l-1 1' }], ['path', { d: 'M7.2 14.5a3.4 3.4 0 1 1 5.6-3' }], ['path', { d: 'M9 20a3.8 3.8 0 0 1-.3-7.5A5 5 0 0 1 18 14a3.3 3.3 0 0 1-.3 6z' }]],
  lluvia: [['path', { d: 'M7 14.5a4.2 4.2 0 0 1-.3-8.4A5.6 5.6 0 0 1 17.4 5.6a4.5 4.5 0 0 1-.4 8.9z' }], ['path', { d: 'M8 18l-.9 2.4M12.5 18l-.9 2.4M17 18l-.9 2.4' }]],
  tormenta: [['path', { d: 'M7 13.5a4.2 4.2 0 0 1-.3-8.4A5.6 5.6 0 0 1 17.4 4.6a4.5 4.5 0 0 1-.4 8.9z' }], ['path', { d: 'M12.8 12.5 10 17h3.6l-2 4.5' }]],
  niebla: [['path', { d: 'M4 9h16M6 13h12M4 17h16' }]],
  flecha: [['path', { d: 'M12 3 18.5 20 12 16.6 5.5 20z', 'stroke-linejoin': 'round' }]],
  atras: [['path', { d: 'M15 4.5 7.5 12 15 19.5' }]],
  cerrar: [['path', { d: 'M5.5 5.5l13 13M18.5 5.5l-13 13' }]],
  arriba: [['path', { d: 'M5 14.5 12 7.5l7 7' }]],
  abajo: [['path', { d: 'M5 9.5l7 7 7-7' }]],
  ubicacion: [['circle', { cx: 12, cy: 12, r: 3.6 }], ['path', { d: 'M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4' }]],
  encuadrar: [['path', { d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' }]],
  ruta: [['path', { d: 'M4 20 20 4M9 4h11v11', }]],
  banio: [['circle', { cx: 7, cy: 4.8, r: 1.7 }], ['path', { d: 'M4.8 9.3h4.4l.9 5.2H8.7V21H5.3v-6.5H3.9zM15.6 4.8a1.7 1.7 0 1 0 0 .01M15.6 9.3 12.6 17.5h6.2z' }]],
  ducha: [['path', { d: 'M4.5 20.5V9a5 5 0 0 1 9.6-2l4.4 2.2' }], ['path', { d: 'M10.5 13v1.6M14 13.6v1.6M17.5 13v1.6M12 17.4V19M15.5 17.6v1.6M9 17.4V19' }]],
  grifo: [['path', { d: 'M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z' }]],
  estacionar: [['path', { d: 'M5 3.5h14a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z' }], ['path', { d: 'M9.6 17V7.8h3.5a2.9 2.9 0 0 1 0 5.8H9.6' }]],
  capas: [['path', { d: 'M12 3.5 3 8.500l9 5 9-5zM4 12.500l8 4.500 8-4.500M4 16.500l8 4.500 8-4.500' }]],
  info: [['circle', { cx: 12, cy: 12, r: 9.5 }], ['path', { d: 'M12 11v6M12 7.4v.1' }]],
  sinred: [['path', { d: 'M3 9a14 14 0 0 1 3-2M8 12.5a8 8 0 0 1 4-1.5M12 18.5v.1M3 3l18 18M17 12.2a8 8 0 0 0-2.2-1.2M21 9a14 14 0 0 0-8-3' }]],
  agua: [['path', { d: 'M3 10c2.2 0 2.2-1.6 4.5-1.6S9.8 10 12 10s2.2-1.6 4.5-1.6S18.8 10 21 10M3 15c2.2 0 2.2-1.6 4.5-1.6S9.8 15 12 15s2.2-1.6 4.5-1.6S18.8 15 21 15' }]],
  // lámpara de rambla: poste, brazo y farol. El farol se llena y tira rayos cuando hay luz.
  lampara: [['path', { d: 'M4.5 21.5h7M8 21.5V8.5C8 5.5 10 4 13 4h3.5' }], ['path', { d: 'M14.2 4.2h6.2l-1.5 3.4h-3.2z', class: 'farol', 'stroke-linejoin': 'round' }]],
  rayos: [['path', { d: 'M15.2 10.6l-1.1 1.7M17.8 10.8v2.2M20.4 10.6l1.1 1.7' }]],
};

// Formas del marcador de estado (caja 24). La forma y el signo distinguen sin usar el color.
export const NIVEL = {
  // gente: de uno a cuatro puntos, como un dado
  g1: { forma: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', signo: 'M12 12h.01', nombre: 'un punto', punto: 4.2 },
  g2: { forma: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', signo: 'M8 12h.01M16 12h.01', nombre: 'dos puntos', punto: 4.2 },
  g3: { forma: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', signo: 'M12 7.6h.01M7.8 15h.01M16.2 15h.01', nombre: 'tres puntos', punto: 4.2 },
  g4: { forma: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', signo: 'M8.400 8.400h.01M15.600 8.400h.01M8.400 15.600h.01M15.600 15.600h.01', nombre: 'cuatro puntos', punto: 4.2 },
  g0: { forma: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z', signo: 'M8 12h8', nombre: 'raya' },
  si: { forma: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', signo: 'M7.2 12.4l3.3 3.4 6.4-7.2', nombre: 'tilde' },
  precaucion: { forma: 'M12 2.4c.7 0 1.3.4 1.7 1l8 14.4c.8 1.4-.2 3.2-1.8 3.2H4.1c-1.600 0-2.600-1.800-1.800-3.200l8-14.400c.4-.6 1-1 1.700-1z', signo: 'M12 9v5.2M12 17.6v.1', nombre: 'signo de atención' },
  no: { forma: 'M8 2h8l6 6v8l-6 6H8l-6-6V8z', signo: 'M8.600 8.600l6.800 6.800M15.400 8.600l-6.800 6.800', nombre: 'cruz' },
  sin_dato: { forma: 'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18z', signo: 'M8 12h8', nombre: 'raya' },
};

// Lugares: cuadrados, para que no se confundan con las playas, que son redondas. Toldo, estrella, bolsa y banderín.
export const LUGAR = {
  feria: 'M6.500 11.500V17.500h11V11.500M5.500 7h13l1 3.200c0 1.500-2.100 1.500-2.500 0c-.4 1.500-2.100 1.500-2.500 0c-.4 1.500-2.100 1.500-2.500 0c-.4 1.500-2.100 1.500-2.500 0c-.4 1.500-2.500 1.500-2.500 0c-.4 1.500-2.500 1.500-2.500 0z',
  especial: 'M12 5.600l1.900 4.100 4.500.5-3.300 3 .9 4.400-4-2.200-4 2.200.9-4.400-3.300-3 4.500-.5z',
  evento: 'M9.500 16.500V7l7.500-1.600v9.600M9.500 16.500a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM17 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  shopping: 'M7 9.500h10l.8 8.300H6.200zM9.300 9.300V8.200a2.700 2.700 0 0 1 5.400 0v1.100',
  parque: 'M12 18.500v-5M12 13.500a4.600 4.600 0 0 1-3-8 3.400 3.400 0 0 1 6 0 4.600 4.600 0 0 1-3 8zM9 18.500h6',
  interes: 'M8 18.500V5.800M8 6.300h8.800l-2.300 3 2.300 3H8',
};
const CUADRO = 'M6 2h12a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z';

/** Ícono de un lugar como SVG (para la ficha, el cartel y el panel). */
export function marcaLugar(tipo, { tam = 24, nivel = null } = {}) {
  const svg = crear('svg', { viewBox: '0 0 24 24', width: tam, height: tam, 'aria-hidden': 'true', focusable: 'false', class: `marca-lugar lugar-${tipo}${nivel == null ? '' : ` marca-g${nivel}`}` });
  svg.append(crear('path', { d: CUADRO, class: 'lugar-forma marca-forma' }), crear('path', { d: LUGAR[tipo] || LUGAR.interes, class: 'lugar-signo marca-signo' }));
  return svg;
}

/** El mismo ícono en un canvas, para el mapa. */
export function pintarLugar(tipo, { px = 24, ratio = 2, relleno, signo, borde } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(px * ratio);
  const g = c.getContext('2d');
  g.scale((px * ratio) / 24, (px * ratio) / 24);
  const forma = new Path2D(CUADRO);
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 2.6; g.strokeStyle = borde; g.stroke(forma);
  g.fillStyle = relleno; g.fill(forma);
  g.lineWidth = 1.7; g.strokeStyle = signo; g.stroke(new Path2D(LUGAR[tipo] || LUGAR.interes));
  return g.getImageData(0, 0, c.width, c.height);
}

export const NIVEL_TEXTO = { si: 'apta', precaucion: 'con cuidado', no: 'no apta', sin_dato: 'sin dato' };

function crear(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
  return el;
}

/** Ícono de trazo. `clase` va al <svg>. */
export function icono(nombre, { tam = 20, clase = '' } = {}) {
  const def = T[nombre];
  const svg = crear('svg', { viewBox: '0 0 24 24', width: tam, height: tam, 'aria-hidden': 'true', focusable: 'false', class: `ico ico-${nombre} ${clase}`.trim() });
  for (const [tag, a] of def || []) svg.append(crear(tag, a));
  return svg;
}

/** Marcador de estado como SVG (para la lista y la ficha). */
export function marcaNivel(nivel, { tam = 22, clase = '' } = {}) {
  const n = NIVEL[nivel] || NIVEL.sin_dato;
  const svg = crear('svg', { viewBox: '0 0 24 24', width: tam, height: tam, 'aria-hidden': 'true', focusable: 'false', class: `marca marca-${nivel} ${clase}`.trim() });
  svg.append(crear('path', { d: n.forma, class: 'marca-forma' }));
  const signo = crear('path', { d: n.signo, class: 'marca-signo' });
  if (n.punto) signo.style.strokeWidth = n.punto;
  svg.append(signo);
  return svg;
}

const BANDERAS = { verde: '#2f9e57', amarilla: '#f3c700', roja: '#d6352a', negra: '#17181a' };
export const BANDERA_TEXTO = { verde: 'Verde', amarilla: 'Amarilla', roja: 'Roja', negra: 'Negra' };

/** Bandera dibujada. Sanitaria: roja con cruz verde. */
export function bandera(tipo, { tam = 34 } = {}) {
  const sani = tipo === 'sanitaria';
  const color = sani ? '#d6352a' : BANDERAS[tipo] || '#a9a38d';
  const svg = crear('svg', { viewBox: '0 0 30 26', width: tam, height: tam * 26 / 30, 'aria-hidden': 'true', focusable: 'false', class: `bandera bandera-${tipo}` });
  svg.append(crear('path', { d: 'M4 2.500V24.500', class: 'bandera-asta', 'stroke-width': 2.200, 'stroke-linecap': 'round', fill: 'none' }));
  svg.append(crear('path', { d: 'M5.200 3.400c4.200-2 7.200 1.800 11.400 0s5.800-1.200 8.800 0v11.600c-3-1.200-4.600-2-8.800 0s-7.200-2-11.400 0z', fill: color, class: 'bandera-pano', 'stroke-width': 1.400, 'stroke-linejoin': 'round' }));
  if (sani) svg.append(crear('path', { d: 'M15 6.600v7.200M11.300 10.200h7.400', stroke: '#1f9d57', 'stroke-width': 2.600, 'stroke-linecap': 'butt', fill: 'none' }));
  if (tipo === 'sin') svg.append(crear('path', { d: 'M11 9h8', stroke: '#fff', 'stroke-width': 2 }));
  return svg;
}

/** Lámpara de rambla; `luz`: si | parcial | no | sin_dato. */
export function lampara(luz, { tam = 20 } = {}) {
  const svg = icono('lampara', { tam, clase: `lampara lampara-${luz}` });
  if (luz === 'si' || luz === 'parcial') for (const [tag, a] of T.rayos) svg.append(crear(tag, { ...a, class: 'rayos' }));
  return svg;
}

/** Raya corta que cruza la costa donde termina una playa y empieza la otra. */
export function pintarLimite({ tinta, borde, ratio = 2 } = {}) {
  const c = document.createElement('canvas');
  c.width = 10 * ratio; c.height = 44 * ratio;
  const g = c.getContext('2d');
  g.scale(ratio, ratio); g.lineCap = 'round';
  for (const [w, col] of [[6, borde], [2.6, tinta]]) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.moveTo(5, 5); g.lineTo(5, 39); g.stroke(); }
  return g.getImageData(0, 0, c.width, c.height);
}

/** Dibuja el marcador en un canvas (para el mapa), con las mismas formas. */
export function pintarMarca(nivel, { px = 26, ratio = 2, relleno, signo, borde, grosor = 1.8 } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.round(px * ratio);
  const g = c.getContext('2d');
  g.scale((px * ratio) / 24, (px * ratio) / 24);
  const n = NIVEL[nivel] || NIVEL.sin_dato;
  const forma = new Path2D(n.forma), marca = new Path2D(n.signo);
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 2.6; g.strokeStyle = borde; g.stroke(forma);
  g.fillStyle = relleno; g.fill(forma);
  g.lineWidth = 1.6; g.strokeStyle = borde; g.stroke(forma);
  g.lineWidth = n.punto || 2.8; g.strokeStyle = signo; g.stroke(marca);
  return g.getImageData(0, 0, c.width, c.height);
}
