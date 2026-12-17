# Plataforma de Óscar Martínez (@oscarperformance): visión y hoja de ruta

## Qué es

La herramienta con la que lleva su consulta de nutrición y rendimiento hoy, y que mañana puede
venderse a otros profesionales o ser el sistema de una clínica (presencial u online).

Funciona sobre una sola base de datos: **cada cliente, lo que se hizo con él, en qué quedó y lo que pagó**.
Todo lo demás (planificaciones, análisis de ejercicios, contenido de Instagram, IAs) lee y escribe en ella.

## Módulos

| # | Módulo | Qué resuelve | Estado |
|---|---|---|---|
| 1 | **Clientes y casos** | Ficha por cliente: datos, canal (NH Training, WE Interclinic, HCF, Carga Fuerte, Instagram, online internacional), objetivo, procesos (planificación nutricional, fuerza, S&C), mediciones, resultado y estado: activo, éxito, parcial, fracaso, perdido | **En marcha** (`consulta/`) |
| 2 | **Finanzas** | Pagos por cliente y canal, cobrado/pendiente, ingresos por mes, valor medio por cliente, importación de Carga Fuerte | Esquema e importador hechos; falta el Excel de Carga Fuerte |
| 3 | **Carrera** | Historial profesional: formación, puestos, colaboraciones, hitos | Tabla hecha; falta rellenarla |
| 4 | **Planificación dietético-nutricional** | La hoja de cálculo de kcal y macros y el flujo entrevista → recetas → deck de Canva, conectados a la ficha del cliente | Existe por separado (hoja + skill de planificación) |
| 5 | **Análisis de ejercicios** | Biblioteca de ejercicios con su análisis técnico, enlazada a los planes de fuerza | Existe en conversaciones con IA; hay que traerlo |
| 6 | **Seguimiento** | Revisiones, adherencia, pendientes, avisos de clientes que se enfrían | Tabla `pendientes` hecha |
| 7 | **Contenido** | La máquina de reels (`maquina/`), Muse (agente de Meta) y casos de éxito anonimizados como material de Instagram | Máquina hecha |
| 8 | **Capa de IA** | Claude, ChatGPT y otros agentes leen la ficha (`ficha`, `exportar`) y devuelven cambios en JSON (`completar`): todos trabajan sobre la misma verdad | Puente hecho |

## Fuentes de datos y cómo traerlas

| Fuente | Qué hay | Cómo entra |
|---|---|---|
| Google Drive (cuenta de la consulta) | Planificaciones desde 2026: docs, PDF y hojas, con las iniciales del cliente en el título | `importar-drive` (hecho: 36 clientes y 41 procesos) |
| Google Drive (cuenta personal) | Material anterior (entrevistas dietéticas, macrociclos, clientes internacionales) | Conectar esa cuenta o compartir las carpetas con la de la consulta |
| WhatsApp / WhatsApp Business | Conversaciones con clientes, incluido el móvil antiguo | En cada chat: ⋮ → Más → Exportar chat → Sin archivos. Después: `importar-whatsapp CODIGO chat.txt --canal whatsapp_business` |
| Isakmetry (plataforma del método ISAK; concentra la mayoría de clientes) | Perfiles y mediciones antropométricas | Exportar a CSV/Excel si lo permite; si no, ficha a ficha |
| Carga Fuerte (Excel) | Pagos | `importar-pagos archivo.xlsx --via "Carga Fuerte"` y después `asignar-pagos` |
| Conversaciones con Claude / ChatGPT | Planteamientos, razonamientos y análisis por cliente | Pedir a cada IA un JSON con el formato de `completar` y cargarlo |

## Principios

1. **Una sola verdad.** Si un dato vive en dos sitios, uno de ellos es una copia.
2. **Datos de salud = datos sensibles (RGPD, art. 9).** Base local cifrada o servidor en la UE, consentimiento
   explícito, acceso mínimo, nada de datos de clientes en repositorios ni en prompts sin anonimizar cuando no haga falta.
3. **Nada se inventa.** Lo que no se sabe queda en blanco o como `desconocido`; las IAs proponen y Óscar confirma.
4. **Pensada para crecer.** Hoy es un solo profesional; el modelo ya admite varios profesionales, centros y
   planes de suscripción.

## Hoja de ruta

1. **Ya (semana 1):** completar las fichas que salieron de Drive (nombre, estado, resultado), cargar Carga Fuerte,
   exportar los chats de WhatsApp Business del móvil antiguo.
2. **Mes 1:** traer el histórico de la cuenta personal de Drive y de la plataforma de perfiles; la carrera; primer
   informe: tasa de éxito por canal y tipo de cliente, ingresos por canal, clientes perdidos y por qué.
3. **Mes 2-3:** aplicación web (ver `prompt_chatgpt.md`) sobre este mismo esquema, con login, fichas, calendario
   de revisiones, planificador nutricional integrado y portal del cliente.
4. **Después:** multi-profesional (clínica), pagos online, versión vendible (SaaS) con marca blanca.
