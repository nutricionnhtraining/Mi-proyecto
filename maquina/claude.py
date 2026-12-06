"""Llamadas a Claude que devuelven JSON validado contra un esquema."""
import base64
import json

import anthropic

from .config import requerido

_cliente = None


def cliente() -> anthropic.Anthropic:
    global _cliente
    if _cliente is None:
        _cliente = anthropic.Anthropic()
    return _cliente


def imagen_jpeg(ruta) -> dict:
    datos = base64.standard_b64encode(open(ruta, "rb").read()).decode()
    return {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": datos}}


def pedir_json(system: str, contenido, schema: dict, effort: str = "high", max_tokens: int = 32000) -> dict:
    """Envía una petición y devuelve el JSON que cumple `schema`.

    `system` es estable (método, perfil) y se cachea; `contenido` cambia en cada pieza.
    """
    if isinstance(contenido, str):
        contenido = [{"type": "text", "text": contenido}]
    try:
        with cliente().beta.messages.stream(
            model=requerido("MAQUINA_MODELO"),
            max_tokens=max_tokens,
            system=[{"type": "text", "text": system, "cache_control": {"type": "ephemeral"}}],
            messages=[{"role": "user", "content": contenido}],
            output_config={"effort": effort, "format": {"type": "json_schema", "schema": schema}},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        ) as stream:
            msg = stream.get_final_message()
    except anthropic.AuthenticationError:
        raise SystemExit("Claude rechazó la clave: revisa ANTHROPIC_API_KEY en .env.")
    except anthropic.NotFoundError:
        raise SystemExit("Claude no reconoce el modelo: revisa MAQUINA_MODELO en .env.")
    except anthropic.RateLimitError:
        raise RuntimeError("Claude está limitando peticiones; vuelve a intentarlo más tarde.")
    except anthropic.APIStatusError as e:
        raise RuntimeError(f"Error de Claude ({e.status_code}): {e.message}")
    except anthropic.APIConnectionError:
        raise RuntimeError("No hay conexión con Claude.")

    if msg.stop_reason == "refusal":
        detalle = msg.stop_details.explanation if msg.stop_details else ""
        raise RuntimeError(f"Claude no quiso hacer esta pieza. {detalle}")
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("La respuesta de Claude se cortó por longitud.")
    texto = next(b.text for b in msg.content if b.type == "text")
    return json.loads(texto)
