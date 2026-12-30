---
name: bloques-imagen
description: Prompts por bloques para GPT Image u otro generador que edite imágenes, de forma que una serie (carrusel, portadas, carteles) conserve composición y paleta y solo cambie el protagonista. Usar cuando Óscar pida "misma composición, otro protagonista", "la siguiente diapositiva igual", una serie de portadas o editar una imagen sin que cambie lo demás.
---

# Bloques de imagen

Cada prompt tiene tres bloques. El primero y el tercero se repiten **palabra por palabra** en toda la serie. Solo se reescribe el segundo.

```
LOCKED (do not change):
- Format: [4:5 vertical]
- Layout: [qué hay arriba, en el centro y abajo, con proporciones]
- Palette: [hex y papel de cada color]
- Lighting and texture: [...]
- Empty area: [dónde queda libre para el texto]

ONLY EDIT:
- Hero: [el protagonista de esta imagen, con 2-4 rasgos]

MUST HOLD:
- Same margins, same hero size and position as the reference
- No text, no logos, no watermark
- Nothing added beyond the hero
```

## Pasos

1. Fija LOCKED a partir de la primera imagen aprobada o de la ficha de `look-fijo`. Si no hay ninguna, propón una con la marca: fondo claro `#f3f6f7`, tinta `#14191c`, acento turquesa `#0ebfd6`, formas redondeadas y mucho aire.
2. Haz la imagen 1 y espera a que Óscar la apruebe. No generes la serie antes.
3. En las siguientes, adjunta **siempre la imagen 1** como referencia, no la última: si encadenas ediciones, los errores se acumulan.
4. Compara cada resultado con la 1: márgenes, tamaño del protagonista, paleta y zona libre. Si falla uno, repite solo esa imagen y refuerza la línea que se ha roto.

## Texto

El título y los datos se ponen después, en Canva o en el montaje, con Urbanist. Así no hay letras deformadas, se corrigen sin repetir la imagen y el texto es idéntico en toda la serie. Si Óscar quiere el texto dentro de la imagen, pásalo entre comillas en MUST HOLD y revisa las tildes y las eñes.

## Entrega

El prompt completo de cada imagen en su bloque para copiar, sin "igual que antes". Debajo, una tabla: imagen, protagonista y título para montar.

## Límites

- La cara de Óscar no se genera: foto real recortada, colocada en el hueco que deja la composición.
- Sin clientes, sin antes y después de cuerpos.
- Las cifras de las diapositivas llevan fuente, o van como "por confirmar".
- Si se van a gastar créditos, di cuántas imágenes son antes de empezar.
