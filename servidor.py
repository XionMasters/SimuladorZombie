"""Servidor local del simulador. Solo usa la biblioteca estándar de Python.

Sirve la página y hace de intermediario con OpenStreetMap, guardando cada
mapa en la carpeta "mapas" para no volver a pedirlo.
"""
import hashlib
import json
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import ia

BASE = Path(__file__).resolve().parent
CACHE = BASE / "mapas"
AGENTE = "SimuladorBrote/1.0 (uso local)"
OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
ESTATICOS = {"/", "/index.html", "/estilo.css", "/motor.js", "/mapa.js", "/app.js",
             "/historias.html", "/historias.js", "/ia.js", "/elenco.js", "/casa.js", "/relatos.js", "/sonido.js", "/vista.js", "/historias.css"}
candado = threading.Lock()


def pedir(url, datos=None, espera=90):
    req = urllib.request.Request(url, data=datos, headers={"User-Agent": AGENTE, "Accept-Language": "es"})
    with urllib.request.urlopen(req, timeout=espera) as r:
        return r.read()


def con_cache(clave, obtener):
    archivo = CACHE / (hashlib.sha256(clave.encode()).hexdigest()[:20] + ".json")
    with candado:
        if archivo.exists():
            return archivo.read_bytes()
        crudo = obtener()
        CACHE.mkdir(exist_ok=True)
        temporal = archivo.with_suffix(".tmp")
        temporal.write_bytes(crudo)
        temporal.replace(archivo)
        return crudo


def buscar(q):
    def obtener():
        url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
            {"format": "jsonv2", "limit": 6, "q": q})
        filas = json.loads(pedir(url, espera=20))
        time.sleep(1)  # la política de Nominatim pide un máximo de 1 consulta por segundo
        return json.dumps([
            {"nombre": f["display_name"], "lat": float(f["lat"]), "lon": float(f["lon"])} for f in filas
        ]).encode()
    return con_cache("buscar:" + q.strip().lower(), obtener)


def mapa(lat, lon, radio):
    zona = f"(around:{radio},{lat:.5f},{lon:.5f})"
    calles = ("motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|"
              "pedestrian|service|path|track|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link")
    consulta = f"""[out:json][timeout:80];(
way{zona}[highway~"^({calles})$"][service!="parking_aisle"][service!="driveway"];
way{zona}[building];
way{zona}[natural=water];relation{zona}[natural=water];
way{zona}[waterway~"^(river|canal|stream)$"];
way{zona}[leisure~"^(park|garden|pitch)$"];
node{zona}[amenity~"^(police|hospital|clinic|doctors|pharmacy|school|kindergarten|place_of_worship)$"];
way{zona}[amenity~"^(police|hospital|clinic|school|place_of_worship)$"];
node{zona}[shop~"^(supermarket|convenience|greengrocer|butcher|bakery|general|hardware|doityourself|weapons|hunting)$"];
);out body geom;"""

    def obtener():
        errores = []
        for servidor in OVERPASS:
            try:
                crudo = pedir(servidor, urllib.parse.urlencode({"data": consulta}).encode())
                respuesta = json.loads(crudo)
                if respuesta.get("remark") and not respuesta.get("elements"):
                    raise ValueError(respuesta["remark"])
                return crudo
            except (OSError, ValueError) as e:
                errores.append(f"{urllib.parse.urlparse(servidor).hostname}: {e}")
        raise RuntimeError("Los servidores de OpenStreetMap no respondieron. " + " | ".join(errores))
    return con_cache("v1:" + consulta, obtener)


class Manejador(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(BASE), **k)

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def responder(self, codigo, cuerpo):
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def propio(self):
        # Solo atiende a esta página: otro sitio abierto en el navegador no puede usar la IA configurada.
        puerto = self.server.server_address[1]
        hosts = {f"localhost:{puerto}", f"127.0.0.1:{puerto}"}
        origen = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origen is None or origen in {"http://" + h for h in hosts})

    def do_POST(self):
        largo = self.headers.get("Content-Length", "")
        if not self.propio() or self.headers.get("Content-Type", "").split(";")[0] != "application/json" or not largo.isdigit() or int(largo) > 60_000:
            self.close_connection = True
            return self.send_error(403)
        try:
            d = json.loads(self.rfile.read(int(largo)))
            if not isinstance(d, dict):
                raise ValueError("se esperaba un objeto")
            if self.path == "/api/ia/guardar":
                c = ia.armar(d)
                prueba = ia.probar(c)  # solo se guarda si funciona
                ia.guardar(c)
                r = {**ia.publica(c), "prueba": prueba}
            elif self.path == "/api/ia/borrar":
                ia.borrar()
                r = ia.publica()
            elif self.path == "/api/ia/modelos":
                r = {"modelos": ia.modelos_locales(d.get("url"))}
            elif self.path == "/api/ia/decidir":
                r = ia.decidir(d)
            else:
                return self.send_error(404)
            self.responder(200, json.dumps(r).encode())
        except ValueError as e:
            self.responder(400, json.dumps({"error": str(e)}).encode())
        except (ia.ErrorIA, OSError) as e:
            self.responder(502, json.dumps({"error": str(e)}).encode())

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if not u.path.startswith("/api/"):
            if u.path not in ESTATICOS:
                return self.send_error(404)
            return super().do_GET()
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            if u.path == "/api/buscar":
                self.responder(200, buscar(q["q"][:120]))
            elif u.path == "/api/ia":
                if not self.propio():
                    return self.send_error(403)
                self.responder(200, json.dumps(ia.publica()).encode())
            elif u.path == "/api/mapa":
                lat, lon, radio = float(q["lat"]), float(q["lon"]), int(q["radio"])
                if not (-90 <= lat <= 90 and -180 <= lon <= 180 and 200 <= radio <= 2000):
                    raise ValueError("Ubicación o radio fuera de rango")
                self.responder(200, mapa(lat, lon, radio))
            else:
                self.send_error(404)
        except (KeyError, ValueError) as e:
            self.responder(400, json.dumps({"error": f"Pedido inválido: {e}"}).encode())
        except (OSError, RuntimeError) as e:
            self.responder(502, json.dumps({"error": str(e)}).encode())


class Servidor(ThreadingHTTPServer):
    # De fábrica admite 5 conexiones en espera: el navegador pide más archivos juntos y Windows rechaza el resto.
    request_queue_size = 128


if __name__ == "__main__":
    puerto = int(next((a for a in sys.argv[1:] if a.isdigit()), 8130))
    servidor = Servidor(("127.0.0.1", puerto), Manejador)
    url = f"http://localhost:{puerto}/historias.html"
    print(f"Simulador en {url}  (Ctrl+C para cerrar)", flush=True)
    if "--sin-navegador" not in sys.argv:
        webbrowser.open(url)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
