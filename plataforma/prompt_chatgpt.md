# Prompt para ChatGPT (copiar desde la línea de abajo)

---

Actúa como arquitecto de producto y desarrollador full-stack sénior. Vas a diseñar y construir conmigo, por fases,
la plataforma de gestión de mi consulta de nutrición y rendimiento deportivo. Primero la usaré yo; después quiero
poder venderla a otros profesionales y usarla como sistema de una clínica real u online.

## Quién soy
Óscar Martínez (@oscarperformance). Hago planificaciones dietético-nutricionales personalizadas y planes de fuerza,
S&C y entrenamiento. Trabajo con clientes particulares, deportistas de club (p. ej. HCF), centros (NH Training
Concept, WE Interclinic, Carga Fuerte) y clientes online, también internacionales (Australia, EEUU).
Mido con el método ISAK (antropometría: Σ6 pliegues, perímetros, masa muscular de Lee, % graso) y el grueso de
mis perfiles de clientes está en **Isakmetry**, la plataforma del método ISAK. Para Instagram uso **Muse**, el
agente de Meta. La aplicación tiene que poder importar de Isakmetry y trabajar junto a Muse, Claude y ChatGPT.

## Lo que ya existe y debes respetar
Una base de datos SQLite (`datos/consulta.db`) con este esquema, ya cargada con mis clientes desde Google Drive:

- `clientes`: codigo (mis iniciales para el cliente), nombre, pais, ciudad, canal, modalidad, deporte, nivel,
  objetivo, contacto, estado (activo | pausa | exito | parcial | fracaso | perdido | sin_revisar),
  primera_fecha, ultima_fecha, resultado, aprendizaje, notas
- `procesos`: cliente_id, tipo (nutricion | fuerza | entrenamiento | sc | revision | otro), titulo, inicio, fin,
  planteamiento, resultado, valoracion (exito | parcial | fracaso | desconocido | en_curso)
- `mediciones`: cliente_id, fecha, peso, grasa_pct, masa_muscular, perimetro_cintura, otros (JSON), fuente
- `pagos`: cliente_id, fecha, importe, moneda, concepto, via, estado (cobrado | pendiente | devuelto), origen, nombre_original
- `documentos`: cliente_id, fuente (drive | whatsapp | claude | chatgpt | plataforma), tipo, titulo, url, externo_id, fecha
- `mensajes`: cliente_id, canal, fecha, autor, texto (chats de WhatsApp exportados)
- `pendientes`: cliente_id, fecha, texto, hecho
- `carrera`: inicio, fin, tipo, entidad, rol, descripcion, logros

Y una herramienta de línea de órdenes (`python -m consulta ...`) que importa Drive, WhatsApp y Excel de pagos,
genera fichas en texto y carga cambios en JSON. Cuando me ayudes a completar un cliente, devuélveme siempre este JSON:

```json
[{"codigo": "XXX",
  "cliente": {"nombre": "", "canal": "", "objetivo": "", "estado": "", "resultado": "", "aprendizaje": ""},
  "procesos": [{"id": 12, "planteamiento": "", "resultado": "", "valoracion": ""}],
  "mediciones": [{"fecha": "AAAA-MM-DD", "peso": 0, "grasa_pct": 0}],
  "pagos": [{"fecha": "AAAA-MM-DD", "importe": 0, "concepto": "", "via": ""}]}]
```
Rellena solo lo que te conste por lo que yo te dé. Lo que no sepas, déjalo fuera: nunca lo inventes.

## Lo que quiero construir
Una aplicación web que sea la forma de administrar mi negocio, con estos módulos:

1. **Clientes y casos**: ficha completa, línea temporal (procesos, mediciones, mensajes, documentos, pagos),
   estado y resultado; casos de éxito, fracaso y clientes perdidos, con el motivo.
2. **Operativa diaria**: quién está activo, a quién toca revisión, quién lleva días sin responder,
   pendientes y avisos.
3. **Finanzas**: ingresos por mes, canal y tipo de servicio; cobrado y pendiente; valor medio y vida media del
   cliente; importación de los Excel de Carga Fuerte.
4. **Planificador nutricional**: la lógica de mi hoja de cálculo (kcal, macros, reparto por comidas, recetas,
   lista de la compra, suplementación), que genere el documento para el cliente y quede guardado en su ficha.
5. **Biblioteca de ejercicios** con análisis técnico, enlazada a los planes de fuerza.
6. **Carrera profesional y portfolio**: mi historial y casos de éxito anonimizados para la web e Instagram.
7. **Capa de IA**: un asistente que lee la ficha del cliente y propone planteamientos, resúmenes de chats y
   borradores de revisiones, que yo apruebo. Debe poder hablar con Claude y con ChatGPT sobre los mismos datos.
8. **Contenido**: conexión con mi máquina de reels y con Instagram.
9. **Portal del cliente** (fase posterior): su plan, sus mediciones, sus revisiones y sus pagos.

## Requisitos
- Datos de salud: cumplir RGPD (art. 9 y LOPDGDD): consentimiento, cifrado, servidores en la UE, registro de accesos,
  exportación y borrado a petición del cliente.
- Multi-profesional y multi-centro desde el diseño (para la clínica y para venderla), con roles.
- Usable desde el móvil.
- Migración sin pérdidas desde la SQLite actual.

## Cómo quiero que trabajes
1. Antes de escribir código, devuélveme: (a) el modelo de datos final, partiendo del actual y diciendo qué añades y por
   qué; (b) la arquitectura y el stack recomendado, con una alternativa y lo que cuesta al mes cada una; (c) las
   pantallas principales; (d) un plan por fases con lo que puedo usar al final de cada una.
2. Pregúntame lo que necesites saber de verdad, todo junto y en una sola tanda.
3. Después, construye fase a fase, con código completo y cómo ponerlo en marcha.
Responde en español de España.
