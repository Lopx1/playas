// Calculo del estado de las playas en el navegador: port de playas/estado.py, gente.py y sol.py.
// Funciones puras. Todo va en milisegundos UTC; Uruguay es UTC-3 fijo y la zona del aparato nunca influye.
// Ojo con las diferencias con Python: null/undefined, `or 0`, redondeo (mitades al par), modulo con negativos,
// division entera y dia de la semana (lunes = 0).

const H = 3600000, DIA = 86400000, UY = -3 * H;
const LIMITE_ENTEROCOCOS = 500, LIMITE_MEDIA_5 = 200, DIAS_MUESTRA_VALIDA = 7, DIAS_ADELANTE = 6;
const COLOR = { green: 'verde', yellow: 'amarilla', red: 'roja', black: 'negra' };
const GRAVEDAD = { verde: 1, amarilla: 2, roja: 3, negra: 4 };
const CAUSAS = { lluvias: 'Llovió: conviene esperar 24 h' };

// ------------------------------------------------------------------ utilidades al estilo Python
const tiene = (o, k) => o != null && typeof o === 'object' && Object.hasOwn(o, k);
const obtener = (o, k, def = null) => (tiene(o, k) ? o[k] : def);
/** Verdad de Python: None, 0, "", [] y {} son falsos. */
export function py(x) {
  if (x == null || x === false || x === 0 || x === '' || Number.isNaN(x)) return false;
  if (Array.isArray(x)) return x.length > 0;
  if (typeof x === 'object' && !(x instanceof Date)) return Object.keys(x).length > 0;
  return true;
}
const mod = (a, n) => { const r = a % n; return r !== 0 && (r < 0) !== (n < 0) ? r + n : r; };
const piso = Math.floor;
const ESPACIOS = /^[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+|[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/g;
export const strip = (s) => String(s).replace(ESPACIOS, '');
const gradARad = Math.PI / 180, radAGrad = 180 / Math.PI;

/** round(x, n) de Python: el decimal mas cercano al valor exacto; en empate exacto, el par. */
export function redondear(x, n) {
  if (!Number.isFinite(x)) return x;
  const neg = x < 0 || Object.is(x, -0);
  const [ent, frac] = Math.abs(x).toFixed(Math.min(100, n + 60)).split('.');
  let q = BigInt(ent + frac.slice(0, n));
  const resto = frac.slice(n);
  if (resto[0] > '5' || (resto[0] === '5' && /[1-9]/.test(resto.slice(1)))) q += 1n;
  else if (resto[0] === '5' && q % 2n === 1n) q += 1n;
  const v = Number(`${q}e-${n}`);
  return neg ? -v : v;
}

/** sum() de Python 3.12 para floats (Neumaier). */
function suma(xs) {
  if (!xs.length) return 0;
  let f = 0 + xs[0], c = 0;
  for (let i = 1; i < xs.length; i++) {
    const x = xs[i], t = f + x;
    c += Math.abs(f) >= Math.abs(x) ? (f - t) + x : (x - t) + f;
    f = t;
  }
  return c && Number.isFinite(c) ? f + c : f;
}

// ------------------------------------------------------------------ fechas
const RE_ISO = /^(\d{4})-(\d\d)-(\d\d)(?:[T ](\d\d)(?::(\d\d)(?::(\d\d)(?:[.,](\d+))?)?)?)?(Z|z|[+-]\d\d(?::?\d\d(?::?\d\d)?)?)?$/;

/** Partes de un ISO 8601 (como datetime.fromisoformat). Lanza si no se entiende. */
export function partes(s) {
  const m = RE_ISO.exec(String(s));
  if (!m) throw new Error('fecha ISO invalida: ' + s);
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0].map(Number);
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi, se));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || h > 23 || mi > 59 || se > 59) throw new Error('fecha ISO invalida: ' + s);
  let off = null;
  if (m[8]) {
    if (m[8] === 'Z' || m[8] === 'z') off = 0;
    else {
      const o = m[8].slice(1).replace(':', '');
      off = (m[8][0] === '-' ? -1 : 1) * ((+o.slice(0, 2)) * 60 + (+o.slice(2, 4) || 0)) * 60000;
    }
  }
  const fracMs = m[7] ? Number('0.' + m[7].slice(0, 6)) * 1000 : 0;
  return { y, mo, d, h, mi, se, fracMs, off };
}

/** ISO (o Date) -> ms UTC; sin zona se toma como UTC; null si no hay. */
export function aDt(s) {
  if (s == null) return null;
  if (s instanceof Date) return s.getTime();
  if (typeof s === 'number') return s;
  const p = partes(s);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.se) + p.fracMs - (p.off || 0);
}

/** ms UTC -> ISO en hora de Uruguay con segundos (se truncan los milisegundos). */
export function iso(ms) {
  if (ms == null) return null;
  return new Date(piso(ms / 1000) * 1000 + UY).toISOString().slice(0, 19) + '-03:00';
}

/** Hora local de Uruguay "pared" de un ISO con o sin zona, como `replace(tzinfo=UY)` de Python. */
export function aHoraLocal(s) {
  const p = partes(s), z = (n) => String(n).padStart(2, '0');
  return `${String(p.y).padStart(4, '0')}-${z(p.mo)}-${z(p.d)}T${z(p.h)}:${z(p.mi)}:${z(p.se)}-03:00`;
}

const diaLocal = (ms) => piso((ms + UY) / DIA);              // dias desde 1970 segun la fecha de Uruguay
const horaLocal = (ms) => piso(mod(ms + UY, DIA) / H);
const ymd = (dias) => { const d = new Date(dias * DIA); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const dias = (y, m, d) => Date.UTC(y, m - 1, d) / DIA;

// ------------------------------------------------------------------ sol (algoritmo NOAA)
const POCITOS = [-34.9133, -56.1448];   // lat, lon
const ZENIT_SOL = 90.833, ZENIT_CIVIL = 96.0;

const jd = (dd, minutos) => {
  const { y: Y, m: M, d: D } = ymd(dd);
  const a = piso((14 - M) / 12), y = Y + 4800 - a, m = M + 12 * a - 3;
  const jdn = D + piso((153 * m + 2) / 5) + 365 * y + piso(y / 4) - piso(y / 100) + piso(y / 400) - 32045;
  return jdn - 0.5 + minutos / 1440.0;
};
const siglo = (j) => (j - 2451545.0) / 36525.0;

function astro(t) {
  const sin = Math.sin, cos = Math.cos;
  const l0 = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360);
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mr = m * gradARad;
  const c = sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sin(2 * mr) * (0.019993 - 0.000101 * t) + sin(3 * mr) * 0.000289;
  const lonV = l0 + c;
  const omega = 125.04 - 1934.136 * t;
  const lam = (lonV - 0.00569 - 0.00478 * sin(omega * gradARad)) * gradARad;
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = (eps0 + 0.00256 * cos(omega * gradARad)) * gradARad;
  const decl = Math.asin(sin(eps) * sin(lam));
  const tg = Math.tan(eps / 2), y = tg * tg;
  const l0r = l0 * gradARad;
  const eqt = 4 * ((y * sin(2 * l0r) - 2 * e * sin(mr) + 4 * e * y * sin(mr) * cos(2 * l0r)
    - 0.5 * y * y * sin(4 * l0r) - 1.25 * e * e * sin(2 * mr)) * radAGrad);
  return [decl, eqt];
}

/** Minutos UTC desde las 0:00 del dia `dd` del evento, o null si no ocurre. */
function evento(dd, lat, lon, zenit, salida) {
  let minutos = 720.0 - 4 * lon;
  for (let i = 0; i < 3; i++) {
    const [decl, eqt] = astro(siglo(jd(dd, minutos)));
    const cosw = Math.cos(zenit * gradARad) / (Math.cos(lat * gradARad) * Math.cos(decl))
      - Math.tan(lat * gradARad) * Math.tan(decl);
    if (!(cosw >= -1.0 && cosw <= 1.0)) return null;
    const w = Math.acos(cosw) * radAGrad;
    const mediodia = 720.0 - 4 * lon - eqt;
    minutos = salida ? mediodia - 4 * w : mediodia + 4 * w;
  }
  return minutos;
}

/** timedelta(minutes=m) de Python en microsegundos enteros. */
function microsDeMinutos(m) {
  const ip = Math.trunc(m), fp = m - ip;
  let us = ip * 6e7;
  if (fp === 0) return us;
  const d = fp * 6e7, di = Math.trunc(d), resto = d - di;
  const sg = Math.sign(resto);
  let w = sg * Math.round(Math.abs(resto));            // mitad hacia afuera...
  if (Math.abs(w - resto) === 0.5 && w % 2 !== 0) w -= sg;   // ...y a la par
  return us + di + w;
}

/** Segundo (epoch, truncado) del evento, o null. */
function segundoDe(dd, minutos) {
  if (minutos == null) return null;
  return dd * 86400 + piso(microsDeMinutos(minutos) / 1e6);
}

function diaSol(d, lat, lon) {
  const buscar = (zenit, salida) => {
    for (const dd of [d, d + 1, d - 1]) {
      const r = segundoDe(dd, evento(dd, lat, lon, zenit, salida));
      if (r !== null && diaLocal(r * 1000) === d) return r * 1000;
    }
    return null;
  };
  return { amanece: buscar(ZENIT_SOL, true), atardece: buscar(ZENIT_SOL, false), oscurece: buscar(ZENIT_CIVIL, false) };
}

/** Bloque `sol` del estado (ms UTC o null), segun la fecha local de `ahora` (ms). */
export function sol(ahora, lat = POCITOS[0], lon = POCITOS[1]) {
  const hoy = diaLocal(ahora), h = diaSol(hoy, lat, lon), m = diaSol(hoy + 1, lat, lon);
  return { amanece: h.amanece, atardece: h.atardece, oscurece: h.oscurece, manana_amanece: m.amanece };
}

// ------------------------------------------------------------------ gente
const NIVELES = [[0.05, 1], [0.18, 2], [0.42, 3]];
const CURVA = [.02, .01, .01, .01, .01, .02, .04, .07, .12, .20, .28, .28, .23, .22, .37, .68, .93, .95, .80, .57, .31, .14, .07, .04];
const MES = { 12: .80, 1: 1, 2: .68, 3: .26, 11: .6 };
const HABIL = .49, SABADO = .89, DOMINGO = 1.11, FERIADO = 1.0;
const FERIADOS_FIJOS = new Set(['1-1', '1-6', '5-1', '7-18', '8-25', '12-25']);
const RANGO = { 1: [0, .05], 2: [.05, .18], 3: [.18, .42], 4: [.42, 1] };
const MINUTOS_REPORTE = 90, DEMANDA_MINIMA = .08, PESO_PREVIO = 2;

/** Domingo de Pascua del año `a` como dias desde 1970. */
function pascua(a) {
  const b = a % 19, c = piso(a / 100), d = a % 100;
  const h = mod(19 * b + c - piso(c / 4) - piso((c - piso((c + 8) / 25) + 1) / 3) + 15, 30);
  const l = mod(32 + 2 * (c % 4) + 2 * piso(d / 4) - h - d % 4, 7);
  const m = piso((b + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return dias(a, piso(n / 31), n % 31 + 1);
}

/** Cuanto va la gente ese dia de la semana (ver gente.py). `f` en dias desde 1970. */
export function factorDia(f) {
  const { y, m, d } = ymd(f), sem = mod(f + 3, 7);
  if (sem >= 5) return sem === 5 ? SABADO : DOMINGO;
  if (FERIADOS_FIJOS.has(m + '-' + d) || f === pascua(y) - 2) return FERIADO;
  return HABIL;
}

/** Cuanta gente queda con la lluvia (ver gente.py). */
function factorLluvia(h) {
  const mm = h.lluvia_mm || 0, prob = h.lluvia_prob;
  const llueve = mm >= .3 ? 1 : prob != null ? prob / 100 : mm >= .1 ? 1 : 0;
  const llovido = Math.max(.5, Math.exp(-.4 * Math.sqrt(Math.max(mm, h.lluvia_dia_mm || 0))));
  return llovido * (1 - .5 * llueve);
}

/** 0.03 a 1, o null si falta la temperatura. */
export function factorClima(h) {
  const t = h.temp;
  if (t == null) return null;
  const calor = Math.max(0.0, Math.min(1.0, (t - 18) / 12));
  const sol = 1 - .4 * (h.nubes || 0) / 100;
  const v = h.viento || 0;
  const viento = v <= 30 ? 1 : Math.max(.5, 1 - (v - 30) * .025);
  return Math.max(.03, calor * sol * viento * factorLluvia(h));
}

/** Cuanta gente va a la playa en esa hora (objeto de clima con `t`), de 0 a 1,11; null si falta la temperatura. */
export function demanda(hora, arenaConLuz = false) {
  const ms = aDt(hora.t), hh = horaLocal(ms), dl = diaLocal(ms);
  const c = factorClima(hora);
  if (c === null) return null;
  let curva = CURVA[hh];
  if (arenaConLuz && hh >= 20 && hh <= 23) curva = Math.max(curva, [.36, .24, .18, .1][hh - 20]);
  return curva * c * factorDia(dl) * obtener(MES, ymd(dl).m, .25);
}

/** El 2 de febrero a la noche, la gente de Iemanja (ver gente.py). 0 si no corresponde. */
function iemanja(afluencia, h) {
  const ms = aDt(h.t), { m, d } = ymd(diaLocal(ms));
  if (m !== 2 || d !== 2 || h.temp == null) return 0;
  return (afluencia.iemanja?.[horaLocal(ms)] ?? 0) * factorLluvia(h);
}

const nivel = (indice) => { for (const [tope, n] of NIVELES) if (indice <= tope) return n; return 4; };

/** Cuanto corregir lo que atrae una playa segun sus reportes. 1 = la estimacion venia bien. */
export function ajuste(reportes) {
  const porDia = new Map();
  for (const r of reportes || []) {
    if (!py(r.indice) || (r.demanda || 0) < DEMANDA_MINIMA) continue;
    const f = ymd(diaLocal(_dt(r.hora)));
    if (f.m === 2 && f.d === 2) continue; // Iemanja no dice cuanto atrae la playa un dia comun
    const [lo, hi] = RANGO[r.nivel], i = r.indice, dia = r.hora.slice(0, 10);
    if (!porDia.has(dia)) porDia.set(dia, []);
    porDia.get(dia).push(Math.min(hi, i) > 0 ? Math.log(Math.max(lo, Math.min(hi, i)) / i) : Math.log(1));
  }
  if (!porDia.size) return 1.0;
  const total = suma([...porDia.values()].map((v) => suma(v) / v.length));
  return redondear(Math.max(.25, Math.min(4, Math.exp(total / (porDia.size + PESO_PREVIO)))), 3);
}

const _dt = (s) => aDt(String(s).replace('Z', '+00:00'));

/** Resumen de lo marcado hace poco: el ultimo de cada persona y la mediana entre personas. null si no hay. */
export function reporteVigente(reportes, ahora) {
  const ultimo = new Map();
  for (const r of reportes || []) {
    const dif = ahora - _dt(r.hora);
    if (dif >= 0 && dif <= MINUTOS_REPORTE * 60000) {
      if (!ultimo.has(r.quien) || r.hora >= ultimo.get(r.quien).hora) ultimo.set(r.quien, r);
    }
  }
  if (!ultimo.size) return null;
  const rs = [...ultimo.values()], v = rs.map((r) => r.nivel).sort((a, b) => a - b);
  return { nivel: v[piso(v.length / 2)], hora: rs.reduce((m, r) => (r.hora > m ? r.hora : m), rs[0].hora), personas: v.length };
}

/** Estimacion por hora, o null si falta el pronostico o el dato de la playa. */
export function estimar(afluencia, horas, arenaConLuz = false, correccion = 1.0) {
  if (!py(afluencia) || !py(horas)) return null;
  const out = [];
  for (const h of horas) {
    const d = demanda(h, arenaConLuz);
    if (d !== null) {
      const i = redondear(Math.min(1.0, Math.max(d * afluencia.relativa * correccion, iemanja(afluencia, h))), 3);
      out.push({ t: h.t, indice: i, nivel: nivel(i) });
    }
  }
  return out.length ? { confianza: afluencia.confianza, base: afluencia.base, correccion, horas: out } : null;
}

// ------------------------------------------------------------------ estado
const colorDe = (k) => (typeof k === 'string' && tiene(COLOR, k) ? COLOR[k] : null);
const vigente = (exp, ahora) => { const e = aDt(exp); return e !== null && e > ahora; };
const banderaVigente = (c, ahora) => { const col = colorDe(c.bandera_cruda); return col && vigente(c.exp_bandera, ahora) ? col : null; };
const sanitariaVigente = (c, ahora) => py(c.sanitaria) && vigente(c.exp_sanitaria, ahora);

function causaCriollo(c) {
  const causa = strip(c.causa || '');
  if (tiene(CAUSAS, causa.toLowerCase())) return CAUSAS[causa.toLowerCase()];
  return c.causa_larga || (causa ? `Bandera sanitaria: ${causa}` : 'Bandera sanitaria vigente');
}

function muestraRecienteSupera(agua, ahora) {
  if (!py(agua) || !py(agua.fecha)) return false;
  if (ahora - aDt(agua.fecha) > DIAS_MUESTRA_VALIDA * DIA) return false;
  const ent = agua.enterococos, media = agua.media_5;
  return (ent != null && ent > LIMITE_ENTEROCOCOS) || (media != null && media > LIMITE_MEDIA_5);
}

/** Reglas de `banio` del contrato, en orden; dato faltante nunca da 'apta'. */
export function nivelBanio(casillas, agua, lluvia24h, departamento, ahora, inhabilitada = null) {
  if (inhabilitada) return { nivel: 'no', titulo: 'No habilitada para baños', motivo: inhabilitada };
  const vig = casillas.map((c) => banderaVigente(c, ahora));
  if (vig.includes('negra')) return { nivel: 'no', titulo: 'Salir de la playa', motivo: 'Tormenta eléctrica' };
  for (const c of casillas) {
    if (sanitariaVigente(c, ahora)) return { nivel: 'no', titulo: 'No apta para baños', motivo: causaCriollo(c) };
  }
  if (vig.includes('roja')) return { nivel: 'no', titulo: 'No apta para baños', motivo: 'Mar peligroso' };
  if (muestraRecienteSupera(agua, ahora)) {
    const puntual = agua.enterococos != null && agua.enterococos > LIMITE_ENTEROCOCOS;
    return { nivel: 'precaucion', titulo: 'Mejor no bañarse',
      motivo: puntual ? 'La última muestra de agua superó el límite' : 'El promedio de las últimas muestras de agua superó el límite' };
  }
  if (vig.includes('amarilla')) return { nivel: 'precaucion', titulo: 'Bañarse con cuidado', motivo: 'Mar con riesgo medio' };
  if (vig.includes('verde')) return { nivel: 'si', titulo: 'Apta para bañarse', motivo: null };
  for (const c of casillas) {
    if (py(c.sanitaria) && py(c.exp_sanitaria)) {
      const e = aDt(c.exp_sanitaria);
      if (ahora - 24 * H < e && e <= ahora) return { nivel: 'precaucion', titulo: 'Mejor no bañarse', motivo: 'Bandera sanitaria reciente' };
    }
  }
  if (lluvia24h != null && lluvia24h >= 1) return { nivel: 'precaucion', titulo: 'Mejor no bañarse', motivo: 'Llovió en las últimas 24 h' };
  return { nivel: 'sin_dato', titulo: 'Sin dato', motivo: departamento === 'Montevideo' ? 'Sin guardavidas ahora' : 'Sin dato oficial' };
}

/** La peor bandera vigente; si ninguna lo esta, la ultima conocida. */
function marDe(casillas, ahora) {
  const peor = (xs) => xs.reduce((m, x) => (GRAVEDAD[x] > GRAVEDAD[m] ? x : m));
  const vig = casillas.map((c) => banderaVigente(c, ahora)).filter(Boolean);
  if (vig.length) return { bandera: peor(vig), vigente: true };
  const conocidas = casillas.map((c) => colorDe(c.bandera_cruda)).filter(Boolean);
  return { bandera: conocidas.length ? peor(conocidas) : null, vigente: false };
}

/** Ocupacion oficial vigente y mayor que 0 (la mas alta); si no hay, null. */
function genteDe(casillas, ahora) {
  let mejor = null;
  for (const c of casillas) {
    const n = c.ocupacion || 0;
    if (n > 0 && vigente(c.exp_ocupacion, ahora) && (mejor === null || n > mejor.indice)) {
      mejor = { indice: n, detalle: c.ocupacion_desc || '', fuente: 'oficial' };
    }
  }
  return mejor;
}

function gentePlaya(p, casillas, horas, ahora, reportes, correccion) {
  const oficial = genteDe(casillas, ahora);
  const est = estimar(p.afluencia, horas, p.luz.arena === 'si', correccion);
  const rep = reporteVigente(reportes, ahora);
  if (!oficial && !est && !rep) return null;
  return { oficial, reporte: rep, estimada: est };
}

const casillasOut = (casillas, ahora) => casillas.map((c) => ({
  nombre: c.nombre ?? null, lugar: c.lugar ?? null, bandera: colorDe(c.bandera_cruda),
  sanitaria: sanitariaVigente(c, ahora), causa: sanitariaVigente(c, ahora) ? (c.causa ?? null) : null,
  vigente: banderaVigente(c, ahora) !== null,
}));

/** Bloque de clima de una zona: ahora, lluvia de 24 h y las horas desde ahora hasta el final del ultimo dia. `ahora` en ms. */
export function climaZona(z, ahora) {
  const horas = z.horas || [];
  let acum = 0.0, hay = false;
  for (const h of horas) {
    const t = aDt(h.t);
    if (ahora - 24 * H < t && t <= ahora && h.lluvia_mm != null) { acum += h.lluvia_mm; hay = true; }
  }
  const inicio = ahora - mod(ahora, H), fin = (diaLocal(ahora) + DIAS_ADELANTE + 1) * DIA - UY;
  let dia = null, llovido = 0.0;                 // lluvia_dia_mm: lo llovido desde las 6 hasta esa hora inclusive
  const conDia = horas.map((h) => {
    const t = aDt(h.t), d = diaLocal(t);
    if (d !== dia) { dia = d; llovido = 0.0; }
    if (horaLocal(t) >= 6) llovido += h.lluvia_mm || 0;
    return { ...h, lluvia_dia_mm: redondear(llovido, 2) };
  });
  return { ahora: z.actual ?? null, lluvia_24h_mm: hay ? redondear(acum, 1) : null,
    horas: conDia.filter((h) => { const t = aDt(h.t); return t >= inicio && t < fin; }) };
}

/** Estado completo, igual al de GET /api/estado. `ahora` es un Date (o ms). */
export function armarEstado(ahora, base, casillas, agua, clima, fuentes, reportes = {}, correcciones = {}) {
  const t = aDt(ahora);
  const porPlaya = new Map();
  for (const c of casillas || []) {
    const k = c.playa ?? null;
    if (!porPlaya.has(k)) porPlaya.set(k, []);
    porPlaya.get(k).push(c);
  }
  const zonasClima = {};
  for (const [z, v] of Object.entries((clima && clima.zonas) || {})) zonasClima[z] = climaZona(v, t);
  const s = sol(t);
  const playas = base.playas.map((p) => {
    const cs = porPlaya.get(p.id) || [];
    const zc = obtener(zonasClima, p.zona, null);
    const ag = obtener(agua || {}, p.id, null);
    return {
      id: p.id, nombre: p.nombre, zona: p.zona, departamento: p.departamento,
      centro: p.centro, orden: p.orden, largo_m: p.largo_m,
      banio: nivelBanio(cs, ag, zc ? zc.lluvia_24h_mm : null, p.departamento, t, p.inhabilitada),
      inhabilitada: !!p.inhabilitada,
      mar: marDe(cs, t),
      casillas: casillasOut(cs, t),
      agua: ag,
      luz: { rambla: p.luz.rambla, rambla_pct: p.luz.rambla_pct, arena: p.luz.arena },
      servicios: p.servicios,
      gente: gentePlaya(p, cs, zc ? zc.horas : null, t, obtener(reportes || {}, p.id, []), obtener(correcciones || {}, p.id, 1.0)),
    };
  });
  return {
    generado: iso(t),
    sol: { amanece: iso(s.amanece), atardece: iso(s.atardece), oscurece: iso(s.oscurece), manana_amanece: iso(s.manana_amanece) },
    clima_zonas: zonasClima,
    playas,
    fuentes,
  };
}

/** Estimacion original (sin corregir) de una playa ahora: lo que guarda cada marca. `clima` = {zonas}. */
export function estimacionOriginal(playa, clima, ahora) {
  const zona = obtener((clima && clima.zonas) || {}, playa.zona, null);
  const horas = (py(zona) ? climaZona(zona, aDt(ahora)).horas : []).slice(0, 1);
  let indice = null, dem = null;
  if (horas.length && py(playa.afluencia)) {
    dem = demanda(horas[0], playa.luz.arena === 'si');
    if (dem !== null) indice = Math.min(1.0, dem * playa.afluencia.relativa);
  }
  return { indice, demanda: dem === null ? null : Math.min(1.0, dem) };   // la base de marcas acepta de 0 a 1
}
