// Hoja de abajo con tres alturas. Se arrastra desde el asa y el resumen, se maneja con botón y teclado,
// y desde la lista pasa el gesto a la hoja solo cuando la lista ya no puede scrollear en ese sentido.
import { clamp } from './util.js';

export const ALTURAS = ['asomada', 'media', 'completa'];
const NOMBRES = { asomada: 'asomada', media: 'a media altura', completa: 'completa' };

export class Hoja extends EventTarget {
  constructor({ hoja, asa, agarres, lista, cabeza }) {
    super();
    this.el = hoja; this.asa = asa; this.lista = lista; this.cabeza = cabeza;
    this.estado = 'asomada';
    this.visible = 160;
    this.lateral = false;
    this.arrastrando = false;
    this.mq = matchMedia('(min-width: 900px), (orientation: landscape) and (max-height: 540px)');
    this.mq.addEventListener('change', () => this.medir());
    addEventListener('resize', () => this.medir());
    if (visualViewport) visualViewport.addEventListener('resize', () => this.medir());

    for (const g of [asa, ...agarres]) this._agarre(g);
    this._tactil(lista);
    asa.addEventListener('click', (e) => { if (!this._movio) this.ir(this._siguiente()); this._movio = false; e.preventDefault(); });
    asa.addEventListener('keydown', (e) => {
      const i = ALTURAS.indexOf(this.estado);
      if (e.key === 'ArrowUp') { this.ir(ALTURAS[Math.min(2, i + 1)]); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { this.ir(ALTURAS[Math.max(0, i - 1)]); e.preventDefault(); }
      else if (e.key === 'Home') { this.ir('asomada'); e.preventDefault(); }
      else if (e.key === 'End') { this.ir('completa'); e.preventDefault(); }
    });
    hoja.addEventListener('focusin', (e) => {
      if (this.lateral || this.arrastrando || this.estado === 'completa') return;
      if (!(e.target instanceof Element) || e.target === asa) return;
      if (lista.contains(e.target) && e.target.getBoundingClientRect().bottom > innerHeight - 4) this.ir('completa');
    });
    if (window.ResizeObserver) {
      let pend = 0;
      new ResizeObserver(() => { if (!pend) pend = requestAnimationFrame(() => { pend = 0; this.medir(); }); }).observe(cabeza);
    }
    this.medir(true);
  }

  _siguiente() { return ALTURAS[(ALTURAS.indexOf(this.estado) + 1) % 3]; }

  alturas() {
    const sup = parseFloat(getComputedStyle(this.el).getPropertyValue('--arriba')) || 48;
    const completa = Math.max(240, innerHeight - sup);
    const asomada = Math.min(Math.round(this.cabeza.getBoundingClientRect().height) + 2, completa - 80);
    const media = clamp(Math.max(Math.round(innerHeight * 0.56), asomada + 200), asomada + 90, completa - 60);
    return { asomada, media, completa };
  }

  /** Vuelve a calcular alturas (cambio de ventana, de cabeza o de modo). */
  medir(inicial) {
    if (this.arrastrando) return;
    this.lateral = this.mq.matches;
    this.el.dataset.lateral = this.lateral ? 'si' : 'no';
    const a = (this.alt = this.alturas());
    this.el.style.setProperty('--h-completa', a.completa + 'px');
    if (this.lateral) {
      this.el.style.removeProperty('transform');
      this.lista.inert = false;
      this.el.style.setProperty('--oculto', '0px');
      this.visible = 0;
    } else this._poner(a[this.estado], !inicial && false);
    this.dispatchEvent(new CustomEvent('medido', { detail: { visible: this.visible, lateral: this.lateral } }));
  }

  _poner(v, animar) {
    const a = this.alt;
    this.visible = v;
    this.el.style.transition = animar ? '' : 'none';
    this.el.style.transform = `translateY(${Math.round(a.completa - v)}px)`;
    if (!animar) void this.el.offsetHeight, (this.el.style.transition = '');
  }

  ir(estado, { silencio = false } = {}) {
    const antes = this.estado;
    this.estado = estado;
    if (!this.lateral) {
      this.alt = this.alturas();
      this.el.style.setProperty('--h-completa', this.alt.completa + 'px');
      this._poner(this.alt[estado], true);
      this.el.style.setProperty('--oculto', this.alt.completa - this.alt[estado] + 'px');
      this.lista.inert = estado === 'asomada';
    }
    this.el.dataset.estado = estado;
    this.asa.setAttribute('aria-expanded', String(estado !== 'asomada'));
    this.asa.setAttribute('aria-label', `Hoja de playas, ${NOMBRES[estado]}. ${estado === 'completa' ? 'Tocá para achicar' : 'Tocá para agrandar'}`);
    if (!silencio && (antes !== estado || true)) this.dispatchEvent(new CustomEvent('cambio', { detail: { estado, visible: this.visible, lateral: this.lateral } }));
  }

  _agarre(el) {
    let p0 = null;
    el.addEventListener('pointerdown', (e) => {
      if (this.lateral || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('input, select, a, [data-sin-arrastre]')) return;
      p0 = { y: e.clientY, v: this.visible, id: e.pointerId, t: performance.now(), muestras: [[performance.now(), e.clientY]] };
      this._movio = false;
      try { el.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    });
    el.addEventListener('pointermove', (e) => {
      if (!p0 || e.pointerId !== p0.id) return;
      const dy = e.clientY - p0.y;
      if (!this.arrastrando) {
        if (Math.abs(dy) < 6) return;
        this.arrastrando = true;
        this._movio = true;
        this.el.classList.add('arrastrando');
      }
      p0.muestras.push([performance.now(), e.clientY]);
      if (p0.muestras.length > 6) p0.muestras.shift();
      const a = this.alt;
      this._poner(clamp(p0.v - dy, a.asomada - 24, a.completa), false);
      e.preventDefault();
    });
    const fin = (e) => {
      if (!p0 || e.pointerId !== p0.id) return;
      const era = this.arrastrando;
      const m = p0.muestras;
      p0 = null;
      if (!era) return;
      this.arrastrando = false;
      this.el.classList.remove('arrastrando');
      const [t1, y1] = m[0], [t2, y2] = m[m.length - 1];
      this._soltar((y1 - y2) / Math.max(1, t2 - t1)); // px/ms hacia arriba
      setTimeout(() => { this._movio = false; }, 0);
    };
    el.addEventListener('pointerup', fin);
    el.addEventListener('pointercancel', fin);
  }

  _soltar(vel) {
    const a = this.alt, v = this.visible;
    let i = ALTURAS.indexOf(this.estado);
    if (Math.abs(vel) > 0.45) i = clamp(i + (vel > 0 ? 1 : -1), 0, 2);
    else {
      let mejor = 0, md = Infinity;
      ALTURAS.forEach((n, k) => { const d = Math.abs(a[n] - v); if (d < md) { md = d; mejor = k; } });
      i = mejor;
    }
    this.ir(ALTURAS[i]);
  }

  // Gesto táctil sobre la lista: decide una vez, al primer movimiento, si lo toma la hoja o la lista.
  _tactil(lista) {
    let g = null;
    lista.addEventListener('touchstart', (e) => {
      if (this.lateral || e.touches.length !== 1) { g = null; return; }
      g = { y: e.touches[0].clientY, v: this.visible, modo: null, muestras: [[performance.now(), e.touches[0].clientY]] };
    }, { passive: true });
    lista.addEventListener('touchmove', (e) => {
      if (!g) return;
      const y = e.touches[0].clientY, dy = y - g.y;
      if (!g.modo) {
        if (Math.abs(dy) < 5) return;
        const arriba = lista.scrollTop <= 0;
        const sube = dy < 0; // el dedo sube: la hoja quiere crecer
        g.modo = (this.estado !== 'completa' && sube) || (arriba && !sube) ? 'hoja' : 'lista';
        if (g.modo === 'hoja') { this.arrastrando = true; this.el.classList.add('arrastrando'); g.y = y - Math.sign(dy) * 5; g.v = this.visible; }
      }
      if (g.modo !== 'hoja') return;
      g.muestras.push([performance.now(), y]);
      if (g.muestras.length > 6) g.muestras.shift();
      const a = this.alt;
      this._poner(clamp(g.v - (y - g.y), a.asomada - 24, a.completa), false);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const fin = () => {
      if (!g) return;
      const m = g.muestras, modo = g.modo;
      g = null;
      if (modo !== 'hoja') return;
      this.arrastrando = false;
      this.el.classList.remove('arrastrando');
      const [t1, y1] = m[0], [t2, y2] = m[m.length - 1];
      this._soltar((y1 - y2) / Math.max(1, t2 - t1));
    };
    lista.addEventListener('touchend', fin);
    lista.addEventListener('touchcancel', fin);
  }
}
