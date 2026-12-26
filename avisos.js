// Botón "Avisarme a las 9": anota este celu para el aviso diario. Lo manda una tarea de GitHub (nube/avisar.mjs).
import { CONFIG } from './config.js';
import { h, vaciar } from './util.js';
import { anotarAviso, borrarAviso } from './directo/marcas.js';

const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const esIphone = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

const E = { listo: false, activo: false, enviando: false, error: '' };
let caja = null;

const suscripcion = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

async function activar() {
  E.enviando = true; E.error = ''; pintar();
  let sub = null;
  try {
    if (await Notification.requestPermission() !== 'granted') throw new Error('permiso');
    await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const reg = await navigator.serviceWorker.ready;
    sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(CONFIG.avisos) });
    const { endpoint, keys } = sub.toJSON();
    await anotarAviso(endpoint, keys.p256dh, keys.auth);
    E.activo = true;
  } catch (e) {
    if (sub) sub.unsubscribe().catch(() => {}); // sin quedar anotado no sirve de nada
    E.error = e.message === 'permiso' ? (Notification.permission === 'denied' ? 'El navegador tiene bloqueados los avisos de esta página. Se habilitan en los permisos del sitio.' : 'Faltó aceptar el permiso. Tocá de nuevo y elegí "Permitir".') : e.message === 'muchos' ? 'Se anotaron muchos celus seguidos. Probá en una hora.' : e.message === 'lleno' ? 'La lista de avisos está llena.' : 'No se pudo activar. Probá de nuevo en un rato.';
  }
  E.enviando = false; pintar();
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

function pintar() {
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
  caja.append(...[E.activo ? h('p', { clase: 'avisos-n' }, 'Te avisamos a las 9 los días que haya algo bueno.') : null, b, E.error ? h('p', { clase: 'rep-pie rep-error', role: 'alert' }, E.error) : null].filter(Boolean));
}

/** Muestra el botón. En la PC (sin la base) no aparece. */
export async function iniciarAvisos(el) {
  if (!CONFIG.avisos || !CONFIG.nube) return;
  caja = el;
  try { E.activo = soporta() && Notification.permission === 'granted' && !!(await suscripcion()); } catch { /* sin permiso para leerlo */ }
  E.listo = true;
  pintar();
}
