"""Eventos grandes cerca de la costa y los parques, y la prueba de la estimación de parques contra las marcas.

Lo corre GitHub cada 6 horas junto con el agua. Escribe datos/eventos.json y datos/parques.json; si algo falla deja lo
que había. Los eventos salen de La Gestoría Cultural (enlaza a la fuente de cada uno); acá solo quedan nombre, hora y enlace.
"""
import json
import re
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
UY = timezone(timedelta(hours=-3))
URL_EVENTOS = "https://lagestoriacultural.uy/eventos.json"
# Solo lugares abiertos o muy grandes: un bar o un teatro chico no cambia cuánta gente hay en la zona.
LUGARES = {"teatro-de-verano": ("Teatro de Verano", [-56.1686, -34.9177]), "estadio-centenario": ("Estadio Centenario", [-56.1528, -34.8946]),
           "sitio-parque-roosevelt": ("Sitio, Parque Roosevelt", [-56.0218, -34.8591]), "rural-del-prado": ("Rural del Prado", [-56.2049, -34.8613]),
           "antel-arena": ("Antel Arena", [-56.1535, -34.8630]), "rambla-de-punta-carretas-montevideo": ("Rambla de Punta Carretas", [-56.1505, -34.9218]),
           "rambla-club-de-golf": ("Rambla, Club de Golf", [-56.1659, -34.9257])}
TIPOS = {"musica", "fiesta", "carnaval", "festival", "deporte", "feria", "humor"}
DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
DIAS_ADELANTE = 30
# La estimación de los parques se muestra recién cuando pasa todo esto. Acertar "o errar por uno" solo no alcanza: con
# cuatro niveles, decir siempre "poca gente" ya pasa. Por eso también tiene que ganarle a repetir el nivel más común.
MARCAS_MIN, PARQUES_MIN, A_UNO_MIN, JUSTO_MIN = 30, 5, .8, .5
NIVELES = (.25, .5, .75)      # los mismos de web/lugares.js


def bajar(url, cuerpo=None, cabeceras=None):
    req = urllib.request.Request(url, cuerpo, {"User-Agent": "beach-map/0.1", **(cabeceras or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read(20_000_000))


def armar_eventos(crudo, ahora):
    """Un evento por lugar y día; si hay varios, el de más tarde y cuántos más hay."""
    desde, hasta = ahora.astimezone(UY).date(), ahora.astimezone(UY).date() + timedelta(DIAS_ADELANTE)
    por = {}
    for e in crudo["eventos"]:
        if e.get("lugar_id") not in LUGARES or e.get("categoria") not in TIPOS or e.get("suspendido"):
            continue
        titulo = re.sub(r"\s+", " ", str(e.get("titulo") or "")).strip()[:90]
        enlaces = [x.get("url") for x in (e.get("entradas") or []) + (e.get("fuentes") or []) if str(x.get("url") or "").startswith("https://")]
        funciones = e.get("funciones") or []
        if len({f["inicio"][:10] for f in funciones}) > 10:      # una muestra de todos los días no es una noche de mucha gente
            continue
        for f in funciones:
            t = datetime.fromisoformat(f["inicio"]).astimezone(UY)
            if titulo and desde <= t.date() <= hasta and not f.get("cancelada"):
                m = None if f.get("sin_hora") or (t.hour, t.minute) == (0, 0) else t.hour * 60 + t.minute
                por.setdefault((e["lugar_id"], t.date()), []).append((-1 if m is None else m, -len(titulo), titulo, enlaces[0] if enlaces else None))
    out = []
    for (lugar, dia), xs in sorted(por.items(), key=lambda x: (x[0][1], x[0][0])):
        m, _, titulo, url = max(xs, key=lambda x: (x[0], x[1], x[2]))
        otras = len({x[0] for x in xs}) - 1
        nombre, donde = LUGARES[lugar]
        hora = f" a las {m // 60:02}:{m % 60:02}" if m >= 0 else ". No sabemos la hora"
        out.append({"id": f"ev-{lugar}-{dia}"[:60], "nombre": titulo, "detalle": nombre, "lugar": donde, "fechas": {dia.isoformat(): [m if m >= 0 else None, None]},
                    "cuando": f"{DIAS[dia.weekday()].capitalize()} {dia.day}{hora}" + (" (hay más funciones ese día)" if otras else ""),
                    "fuente": "La Gestoría Cultural", "url": url or "https://lagestoriacultural.uy/"})
    return out


def evaluar(marcas, parques):
    """Compara lo marcado con lo estimado en ese momento. Cada persona cuenta una vez por parque y por día."""
    unicas = {}
    for m in sorted(marcas, key=lambda m: m["hora"]):
        if m["playa"] in parques and m.get("indice") is not None:
            dia = (datetime.fromisoformat(m["hora"].replace("Z", "+00:00")) - timedelta(hours=3)).date()
            unicas[m["quien"], m["playa"], dia] = (m["nivel"], 1 + sum(m["indice"] > t for t in NIVELES))
    n, cuantos = len(unicas), len({k[1] for k in unicas})
    if not n:
        return {"marcas": 0, "parques": 0, "aprobado": False}
    v = list(unicas.values())
    justo, uno = sum(a == b for a, b in v) / n, sum(abs(a - b) <= 1 for a, b in v) / n
    comun = Counter(a for a, _ in v).most_common(1)[0][1] / n
    return {"marcas": n, "parques": cuantos, "justo": round(justo, 2), "a_uno": round(uno, 2), "nivel_mas_comun": round(comun, 2),
            "aprobado": n >= MARCAS_MIN and cuantos >= PARQUES_MIN and uno >= A_UNO_MIN and justo >= JUSTO_MIN and justo > comun}


def leer_marcas():
    cfg = json.loads(re.search(r"\{.*\}", (RAIZ / "config.js").read_text("utf-8")).group())
    return bajar(cfg["nube"]["url"] + "/rest/v1/rpc/marcas_recientes", b"{}", {"apikey": cfg["nube"]["clave"], "Content-Type": "application/json"})


def main():
    fallo, ahora = False, datetime.now(UY)
    parques = {x["id"] for x in json.loads((RAIZ / "geo" / "lugares.json").read_text("utf-8"))["lugares"] if x.get("gente", {}).get("tipo") == "prueba"}
    for nombre, hacer in (("eventos", lambda: {"eventos": armar_eventos(bajar(URL_EVENTOS), ahora)}), ("parques", lambda: evaluar(leer_marcas(), parques))):
        salida = RAIZ / "datos" / f"{nombre}.json"
        try:
            d = hacer()
            previo = json.loads(salida.read_text("utf-8")) if salida.exists() else {}
            if {k: v for k, v in previo.items() if k != "actualizado"} != d:     # sin cambios no hay commit
                salida.parent.mkdir(exist_ok=True)
                salida.write_text(json.dumps({"actualizado": ahora.isoformat(timespec="seconds"), **d}, ensure_ascii=False, separators=(",", ":")), "utf-8")
            print(nombre, len(d["eventos"]) if "eventos" in d else d)
        except Exception as e:
            print(nombre, "falló:", e, file=sys.stderr)
            fallo = True
    return fallo


if __name__ == "__main__":
    sys.exit(main())
