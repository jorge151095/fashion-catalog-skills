---
name: img-recolor
description: Change the color of one garment in a product photo to a target hex color, keeping its shadows, folds, texture, quilting and shape and leaving zippers, trims, logos, the person and the background untouched, to show a color variant that has no photo yet. Also uploads existing product images to a store through its MCP. Use for "recolor this jacket", "make this in navy", "show the red variant", "recolorear", "cambiar color de la prenda", or publishing product photos by model code or barcode.
---

# img-recolor: recolor a garment

Makes a photo of a color variant from a photo of the same garment in another color.
Only the garment's color changes: shadows, folds, texture, quilting, shape, zippers,
trims, logos, the person and the background stay as they are. Recipe `img-recolor`
v1.0.0, bundled in `recipes/`.

A plain single-color garment can often be recolored locally for free with an image
editor. Use this recipe when the garment has several colors, a print, or lighting a
simple hue shift would ruin.

## Modes

Ask which one the person wants if it is not clear:

1. **Generate**: recolor and save the result locally.
2. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.
3. **Generate and publish**: both, in that order.

## Inputs

- **Product photo** (required): the garment in its current color.
- **Target color** (required): 6-digit hex, for example `#1F3A5F`. If the person
  gives a color name, ask for the hex, or take it from the variant's color in the
  store (`colorHex` from `find_product`). Never guess a hex from a name.
- **Garment description** (optional, up to 120 characters): the person's own words
  for which garment to recolor when the photo shows more than one, for example
  "the hoodie". Pass their words as they wrote them. Leave it out to recolor the main
  garment.

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-recolor", "variables": { "target_color": "#1F3A5F" } }` (add
`garment_description` when given) and use the returned `rendered.prompt` and
`rendered.images`.

**Otherwise** render the bundled copy from this skill's folder:

```bash
node scripts/render.mjs img-recolor --json --var target_color=#1F3A5F \
  --var "garment_description=the hoodie"
```

Use the prompt exactly as rendered. No aspect ratio is requested: the result keeps
the framing of the photo.

## Generate

Follow `references/generate-images.md`: send the product photo as the only input and
save the result with its JSON sidecar under `./catalog-output/img-recolor/`.

Compare the result with the photo before showing it: same shape, folds and details,
and only the target garment changed. On a rejection, retry with `--adjust keep_color`
or `keep_garment`, `--instruction` and `--rejected`.

## Publish

A recolored photo belongs to the color group of the **target** color, not the
original one. With a store MCP connected, follow `references/publish-to-store.md`:
find the product by model code or by a barcode of the target color, pick that color
group, classify every image into its shot and order it from the shot plan
(`references/shot-plan.md`), show the ordered list with the cover, what you detected
in each image and the mode (`append`, or `replace` only if the person asks to redo the gallery), wait
for a yes, upload each file to its signed URL with `curl`, then attach them in order.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- Only publish a recolor for a color the store actually sells. A photo of a color
  that does not exist misleads buyers.
- Never change zippers, trims, logos, labels, the person, the skin or the background.
- Never use photos of other brands' products, even as examples.
- Never print signed URLs, tokens or keys in chat.
