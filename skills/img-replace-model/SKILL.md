---
name: img-replace-model
description: Replace the person in an existing on-model product photo with a fictional model while keeping the garment, pose, framing and background untouched; a full face-and-hair swap, or a masked face-only swap when a mask is available. Also uploads existing product images to a store through its MCP. Use for "change the model", "swap the face", "anonymize the model", "cambiar modelo", or publishing product photos by model code or barcode.
---

# img-replace-model: replace the model

Replaces the person in a photo that already shows the garment being worn. Useful when
a photo has the right garment and pose but a person who cannot appear in the catalog.
Recipe `img-replace-model` v1.0.0, bundled in `recipes/`, with two variants:

| Variant | What changes | Needs |
| --- | --- | --- |
| `full-swap` (default) | Face and hair | The photo and a model reference |
| `masked-face` | Eyes, brows, nose, mouth and cheeks only | The photo, a model reference and a mask, plus an image tool that accepts a mask (inpainting) |

Use `full-swap` unless the person has a mask and an inpainting tool.

## Modes

Ask which one the person wants if it is not clear:

1. **Generate**: replace the model and save the result locally.
2. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.
3. **Generate and publish**: both, in that order.

## Inputs

- **On-model photo** (required): a person wearing the garment.
- **Model reference** (required): head-and-shoulders portrait of the fictional model.
  If the store offers `list_ai_models`, ask which model to use in this session (nothing
  is stored between sessions), then call it with that `identityId` and use the
  portrait image it returns. Otherwise reuse `./catalog-output/models/<sex>-<age>-<skin>-<hair>.png` when it exists;
  otherwise make one with the `model-portrait` recipe and save it there:

  ```bash
  node scripts/render.mjs model-portrait --var model_sex=female --var model_age_group=adult \
    --var model_skin_tone=tan --var model_hair_length=short
  ```

  Generate it at `1:1` with no input images. Ask for the four descriptors; do not pick
  them.
- **Mask** (only for `masked-face`): white over the facial features, black elsewhere,
  same size as the photo.

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-replace-model", "variant": "full-swap" }` and use the returned
`rendered.prompt` and `rendered.images`.

**Otherwise** render the bundled copy from this skill's folder:

```bash
node scripts/render.mjs img-replace-model --json --variant full-swap
```

The prompt has no variables. Use it exactly as rendered. No aspect ratio is
requested: the result keeps the framing of the photo.

## Generate

Follow `references/generate-images.md`: send the on-model photo first and the model
reference second (and the mask, for `masked-face`, the way the tool expects it), and
save the result with its JSON sidecar under `./catalog-output/img-replace-model/`.

Check the result before showing it: the collar, logo and folds must be unchanged and
the new head the same size as the old one. On a rejection, retry with `--adjust`,
`--instruction` and `--rejected`.

## Publish

With a store MCP connected, follow `references/publish-to-store.md`: find the product
by model code or barcode, pick the color group, classify every image into its shot
and order it from the shot plan (`references/shot-plan.md`), show the ordered list
with the cover, what you detected in each image and the mode (`append`, or `replace` only if the person asks to redo the gallery), wait for a yes, upload each file to its signed URL
with `curl`, then attach them in order.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- The clothes stay exactly as they are: never redraw them to fit the new neck.
- The new model is fictional. Never put a real, identifiable person's face on a photo.
- Only replace people the person has the right to replace, in photos they own.
- Never use photos of other brands' products, even as examples.
- Never print signed URLs, tokens or keys in chat.
