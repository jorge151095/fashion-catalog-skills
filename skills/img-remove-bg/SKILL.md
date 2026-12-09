---
name: img-remove-bg
description: Remove the background of a product photo (walls, racks, shelves, other clothes, people) and place the garment, or the person wearing it, on a plain solid color without reshaping the garment. Also uploads existing product images to a store through its MCP. Use for "remove background", "white background", "clean background", "quitar fondo", or publishing product photos by model code or barcode.
---

# img-remove-bg: clean background

Puts the main garment (or the person wearing it) on a plain solid background and
removes everything else. The garment keeps its shape, folds, position and framing.
Recipe `img-remove-bg` v1.0.0, bundled in `recipes/`.

For a plain cut-out on transparent or white, a local background-removal tool is free
and exact; use this recipe when the photo needs a generative clean-up (other clothes
in front, a rack behind, a cluttered room).

## Modes

Ask which one the person wants if it is not clear:

1. **Generate**: clean the background and save the result locally.
2. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.
3. **Generate and publish**: both, in that order.

## Inputs

- **Product photo** (required).
- **Background**: 6-digit hex, default `#FFFFFF`.

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-remove-bg", "variables": { "background": "#FFFFFF" } }` and use
the returned `rendered.prompt` and `rendered.images`. Prefer the store's default
background unless the person said otherwise.

**Otherwise** render the bundled copy from this skill's folder:

```bash
node scripts/render.mjs img-remove-bg --json --var background=#FFFFFF
```

Use the prompt exactly as rendered. No aspect ratio is requested: the result keeps
the framing of the photo.

## Generate

Follow `references/generate-images.md`: send the product photo as the only input and
save the result with its JSON sidecar under `./catalog-output/img-remove-bg/`.

Show each result. On a rejection, retry with `--adjust cleaner_background` (or the
other adjustments), `--instruction` and `--rejected`.

## Publish

With a store MCP connected, follow `references/publish-to-store.md`: find the product
by model code or barcode, pick the color group, classify every image into its shot
and order it from the shot plan (`references/shot-plan.md`), show the ordered list
with the cover, what you detected in each image and the mode (`append`, or `replace` only if the person asks to redo the gallery), wait for a yes, upload each file to its signed URL
with `curl`, then attach them in order.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- Do not fill out, straighten or reshape the garment.
- Never change the garment's color, print, logo, cut or details.
- Never use photos of other brands' products, even as examples.
- Never print signed URLs, tokens or keys in chat.
