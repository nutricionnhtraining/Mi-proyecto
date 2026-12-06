"""Paso 4: escribir el guion con tu método y pasarlo por el crítico hasta que aprueba."""
from .claude import pedir_json
from .config import METODO, NOTA_MINIMA, RONDAS_MAX

ESQUEMA_GUION = {
    "type": "object",
    "additionalProperties": False,
    "required": ["titulo", "gancho", "escenas", "caption", "hashtags", "datos_a_verificar"],
    "properties": {
        "titulo": {"type": "string"},
        "gancho": {"type": "string"},
        "escenas": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["n", "locucion", "texto_pantalla", "visual"],
                "properties": {
                    "n": {"type": "integer"},
                    "locucion": {"type": "string"},
                    "texto_pantalla": {"type": "string"},
                    "visual": {"type": "string"},
                },
            },
        },
        "caption": {"type": "string"},
        "hashtags": {"type": "array", "items": {"type": "string"}},
        "datos_a_verificar": {"type": "array", "items": {"type": "string"}},
    },
}

ESQUEMA_CRITICA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["nota", "notas_por_criterio", "puntos_fuertes", "problemas", "instrucciones"],
    "properties": {
        "nota": {"type": "number"},
        "notas_por_criterio": {
            "type": "array",
            "items": {
                "type": "object",
                "additionalProperties": False,
                "required": ["criterio", "nota", "motivo"],
                "properties": {
                    "criterio": {"type": "string"},
                    "nota": {"type": "number"},
                    "motivo": {"type": "string"},
                },
            },
        },
        "puntos_fuertes": {"type": "array", "items": {"type": "string"}},
        "problemas": {"type": "array", "items": {"type": "string"}},
        "instrucciones": {"type": "string"},
    },
}


def _leer(nombre: str) -> str:
    return (METODO / nombre).read_text(encoding="utf-8")


def sistema_guionista() -> str:
    return f"""Eres el guionista de los reels de Óscar. Escribes en su voz, en español de España,
para que lo narre su voz clonada. Tomas el FORMATO de un reel que ha reventado en otro
creador y lo llevas a lo que Óscar sabe y hace. Nunca copias frases ni ideas concretas del
original: solo su mecánica.

Reglas de salud que no se rompen nunca:
- No inventes cifras, estudios, porcentajes ni casos. Si una frase necesita un dato, escríbelo
  como lo diría Óscar y añade ese dato a `datos_a_verificar` para que él lo confirme.
- Nada de promesas médicas, curas, pérdidas de peso garantizadas ni dietas extremas.
- Nada que pueda empujar a alguien a restringir comida de forma peligrosa.

`locucion` es lo que dice la voz en esa escena (frases cortas, para el oído).
`texto_pantalla` son 2-6 palabras grandes que refuerzan la escena.
`visual` describe qué debería verse (para Óscar o para el montaje).

=== PERFIL DE ÓSCAR ===
{_leer("perfil.md")}

=== MÉTODO (reglas de gancho, estructura y cierre) ===
{_leer("metodo.md")}"""


def sistema_critico() -> str:
    return f"""Eres un crítico exigente de reels de Instagram de nutrición y entrenamiento. No has
escrito el guion que vas a juzgar y no tienes ningún interés en aprobarlo. Puntúas de 0 a 10
cada criterio y das una nota global (no la media: pesa más el gancho). Un 8,5 significa que
lo publicarías tal cual en una cuenta seria. Sé concreto: cita la frase que falla y di cómo
arreglarla.

Criterios:
1. Gancho: ¿para el scroll en los primeros 0,6-1,5 s? ¿Cumple las reglas de gancho del método?
2. Retención: ¿cada escena da un motivo para quedarse a la siguiente?
3. Claridad: ¿se entiende a la primera, sin jerga, escuchado y no leído?
4. Voz: ¿suena a Óscar según su perfil, o a plantilla genérica?
5. Rigor: ¿hay afirmaciones de salud sin respaldo o cifras inventadas fuera de `datos_a_verificar`?
6. Fidelidad al formato: ¿aprovecha la mecánica que hizo reventar la referencia?
7. Cierre: ¿la llamada a la acción es natural y concreta?

Si el criterio 5 falla, la nota global no puede pasar de 5.

=== PERFIL DE ÓSCAR ===
{_leer("perfil.md")}

=== MÉTODO ===
{_leer("metodo.md")}"""


def _texto_guion(g: dict) -> str:
    escenas = "\n".join(
        f"Escena {e['n']}: «{e['locucion']}» | pantalla: {e['texto_pantalla']} | visual: {e['visual']}"
        for e in g["escenas"]
    )
    return f"Título: {g['titulo']}\nGancho: {g['gancho']}\n{escenas}\nCaption: {g['caption']}\nDatos a verificar: {g['datos_a_verificar']}"


def escribir(analisis: dict, referencia: str, tema: str | None = None) -> tuple[dict, list[dict]]:
    """Devuelve (guion final, historial de rondas con su crítica)."""
    import json

    base = f"""Referencia que reventó: {referencia}

Desmontaje de la referencia:
{json.dumps(analisis, ensure_ascii=False, indent=1)}
"""
    if tema:
        base += f"\nTema que Óscar quiere tratar: {tema}\n"

    pedido = base + "\nEscribe el guion del reel de Óscar (25-45 segundos de locución)."
    rondas = []
    guion = None
    for ronda in range(1, RONDAS_MAX + 1):
        guion = pedir_json(sistema_guionista(), pedido, ESQUEMA_GUION, effort="high")
        critica = pedir_json(
            sistema_critico(),
            f"{base}\nGuion a juzgar (ronda {ronda}):\n{_texto_guion(guion)}",
            ESQUEMA_CRITICA,
            effort="high",
        )
        rondas.append({"ronda": ronda, "guion": guion, "critica": critica})
        print(f"    ronda {ronda}: nota del crítico {critica['nota']:.1f}")
        if critica["nota"] >= NOTA_MINIMA:
            break
        pedido = (
            base
            + f"\nTu versión anterior:\n{_texto_guion(guion)}\n\nEl crítico le puso un {critica['nota']:.1f}."
            + f"\nProblemas: {critica['problemas']}\nInstrucciones: {critica['instrucciones']}\n"
            + "\nReescribe el guion entero resolviendo cada problema."
        )
    return guion, rondas
