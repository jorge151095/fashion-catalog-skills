---
name: img-floating-3d
description: Turn a phone photo of a garment into an invisible ghost-mannequin product photo (the garment floating in 3D, filled with volume as if worn by an invisible person), front, profile or back view, on a plain background. Also uploads existing product images to a store through its MCP. Use for "ghost mannequin", "invisible mannequin", "floating garment", "maniquí invisible", or publishing product photos by model code or barcode.
---

# img-floating-3d: ghost mannequin

Creates a ghost-mannequin photo from a photo of one garment: any person is removed
and the garment keeps its shape as if worn. The garment must come out identical.
Recipe `img-floating-3d` v1.0.0, bundled in `recipes/`.

Marketplaces such as Amazon accept a ghost mannequin as the main image when a model
is not allowed there.

## Modes

Ask which one the person wants if it is not clear:

1. **Generate**: make new ghost-mannequin photos and save them locally.
2. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.
3. **Generate and publish**: both, in that order.

## Inputs

- **Garment photo** (required): laid flat, hanging, or worn by someone (the person is
  removed). One garment per photo.
- **View**: `front` (default), `profile`, `back`.
- **Background**: 6-digit hex, default `#FFFFFF`.

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-floating-3d", "variables": { ... } }` and use the returned
`rendered.prompt`, `rendered.images` and `rendered.params`. Prefer the store's pinned
version and default variables unless the person said otherwise.

**Otherwise** render the bundled copy from this skill's folder:

```bash
node scripts/render.mjs img-floating-3d --json --var view=front --var background=#FFFFFF
```

`--json` returns `prompt`, `images` (input order), `params.aspectRatio` (`4:5`) and the
recommended `models`. Use the prompt exactly as rendered.

## Generate

Follow `references/generate-images.md`: use the agent's own image tool, send the
garment photo as the only input, ask for `4:5`, and save each result with its JSON
sidecar under `./catalog-output/img-floating-3d/`.

Show each result. On a rejection, retry with `--adjust`, `--instruction` and
`--rejected` as that reference explains.

## Publish

With a store MCP connected, follow `references/publish-to-store.md`: find the product
by model code or barcode, pick the color group, classify every image into its shot
and order it from the shot plan (`references/shot-plan.md`), show the ordered list
with the cover, what you detected in each image and the mode (`append`, or `replace` only if the person asks to redo the gallery), wait for a yes, upload each file to its signed URL
with `curl`, then attach them in order.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- Never change the garment's color, print, logo, cut or details.
- No person, hanger, hands or props may remain in the result.
- Never use photos of other brands' products, even as examples.
- Never print signed URLs, tokens or keys in chat.
