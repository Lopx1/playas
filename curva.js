// La curva detrás del control de hora: cuánta gente se estima en cada hora del día elegido.
// De toda la costa va en un tono neutro (es un promedio); de una playa, con el color de cada nivel.
import { h, hhmm, indiceHoras, numeroDeClave, numeroDia } from './util.js';

const HORA = 3600000;

export class Curva {
  constructor(el) { this.el = el; this.clave = null; this.barras = []; }

  pintar({ playas, una, dia, desde, hasta, fecha, clave }) {
    if (clave !== this.clave) { this.clave = clave; this._armar({ playas, una, dia, desde, hasta }); }
    for (const b of this.barras) b.el.classList.toggle('es-sel', +fecha >= b.t - HORA / 2 && +fecha < b.t + HORA / 2);
  }

  _armar({ playas, una, dia, desde, hasta }) {
    const suma = new Map(), nd = numeroDeClave(dia);
    let tope = 0;
    for (const p of playas) {
      const ix = indiceHoras(p.gente?.estimada?.horas);
      ix.ms.forEach((t, i) => { const x = suma.get(t) || { v: 0, n: 0, nivel: 0 }; x.v += ix.it[i].indice; x.n++; x.nivel = ix.it[i].nivel; suma.set(t, x); });
    }
    for (const x of suma.values()) tope = Math.max(tope, x.v / x.n); // el tope es el de toda la semana: un día flojo se ve flojo
    tope = Math.max(tope, una ? 0.42 : 0.05);
    const largo = Math.max(1, hasta - desde), pos = (t) => ((t - desde) / largo) * 100, media = (HORA / 2 / largo) * 100;
    this.barras = [];
    const nodos = [];
    for (const [t, x] of [...suma].sort((a, b) => a[0] - b[0])) {
      if (numeroDia(t) !== nd || pos(t) + media <= 0) continue;
      const izq = Math.max(0, pos(t) - media), der = Math.min(100, pos(t) + media);
      const el = h('i', { clase: 'cb', dataset: { gente: una ? x.nivel : '' }, estilo: { left: `${izq.toFixed(2)}%`, width: `${(der - izq).toFixed(2)}%`, '--a': `${Math.max(4, Math.sqrt(x.v / x.n / tope) * 100).toFixed(0)}%` } });
      this.barras.push({ t, el });
      nodos.push(el);
      const hh = Number(hhmm(new Date(t)).slice(0, 2));
      if (hh % (largo < 9 * HORA ? 2 : 4) === 0 && pos(t) >= 0 && pos(t) < 97) nodos.push(h('b', { estilo: { left: `${pos(t).toFixed(2)}%` } }, String(hh)));
    }
    this.el.replaceChildren(...nodos);
  }
}
