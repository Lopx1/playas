"""Historial en SQLite (datos/historial.db, modo WAL). Es lo mas valioso: la ocupacion no se puede recuperar despues.

Tablas:
  casillas : una fila por casilla SOLO cuando algo cambia respecto de la ultima lectura de esa casilla.
  clima    : una fila por zona y por hora.
  reportes : lo que marca alguien que está en la playa, con la estimación original de ese momento.
  lecturas : una fila por consulta a cada fuente (hora y ok), para distinguir "no cambio" de "estaba apagado".
Las horas se guardan en UTC, ISO 8601 con Z.
"""
import json
import sqlite3
import threading
from datetime import datetime, timezone

ESQUEMA = """
CREATE TABLE IF NOT EXISTS casillas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hora TEXT NOT NULL,
  casilla TEXT NOT NULL,
  playa TEXT,
  sanitaria TEXT,
  causa TEXT,
  bandera TEXT,
  occupation_index INTEGER,
  occupation_desc TEXT,
  exp_bandera TEXT,
  exp_sanitaria TEXT,
  exp_ocupacion TEXT,
  crudo TEXT
);
CREATE INDEX IF NOT EXISTS ix_casillas ON casillas (casilla, hora);
CREATE TABLE IF NOT EXISTS clima (
  hora TEXT NOT NULL,
  zona TEXT NOT NULL,
  temp REAL, sensacion REAL, viento REAL, rafagas REAL, viento_dir REAL,
  nubes REAL, uv REAL, lluvia_mm REAL, codigo INTEGER,
  PRIMARY KEY (hora, zona)
);
CREATE TABLE IF NOT EXISTS lecturas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hora TEXT NOT NULL,
  fuente TEXT NOT NULL,
  ok INTEGER NOT NULL,
  error TEXT
);
CREATE TABLE IF NOT EXISTS reportes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hora TEXT NOT NULL,
  playa TEXT NOT NULL,
  nivel INTEGER NOT NULL,
  quien TEXT NOT NULL,
  indice REAL,
  demanda REAL
);
CREATE INDEX IF NOT EXISTS ix_reportes ON reportes (playa, hora);
CREATE INDEX IF NOT EXISTS ix_lecturas ON lecturas (fuente, hora);
"""

# Campos de la casilla que se comparan para decidir si hubo cambio (todo menos la hora)
CAMPOS = ("playa", "sanitaria", "causa", "bandera", "occupation_index", "occupation_desc",
          "exp_bandera", "exp_sanitaria", "exp_ocupacion")


def utc_iso(d=None):
    d = d or datetime.now(timezone.utc)
    return d.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _fila_casilla(c):
    """Casilla parseada -> valores comparables (todos texto/entero, estables)."""
    return {
        "playa": c.get("playa"),
        "sanitaria": "true" if c.get("sanitaria") else "false",
        "causa": c.get("causa"),
        "bandera": c.get("bandera_cruda"),
        "occupation_index": c.get("ocupacion"),
        "occupation_desc": c.get("ocupacion_desc"),
        "exp_bandera": c.get("exp_bandera"),
        "exp_sanitaria": c.get("exp_sanitaria"),
        "exp_ocupacion": c.get("exp_ocupacion"),
    }


class Historial:
    def __init__(self, ruta):
        self.ruta = str(ruta)
        self._lock = threading.Lock()
        self.db = sqlite3.connect(self.ruta, check_same_thread=False, timeout=30)
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA synchronous=NORMAL")
        self.db.executescript(ESQUEMA)
        self.db.commit()
        self._ultima = {}   # casilla -> ultimos valores guardados
        for fila in self.db.execute(
                "SELECT casilla, " + ", ".join(CAMPOS) + " FROM casillas "
                "WHERE id IN (SELECT MAX(id) FROM casillas GROUP BY casilla)"):
            self._ultima[fila[0]] = dict(zip(CAMPOS, fila[1:]))

    def cerrar(self):
        with self._lock:
            self.db.close()

    def registrar_casillas(self, hora, casillas):
        """Guarda solo las casillas que cambiaron. Devuelve cuantas filas nuevas escribio."""
        hora = hora if isinstance(hora, str) else utc_iso(hora)
        nuevas = 0
        with self._lock:
            for c in casillas:
                cid = c.get("id")
                valores = _fila_casilla(c)
                if self._ultima.get(cid) == valores:
                    continue
                self.db.execute(
                    "INSERT INTO casillas (hora, casilla, " + ", ".join(CAMPOS) + ", crudo) VALUES (?,?,"
                    + ",".join("?" * len(CAMPOS)) + ",?)",
                    (hora, cid, *[valores[k] for k in CAMPOS], json.dumps(c, ensure_ascii=False)))
                self._ultima[cid] = valores
                nuevas += 1
            self.db.commit()
        return nuevas

    def registrar_clima(self, hora, zonas):
        """Una fila por zona y por hora (la primera lectura de cada hora gana). zonas = {zona: {actual:{...}}}."""
        d = hora if isinstance(hora, datetime) else datetime.fromisoformat(hora.replace("Z", "+00:00"))
        h = utc_iso(d.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0))
        nuevas = 0
        with self._lock:
            for zona, z in zonas.items():
                a = (z or {}).get("actual")
                if not a:
                    continue
                cur = self.db.execute(
                    "INSERT OR IGNORE INTO clima (hora, zona, temp, sensacion, viento, rafagas, viento_dir, nubes, uv, lluvia_mm, codigo)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (h, zona, a.get("temp"), a.get("sensacion"), a.get("viento"), a.get("rafagas"),
                     a.get("viento_dir"), a.get("nubes"), a.get("uv"), a.get("lluvia_mm"), a.get("codigo")))
                nuevas += cur.rowcount
            self.db.commit()
        return nuevas

    def registrar_lectura(self, hora, fuente, ok, error=None):
        hora = hora if isinstance(hora, str) else utc_iso(hora)
        with self._lock:
            self.db.execute("INSERT INTO lecturas (hora, fuente, ok, error) VALUES (?,?,?,?)",
                            (hora, fuente, 1 if ok else 0, (error or None) and str(error)[:300]))
            self.db.commit()

    def guardar_reporte(self, hora, playa, nivel, quien, indice=None, demanda=None, reemplaza_desde=None):
        """Guarda un reporte. Si la misma persona marcó esa playa desde `reemplaza_desde`, lo corrige. Nivel 0 lo borra."""
        hora = hora if isinstance(hora, str) else utc_iso(hora)
        with self._lock, self.db:
            if reemplaza_desde is not None:
                self.db.execute("DELETE FROM reportes WHERE playa=? AND quien=? AND hora>=?",
                                (playa, quien, utc_iso(reemplaza_desde)))
            if nivel:
                self.db.execute("INSERT INTO reportes (hora, playa, nivel, quien, indice, demanda) VALUES (?,?,?,?,?,?)",
                                (hora, playa, nivel, quien, indice, demanda))

    def reportes(self):
        """{playa: [reportes en orden]}"""
        out = {}
        with self._lock:
            for h, p, n, q, i, d in self.db.execute(
                    "SELECT hora, playa, nivel, quien, indice, demanda FROM reportes ORDER BY hora, id"):
                out.setdefault(p, []).append({"hora": h, "nivel": n, "quien": q, "indice": i, "demanda": d})
        return out

    def contar(self, tabla):
        if tabla not in ("casillas", "clima", "lecturas", "reportes"):
            raise ValueError(tabla)
        with self._lock:
            return self.db.execute(f"SELECT COUNT(*) FROM {tabla}").fetchone()[0]
