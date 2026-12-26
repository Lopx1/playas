// Aviso de las 9: "Hoy es buen día para…". Lo corre GitHub (avisos.yml) sobre la copia publicada de la página.
// Calcula con el mismo código que la página y le manda el aviso a cada celu anotado. Si no hay nada bueno, no manda.
//   node tarea/avisar.mjs            espera a las 9 y manda, una sola vez por día
//   node tarea/avisar.mjs --prueba   manda ya, a todos, lo que diría mañana a las 9
//   node tarea/avisar.mjs --ver      solo muestra el texto
import { readFile } from 'node:fs/promises';

const RAIZ = new URL(import.meta.url.includes('/nube/') ? '../web/' : '../', import.meta.url), pedir = globalThis.fetch;
globalThis.fetch = async (u, o) => { // lo que la página pide a su propia dirección acá se lee del disco
  if (/^https?:/.test(String(u))) return pedir(u, o);
  return new Response(await readFile(new URL(String(u), RAIZ)), { status: 200 });
};
const { traerEstado } = await import(new URL('directo/fuentes.js', RAIZ));
const { ideasDelDia, textoHoras } = await import(new URL('ideas.js', RAIZ));
const { claveDiaMs, fechaDeClave, minutoDelDia } = await import(new URL('util.js', RAIZ));
const { CONFIG } = await import(new URL('config.js', RAIZ));

const HORA = 9, URL_PAGINA = 'https://lopx1.github.io/playas/';

const corto = (n) => n.replace(', 18 de Julio', '').replace('Feria de ', '');
/** El texto del aviso, o null si hoy no hay nada para recomendar. */
export function textoAviso(x, horaYa) {
  if (!x.buenos.length) return null;
  const lineas = x.buenos.map((b) => `${corto(b.nombre)}, ${textoHoras(b.horas, horaYa)}${b.tipo === 'playa' ? ` (${b.texto})` : ''}`);
  if (x.evitar.length) lineas.push(`Mejor otro día: ${x.evitar.map((e) => corto(e.nombre)).join(' y ')}`);
  return { titulo: 'Hoy es buen día para…', texto: lineas.join('\n'), url: URL_PAGINA };
}

export async function armarAviso(ahora = Date.now()) {
  const estado = await traerEstado(), L = await (await fetch('geo/lugares.json')).json(), zonas = estado.clima_zonas;
  const horaYa = Math.floor(minutoDelDia(ahora) / 60);
  const x = ideasDelDia({ playas: estado.playas, lugares: L.lugares, zonas, clave: claveDiaMs(ahora), desde: horaYa, hoy: true,
    datos: { zonas, curvaFerias: L.curva_ferias, curvaPaseos: L.curva_paseos, clima: L.clima } });
  return textoAviso(x, horaYa);
}

async function rpc(nombre, datos) {
  const r = await pedir(`${CONFIG.nube.url}/rest/v1/rpc/${nombre}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: CONFIG.nube.clave }, body: JSON.stringify(datos), signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${nombre}: HTTP ${r.status}`);
  return r.json();
}

async function main() {
  const ver = process.argv.includes('--ver'), prueba = process.argv.includes('--prueba');
  if (!ver && !prueba) { // GitHub suele atrasarse: arranca antes y espera; si llegó muy tarde, hoy no molesta
    const faltan = HORA * 60 - minutoDelDia(Date.now());
    if (faltan < -120) return console.log('Ya es tarde para el aviso de hoy');
    if (faltan > 0) { console.log(`Faltan ${faltan} minutos`); await new Promise((r) => setTimeout(r, faltan * 60000)); }
  }
  const manana = fechaDeClave(claveDiaMs(Date.now() + 86400000), HORA * 60).getTime(), aviso = await armarAviso(prueba ? manana : Date.now());
  if (prueba && aviso) aviso.titulo = `Prueba: ${aviso.titulo}`;
  console.log(aviso ? `${aviso.titulo}\n${aviso.texto}` : 'Hoy no hay nada para recomendar');
  if (ver || !aviso) return;
  const secreto = process.env.AVISOS_SECRETO, lista = await rpc('avisos_tomar', { secreto, dia: prueba ? null : claveDiaMs(Date.now()) });
  const push = (await import('web-push')).default, viejos = [];
  push.setVapidDetails(URL_PAGINA, process.env.VAPID_PUBLICA, process.env.VAPID_PRIVADA);
  let bien = 0;
  for (const c of lista) {
    try { await push.sendNotification({ endpoint: c.endpoint, keys: { p256dh: c.p256dh, auth: c.auth } }, JSON.stringify(aviso), { TTL: 4 * 3600, timeout: 15000 }); bien++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) viejos.push(c.endpoint); else console.log('No salió uno:', e.statusCode || e.code || 'error'); } // sin direcciones: el registro es público
  }
  if (viejos.length) await rpc('avisos_limpiar', { secreto, viejos });
  console.log(`Mandados ${bien} de ${lista.length}; borrados ${viejos.length}`);
  if (lista.length && !bien && !viejos.length) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll('\\', '/').split('/').pop())) await main();
