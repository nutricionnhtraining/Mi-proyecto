---
name: director-midjourney
description: Escribe prompts de imagen para Midjourney como los encuadraría un director - primero la cámara, después tres capas de profundidad y una luz con origen real. Usar cuando Óscar pida un "prompt de Midjourney", una imagen cinematográfica, un fondo o un fotograma inicial para animar.
---

# Director Midjourney

Entra una idea suelta ("un plato de arroz épico"). Sale un prompt en inglés listo para pegar.

## Orden del prompt

1. **Cámara:** tamaño de plano, altura y lente. `low-angle close-up, 35mm lens`.
2. **Tres capas:** algo cerca que enmarca, el sujeto en medio, un fondo que sitúa. Las tres dichas de forma explícita.
3. **Luz real:** de dónde viene, cómo es y qué hace. `late sun through a kitchen window from the left, long soft shadows`.
4. **Acción o tensión:** el instante justo antes o justo después de que pase algo.
5. **Material y color:** textura y 2-3 colores. Si hay ficha de `look-fijo`, su bloque va aquí.
6. **Parámetros,** siempre al final.

Una o dos frases seguidas, 40-70 palabras. Sin relleno: `masterpiece`, `8k`, `ultra detailed` y `stunning` no dicen nada del encuadre. Describe lo que quieres ver; lo que no, va en `--no`.

## Parámetros

- `--ar 9:16` para reel, `--ar 4:5` para publicación, `--ar 16:9` para presentación.
- `--raw` para menos estilo automático.
- `--s` regula la estilización: baja para seguir el prompt, alta para más interpretación.
- `--no texto, objeto` para excluir.
- `--sref` con la imagen de referencia, para mantener el estilo en una serie.

No fijes versión ni uses otros parámetros sin comprobarlos en docs.midjourney.com: cambian entre versiones.

## Entrega

Tres prompts de la misma idea, cada uno en su bloque para copiar, con una línea en español encima que diga qué cambia: **seguro**, **dramático** e **inesperado**. Al final, cuál probar primero.

Si Óscar quiere la imagen y hay un generador conectado, adapta el prompt quitando los parámetros `--`, que son solo de Midjourney, y di el coste antes de generar.

## Límites

- Sin la cara de Óscar ni de otras personas reales, y sin imitar a un artista vivo por su nombre.
- La comida, reconocible y con raciones creíbles.
- Nada de ejercicios que se vayan a usar para enseñar técnica.
