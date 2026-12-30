---
name: codigos-visuales
description: Trece códigos que convierten un tema en una pieza visual (HTML o PDF) con la marca de Óscar Martínez. Usar cuando el mensaje empiece por un código, dos puntos y un tema, en español o en inglés - despiece/explode, notas/chunk, linea/timeline, pizarra/sketch, modelo/model, quiz, pasos/flow, mapa/map, compara/compare, chuleta/cheatsheet, analogia/analogy, formula, repaso/recall - o cuando se pida "usa mis códigos visuales". Sirve para explicar nutrición y entrenamiento a clientes, para contenido y para estudiar.
---

# Códigos visuales

Formato: `código: tema`. Ejemplo: `despiece: músculo esquelético`.

Con un código y un tema ya hay suficiente para empezar: haz la pieza sin preguntar antes. Si falta el tema, pide solo eso.
Lo que venga detrás ajusta el resultado: nivel ("para cliente", "para profesional"), formato ("en PDF", "para Instagram") o material pegado, que pasa a ser la fuente principal.
Sin indicación, escribe para un cliente adulto sin formación técnica.

## Los 13 códigos

| Código | También | Qué entregas |
|---|---|---|
| `despiece` | `explode` | El objeto separado en 4-7 capas, en orden real, cada una con su etiqueta y una frase. Botón o deslizador para juntar y separar. |
| `notas` | `chunk` | El tema en 3-6 notas adhesivas. Cada una: título, una idea, un ejemplo. Se repasa en dos minutos. |
| `linea` | `timeline` | Los hitos en orden, cada uno con fecha o momento, qué pasa y por qué importa. |
| `pizarra` | `sketch` | Esquema de trazo a mano en SVG que se dibuja solo, con 4-8 elementos y flechas que explican la relación. |
| `modelo` | `model` | Modelo 3D que se gira con el dedo, cortado para ver el interior. Parte de `assets/modelo.html`. |
| `quiz` | | 8-12 tarjetas que se giran, puntúan y repiten las falladas. Parte de `assets/quiz.html`. |
| `pasos` | `flow` | Diagrama de flujo con decisiones de sí o no. Todas las ramas terminan en algo que hacer. |
| `mapa` | `map` | Mapa mental con el tema en el centro, 4-6 ramas y 2-4 ideas por rama. Las ramas se abren al tocarlas. |
| `compara` | `compare` | Tabla de dos cosas, 5-7 criterios, con la diferencia decisiva destacada y una frase final: "elige A si..., B si...". |
| `chuleta` | `cheatsheet` | Todo lo esencial en una sola página A4 para imprimir. |
| `analogia` | `analogy` | Una única historia cotidiana. Tabla "en la historia / en la realidad" para cada parte, y dónde deja de servir la comparación. |
| `formula` | | Cada fórmula, qué significa cada símbolo con su unidad, cuándo se usa y un ejemplo resuelto paso a paso. |
| `repaso` | `recall` | Plan de repaso espaciado de 7 días, con tareas cortas que se marcan. Recordar antes que releer. |

Se pueden encadenar: `pizarra + quiz: déficit calórico`. En ese caso, una sola pieza con las partes en ese orden.

## Cómo se hace

1. Decide qué tiene que entender la persona al acabar, en una frase. Esa frase es el subtítulo de la pieza.
2. Parte de la plantilla: `assets/quiz.html` para `quiz`, `assets/modelo.html` para `modelo` y `assets/base.html` para el resto. Conserva sus variables de color, tipografía y clases; cambia el contenido.
3. Entrega un único archivo HTML que se pueda abrir en el móvil. Si hay artefactos, publícalo como artefacto. `chuleta` se entrega además en PDF si el entorno permite crearlo.
4. Míralo antes de entregarlo, si puedes hacer capturas: a 390 px de ancho y en escritorio. Ningún texto cortado, encima de otro ni por debajo de 13 px.
5. En el chat, una o dos frases: qué es y qué debe confirmar Óscar. No repitas el contenido de la pieza.

Si no puedes crear archivos, da la versión en texto o en tabla y dilo.

## Estilo

- Español de España, de tú, cercano y directo. Frases cortas. Títulos en minúscula de frase, no en mayúsculas.
- Minimalista: una idea por tarjeta, mucho aire, pocas palabras. Ante la duda, quita.
- Tipografía Urbanist. Tarjetas muy redondeadas, sombra suave.
- Acento turquesa `#0ebfd6`. Para texto en turquesa usa `#08737f`, que se lee bien sobre blanco. Naranja `#ed562b` solo para clientes de NH Training Concept.
- Colores de los macronutrientes, siempre los mismos: hidratos `#fcaf10`, proteína `#ff3131`, grasas `#00bf63`, verdura `#0097b2`. No los uses para otra cosa cuando la pieza hable de comida.
- El color nunca es la única pista: acompáñalo de texto o icono.
- Movimiento breve y con sentido. Respeta `prefers-reduced-motion`.
- Las planificaciones de Canva tienen su propio sistema de diseño: si la pieza va dentro de ese deck, manda el del deck.

## Rigor

- No inventes cifras, estudios ni citas. Cada dato numérico de nutrición o entrenamiento lleva su fuente y su año al pie.
- Si no puedes comprobar un dato, quítalo o márcalo como "por confirmar" y dilo en el chat.
- Separa lo bien establecido de lo prometedor, y di la limitación principal cuando cambie la decisión.
- Los valores de alimentos indican si son en crudo o en cocinado.
- La comida no se demoniza: ni "prohibido" ni "malo".
- No pongas datos personales de clientes en una pieza que se vaya a publicar.
- Medicación, patologías y dolor que no sea leve: remite al profesional sanitario, sin dar pautas.
- En `despiece` y `modelo`, avisa al pie si el dibujo no está a escala.

## Ejemplos

- `despiece: músculo esquelético`
- `compara: sentadilla y prensa, para cliente`
- `pasos: batch cooking del domingo`
- `chuleta: qué comer antes y después de entrenar`
- `analogia: déficit calórico`
- `quiz: macronutrientes, 10 preguntas`
- `formula: gasto energético, para profesional`
