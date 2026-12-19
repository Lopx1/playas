"""Resume los CSV de calidad de agua (2,3 MB) en datos/agua.json (unos KB). Lo corre GitHub cada 6 horas.

De paso lee las marcas: un proyecto gratis de Supabase se pausa si nadie lo usa por una semana.
"""
import json
import re
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

from playas.fuentes import UY, URL_AGUA, URL_MEDIA, descargar, parsear_agua

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / "datos" / "agua.json"


def tocar_marcas():
    cfg = json.loads(re.search(r"\{.*\}", (RAIZ / "config.js").read_text("utf-8")).group())
    if not cfg.get("nube"):
        return
    req = urllib.request.Request(cfg["nube"]["url"] + "/rest/v1/rpc/marcas_recientes", b"{}",
                                 {"apikey": cfg["nube"]["clave"], "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        print("marcas:", len(json.load(r)))


def main():
    fallo = False
    try:
        datos = parsear_agua(descargar(URL_AGUA, timeout=60).decode("utf-8-sig"),
                             descargar(URL_MEDIA, timeout=60).decode("utf-8-sig"))
        ok = True
    except Exception as e:
        print("agua falló:", e, file=sys.stderr)
        fallo, ok, datos = True, False, None
    previo = json.loads(SALIDA.read_text("utf-8")) if SALIDA.exists() else {"actualizado": None, "datos": {}}
    nuevo = {"actualizado": datetime.now(UY).isoformat(timespec="seconds") if ok else previo["actualizado"],
             "ok": ok, "datos": datos if ok else previo["datos"]}
    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA.write_text(json.dumps(nuevo, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print("playas con muestra:", len(nuevo["datos"]))
    try:
        tocar_marcas()
    except Exception as e:
        print("marcas falló:", e, file=sys.stderr)
        fallo = True
    return fallo


if __name__ == "__main__":
    sys.exit(main())
