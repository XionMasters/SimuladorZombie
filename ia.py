"""Conexión con la IA que maneja personajes. Solo biblioteca estándar.

La configuración queda en "ia.json", en esta carpeta: Git la ignora, el
servidor no la publica y la clave nunca vuelve al navegador.
"""
import json
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ARCHIVO = Path(__file__).resolve().parent / "ia.json"
BASES = {"claude": "https://api.anthropic.com", "compatible": "https://api.openai.com/v1", "ollama": "http://127.0.0.1:11434"}  # con "localhost", Windows suma dos segundos por consulta
MODELOS = {"claude": "claude-opus-5-6", "compatible": "", "ollama": ""}
CAMPOS = ("tipo", "url", "modelo", "clave")
candado = threading.Lock()


class ErrorIA(Exception):
    pass


class SinRedirecciones(urllib.request.HTTPRedirectHandler):
    # Una redirección se llevaría la clave a otro sitio.
    def redirect_request(self, *a, **k):
        return None


abridor = urllib.request.build_opener(SinRedirecciones)


def leer():
    try:
        d = json.loads(ARCHIVO.read_text(encoding="utf-8"))
        return {k: str(d.get(k, "")) for k in CAMPOS} if d.get("tipo") in BASES else None
    except (OSError, ValueError, AttributeError):
        return None


def publica(c=None):
    """Lo que puede ver el navegador: todo menos la clave."""
    c = c or leer()
    if not c:
        return {"tipo": None, "bases": BASES, "modelos": MODELOS}
    return {"tipo": c["tipo"], "url": c["url"], "modelo": c["modelo"], "tieneClave": bool(c["clave"]), "bases": BASES, "modelos": MODELOS}


def armar(d):
    """Valida lo que llega de la pantalla. Una clave vacía conserva la guardada solo para el mismo destino."""
    tipo = d.get("tipo")
    if tipo not in BASES:
        raise ValueError("Elegí qué IA usar.")
    url = BASES["claude"] if tipo == "claude" else (str(d.get("url") or "").strip() or BASES[tipo]).rstrip("/")
    u = urllib.parse.urlparse(url)
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.query or u.fragment:
        raise ValueError("La dirección del servicio no es válida.")
    modelo, clave = str(d.get("modelo") or "").strip()[:200], str(d.get("clave") or "").strip()
    if not modelo:
        raise ValueError("Falta el nombre del modelo.")
    if len(clave) > 1000 or not re.fullmatch(r"[\x21-\x7e]*", clave):
        raise ValueError("La clave tiene caracteres que no corresponden. Copiala de nuevo.")
    antes = leer()
    if tipo == "ollama":
        clave = ""
    elif not clave and antes and (antes["tipo"], antes["url"]) == (tipo, url):
        clave = antes["clave"]
    if tipo == "claude" and not clave:
        raise ValueError("Falta la clave.")
    if clave and u.scheme != "https" and u.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError("Para mandar una clave, la dirección tiene que empezar con https.")
    return {"tipo": tipo, "url": url, "modelo": modelo, "clave": clave}


def guardar(c):
    with candado:
        tmp = ARCHIVO.with_suffix(".tmp")
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(c, f, ensure_ascii=False, indent=1)
        tmp.replace(ARCHIVO)


def borrar():
    ARCHIVO.unlink(missing_ok=True)


def pedir(url, cuerpo=None, cabeceras=None, espera=60):
    datos = None if cuerpo is None else json.dumps(cuerpo, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=datos, headers={"Content-Type": "application/json", "User-Agent": "SimuladorBrote/1.0", **(cabeceras or {})})
    try:
        with abridor.open(req, timeout=espera) as r:
            return json.loads(r.read(4_000_000))
    except urllib.error.HTTPError as e:
        try:
            d = json.loads(e.read(100_000))
            d = d.get("error", d) if isinstance(d, dict) else d
            detalle = str(d.get("message", d) if isinstance(d, dict) else d)[:300]
        except (ValueError, OSError):
            detalle = ""
        clave = next((v.removeprefix("Bearer ") for k, v in (cabeceras or {}).items() if k in ("x-api-key", "Authorization")), "")
        if clave:
            detalle = detalle.replace(clave, "…")
        texto = {401: "La clave no es válida.", 402: "La cuenta no tiene saldo.", 403: "La clave no tiene permiso para usar este modelo.", 404: "No se encontró el modelo o la dirección.",
                 429: "El servicio pide esperar: demasiadas consultas o sin saldo."}.get(e.code, f"El servicio respondió con un error ({e.code}).")
        err = ErrorIA(f"{texto} {detalle}".strip())
        err.codigo = e.code
        raise err from None
    except ValueError:
        raise ErrorIA("El servicio respondió algo que no se pudo leer.") from None
    except TimeoutError:
        raise ErrorIA("La IA tardó demasiado en responder.") from None
    except OSError as e:
        razon = getattr(e, "reason", e)
        if isinstance(razon, TimeoutError):
            raise ErrorIA("La IA tardó demasiado en responder.") from None
        raise ErrorIA("No se pudo conectar. " + ("¿Ollama está abierto?" if ":11434" in url else "Revisá la dirección y tu conexión.")) from None


def modelos_locales(url):
    c = armar({"tipo": "ollama", "url": url, "modelo": "x"})
    d = pedir(c["url"] + "/api/tags", espera=5)
    return sorted(str(m["name"]) for m in d.get("models", []) if isinstance(m, dict) and m.get("name"))


def esquema(ids):
    return {"type": "object", "properties": {
        "pienso": {"type": "string", "description": "Lo que piensa el personaje, en primera persona. Una o dos frases cortas."},
        "opcion": {"type": "string", "enum": ids},
        "digo": {"type": "string", "description": "Lo que dice en voz alta, sin comillas y con menos de 20 palabras. Vacío si no dice nada."}},
        "required": ["pienso", "opcion", "digo"], "additionalProperties": False}


def consultar(c, sistema, mensaje, ids):
    forma = esquema(ids)
    if c["tipo"] == "claude":
        cuerpo = {"model": c["modelo"], "max_tokens": 4000, "system": sistema, "messages": [{"role": "user", "content": mensaje}],
                  "output_config": {"format": {"type": "json_schema", "schema": forma}}}
        cab = {"x-api-key": c["clave"], "anthropic-version": "2026-10-21"}
        if "haiku-4" not in c["modelo"]:
            cuerpo["output_config"]["effort"] = "low"
        # Si el filtro de seguridad rechaza una escena, responde otro modelo en el mismo pedido.
        if re.match(r"claude-(opus-5|sonnet-5-[56]|fable-5-[12])", c["modelo"]):
            cuerpo["fallbacks"] = "default"
            cab["anthropic-beta"] = "server-side-fallback-2026-07-01"
        r = pedir(c["url"] + "/v1/messages", cuerpo, cab)
        if r.get("stop_reason") != "end_turn":
            raise ErrorIA({"refusal": "La IA no quiso responder a esta escena.", "max_tokens": "La respuesta quedó cortada."}.get(r.get("stop_reason"), "La IA no respondió con el formato pedido."))
        texto = next((b.get("text", "") for b in reversed(r.get("content") or []) if b.get("type") == "text"), "")
        u = r.get("usage") or {}
        tokens = sum(u.get(k) or 0 for k in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"))
    else:
        pide = mensaje + '\n\nRespondé solo con un objeto JSON con "pienso", "opcion" y "digo". "opcion" tiene que ser una de estas: ' + ", ".join(ids) + "."
        ms = [{"role": "system", "content": sistema}, {"role": "user", "content": pide}]
        if c["tipo"] == "ollama":
            url, cab, espera = c["url"] + "/api/chat", {}, 180  # la primera vez carga el modelo en memoria
            cuerpo, extra = {"model": c["modelo"], "messages": ms, "stream": False, "format": forma}, {"think": False}
        else:
            url, espera = c["url"] + "/chat/completions", 60
            cab = {"Authorization": "Bearer " + c["clave"]} if c["clave"] else {}
            cuerpo, extra = {"model": c["modelo"], "messages": ms}, {"response_format": {"type": "json_schema", "json_schema": {"name": "decision", "strict": True, "schema": forma}}}
        try:
            r = pedir(url, {**cuerpo, **extra}, cab, espera)
        except ErrorIA as e:
            if getattr(e, "codigo", 0) not in (400, 422):
                raise
            r = pedir(url, cuerpo, cab, espera)  # no todos los servicios aceptan los campos opcionales
        try:
            texto = (r["message"] if c["tipo"] == "ollama" else r["choices"][0]["message"]).get("content") or ""
        except (KeyError, IndexError, TypeError, AttributeError):
            raise ErrorIA("El servicio respondió algo que no se pudo leer.") from None
        u = r.get("usage") or {}
        tokens = (r.get("prompt_eval_count") or 0) + (r.get("eval_count") or 0) if c["tipo"] == "ollama" else u.get("total_tokens") or 0
    a, z = texto.find("{"), texto.rfind("}")
    try:
        d = json.loads(texto[a:z + 1])
        if d["opcion"] not in ids:
            raise ValueError
    except (ValueError, KeyError, TypeError):
        raise ErrorIA("La IA no respondió con el formato pedido.") from None
    return {"opcion": d["opcion"], "pienso": str(d.get("pienso") or "")[:600], "digo": str(d.get("digo") or "")[:300], "tokens": tokens}


def probar(c):
    return consultar(c, "Sos un vecino en un juego de supervivencia. Respondés en español.", "Alguien conocido golpea tu puerta y pide entrar.\n\nOpciones:\n- abrir: lo dejás pasar.\n- cerrar: no abrís.", ["abrir", "cerrar"])


def decidir(d):
    c = leer()
    if not c:
        raise ValueError("Falta configurar la IA.")
    ids, sistema, mensaje = d.get("opciones"), d.get("sistema"), d.get("mensaje")
    if not (isinstance(ids, list) and 2 <= len(ids) <= 6 and all(isinstance(i, str) and re.fullmatch(r"[a-z]{2,20}", i) for i in ids)
            and isinstance(sistema, str) and isinstance(mensaje, str) and len(sistema) + len(mensaje) < 20_000):
        raise ValueError("La consulta no tiene el formato esperado.")
    return consultar(c, sistema, mensaje, ids)
