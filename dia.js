// Qué se sabe de un día que no es hoy. Las banderas y el baño son de hoy: de otro día solo se sabe la gente y el clima.

/** Lo que se muestra de baño cuando se mira un día que no es hoy (menos la playa inhabilitada, que lo está todo el año). */
export const BANIO_OTRO_DIA = Object.freeze({ nivel: 'sin_dato', titulo: 'Baño: se sabe ese día', motivo: null });

/**
 * Baño de una playa para el día que se mira. Único lugar donde se decide, para que ninguna parte
 * de la página muestre una bandera de hoy como si fuera de otro día.
 * @param p playa
 * @param otroDia true si el día elegido no es hoy
 */
export function banioA(p, otroDia) {
  if (!otroDia || p.inhabilitada) return p.banio;
  return BANIO_OTRO_DIA;
}

/** Aviso de confianza del pronóstico según los días de distancia (1 a 6). null para hoy. */
export function avisoConfianza(dias) {
  if (!(dias >= 1)) return null;
  if (dias <= 2) return `Pronóstico a ${dias} ${dias === 1 ? 'día' : 'días'}. Cuanto más lejos, menos seguro.`;
  if (dias <= 4) return `Pronóstico a ${dias} días: menos seguro, puede cambiar.`;
  return `Pronóstico a ${dias} días: poco seguro, volvé a mirar más cerca.`;
}
