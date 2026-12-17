# La máquina de @oscarperformance

Cada noche, mientras duermes:

1. **Ve reels** de las cuentas que pongas en `config/creadores.txt`.
2. **Se queda con los que revientan**, es decir, los que tienen muchas más visitas de lo normal *para su creador*
   (por defecto, 5 veces su mediana).
3. **Los desmonta**: descarga el vídeo, lo transcribe, lo parte en planos y Claude analiza gancho, estructura y
   cada plano (viendo un fotograma de cada uno).
4. **Escribe un guion nuevo** para ti con tu método (`metodo/metodo.md`) y tu perfil (`metodo/perfil.md`).
   Se queda con el formato de la referencia, nunca con su contenido.
5. **Otro Claude hace de crítico**: puntúa de 0 a 10 y lo devuelve a reescribir hasta que llega a 8,5
   (como mucho, 3 rondas).
6. **Lo narra con tu voz clonada** (ElevenLabs), lo anima y le pone subtítulos palabra a palabra con tus colores.
7. **Te deja la ficha** en `salida/index.html`, esperando tu sí. Nada se publica sin que lo apruebes.
8. Cuando apruebas, **lo publica en Instagram** ahora o a la hora que digas.

## Lo que necesitas

| Para | Servicio | Cómo se paga |
|---|---|---|
| Ver reels | [Apify](https://apify.com) (actor *Instagram Reel Scraper*) | Por uso |
| Desmontar, guion y crítico | [Claude API](https://platform.claude.com) | Por uso |
| Tu voz | [ElevenLabs](https://elevenlabs.io), con tu voz clonada | Suscripción |
| Publicar | API de Instagram (cuenta profesional + app de Meta) | Gratis |
| Transcribir | faster-whisper, en tu ordenador | Gratis |

> Aviso: descargar reels de otras cuentas con Apify va contra las condiciones de uso de Instagram.
> Úsalo solo para analizar formatos y nunca republiques material ajeno.

## Puesta en marcha (una vez)

Necesitas un ordenador que esté encendido por la noche (Mac o Linux) con Python 3.11+ y ffmpeg.

```bash
# Mac: brew install python ffmpeg
git clone <este repositorio> && cd Mi-proyecto
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env      # y rellénalo (ver abajo)
```

Rellena `.env`:

- **Claude**: lo más sencillo es `ant auth login` (inicias sesión en el navegador y no tienes que copiar ninguna
  clave). Si no, crea una clave en platform.claude.com y ponla en `ANTHROPIC_API_KEY`.
  En `MAQUINA_MODELO` pon el identificador del modelo que quieras usar
  ([lista de modelos](https://platform.claude.com/docs/en/about-claude/models)).
- **Apify**: crea una cuenta, copia tu token de la consola (Settings → Integrations) a `APIFY_TOKEN`.
- **ElevenLabs**: clona tu voz (Voices → Add voice → Professional/Instant voice clone), copia su *Voice ID* a
  `ELEVENLABS_VOICE_ID` y tu clave a `ELEVENLABS_API_KEY`.
- **Instagram**: tu cuenta tiene que ser profesional. Crea una app en developers.facebook.com con el producto
  *Instagram* y los permisos `instagram_business_basic` e `instagram_business_content_publish`. Genera un token
  de larga duración y ponlo en `IG_ACCESS_TOKEN`, y el ID de tu cuenta en `IG_USER_ID`.

Después:

1. Pon en `config/creadores.txt` las cuentas que quieres que mire (de 20 a 100 va bien para empezar).
2. Completa los [corchetes] de `metodo/perfil.md`.
3. Lee `metodo/metodo.md` y ajústalo a tu forma de hacer reels.

## Probar antes de dejarla sola

```bash
# Sin Apify: una pieza a partir de un reel que te hayas descargado
.venv/bin/python -m maquina pieza referencia.mp4 --tema "cenar tarde y perder grasa"

# El turno completo, ahora mismo
.venv/bin/python -m maquina noche
```

Abre `salida/index.html` en el navegador para ver las fichas.

## Dejarla trabajar cada noche

`crontab -e` y añade (cambia la ruta):

```
55 3 * * *    /ruta/a/Mi-proyecto/scripts/turno_noche.sh
*/15 * * * *  /ruta/a/Mi-proyecto/scripts/publicar_pendientes.sh
```

En Mac, dale a `cron` acceso total al disco (Ajustes → Privacidad y seguridad) y evita que el ordenador
se duerma (Ajustes → Batería → Opciones).

## Tu parte: aprobar

```bash
.venv/bin/python -m maquina estado                       # lo que hay
.venv/bin/python -m maquina aprobar 12                   # publicar ya
.venv/bin/python -m maquina aprobar 12 --a "2026-12-08 19:30"   # programar
.venv/bin/python -m maquina descartar 12
```

Antes de aprobar, mira el recuadro amarillo de la ficha: son los datos que el guion necesita y que tienes que
confirmar tú. La máquina tiene prohibido inventar cifras.

## Dónde está cada cosa

```
maquina/cazar.py      1-2  Apify y cálculo de los que revientan
maquina/desmontar.py  3    descarga, transcripción, planos y análisis
maquina/guion.py      4-5  guionista y crítico
maquina/voz.py        6    ElevenLabs con tiempos por palabra
maquina/montaje.py    6    fondos, animación y subtítulos (ffmpeg)
maquina/ficha.py      7    fichas y panel HTML
maquina/publicar.py   8    subida a Instagram
metodo/               tu método y tu perfil (lo que hace que suene a ti)
datos/                base de datos y registros (no se sube a git)
salida/               piezas, vídeos y fichas (no se sube a git)
```

---

# La consulta: clientes, resultados, pagos y carrera

Base de datos de toda tu práctica profesional (`datos/consulta.db`, **no se sube a git**: son datos de salud y de
dinero de personas reales). La visión del producto está en `plataforma/VISION.md` y el prompt para construir la
aplicación con ChatGPT, en `plataforma/prompt_chatgpt.md`.

```bash
python3 -m consulta clientes                     # listado (filtra con --estado exito / --canal HCF)
python3 -m consulta revisar                      # qué le falta a cada ficha
python3 -m consulta ficha YCP                    # todo de un cliente, listo para pegar en Claude o ChatGPT
python3 -m consulta editar YCP estado=exito objetivo="..." resultado="..."
python3 -m consulta proceso YCP --id 8 --planteamiento "2.800 kcal, 5 comidas..." --valoracion exito
python3 -m consulta medicion YCP --peso 78.2 --grasa 12.5 sentadilla_rm=140
python3 -m consulta pago YCP 60 --concepto "Plan nutricional" --via Bizum
python3 -m consulta alta NL nombre="..." pais=Australia canal="Online" modalidad=online
python3 -m consulta unir OSP XYZ                 # dos fichas que son la misma persona
python3 -m consulta carrera --inicio 2019 --tipo formacion --entidad "..." --rol "..."
python3 -m consulta panel                        # salida/consulta.html, ábrelo en el navegador
python3 -m consulta exportar                     # CSV de cada tabla + fichas.md
```

## Traer lo que ya tienes

- **Drive**: `importar-drive listado.json` (el listado lo genera Claude con el conector de Drive). Saca el cliente de
  las iniciales del título (`YCP - Planificacion ...`).
- **WhatsApp / WhatsApp Business**: en el chat, ⋮ → Más → Exportar chat → *Sin archivos*. Después:
  `importar-whatsapp CODIGO chat.txt --canal whatsapp_business`.
- **Carga Fuerte**: `importar-pagos pagos.xlsx --via "Carga Fuerte"` (reconoce las columnas solo; si no, indica
  `--col-cliente 2 --col-importe 5 --col-fecha 0`). Después, `asignar-pagos` casa los que quedaron sin cliente.
- **Claude / ChatGPT**: pégales la `ficha` y pídeles el JSON de `plataforma/prompt_chatgpt.md`; cárgalo con
  `completar cambios.json`.
