---
name: look-fijo
description: Extrae el estilo visual de una imagen o vídeo (paleta, trazo, luz, textura, cámara) y lo convierte en una ficha reutilizable para que todos los planos o imágenes de una serie se vean iguales. Usar cuando Óscar pida "fija este look", "que todos se vean igual", mantener el estilo entre planos o crear el estilo visual de una serie.
---

# Look fijo

Entra una referencia visual o una descripción. Sale una **ficha de look** que se pega, sin cambiar una palabra, en todos los prompts de la serie.

## Pasos

1. Mira la referencia. Describe lo que se ve, no a quién se parece: nada de "estilo de [artista o estudio]". Se traduce a trazo, color y luz.
2. Rellena la ficha. Valores concretos: "luz lateral desde la izquierda, sombra dura", no "luz bonita".
3. Escribe el bloque en inglés para el generador, de 40-70 palabras.
4. Pide o genera tres planos de prueba (cerca, medio y lejos) y compáralos con la ficha. Si uno se sale, corrige la frase que falla, no todas.

## Ficha

```
LOOK: [nombre corto]
Paleta: 4-6 colores en hex, con su papel (fondo, sujeto, acento) y proporción
Trazo: grosor, limpio o irregular, con o sin contorno
Luz: dirección, dureza, temperatura
Textura: plana, papel, grano, 3D mate...
Cámara: altura y distancia habituales
Siempre: 2-3 rasgos que no cambian
Nunca: 3-5 cosas que rompen el look
BLOQUE (inglés): "..."
```

Los hex de una captura son aproximados: dilo. Mídelos con una herramienta si la tienes.

## Look de la marca, si no hay referencia

Fondo claro `#f3f6f7`, tinta `#14191c`, gris pizarra `#444e55` y un único acento turquesa `#0ebfd6`. Formas redondeadas, sombras suaves, mucho aire y tipografía Urbanist. Naranja `#ed562b` solo para NH Training Concept. Si hay macronutrientes: hidratos `#fcaf10`, proteína `#ff3131`, grasas `#00bf63`, verdura `#0097b2`.

## La cara de Óscar

No se genera ni se redibuja con IA. Si tiene que salir, se usa su foto real recortada sobre el fondo del look. En los prompts, los personajes son inventados o van de espaldas.
