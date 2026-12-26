// Botón "Avisarme a las 9": anota este celu para el aviso diario. Lo manda una tarea de GitHub (nube/avisar.mjs).
import { CONFIG } from './config.js';
import { h, vaciar } from './util.js';
import { anotarAviso, borrarAviso, hayCodigo, ponerCodigo } from './directo/marcas.js';

const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const esIphone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const E = { listo: false, activo: false, enviando: false, pideCodigo: false, texto: '', error: '' };
let caja = null;

const suscripcion = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

async function activar() {
  if (!hayCodigo()) { E.pideCodigo = true; E.error = ''; return pintar(true); }
  E.enviando = true; E.error = ''; pintar();
  let sub = null;
  try {
    if (await Notification.requestPermission() !== 'granted') throw new Error('permiso');
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const reg = await navigator.serviceWorker.ready;
    sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(CONFIG.avisos) });
    const { endpoint, keys } = sub.toJSON();
    await anotarAviso(endpoint, keys.p256dh, keys.auth);
    E.activo = true; E.pideCodigo = false;
  } catch (e) {
    if (sub) sub.unsubscribe().catch(() => {}); // sin quedar anotado no sirve de nada
    if (e.codigo) { E.pideCodigo = true; E.error = e.equivocado ? 'Ese código no es. Fijate y probá de nuevo.' : ''; }
    else E.error = e.message === 'permiso' ? (Notification.permission === 'denied' ? 'El navegador tiene bloqueados los avisos de esta página. Se habilitan en los permisos del sitio.' : 'Faltó aceptar el permiso. Tocá de nuevo y elegí "Permitir".') : 'No se pudo activar. Probá de nuevo en un rato.';
  }
  E.enviando = false; pintar(E.pideCodigo);
}

async function sacar() {
  E.enviando = true; E.error = ''; pintar();
  try {
    const sub = await suscripcion();
    if (sub) { await borrarAviso(sub.endpoint); await sub.unsubscribe(); }
    E.activo = false;
  } catch { E.error = 'No se pudo sacar. Probá de nuevo.'; }
  E.enviando = false; pintar();
}

function formulario() {
  const campo = h('input', { id: 'aviso-codigo', clase: 'rep-codigo', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: '60' });
  campo.value = E.texto;
  campo.addEventListener('input', () => { E.texto = campo.value; });
  const f = h('form', { clase: 'rep-form' }, h('label', { for: 'aviso-codigo' }, 'Poné el código del grupo (una sola vez):'),
    h('div', { clase: 'rep-form-fila' }, campo, h('button', { type: 'submit', clase: 'boton' }, 'Activar')));
  f.addEventListener('submit', (e) => { e.preventDefault(); if (!campo.value.trim()) return; ponerCodigo(campo.value); E.pideCodigo = false; activar(); });
  return f;
}

function pintar(foco = false) {
  if (!caja || !E.listo) return;
  vaciar(caja); caja.hidden = false;
  if (!soporta()) { // en iPhone los avisos andan solo desde la pantalla de inicio
    if (esIphone() && !instalada()) caja.append(h('p', { clase: 'avisos-n' }, 'Para recibir este aviso en iPhone: Compartir, "Agregar a inicio", y abrila desde ahí.'));
    else caja.hidden = true;
    return;
  }
  const b = h('button', { type: 'button', clase: 'boton chico' }, E.enviando ? 'Un momento…' : E.activo ? 'No avisarme más' : 'Avisarme a las 9');
  b.disabled = E.enviando;
  b.addEventListener('click', E.activo ? sacar : activar);
  caja.append(...[E.activo ? h('p', { clase: 'avisos-n' }, 'Te avisamos a las 9 los días que haya algo bueno.') : null, E.pideCodigo ? formulario() : b, E.error ? h('p', { clase: 'rep-pie rep-error', role: 'alert' }, E.error) : null].filter(Boolean));
  if (foco) caja.querySelector('input')?.focus();
}

/** Muestra el botón. En la PC (sin la base) no aparece. */
export async function iniciarAvisos(el) {
  if (!CONFIG.avisos || !CONFIG.nube) return;
  caja = el;
  try { E.activo = soporta() && Notification.permission === 'granted' && !!(await suscripcion()); } catch { /* sin permiso para leerlo */ }
  E.listo = true;
  pintar();
}
