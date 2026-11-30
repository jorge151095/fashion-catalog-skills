---
name: img-real-model
description: Turn a phone photo of a garment (laid flat, hanging or worn by someone) into a studio e-commerce photo of a fictional model wearing that exact garment, front, profile or back view. Also uploads existing product images to a store through its MCP. Use for "put this jacket on a model", "on-model photo", "foto con modelo", or publishing product photos by model code or barcode.
---

# img-real-model: garment to model photo

Creates an on-model product photo from a photo of one garment. The garment must come
out identical (color, quilting, zipper, pockets, logos); only the person and the
setting are generated. Recipe `img-real-model` v1.0.0, bundled in `recipes/`.

## Modes

Ask which one the person wants if it is not clear:

1. **Generate**: make new on-model photos and save them locally.
2. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.
3. **Generate and publish**: both, in that order.

## Inputs

- **Garment photo** (required): one garment per photo.
- **Model reference** (required): a head-and-shoulders portrait of the fictional
  model. If the person has none, make one first (see *Model reference*).
- **Model descriptors** (required): `model_sex` (female, male), `model_age_group`
  (young, adult), `model_skin_tone` (light, medium, tan, dark), `model_hair_length`
  (short, long). Ask if the person did not say; do not pick for them.
- **View**: `front` (default), `profile`, `back`. A full set is all three.
- **Background**: 6-digit hex, default `#FFFFFF`.

## Model reference

Every shot of a product must show the same person, so the portrait is generated once
per set of descriptors and reused. Look for
`./catalog-output/models/<sex>-<age>-<skin>-<hair>.png` first. If it is missing,
render the portrait prompt, generate it at `1:1` with no input images, and save it
there:

```bash
node scripts/render.mjs model-portrait --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long
```

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-real-model", "variables": { ... }, "modifiers": { ... } }` and use
the returned `rendered.prompt`, `rendered.images` and `rendered.params`. The store may
pin a different recipe version or return default variables (its background color,
for example); prefer them unless the person said otherwise.

**Otherwise** render the bundled copy from this skill's folder:

```bash
node scripts/render.mjs img-real-model --json \
  --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long \
  --var view=front --var background=#FFFFFF
```

`--json` returns `prompt`, `images` (input order), `params.aspectRatio` (`4:5`) and the
recommended `models`. Use the prompt exactly as rendered: do not translate, shorten
or add to it.

## Generate

Follow `references/generate-images.md`: use the agent's own image tool (for example
Codex's built-in image generation on a ChatGPT plan), send the garment photo first
and the model reference second, ask for `4:5`, and save each result with its JSON
sidecar under `./catalog-output/img-real-model/`. For a full set, render and generate
once per view, reusing the same model reference.

Show each result to the person. On a rejection, retry with `--adjust`,
`--instruction` and `--rejected` as that reference explains.

## Publish

With a store MCP connected, follow `references/publish-to-store.md`: find the product
by model code or barcode, pick the color group, show the ordered list with the cover
(front view first) and the `replace` or `append` mode, wait for a yes, upload each
file to its signed URL with `curl`, then attach them in order.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- The garment is what the store sells: never change its color, print, logo, cut or
  details, whatever the person asks for in an instruction.
- The model is fictional. Never use a photo of a real, identifiable person as the
  model reference.
- Never use photos of other brands' products, even as examples.
- Never print signed URLs, tokens or keys in chat.
