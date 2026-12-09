# fashion-catalog-skills

**Skills de fotografía de producto de moda para agentes de código.** Convierte fotos de
celular de prendas en fotos de catálogo (con modelo, maniquí invisible, cambio de
modelo, recoloreo, fondo limpio) con el agente que ya usas (Claude Code, Codex CLI o Gemini CLI)
y publícalas en tu tienda mediante un contrato abierto de MCP.

[English](README.md) · [Contrato MCP](docs/mcp-contract.md) · [Recetas](recipes/) · [Evals](evals/) · [Changelog](CHANGELOG.md)

## Por qué este repo

- **Primero la membresía.** Genera con la herramienta de imagen de tu propio agente,
  por ejemplo Codex con un plan de ChatGPT, sin API key. Las APIs de pago son solo el
  respaldo.
- **Recetas como datos, compartidas con una app en producción.** Los prompts son JSON
  versionado y los arma un renderer mínimo sin dependencias. La v1.0 produce palabra
  por palabra los prompts del estudio de IA de una tienda de moda en producción, y lo
  comprueban 127 pruebas de paridad.
- **Contrato abierto de MCP para subir imágenes.** Cualquier tienda puede implementar
  cuatro herramientas para recibir imágenes por código de modelo o código de barras,
  por grupo de color, en orden, con `replace` o `append` explícito. Los bytes de la
  imagen van a una URL firmada con `curl`: nunca pasan por el modelo.
- **Evals entre proveedores.** La misma receta y las mismas entradas en gpt-image-2 y
  Nano Banana, con checks automáticos y un LLM como juez. *(Estructura en la v1.0.)*
- **Pensado para marketplaces.** Los presets seguirán las guías públicas de Amazon
  Fashion y Zalando. *(Planeado.)*

## Skills

| Skill | Convierte | En |
| --- | --- | --- |
| [`img-real-model`](skills/img-real-model/SKILL.md) | una foto de la prenda | una persona modelo ficticia que la viste |
| [`img-floating-3d`](skills/img-floating-3d/SKILL.md) | una foto de la prenda | una foto con maniquí invisible |
| [`img-replace-model`](skills/img-replace-model/SKILL.md) | una foto con modelo | la misma foto con otra persona modelo, ficticia |
| [`img-remove-bg`](skills/img-remove-bg/SKILL.md) | una foto de producto | la prenda sobre un fondo liso |
| [`img-recolor`](skills/img-recolor/SKILL.md) | una foto de la prenda | la misma prenda en otro color |

Cada skill tiene tres modos: **generar** (guarda en local), **subir imágenes
existentes** (una ruta, las últimas N de Descargas o una carpeta) y **generar y
publicar**. Antes de publicar clasifica cada imagen en su toma, avisa si faltan tomas
o hay repetidas, muestra los archivos en orden de subida con la portada primero y
espera tu confirmación.

### Prenda a modelo: `img-real-model`

| Entrada | Resultado |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Foto de la prenda (marcador)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Resultado con modelo (marcador)"> |

<details>
<summary>Reproducir</summary>

```bash
node renderer/cli.mjs img-real-model --json \
  --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long \
  --var view=front --var background=#FFFFFF
```

Receta `img-real-model@1.2.0` (todas las tomas llevan pose: sin `pose` elige una que
le queda a cualquier prenda en esa vista y la devuelve en `variables`; agrega `--seed`
para repetirla, o fija la 1.1.0 para el prompt sin pose de la 1.0.0) · modelo:
_pendiente_ · proporción `4:5` · entradas: foto de la prenda, referencia de la modelo.
</details>

#### Set completo: plan de tomas con semilla (v1.1)

`img-real-model` puede planear la página completa de un producto en lugar de una sola
foto. El agente detecta las características de la prenda (capucha, cierre, bolsillos,
logo, ropa deportiva...), te pide confirmarlas y arma una lista de 9 tomas a partir
del catálogo ([`recipes/catalog/shots.json`](recipes/catalog/shots.json)): poses
etiquetadas con las prendas a las que les quedan, expresiones, encuadres, fondos,
tomas sin modelo y el estilismo base (jeans azules y playera lisa en todas las tomas).

| 1 · portada | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| <img src="docs/images/placeholder-output.svg" width="80" alt="Frente (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Abierta (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Tres cuartos (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Frente relajado (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Capucha (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Espalda (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Perfil (marcador)"> | <img src="docs/images/placeholder-input.svg" width="80" alt="Detalle del cierre (marcador)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Packshot fantasma (marcador)"> |

Las reglas son código con pruebas ([`renderer/shots.mjs`](renderer/shots.mjs)): la
portada siempre es una toma de frente con la prenda completa, nunca se usa una pose
que no le queda a la prenda, ninguna expresión aparece en más de 2 tomas seguidas, la
misma semilla (el código de modelo) da la misma lista y, si faltan datos, se usa la
pose segura de frente. Las prendas sin capucha, sin cierre o sin mangas reciben tomas
sustitutas.

```bash
node renderer/plan-cli.mjs inputs --features '{"garmentType":"jacket","closure":"zip","hasHood":true}'
node renderer/plan-cli.mjs plan --seed DEMO-01 \
  --features '{"garmentType":"jacket","closure":"zip","hasHood":true,"hasPockets":true}'
node renderer/cli.mjs img-real-model --var pose=back_view --var model_sex=female \
  --var model_age_group=young --var model_skin_tone=medium --var model_hair_length=long
```

**Una toma por foto (v1.2).** Cuando la persona trae sus propias fotos, la receta
`classify-photo` dice qué muestra cada foto y `choosePose` (o
`node renderer/plan-cli.mjs pose`) elige la pose a partir de ella: una foto de espalda
da una pose de espalda, una del forro la pose abierta, una de frente una pose de
frente que le quede a la prenda, prefiriendo poses que el producto aún no tiene y,
con `recentPoses`, poses que las tomas recientes de la tienda no usaron; sin semilla,
la elección entre poses iguales es al azar. Los acercamientos de la tela se publican
tal cual. Sin foto, `--view front|profile|back`
elige al azar una pose que le queda a cualquier prenda en esa vista; generar
`img-real-model` solo con `view` hace esa misma elección. Una toma usa el
color de fondo de la tienda con `--var background=#RRGGBB`.

**Fotos de entrada.** Lo óptimo son 5 por color y el mínimo 3 (frente cerrado,
espalda y un detalle de la tela y el cierre). Toma las fotos con luz de 5000–5600 K y
CRI 90+, nunca mezcles fuentes de luz, incluye una tarjeta blanca o gris y no uses
filtros. La guía completa está en
[`skill-src/shared/references/input-photo-guide.md`](skill-src/shared/references/input-photo-guide.md).

### Maniquí invisible: `img-floating-3d`

| Entrada | Resultado |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Foto de la prenda (marcador)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Resultado con maniquí invisible (marcador)"> |

<details>
<summary>Reproducir</summary>

```bash
node renderer/cli.mjs img-floating-3d --json --var view=front --var background=#FFFFFF
```

Receta `img-floating-3d@1.0.0` · modelo: _pendiente_ · proporción `4:5` · entrada: foto
de la prenda.
</details>

### Cambio de modelo: `img-replace-model`

| Entrada | Resultado |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Foto con modelo (marcador)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Resultado con otra modelo (marcador)"> |

<details>
<summary>Reproducir</summary>

```bash
node renderer/cli.mjs img-replace-model --json --variant full-swap
```

Receta `img-replace-model@1.0.0#full-swap` · modelo: _pendiente_ · conserva el encuadre
· entradas: foto con modelo, referencia de la modelo.
</details>

### Fondo limpio: `img-remove-bg`

| Entrada | Resultado |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Foto de producto (marcador)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Resultado con fondo limpio (marcador)"> |

<details>
<summary>Reproducir</summary>

```bash
node renderer/cli.mjs img-remove-bg --json --var background=#FFFFFF
```

Receta `img-remove-bg@1.0.0` · modelo: _pendiente_ · conserva el encuadre · entrada:
foto de producto.
</details>

### Recolorear: `img-recolor`

| Entrada | Resultado |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Foto de la prenda (marcador)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Resultado recoloreado (marcador)"> |

<details>
<summary>Reproducir</summary>

```bash
node renderer/cli.mjs img-recolor --json --var target_color=#1F3A5F
```

Receta `img-recolor@1.0.0` · modelo: _pendiente_ · conserva el encuadre · entrada:
foto de la prenda. Agrega `--var "garment_description=the hoodie"` cuando la foto
muestra más de una prenda.
</details>

### gpt-image-2 contra Nano Banana

_Mismas entradas, misma versión de receta, varias muestras de cada uno. Llega con la
primera corrida de evals._

| Receta | gpt-image-2 | Nano Banana |
| --- | --- | --- |
| `img-real-model` | _pendiente_ | _pendiente_ |
| `img-floating-3d` | _pendiente_ | _pendiente_ |
| `img-replace-model` | _pendiente_ | _pendiente_ |
| `img-remove-bg` | _pendiente_ | _pendiente_ |
| `img-recolor` | _pendiente_ | _pendiente_ |

### Costo aproximado por imagen

| Vía | Costo |
| --- | --- |
| Codex CLI con plan de ChatGPT | incluido en el plan, dentro de sus límites |
| App de Gemini y luego modo de subida | incluido en el plan, dentro de sus límites |
| API de OpenAI (gpt-image-2) | _pendiente_ |
| API de Gemini (Nano Banana) | _pendiente_ |

## Instalación

Necesitas Node.js 26 (LTS) o más reciente (para el renderer y los scripts de apoyo). No hay
otras dependencias.

**Claude Code** (plugin):

```
/plugin marketplace add jorge151095/fashion-catalog-skills
/plugin install fashion-catalog-skills@fashion-catalog-skills
```

**Codex CLI** (skills): clona el repo y enlaza los skills en `~/.codex/skills`:

```bash
./scripts/install-codex.sh
```

**Gemini CLI** (extensión):

```bash
gemini extensions install https://github.com/jorge151095/fashion-catalog-skills
```

Claude Code y Gemini CLI no generan imágenes por sí mismos. En ese caso los skills
usan un servidor MCP de generación de imágenes si tienes uno conectado, o te dan el
prompt para generar en la app de ChatGPT o de Gemini y siguen con el modo de subida.

### Desde tu teléfono (Codex Remote)

Puedes hacer una sesión de fotos desde el teléfono mientras los skills corren en tu
computadora. En la app de ChatGPT del teléfono, abre la pestaña Codex (Remote en
versiones anteriores) y emparéjala con la app de escritorio de Codex; las fotos que
adjuntas en el teléfono le llegan al agente del escritorio, que las genera y publica
sin transferir archivos.

1. Empareja una sola vez desde la app de escritorio: Configuración, Conexiones y la
   opción para controlar esta Mac o PC, y escanea el código QR con el teléfono. (Los
   nombres de los menús son aproximados y pueden cambiar entre versiones.)
2. Usa la misma cuenta y el mismo espacio de trabajo en los dos dispositivos. Deja la
   computadora encendida, sin suspender, con conexión y con la app de escritorio
   abierta.
3. Toma las fotos con la cámara del teléfono y adjúntalas en el chat de Codex, por
   ejemplo "ponle esta chamarra a un modelo y agrégala a JK-204, color olivo".

## Recetas

Una receta es un documento JSON ([esquema](schema/recipe.schema.json)): una plantilla
de prompt con variables con nombre, fragmentos compartidos
(`{{>garment_fidelity_rules}}`), tablas de valores, parámetros (proporción, tamaño), el
modelo recomendado por proveedor, variantes y una versión semántica con su changelog.
El texto compartido vive en [`recipes/shared/`](recipes/shared/).

```bash
node renderer/cli.mjs --list
node renderer/cli.mjs img-real-model --describe
node renderer/cli.mjs img-floating-3d --var view=back --adjust keep_color --rejected
```

Desde código:

```js
import { renderPrompt } from "fashion-catalog-skills";
import { loadRecipeSet } from "fashion-catalog-skills/load";

const { prompt, images, params } = renderPrompt(await loadRecipeSet("img-floating-3d"), {
  variables: { view: "front" },
  modifiers: { adjustments: ["keep_color"], instruction: "keep the hood down" }
});
```

**Modificadores** para reintentos: `adjustments` (correcciones predefinidas como
`keep_garment` o `natural_face`, más las palabras de quien administra la tienda, entre
comillas y por debajo de las reglas de la prenda) y `rejected_attempt` (la imagen
rechazada va al final como ejemplo de lo que hay que evitar).

**Versionado.** Cualquier cambio en el texto que produce una receta sube su versión.
La versión más reciente vive en `recipes/<id>.json` y las anteriores se quedan en
[`recipes/versions/`](recipes/versions/). Si fijas una versión
(`--recipe-version 1.0.0`, o el tercer argumento de `loadRecipeSet`), obtienes el
mismo prompt byte por byte.

## Contrato MCP

[`docs/mcp-contract.md`](docs/mcp-contract.md) define cuatro herramientas que una
tienda puede implementar: `get_image_recipe`, `find_product({ modelCode } | { barcode })`,
`request_product_image_upload` (URL firmada) y `attach_product_images` (en orden, por
grupo de color, `append` por defecto o `replace`). Tres herramientas opcionales guían
una sesión de fotos: `get_photo_plan_context` (cada color y cuántas imágenes tiene),
`list_ai_models` (elegir el modelo en cada sesión y recibir su retrato) y
`get_upload_link` (una página de subida en el teléfono con un espacio por toma
planeada, para apps de chat que no pueden enviar archivos). Con un MCP de tienda
conectado, los skills le piden la receta para producir exactamente la versión que la
tienda fijó; si no, usan la copia que traen incluida. Una tienda también puede servir
la sesión guiada completa a clientes conectados solo por MCP:
[`recipes/mcp/photo-session.json`](recipes/mcp/photo-session.json) trae las
instrucciones del servidor y un prompt `photo_session`.

## Desarrollo

```bash
npm test               # pruebas de paridad, del renderer, del plan de tomas y de los skills
npm run bundle         # copia recetas y scripts dentro de cada skill
node evals/run.mjs --plan
```

Las reglas del repositorio están en [AGENTS.md](AGENTS.md).

## Créditos

- El formato del README (entrada y resultado lado a lado, con el comando reproducible
  plegado en cada skill) está inspirado en
  [dlazy-ai/ecommerce-skills](https://github.com/dlazy-ai/ecommerce-skills) (MIT).
- Los presets planeados se basan en la guía pública
  [Amazon Fashion Clothing Image Style Guide](https://m.media-amazon.com/images/G/65/SG3P/LISTING_GUIDES/Amazon_Fashion_Clothing_Image_Style_Guide.pdf)
  y en la [guía de imágenes de ropa de Zalando](https://partner.zalando.com/university/article/apparel-image-guide).

Todas las imágenes de ejemplo de este repositorio son propias. Nunca se usan fotos de
productos de otras marcas, ni siquiera como entrada.

## Licencia

[MIT](LICENSE)
