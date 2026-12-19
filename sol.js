// Posición del sol (fórmula astronómica corta, error < 0,1 grado) y eventos del día.
const RAD = Math.PI / 180;
export const CENTRO = { lat: -34.9, lon: -56.1 };

export function alturaSol(fecha, lat = CENTRO.lat, lon = CENTRO.lon) {
  const d = fecha.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) % 360;
  const q = (280.459 + 0.98564736 * d) % 360;
  const L = q + 1.915 * Math.sin(g * RAD) + 0.02 * Math.sin(2 * g * RAD);
  const e = 23.439 - 0.00000036 * d;
  const ra = Math.atan2(Math.cos(e * RAD) * Math.sin(L * RAD), Math.cos(L * RAD)) / RAD;
  const dec = Math.asin(Math.sin(e * RAD) * Math.sin(L * RAD)) / RAD;
  const gmst = (280.46061837 + 360.98564736629 * d) % 360;
  const H = (gmst + lon - ra) * RAD;
  const s = Math.sin(lat * RAD) * Math.sin(dec * RAD) + Math.cos(lat * RAD) * Math.cos(dec * RAD) * Math.cos(H);
  return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
}

/** Primer momento después de `desde` en que el sol cruza `umbral`; sentido: 'baja' | 'sube'. */
export function proximoCruce(desde, umbral, sentido, horas = 36) {
  const paso = 120000;
  let t = desde.getTime();
  let a = alturaSol(new Date(t)) - umbral;
  for (let i = 0; i < (horas * 3600000) / paso; i++) {
    const t2 = t + paso, b = alturaSol(new Date(t2)) - umbral;
    if (sentido === 'baja' ? a > 0 && b <= 0 : a < 0 && b >= 0) return new Date(t2 - (paso * Math.abs(b)) / (Math.abs(a) + Math.abs(b)));
    t = t2; a = b;
  }
  return null;
}

export const UMBRAL_ATARDECE = -0.83;
export const UMBRAL_OSCURECE = -6;

/** Fase: dia | atardecer | amanecer | noche. */
export function fase(fecha) {
  const alt = alturaSol(fecha);
  if (alt >= 8) return { alt, id: 'dia' };
  if (alt <= -6) return { alt, id: 'noche' };
  const sube = alturaSol(new Date(fecha.getTime() + 600000)) > alt;
  return { alt, id: sube ? 'amanecer' : 'atardecer' };
}
export const FASE_TEXTO = { dia: 'de día', atardecer: 'atardeciendo', amanecer: 'amaneciendo', noche: 'de noche' };

/** Cuánta luz artificial hay encendida (0 a 1) según el sol. Los faroles prenden al caer el sol. */
export function luces(alt) {
  const t = Math.min(1, Math.max(0, (2 - alt) / 8));
  return t * t * (3 - 2 * t);
}

/** Cubo de la interfaz: dia | tarde | noche. */
export function cuboUI(alt) {
  return alt >= 8 ? 'dia' : alt >= -6 ? 'tarde' : 'noche';
}
