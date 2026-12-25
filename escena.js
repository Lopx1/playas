// La arena vista desde arriba: un tramo de playa que se llena de gente, toallas y sombrillas según la gente estimada a la hora elegida.
// Es un dibujo de la estimación (no una foto ni un conteo): por eso va siempre junto al texto que lo aclara.
import { clamp, minutoDelDia, reducirMovimiento } from './util.js';
import { alturaSol, luces } from './sol.js';
import { paletaMapa, coloresNivel, mezclaHex } from './paleta.js';

const ALTO = 188, RAMBLA = 20, MAX = 64;
const POR_NIVEL = [0, 0.03, 0.12, 0.3, 0.6]; // índice típico de cada nivel, para cuando manda lo que marcó alguien
const ARENA = [[14, '#f6e3b4'], [4, '#f5cf9f'], [-2, '#c89a8c'], [-8, '#3d4358'], [-16, '#232d3e']];
const PISO = [[14, '#dfe5e8'], [4, '#ecd8cc'], [-2, '#b48f98'], [-8, '#2d374a'], [-16, '#1a2534']];

const PIEL = ['#f2c9a8', '#dfa577', '#b97a4e', '#7d4f33'];
const PELO = ['#2a1c17', '#4a2f22', '#8a5a33', '#d9b36a'];
// Qué hay en cada lugar, en orden de llegada: se repite, así con poca o mucha gente siempre está mezclado.
const TURNOS = ['sol', 'sombrilla+', 'sol', 'sombrilla', 'pareja', 'toalla', 'sombrilla+', 'sol', 'sombrilla+', 'sol'];
// Qué parte de las toallas va en tonos del color de la gente: cuanta más gente, más manda ese color.
const TONOS = [0, 0.4, 0.55, 0.75, 0.92];

/** Lo que ocupa cada uno, en círculos [x, y, radio]: sirve para que nadie quede encima de otro. */
function ocupa(o) {
  const toalla = (x, y, a) => [-7, 0, 7].map((k) => [o.x + x - Math.sin(a) * k, o.y + y + Math.cos(a) * k, 5.9]);
  if (o.que === 'pareja') { const co = Math.cos(o.ang), se = Math.sin(o.ang); return [-6.2, 6.2].flatMap((k) => toalla(co * k, se * k, o.ang)); }
  if (o.que === 'sombrilla') return [[o.x, o.y, o.r]];
  if (o.que === 'sombrilla+') return [[o.x, o.y, o.r], ...toalla(o.lado * (o.r + 4.6), 2, o.ang)];
  return toalla(0, 0, o.ang);
}

function tono(claves, alt) {
  if (alt >= claves[0][0]) return claves[0][1];
  for (let i = 0; i < claves.length - 1; i++) {
    const [a, c] = claves[i], [b, d] = claves[i + 1];
    if (alt >= b) return mezclaHex(c, d, (a - alt) / (a - b));
  }
  return claves.at(-1)[1];
}

/** Azar repetible: la misma playa siempre dibuja lo mismo en el mismo lugar. */
function azar(texto) {
  let s = 2166136261;
  for (const c of texto) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Escena {
  constructor() {
    this.el = document.createElement('canvas');
    this.el.className = 'escena';
    this.el.setAttribute('aria-hidden', 'true');
    this.g = this.el.getContext('2d');
    this.ancho = 0; this.id = null; this.items = []; this.cuadro = 0;
    new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== this.ancho) { this.ancho = w; this._sembrar(); this._pintar(); } }).observe(this.el);
  }

  /** ctx: { id, indice, nivel, fecha, luz } */
  poner(d) {
    const otra = d.id !== this.id;
    this.d = d; this.id = d.id;
    if (otra) this._sembrar();
    this._contar();
    if (otra || reducirMovimiento()) for (const [i, x] of this.items.entries()) x.s = i < this.cuantas ? 1 : 0;
    if (!this.cuadro) this.cuadro = requestAnimationFrame(() => this._paso());
  }

  _contar() { this.cuantas = this.d.nivel ? Math.round(this.items.length * Math.pow(clamp(this.d.indice, 0, 1), 0.7)) : 0; }

  _orilla(x) { return ALTO - 40 + Math.sin(x / 62 + this.fase) * 5 + Math.sin(x / 23 + this.fase * 2) * 1.6; }

  // Cada uno que llega se pone lo más lejos posible de los demás y nunca encima de otro. Casi todos miran al agua.
  _sembrar() {
    if (!this.id || !this.ancho) return;
    const r = azar(this.id), antes = this.items, puestos = [];
    this.fase = r() * 6;
    this.items = [];
    const quien = () => ({ piel: Math.floor(r() * 4), pelo: Math.floor(r() * 4), pose: Math.floor(r() * 4), malla: r(), bikini: r() < 0.5, tono: r(), tela: r() });
    for (let i = 0; i < MAX; i++) {
      const o = { que: TURNOS[i % TURNOS.length], r: 7.8 + r() * 1.4, giro: r() * Math.PI, lado: r() < 0.5 ? -1 : 1, ang: (r() - 0.5) * 0.4, vuelta: r() < 0.3 ? Math.PI : 0, a: quien(), b: quien() };
      let mejor = null, md = 0;
      for (const que of [o.que, 'sol']) { // si no entra lo que tocaba, se prueba con una toalla sola, que ocupa menos
        for (let k = 0; k < 90; k++) {
          const x = 10 + r() * (this.ancho - 20), y0 = RAMBLA + 15, y = y0 + r() * (this._orilla(x) - 21 - y0), suyos = ocupa({ ...o, que, x, y });
          let d = 1e9;
          for (const [ax, ay, ar] of suyos) { for (const [bx, by, br] of puestos) { d = Math.min(d, Math.hypot(ax - bx, ay - by) - ar - br); if (d < md) break; } if (d < md) break; }
          if (d > Math.max(md, 1.2)) { md = d; mejor = { x, y, que, suyos }; }
        }
        if (mejor) break;
      }
      if (!mejor) continue; // la playa ya está llena
      puestos.push(...mejor.suyos);
      this.items.push({ ...o, que: mejor.que, x: mejor.x, y: mejor.y, s: antes[this.items.length]?.s ?? 0 });
    }
    this._contar();
    if (!antes.length) this.items.forEach((x, i) => { x.s = i < this.cuantas ? 1 : 0; });
  }

  _paso() {
    this.cuadro = 0;
    let mueve = false;
    for (const [i, x] of this.items.entries()) {
      const meta = i < this.cuantas ? 1 : 0;
      if (Math.abs(meta - x.s) > 0.01) { x.s += (meta - x.s) * 0.22; mueve = true; } else x.s = meta;
    }
    this._pintar();
    if (mueve && this.el.isConnected) this.cuadro = requestAnimationFrame(() => this._paso());
  }

  _pintar() {
    const { g, ancho: W, d } = this;
    if (!W || !d) return;
    const ratio = Math.min(3, devicePixelRatio || 1);
    if (this.el.width !== Math.round(W * ratio)) { this.el.width = Math.round(W * ratio); this.el.height = Math.round(ALTO * ratio); }
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const alt = alturaSol(d.fecha), pal = paletaMapa(alt), arena = tono(ARENA, alt), L = luces(alt), noche = alt < -4;
    g.fillStyle = arena; g.fillRect(0, 0, W, ALTO);

    // agua, con la arena mojada y la espuma
    const orilla = (corre) => { g.beginPath(); g.moveTo(0, ALTO); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, this._orilla(x) + corre); g.lineTo(W, ALTO); g.closePath(); };
    orilla(-7); g.fillStyle = mezclaHex(arena, noche ? '#0d1b26' : '#94703f', 0.24); g.fill();
    orilla(0); g.fillStyle = noche ? mezclaHex(pal.agua, '#ffffff', 0.22) : '#ffffff'; g.fill();
    orilla(3.2); g.fillStyle = pal.agua; g.fill();
    orilla(17); g.fillStyle = mezclaHex(pal.agua, noche ? '#000000' : '#0f6f9c', 0.16); g.fill();

    // rambla: vereda, murito y faroles
    g.fillStyle = tono(PISO, alt); g.fillRect(0, 0, W, RAMBLA);
    g.fillStyle = mezclaHex(tono(PISO, alt), '#0d1b26', 0.22); g.fillRect(0, RAMBLA - 2.5, W, 2.5);
    if (d.luz === 'si' || d.luz === 'parcial') {
      const tope = d.luz === 'si' ? W : W * 0.5;
      for (let x = 34; x < tope; x += 74) {
        if (L > 0.05) {
          const h = g.createRadialGradient(x, 9, 0, x, 9, 58);
          h.addColorStop(0, `rgba(255,190,90,${0.62 * L})`); h.addColorStop(1, 'rgba(255,190,90,0)');
          g.fillStyle = h; g.fillRect(x - 58, 0, 116, 68);
        }
        g.beginPath(); g.arc(x, 9, 2.8, 0, 7); g.fillStyle = L > 0.3 ? '#fff0cf' : mezclaHex(tono(PISO, alt), '#0d1b26', 0.5); g.fill();
      }
    }

    // la sombra sale para el lado contrario al sol, más larga cuanto más bajo está
    const H = ((minutoDelDia(+d.fecha) / 60 - 12.75) * 15 * Math.PI) / 180;
    const largo = alt > 1 ? clamp(6.5 / Math.tan((alt * Math.PI) / 180), 2.5, 11) : 0;
    const sx = Math.sin(H) * largo, sy = Math.max(0.25, Math.cos(H)) * largo * 0.7;
    const color = coloresNivel(alt)['g' + d.nivel] || '#87939e';
    const vivos = this.items.filter((o) => o.s > 0.02);
    const apaga = (h) => (noche ? mezclaHex(h, arena, 0.38) : h);
    const claro = mezclaHex(color, '#ffffff', 0.45), hondo = mezclaHex(color, '#0d1b26', 0.3);
    const propias = [[color, '#ffffff'], ['#ffffff', color], [claro, color], [hondo, claro], [color, claro]], otras = [['#5fb0d3', '#ffffff'], ['#ffd866', '#ffffff'], ['#27465a', '#f6d58a']];
    const elegir = (l, x) => l[Math.floor(x * l.length)];
    const tela = (q) => elegir(q.tono < TONOS[d.nivel] ? propias : otras, q.tela).map(apaga);
    // la malla nunca es del color de la toalla
    const malla = (q) => apaga(q.tono >= TONOS[d.nivel] ? color : elegir(q.tela * 5 >= 1 && q.tela * 5 < 3 ? [color, hondo] : ['#ffffff', '#ffc21a', '#0d1b26'], q.malla));
    // cada uno en su lugar: toallas y gente primero, las sombrillas tapan
    for (const o of vivos) {
      const sombrilla = o.que.startsWith('sombrilla') && !noche; // de noche nadie abre la sombrilla: queda la gente
      g.save(); g.translate(o.x, o.y); g.scale(o.s, o.s);
      const cuerpo = (x, q, alguien) => { this._toalla(x, 0, tela(q)); if (alguien) { g.save(); g.translate(x, 0); g.rotate(o.vuelta); this._persona(q, malla(q), apaga); g.restore(); } };
      if (sombrilla) g.translate(o.lado * (o.r + 4.6), 2);
      g.rotate(o.ang);
      if (o.que === 'pareja') { cuerpo(-6.2, o.a, true); cuerpo(6.2, o.b, true); }
      else if (o.que !== 'sombrilla' || noche) cuerpo(0, o.a, o.que !== 'toalla');
      g.restore();
    }
    if (noche) return;
    const abiertas = vivos.filter((o) => o.que.startsWith('sombrilla'));
    if (largo) for (const o of abiertas) { g.beginPath(); g.arc(o.x + sx, o.y + sy, o.r * o.s, 0, 7); g.fillStyle = `rgba(60,38,20,${0.2 * o.s})`; g.fill(); }
    for (const o of abiertas) {
      const r = o.r * o.s;
      g.beginPath(); g.arc(o.x, o.y, r, 0, 7); g.fillStyle = '#ffffff'; g.fill();
      g.fillStyle = color;
      for (let k = 0; k < 4; k++) { const a = o.giro + (k * Math.PI) / 2; g.beginPath(); g.moveTo(o.x, o.y); g.arc(o.x, o.y, r, a, a + Math.PI / 4); g.fill(); }
      g.beginPath(); g.arc(o.x, o.y, 1.1 * o.s, 0, 7); g.fillStyle = '#0d1b26'; g.fill();
    }
  }

  /** Toalla estirada, con dos franjas en las puntas. */
  _toalla(x, y, [tela, franja]) {
    const g = this.g;
    g.fillStyle = 'rgba(60,38,20,.13)'; g.beginPath(); g.roundRect(x - 4.6, y - 10.2, 10.4, 22, 1.4); g.fill();
    g.fillStyle = tela; g.beginPath(); g.roundRect(x - 5.2, y - 11, 10.4, 22, 1.2); g.fill();
    g.fillStyle = franja; g.fillRect(x - 5.2, y - 9.4, 10.4, 1.5); g.fillRect(x - 5.2, y + 7.9, 10.4, 1.5);
  }

  /** Alguien acostado tomando sol, visto de arriba: cabeza hacia arriba y pies hacia abajo. */
  _persona(q, malla, apaga) {
    const g = this.g, piel = apaga(PIEL[q.piel]);
    const linea = (ancho, color, ...pts) => { g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.lineWidth = ancho; g.strokeStyle = color; g.stroke(); };
    g.save(); g.lineCap = g.lineJoin = 'round';
    // piernas: juntas, abiertas o con una rodilla doblada
    linea(1.8, piel, [-1, 2.4], q.pose === 2 ? [-2.9, 5] : [-1.2, 6], q.pose === 2 ? [-1, 7.4] : [q.pose === 1 ? -2 : -1.200, 9.2]);
    linea(1.8, piel, [1, 2.4], [1.2, 6], [q.pose === 1 ? 2 : 1.200, 9.2]);
    // brazos: al costado, abiertos o detrás de la cabeza
    for (const l of [-1, 1]) linea(1.4, piel, [l * 1.7, -3.4], ...(q.pose === 3 || (q.pose === 2 && l > 0) ? [[l * 3.9, -5.4], [l * 1.6, -7.4]] : q.pose === 1 ? [[l * 3.4, -1.2], [l * 4.3, 1.4]] : [[l * 2.8, -0.8], [l * 2.7, 2]]));
    linea(3.9, piel, [0, -2.7], [0, 1.4]);
    linea(3.5, malla, [-0.35, 2.1], [0.35, 2.1]);
    if (q.bikini) linea(1.7, malla, [-1.2, -2.5], [1.2, -2.5]);
    g.beginPath(); g.arc(0, -7, 2.5, 0, 7); g.fillStyle = apaga(PELO[q.pelo]); g.fill();
    g.beginPath(); g.arc(0, -6.5, 1.85, 0, 7); g.fillStyle = piel; g.fill();
    g.restore();
  }
}

let unica = null;
/** El lienzo es uno solo y se reusa: la ficha se rearma con cada cambio de hora y la animación tiene que seguir. */
export function escena(p, g, fecha) {
  unica ||= new Escena();
  unica.poner({ id: p.id, nivel: g.nivel, indice: g.reporte || g.indice == null ? POR_NIVEL[g.nivel] : g.indice, fecha, luz: p.luz.rambla });
  return unica.el;
}
