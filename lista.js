// Lista de playas: un nodo por playa que se reutiliza y se reordena (nunca se recrea), para no perder foco ni scroll.
import { h, metros, kmTexto, reducirMovimiento } from './util.js';
import { marcaNivel, lampara } from './iconos.js';
import { GENTE_TEXTO, genteA } from './gente.js';
import { banioA } from './dia.js';

export const LUZ_TEXTO = { si: 'Con luz', parcial: 'Luz parcial', no: 'Sin luz', sin_dato: 'Luz sin dato' };

function mover(ul, nodos) {
  const tiene = Object.hasOwn(Element.prototype, 'moveBefore');
  for (const n of nodos) (tiene ? ul.moveBefore(n, null) : ul.append(n));
}

export class Lista {
  constructor({ ul, contador, vacio, anuncio, alAbrir }) {
    this.ul = ul; this.contador = contador; this.vacio = vacio; this.anuncio = anuncio; this.alAbrir = alAbrir;
    this.filas = new Map();
    this.ordenPrevio = '';
  }

  _fila(p) {
    const marca = h('span', { clase: 'fila-marca' });
    const nombre = h('span', { clase: 'fila-nombre' });
    const titulo = h('span', { clase: 'fila-titulo' });
    const motivo = h('span', { clase: 'fila-motivo' });
    const luzIco = h('span', { clase: 'fila-luz-ico' });
    const luzTxt = h('span', { clase: 'fila-luz-txt' });
    const dist = h('span', { clase: 'fila-dist' });
    const btn = h('button', { type: 'button', clase: 'fila-btn', dataset: { id: p.id }, onclick: () => this.alAbrir(p.id) },
      marca,
      h('span', { clase: 'fila-cuerpo' }, nombre, h('span', { clase: 'fila-estado' }, titulo, motivo)),
      h('span', { clase: 'fila-luz' }, luzIco, luzTxt, dist));
    const grupo = h('h3', { clase: 'fila-grupo', hidden: true });
    const li = h('li', { clase: 'fila', dataset: { id: p.id } }, grupo, btn);
    return { li, btn, grupo, marca, nombre, titulo, motivo, luzIco, luzTxt, dist, firma: '' };
  }

  /** ctx: { orden: 'gente'|'cerca'|'costa', filtros: {poca, apta, luz}, pos, sel, fecha, ahora, otroDia } */
  actualizar(playas, ctx) {
    const { orden, filtros, pos, sel } = ctx;
    const vistas = new Set();
    for (const p of playas) {
      vistas.add(p.id);
      let f = this.filas.get(p.id);
      if (!f) { f = this._fila(p); this.filas.set(p.id, f); this.ul.append(f.li); }
      const banio = banioA(p, ctx.otroDia);
      const nivel = banio.nivel;
      const g = genteA(p, ctx.fecha, ctx.ahora);
      p._g = g;
      const firma = [ctx.otroDia, p.nombre, nivel, banio.titulo, g.nivel, !!g.reporte, g.oficial?.detalle, p.luz.rambla].join('|');
      if (firma !== f.firma) {
        f.firma = firma;
        f.nombre.textContent = p.nombre;
        f.titulo.textContent = g.oficial?.detalle || GENTE_TEXTO[g.nivel] + (g.reporte ? ' · visto recién' : '');
        f.motivo.textContent = ctx.otroDia && !p.inhabilitada ? '' : banio.titulo || ''; // de otro día lo dice una sola vez la nota de arriba
        f.li.dataset.visto = g.oficial || g.reporte ? 'si' : 'no';
        f.marca.replaceChildren(marcaNivel('g' + g.nivel, { tam: 26 }));
        f.luzIco.replaceChildren(lampara(p.luz.rambla, { tam: 18 }));
        f.luzTxt.textContent = LUZ_TEXTO[p.luz.rambla] || LUZ_TEXTO.sin_dato;
        f.li.dataset.gente = g.nivel;
        f.li.dataset.luz = p.luz.rambla;
      }
      f.btn.toggleAttribute('aria-current', p.id === sel);
      if (p.id === sel) f.btn.setAttribute('aria-current', 'true');
      const d = pos ? metros(pos, p.centro) : null;
      p._dist = d;
      f.dist.textContent = orden === 'cerca' && d != null ? kmTexto(d) : '';
      const pasa = (!filtros.poca || g.nivel === 1 || g.nivel === 2) && (!filtros.apta || ctx.otroDia || nivel === 'si') && (!filtros.luz || p.luz.rambla === 'si');
      f.li.hidden = !pasa;
      p._pasa = pasa;
    }
    for (const [id, f] of this.filas) if (!vistas.has(id)) { f.li.remove(); this.filas.delete(id); }

    const costa = (a, b) => (a.orden ?? 0) - (b.orden ?? 0);
    const tranqui = (a, b) => (a._g.nivel || 9) - (b._g.nivel || 9) || (a._g.indice ?? 9) - (b._g.indice ?? 9) || costa(a, b);
    const ord = [...playas].sort(orden === 'cerca' && pos ? (a, b) => a._dist - b._dist : orden === 'gente' ? tranqui : costa);
    const clave = ord.map((p) => p.id).join(',');
    if (clave !== this.ordenPrevio) {
      const nodos = ord.map((p) => this.filas.get(p.id).li);
      const aplicar = () => mover(this.ul, nodos);
      const anima = this.ordenPrevio && !reducirMovimiento() && this.ul.startViewTransition && this.ul.checkVisibility();
      if (anima) { const t = this.ul.startViewTransition(aplicar); for (const pr of [t.ready, t.finished]) pr.catch(() => {}); } // si se corta, el orden igual queda bien
      else aplicar();
      this.ordenPrevio = clave;
    }

    this._grupos(ord, orden === 'gente');
    const n = playas.filter((p) => p._pasa).length;
    const hayFiltro = filtros.poca || (filtros.apta && !ctx.otroDia) || filtros.luz; // el baño no se sabe de otro día: ese filtro no filtra
    this.contador.textContent = hayFiltro ? `${n} de ${playas.length} playas` : `${playas.length} playas`;
    this.vacio.hidden = n > 0;
    this.ul.hidden = n === 0;
    return n;
  }

  /** Con el orden por gente, cada nivel lleva su título y cuántas playas tiene. */
  _grupos(ord, van) {
    this.ul.dataset.grupos = van ? 'si' : 'no';
    const cuantas = {};
    for (const p of ord) if (p._pasa) cuantas[p._g.nivel] = (cuantas[p._g.nivel] || 0) + 1;
    let previo = null;
    for (const p of ord) {
      const f = this.filas.get(p.id), primera = van && p._pasa && p._g.nivel !== previo;
      if (p._pasa) previo = p._g.nivel;
      f.grupo.hidden = !primera;
      if (primera) f.grupo.replaceChildren(GENTE_TEXTO[p._g.nivel], h('span', null, ` ${cuantas[p._g.nivel]}`));
    }
  }

  anunciar(texto) { this.anuncio.textContent = texto; }
}
