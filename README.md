# fashion-catalog-skills

**Fashion product-photo skills for coding agents.** Turn phone photos of garments into
catalog photos (on a model, ghost mannequin, model replacement, recolor, clean background) with
the agent you already use (Claude Code, Codex CLI or Gemini CLI), and publish them to
your store through an open MCP contract.

[Español](README.es.md) · [MCP contract](docs/mcp-contract.md) · [Recipes](recipes/) · [Evals](evals/) · [Changelog](CHANGELOG.md)

## Why this repo

- **Subscription first.** Generate with your agent's own image tool, for example Codex
  on a ChatGPT plan, with no API key. Paid APIs are only a fallback.
- **Recipes as data, shared with a production app.** Prompts are versioned JSON,
  rendered by a tiny dependency-free renderer. v1.0 renders word for word the prompts
  of a fashion store's AI studio that is live in production, checked by 127 parity
  tests.
- **Open MCP upload contract.** Any store can implement four tools to receive images by
  model code or barcode, per color group, in order, with an explicit `replace` or
  `append`. Image bytes go to a signed URL with `curl`; they never pass through the
  model.
- **Evals across providers.** The same recipe and inputs on gpt-image-2 and Nano
  Banana, scored by automatic checks and an LLM judge. *(Scaffold in v1.0.)*
- **Marketplace-aware.** Presets will follow public guides from Amazon Fashion and
  Zalando. *(Planned.)*

## Skills

| Skill | Turns | Into |
| --- | --- | --- |
| [`img-real-model`](skills/img-real-model/SKILL.md) | a garment photo | a fictional model wearing it |
| [`img-floating-3d`](skills/img-floating-3d/SKILL.md) | a garment photo | a ghost-mannequin photo |
| [`img-replace-model`](skills/img-replace-model/SKILL.md) | an on-model photo | the same photo with a fictional model |
| [`img-remove-bg`](skills/img-remove-bg/SKILL.md) | a product photo | the garment on a plain background |
| [`img-recolor`](skills/img-recolor/SKILL.md) | a garment photo | the same garment in another color |

Every skill has three modes: **generate** (save locally), **upload existing** (a path,
the last N files in Downloads, or a folder) and **generate and publish**. Before
publishing it classifies each image into its shot, warns about missing or duplicate
shots, shows the files in upload order with the cover first, and waits for a yes.

### Garment to model: `img-real-model`

| Input | Result |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Garment photo (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="On-model result (placeholder)"> |

<details>
<summary>Reproduce</summary>

```bash
node renderer/cli.mjs img-real-model --json \
  --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long \
  --var view=front --var background=#FFFFFF
```

Recipe `img-real-model@1.2.0` (every shot is posed: without `pose` it picks one that
suits any garment in the view, reported in `variables`; add `--seed` to reproduce it,
or pin 1.1.0 for the unposed 1.0.0 prompt) · model: _TBD_ · aspect ratio `4:5` ·
inputs: garment photo, model reference.
</details>

#### Full set: a seeded shot plan (v1.1)

`img-real-model` can plan a whole product page instead of one photo. The agent
detects the garment's features (hood, zipper, pockets, logo, activewear...), asks you
to confirm them, and builds a 9-shot list from the shot catalog
([`recipes/catalog/shots.json`](recipes/catalog/shots.json)): poses tagged with the
garments they suit, expressions, framings, backdrops, model-free shots and the base
styling (blue jeans and a plain t-shirt in every shot).

| 1 · cover | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| <img src="docs/images/placeholder-output.svg" width="80" alt="Front (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Open front (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Three-quarter (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Relaxed front (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Hood (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Back (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Side (placeholder)"> | <img src="docs/images/placeholder-input.svg" width="80" alt="Zip close-up (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="80" alt="Ghost packshot (placeholder)"> |

The rules are code with tests ([`renderer/shots.mjs`](renderer/shots.mjs)): the cover
is always a front-facing shot of the whole garment, a pose that does not suit the
garment is never used, no expression appears in more than 2 shots in a row, the same
seed (the model code) gives the same list, and missing data falls back to the safe
front pose. Garments without a hood, zipper or sleeves get substitute shots.

```bash
node renderer/plan-cli.mjs inputs --features '{"garmentType":"jacket","closure":"zip","hasHood":true}'
node renderer/plan-cli.mjs plan --seed DEMO-01 \
  --features '{"garmentType":"jacket","closure":"zip","hasHood":true,"hasPockets":true}'
node renderer/cli.mjs img-real-model --var pose=back_view --var model_sex=female \
  --var model_age_group=young --var model_skin_tone=medium --var model_hair_length=long
```

**One shot per photo (v1.2).** When the person brings their own photos, the
`classify-photo` recipe says what each photo shows and `choosePose` (or
`node renderer/plan-cli.mjs pose`) picks the pose from it: a back photo gives a back
pose, a lining photo the open pose, a front photo a front pose the garment suits,
preferring poses the product does not have yet and, with `recentPoses`, poses the
store's recent shots did not use; without a seed the pick among equal poses is random.
Fabric close-ups are published as they are. Without a photo,
`--view front|profile|back` picks a random pose that suits any garment in that view;
rendering `img-real-model` with only `view` does the same pick itself. A shot takes the store's background color with
`--var background=#RRGGBB`.

**Garment color (v1.3).** Image models drift dark garments toward navy or black
unless the prompt says what the color is, and a vision model naming the color itself
is unstable. So `classify-photo` 1.1.0 puts a box on a plain area of each color zone
(`colors[].box_2d`) and reports the photo's light; read those pixels, take
`medianLab` and pass `describeGarmentColors` and `describeLighting`
(`fashion-catalog-skills/colors`) as `img-real-model`'s `garment_colors` and
`photo_lighting`. The same pixels always give the same words, and a bicolor garment
gets one entry per color.

**Input photos.** 5 per color is optimal, 3 the minimum (front closed, back, and a
close-up of the fabric and zipper). Shoot under 5000–5600 K light with CRI 90+, never
mix light sources, include a white or gray card, and do not use filters. The full
guide is in
[`skill-src/shared/references/input-photo-guide.md`](skill-src/shared/references/input-photo-guide.md).

### Ghost mannequin: `img-floating-3d`

| Input | Result |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Garment photo (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Ghost-mannequin result (placeholder)"> |

<details>
<summary>Reproduce</summary>

```bash
node renderer/cli.mjs img-floating-3d --json --var view=front --var background=#FFFFFF
```

Recipe `img-floating-3d@1.0.0` · model: _TBD_ · aspect ratio `4:5` · input: garment
photo.
</details>

### Replace the model: `img-replace-model`

| Input | Result |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="On-model photo (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Replaced-model result (placeholder)"> |

<details>
<summary>Reproduce</summary>

```bash
node renderer/cli.mjs img-replace-model --json --variant full-swap
```

Recipe `img-replace-model@1.0.0#full-swap` · model: _TBD_ · keeps input framing ·
inputs: on-model photo, model reference.
</details>

### Clean background: `img-remove-bg`

| Input | Result |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Product photo (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Clean-background result (placeholder)"> |

<details>
<summary>Reproduce</summary>

```bash
node renderer/cli.mjs img-remove-bg --json --var background=#FFFFFF
```

Recipe `img-remove-bg@1.0.0` · model: _TBD_ · keeps input framing · input: product
photo.
</details>

### Recolor: `img-recolor`

| Input | Result |
| --- | --- |
| <img src="docs/images/placeholder-input.svg" width="240" alt="Garment photo (placeholder)"> | <img src="docs/images/placeholder-output.svg" width="240" alt="Recolored result (placeholder)"> |

<details>
<summary>Reproduce</summary>

```bash
node renderer/cli.mjs img-recolor --json --var target_color=#1F3A5F
```

Recipe `img-recolor@1.0.0` · model: _TBD_ · keeps input framing · input: garment
photo. Add `--var "garment_description=the hoodie"` when the photo shows more than
one garment.
</details>

### gpt-image-2 vs Nano Banana

_Same inputs, same recipe version, several samples each. Coming with the first eval
run._

| Recipe | gpt-image-2 | Nano Banana |
| --- | --- | --- |
| `img-real-model` | _TBD_ | _TBD_ |
| `img-floating-3d` | _TBD_ | _TBD_ |
| `img-replace-model` | _TBD_ | _TBD_ |
| `img-remove-bg` | _TBD_ | _TBD_ |
| `img-recolor` | _TBD_ | _TBD_ |

### Approximate cost per image

| Route | Cost |
| --- | --- |
| Codex CLI on a ChatGPT plan | included in the plan, within its limits |
| Gemini app, then upload mode | included in the plan, within its limits |
| OpenAI API (gpt-image-2) | _TBD_ |
| Gemini API (Nano Banana) | _TBD_ |

## Install

Requires Node.js 26 (LTS) or newer (for the renderer and helper scripts). No other
dependencies.

**Claude Code** (plugin):

```
/plugin marketplace add jorge151095/fashion-catalog-skills
/plugin install fashion-catalog-skills@fashion-catalog-skills
```

**Codex CLI** (skills): clone the repo, then link the skills into `~/.codex/skills`:

```bash
./scripts/install-codex.sh
```

**Gemini CLI** (extension):

```bash
gemini extensions install https://github.com/jorge151095/fashion-catalog-skills
```

Claude Code and Gemini CLI have no built-in image output. The skills then use an
image-generation MCP server if you have one connected, or hand you the prompt to
generate in the ChatGPT or Gemini app and continue with the upload mode.

### From your phone (Codex Remote)

You can run a photo session from your phone while the skills run on your computer.
In the ChatGPT phone app, open the Codex tab (called Remote in older versions) and
pair it with the Codex desktop app; the photos you attach on the phone reach the
desktop agent, which generates and publishes them with no file transfer.

1. Pair once from the desktop app: Settings, Connections, then the option to control
   this Mac or PC, and scan the QR code with your phone. (Menu names are approximate
   and may change between app versions.)
2. Use the same account and workspace on both devices. Keep the computer awake and
   online, with the desktop app open.
3. Take the photos with the phone camera and attach them in the Codex chat, for
   example "put this jacket on a model and add it to JK-204, color olive".

## Recipes

A recipe is a JSON document ([schema](schema/recipe.schema.json)): a prompt template
with named variables, shared fragments (`{{>garment_fidelity_rules}}`), lookup tables,
parameters (aspect ratio, size), the recommended model per provider, variants, and a
semantic version with its changelog. Shared text lives in
[`recipes/shared/`](recipes/shared/).

```bash
node renderer/cli.mjs --list
node renderer/cli.mjs img-real-model --describe
node renderer/cli.mjs img-floating-3d --var view=back --adjust keep_color --rejected
```

From code:

```js
import { renderPrompt } from "fashion-catalog-skills";
import { loadRecipeSet } from "fashion-catalog-skills/load";

const { prompt, images, params } = renderPrompt(await loadRecipeSet("img-floating-3d"), {
  variables: { view: "front" },
  modifiers: { adjustments: ["keep_color"], instruction: "keep the hood down" }
});
```

**Modifiers** for retries: `adjustments` (preset corrections such as `keep_garment`
or `natural_face`, plus the store owner's own words, quoted and ranked below the
garment rules) and `rejected_attempt` (the rejected image goes last as an example of
what to avoid).

**Versioning.** Any change to the rendered text bumps a recipe's version. The latest
version lives in `recipes/<id>.json`; earlier ones stay in
[`recipes/versions/`](recipes/versions/). Pin a version
(`--recipe-version 1.0.0`, or the third argument of `loadRecipeSet`) and you get the
same prompt, byte for byte.

## MCP contract

[`docs/mcp-contract.md`](docs/mcp-contract.md) defines four tools a store can
implement: `get_image_recipe`, `find_product({ modelCode } | { barcode })`,
`request_product_image_upload` (signed URL) and `attach_product_images` (ordered, per
color group, `append` by default or `replace`). Three optional tools support a guided
photo session: `get_photo_plan_context` (each color and its image count),
`list_ai_models` (pick the model each session and get its portrait) and
`get_upload_link` (a phone upload page with one slot per planned shot, for chat apps
that cannot send files). When a store MCP is connected, the skills ask it for the
recipe so they render exactly what the store has pinned; otherwise they use their
bundled copy. A store can also serve the whole guided session to clients connected
only over MCP: [`recipes/mcp/photo-session.json`](recipes/mcp/photo-session.json)
holds the server instructions and a `photo_session` prompt.

## Development

```bash
npm test               # parity, renderer, shot plan and skill bundle tests
npm run bundle         # copy recipes and scripts into each skill folder
node evals/run.mjs --plan
```

See [AGENTS.md](AGENTS.md) for the repository rules.

## Credits

- The README layout (input and result side by side, with a folded reproducible
  command per skill) is inspired by
  [dlazy-ai/ecommerce-skills](https://github.com/dlazy-ai/ecommerce-skills) (MIT).
- Planned presets draw on the public
  [Amazon Fashion Clothing Image Style Guide](https://m.media-amazon.com/images/G/65/SG3P/LISTING_GUIDES/Amazon_Fashion_Clothing_Image_Style_Guide.pdf)
  and the [Zalando apparel image guide](https://partner.zalando.com/university/article/apparel-image-guide).

All example images in this repository are our own. Photos of other brands' products
are never used, not even as inputs.

## License

[MIT](LICENSE)
