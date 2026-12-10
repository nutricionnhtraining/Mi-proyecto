# OMZ · ISAK Lab

Plataforma de planificación nutricional y antropometría ISAK (página estática, sin servidor).
Publicada como artefacto privado de Claude; los datos se guardan en el espacio privado del usuario (`db`), o en el navegador si no hay nube.

- `index.html`, `app.css`, `app.js` — interfaz (Deportistas · Planificación · ISAK · Seguimiento · Hoy).
- `logic.js` — cálculo nutricional, plan semanal, avisos por cambio de horario, ETM, importación, integridad.
- `data.js` — plantillas, alimentos base, 43 medidas, 35 referencias, instrumental, protocolo.
- `atlas.js` — atlas 3D de cinco capas con geometría propia (three.js 0.147).
- `pdf.js` — PDF del plan y resumen de club (jsPDF 2.5.1).
- `foods-bedca.json` — 969 alimentos BEDCA (descargados de bedca.net el 2026-12-10, con tipo de valor y cita por nutriente).
- `foods-usda.json` — 7.793 alimentos USDA FoodData Central SR Legacy (abril 2018).
- `vendor/` — copias locales de las librerías (solo como respaldo; la página publicada usa unpkg).

## Regenerar las bases de alimentos

    python3 tools/bedca_fetch.py <carpeta con list.xml y q2.xml>   # list.xml: POST de tools/q1.xml a procquery.php
    python3 tools/bedca_build.py <carpeta> foods-bedca.json
    python3 tools/usda_build.py <carpeta SR Legacy CSV> foods-usda.json

## Pruebas

    python3 -m http.server 8765 &   # desde esta carpeta
    node tools/recorridos.test.js desk     # o: iphone
