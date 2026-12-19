"""Fuentes de datos: pedidos, parseo, cache en memoria + copia en datos/cache, y un hilo por fuente.

Cada fuente se consulta en su propio hilo con timeout. Si una falla, se sigue mostrando lo ultimo
(con su hora y ok=False) y las demas siguen como si nada. Al arrancar se lee la copia en disco,
asi la primera respuesta es instantanea aunque no haya internet.
"""
import csv
import gzip
import io
import json
import os
import re
import sys
import threading
import unicodedata
import urllib.request
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

from .historial import utc_iso

UY = timezone(timedelta(hours=-3))
USER_AGENT = "beach-map/0.1"

URL_CASILLAS = "https://pci.montevideo.gub.uy/playas/api/casillas"
URL_AGUA = ("https://ckan-data.montevideo.gub.uy/dataset/b51c24fd-ee40-4eec-a84c-0c4f064859b0/resource/"
            "b143b5d2-5721-4efd-8ac5-9edb6e1ae3ac/download/datos_de_calidad_de_agua_en_playas.csv")
URL_MEDIA = ("https://ckan-data.montevideo.gub.uy/dataset/b51c24fd-ee40-4eec-a84c-0c4f064859b0/resource/"
             "01e9385e-1b1f-4070-81ed-e288fe71f0d4/download/media_geometrica_de_enterococos_en_playas.csv")
URL_CLIMA = "https://api.open-meteo.com/v1/forecast"

INTERVALO_BANDERAS = 5 * 60
INTERVALO_AGUA = 6 * 3600
INTERVALO_CLIMA = 15 * 60


def log(*a):
    print("[fuentes]", *a, file=sys.stderr, flush=True)


# ------------------------------------------------------------------ pedidos
def descargar(url, timeout=20, max_bytes=8_000_000):
    """GET con User-Agent generico, timeout y tope de tamano. Devuelve bytes (descomprime gzip)."""
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Encoding": "gzip"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        datos = r.read(max_bytes + 1)
        if len(datos) > max_bytes:
            raise ValueError("respuesta demasiado grande")
        if r.headers.get("Content-Encoding") == "gzip":
            datos = gzip.decompress(datos)
    return datos


# ------------------------------------------------------------------ parseo: banderas
def parsear_casillas(obj):
    """GeoJSON de /playas/api/casillas -> lista de casillas (ver estado.py)."""
    if isinstance(obj, (bytes, str)):
        obj = json.loads(obj)
    feats = obj.get("features") if isinstance(obj, dict) else None
    if not feats:
        raise ValueError("casillas sin features")
    salida = []
    for f in feats:
        p = f.get("properties") or {}
        coords = (f.get("geometry") or {}).get("coordinates")
        salida.append({
            "id": p.get("id"),
            "nombre": p.get("name"),
            "playa": p.get("beach"),
            "lugar": [coords[0], coords[1]] if coords and len(coords) >= 2 else None,
            "bandera_cruda": p.get("safetyFlag"),
            "sanitaria": str(p.get("healthFlag")).lower() == "true",
            "causa": p.get("healthFlagCauseDesc") or None,
            "causa_larga": p.get("healthFlagCauseLongDesc") or None,
            "exp_bandera": p.get("safetyFlagExpiration"),
            "exp_sanitaria": p.get("healthFlagExpiration"),
            "exp_ocupacion": p.get("occupationIndexExpiration"),
            "ocupacion": p.get("occupationIndex") or 0,
            "ocupacion_desc": p.get("occupationIndexDesc") or "",
            "estado_equipo": p.get("deviceStatusCode"),
        })
    return salida


# ------------------------------------------------------------------ parseo: agua
def _norm(s):
    s = unicodedata.normalize("NFD", s or "")
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in s if unicodedata.category(c) != "Mn").lower())


# nombre normalizado en el CSV -> id de playa
PLAYAS_AGUA = {
    "puntaespinillo": "puntaespinillo", "lacolorada": "lacolorada", "pajasblancas": "pajasblancas",
    "zabala": "zabala", "deloscilindros": "loscilindros", "puntayeguas": "puntayeguas",
    "santacatalina": "santacatalina", "delnacionalofrigonal": "delnacional", "delnacional": "delnacional",
    "delcerro": "delcerro", "ramirez": "ramirez", "pocitos": "pocitos", "buceo": "buceo",
    "malvin": "malvin", "brava": "brava", "honda": "honda", "delosingleses": "delosingleses",
    "verde": "verde", "delamulata": "lamulata", "lamulata": "lamulata", "carrasco": "carrasco",
}


def _num(s):
    s = (s or "").strip()
    if not s:
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return int(v) if v == int(v) else v


def _fecha_local(s):
    return datetime.strptime(s.strip(), "%Y-%m-%d %H:%M").replace(tzinfo=UY)


def elegir_muestras(filas):
    """De las filas del CSV de agua, la muestra a mostrar por playa.

    Se consideran solo las representativas con enterococos. La mas reciente por dia; si hay dos
    del mismo dia (p. ej. los dos puntos de Pocitos), la peor (mas enterococos; empate: la mas nueva).
    """
    por_playa = {}
    for f in filas:
        pid = PLAYAS_AGUA.get(_norm(f.get("playa")))
        if not pid or (f.get("tipo") or "").strip().lower() != "representativo":
            continue
        ent = _num(f.get("enterococos"))
        if ent is None or not f.get("fecha_muestra"):
            continue
        try:
            fecha = _fecha_local(f["fecha_muestra"])
        except ValueError:
            continue
        por_playa.setdefault(pid, []).append((fecha, ent, f))
    elegidas = {}
    for pid, lista in por_playa.items():
        ultimo_dia = max(x[0].date() for x in lista)
        del_dia = [x for x in lista if x[0].date() == ultimo_dia]
        elegidas[pid] = max(del_dia, key=lambda x: (x[1], x[0]))
    return elegidas


def parsear_agua(texto_agua, texto_media):
    """Dos CSV -> {playa_id: {fecha, enterococos, media_5, supera, cianobacterias, temp}}."""
    filas = list(csv.DictReader(io.StringIO(texto_agua)))
    if not filas:
        raise ValueError("CSV de agua vacio")
    medias = {}
    for f in csv.DictReader(io.StringIO(texto_media)):
        pid = PLAYAS_AGUA.get(_norm(f.get("playa")))
        mg = _num(f.get("mg5"))
        if not pid or mg is None or not f.get("fecha_hasta"):
            continue
        clave = (f["fecha_hasta"], mg)          # la mas nueva; empate: la peor
        if pid not in medias or clave > medias[pid]:
            medias[pid] = clave
    salida = {}
    for pid, (fecha, ent, f) in elegir_muestras(filas).items():
        media = round(medias[pid][1], 1) if pid in medias else None
        salida[pid] = {
            "fecha": fecha.isoformat(timespec="seconds"),
            "enterococos": ent,
            "media_5": media,
            "supera": ent > 500 or (media is not None and media > 200),
            "cianobacterias": (f.get("cianobacterias") or "").strip() or None,
            "temp": _num(f.get("temperatura")),
        }
    return salida


# ------------------------------------------------------------------ parseo: clima
ACTUAL = "temperature_2m,apparent_temperature,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,uv_index,precipitation,weather_code"
HORARIO = "temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,uv_index,precipitation_probability,precipitation,weather_code"


def url_clima(zonas):
    """zonas: [{id, punto:[lon, lat]}] -> URL de Open-Meteo con un punto por zona."""
    q = {"latitude": ",".join(str(z["punto"][1]) for z in zonas),
         "longitude": ",".join(str(z["punto"][0]) for z in zonas),
         "current": ACTUAL, "hourly": HORARIO, "timezone": "America/Montevideo",
         "past_days": 1, "forecast_days": 7}
    return URL_CLIMA + "?" + urlencode(q, safe=",")


def _hora_local(s):
    """Open-Meteo da horas locales sin zona ('2026-12-18T21:00'): se les pone -03:00."""
    return datetime.fromisoformat(s).replace(tzinfo=UY).isoformat(timespec="seconds")


def parsear_clima(obj, zonas):
    if isinstance(obj, (bytes, str)):
        obj = json.loads(obj)
    if isinstance(obj, dict):
        if obj.get("error"):
            raise ValueError(f"Open-Meteo: {obj.get('reason')}")
        obj = [obj]
    if len(obj) != len(zonas):
        raise ValueError("Open-Meteo devolvio otra cantidad de puntos")
    salida = {}
    for z, d in zip(zonas, obj):
        c, h = d["current"], d["hourly"]
        actual = {"temp": c.get("temperature_2m"), "sensacion": c.get("apparent_temperature"),
                  "viento": c.get("wind_speed_10m"), "rafagas": c.get("wind_gusts_10m"),
                  "viento_dir": c.get("wind_direction_10m"), "nubes": c.get("cloud_cover"),
                  "uv": c.get("uv_index"), "lluvia_mm": c.get("precipitation"), "codigo": c.get("weather_code")}
        horas = []
        for i, t in enumerate(h["time"]):
            horas.append({"t": _hora_local(t), "temp": h["temperature_2m"][i], "viento": h["wind_speed_10m"][i],
                          "viento_dir": h["wind_direction_10m"][i], "nubes": h["cloud_cover"][i],
                          "uv": h["uv_index"][i], "lluvia_prob": h["precipitation_probability"][i],
                          "lluvia_mm": h["precipitation"][i], "codigo": h["weather_code"][i]})
        salida[z["id"]] = {"actual": actual, "horas": horas}
    return {"zonas": salida}


# ------------------------------------------------------------------ una fuente
class Fuente:
    """Una fuente con su hilo. `obtener()` pide y parsea (y puede lanzar); `al_exito(datos, ahora)` anota el historial."""

    def __init__(self, id, nombre, url, intervalo, obtener, dir_cache, historial=None, al_exito=None):
        self.id, self.nombre, self.url, self.intervalo = id, nombre, url, intervalo
        self.obtener, self.historial, self.al_exito = obtener, historial, al_exito
        self.ruta_cache = os.path.join(str(dir_cache), f"{id}.json") if dir_cache else None
        self._lock = threading.Lock()
        self._datos = None
        self._actualizado = None
        self._ok = False
        self._error = None
        self._fallos = 0
        self._parar = threading.Event()
        self._hilo = None
        self._cargar_cache()

    # --- cache en disco
    def _cargar_cache(self):
        if not self.ruta_cache or not os.path.exists(self.ruta_cache):
            return
        try:
            with open(self.ruta_cache, encoding="utf-8") as f:
                c = json.load(f)
            self._datos = c["datos"]
            self._actualizado = datetime.fromisoformat(c["actualizado"])
        except Exception as e:  # cache rota: se ignora, se vuelve a pedir
            log(self.id, "cache ilegible:", e)

    def _guardar_cache(self):
        if not self.ruta_cache:
            return
        os.makedirs(os.path.dirname(self.ruta_cache), exist_ok=True)
        tmp = self.ruta_cache + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"actualizado": self._actualizado.isoformat(), "datos": self._datos}, f, ensure_ascii=False)
        os.replace(tmp, self.ruta_cache)

    # --- estado
    def snapshot(self):
        with self._lock:
            return {"datos": self._datos, "actualizado": self._actualizado, "ok": self._ok, "error": self._error}

    def meta(self):
        s = self.snapshot()
        return {"id": self.id, "nombre": self.nombre,
                "actualizado": s["actualizado"].astimezone(UY).isoformat(timespec="seconds") if s["actualizado"] else None,
                "ok": s["ok"], "url": self.url}

    # --- un ciclo
    def refrescar(self, ahora=None):
        """Pide la fuente una vez. Devuelve True si salio bien. Nunca lanza."""
        try:
            datos = self.obtener()
            exito, error = True, None
        except Exception as e:
            datos, exito, error = None, False, f"{type(e).__name__}: {e}"
        ahora = ahora or datetime.now(timezone.utc)   # la hora de la lectura es cuando termino el pedido
        with self._lock:
            if exito:
                self._datos, self._actualizado, self._ok, self._error = datos, ahora, True, None
                self._fallos = 0
            else:
                self._ok, self._error = False, error
                self._fallos += 1
            if exito:
                try:
                    self._guardar_cache()
                except Exception as e:
                    log(self.id, "no pude guardar la cache:", e)
        if exito and self.al_exito:
            try:
                self.al_exito(datos, ahora)
            except Exception as e:
                log(self.id, "historial fallo:", e)
        if self.historial:
            try:
                self.historial.registrar_lectura(utc_iso(ahora), self.id, exito, error)
            except Exception as e:
                log(self.id, "no pude anotar la lectura:", e)
        if not exito:
            log(self.id, "fallo:", error)
        return exito

    def _espera(self):
        if self._fallos == 0:
            return self.intervalo
        return min(self.intervalo, 60 * 2 ** (self._fallos - 1))   # reintenta antes: 1, 2, 4 min...

    def _correr(self):
        while not self._parar.is_set():
            self.refrescar()
            if self._parar.wait(self._espera()):
                break

    def iniciar(self):
        self._hilo = threading.Thread(target=self._correr, name=f"fuente-{self.id}", daemon=True)
        self._hilo.start()

    def parar(self):
        self._parar.set()


def crear_fuentes(base, historial, dir_cache):
    """Las tres fuentes reales. `base` es datos/playas_base.json."""
    zonas = base["zonas"]

    def obtener_banderas():
        return parsear_casillas(descargar(URL_CASILLAS, timeout=15))

    def obtener_agua():
        a = descargar(URL_AGUA, timeout=45).decode("utf-8-sig")
        m = descargar(URL_MEDIA, timeout=30).decode("utf-8-sig")
        return parsear_agua(a, m)

    def obtener_clima():
        return parsear_clima(descargar(url_clima(zonas), timeout=20), zonas)

    def anotar_banderas(datos, ahora):
        n = historial.registrar_casillas(utc_iso(ahora), datos)
        if n:
            log(f"historial: {n} casilla(s) con cambios")

    def anotar_clima(datos, ahora):
        historial.registrar_clima(ahora, datos["zonas"])

    return {
        "banderas": Fuente("banderas", "Banderas (Intendencia)", URL_CASILLAS, INTERVALO_BANDERAS,
                           obtener_banderas, dir_cache, historial, anotar_banderas),
        "agua": Fuente("agua", "Calidad de agua (Intendencia)", URL_AGUA, INTERVALO_AGUA,
                       obtener_agua, dir_cache, historial),
        "clima": Fuente("clima", "Clima (Open-Meteo)", URL_CLIMA, INTERVALO_CLIMA,
                        obtener_clima, dir_cache, historial, anotar_clima),
    }
