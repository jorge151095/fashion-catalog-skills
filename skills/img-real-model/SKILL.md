---
name: img-real-model
description: Turn phone photos of a garment (laid flat, hanging or worn by someone) into studio e-commerce photos of a fictional model wearing that exact garment, from a single shot to a full planned set per color with varied poses and expressions, plus ghost-mannequin and detail shots, in the right upload order. Also uploads existing product images to a store through its MCP. Use for "put this jacket on a model", "on-model photos", "full photo set", "foto con modelo", "sesión de fotos", or publishing product photos by model code or barcode.
---

# img-real-model: garment to model photos

Creates on-model product photos from photos of one garment. The garment must come out
identical (color, quilting, zipper, pockets, logos); only the person, the pose and the
setting are generated. Recipe `img-real-model` v1.3.0, bundled in `recipes/`, with
the shot catalog in `recipes/catalog/shots.json`.

## Modes

Ask which one the person wants if it is not clear:

1. **Full set** (recommended for a new product): plan every shot of one color from
   the shot catalog, generate them one by one, check the set and publish it in order.
2. **One shot per photo**: for each garment photo, classify what it shows and let the
   shot catalog pick the pose (see *One shot per photo*). Use this when the person
   brings their own photos and wants a model shot of each.
3. **Single shot in a view**: the person asks for a front, profile or back shot and
   has no classified photo. Let the catalog pick a pose for that view
   (`node scripts/plan.mjs pose --view front`); it is random among the poses that
   suit any garment, and avoids the product's used poses when you pass `--used`.
4. **Upload existing**: publish images that already exist (a path, the last N files
   in Downloads, or a folder). Skip to *Publish*.

**A garment photo is an input, not a product image.** When the person sends a photo of
the garment (on a hanger, laid flat, worn by someone) and says "add it to that
variant", "súbela" or "publish this", the default is to generate the on-model shot
from it and publish the generated image. Upload the photo itself only when they ask
for that explicitly ("súbela tal cual", "the original photo, as it is"). When you
cannot tell, ask one question before doing anything: "¿La original o la generada con
modelo?" (in the person's language). A "yes" to a plan that only says "upload" is not
a request to publish the raw photo.

## Inputs

- **Garment photos** (required): per color, 5 optimal and 3 minimum. Show
  `references/input-photo-guide.md` when the session starts (what to shoot, and how
  to light it without daylight: 5000-5600 K, CRI 90+, no mixed light, a white or gray
  card in the first photo, no filters) and its one-line reminder before each photo.
- **Model reference** (required): a head-and-shoulders portrait of the fictional
  model. If the person has none, make one first (see *Model reference*).
- **Model descriptors** (required): `model_sex` (female, male), `model_age_group`
  (young, adult), `model_skin_tone` (light, medium, tan, dark), `model_hair_length`
  (short, long). They come from the chosen model when the store offers
  `list_ai_models`; otherwise ask if the person did not say. Do not pick for them. Use the same
  identity for every shot of a product.
- **Model code** (for a full set): the seed that makes the plan reproducible.

## Model reference

**Store with `list_ai_models`.** Ask which model to use at the start of every session,
even if an earlier session used one: nothing is stored, and the same store may shoot
a woman, then a man. Call `list_ai_models`, show the identities (sex, age group, skin
tone, hair length) and let the person pick. Then call
`list_ai_models({ "identityId": "<chosen>" })`: it returns that model's portrait as an
image (generated first when missing). Use that image as the model reference for
every shot of the session, and its `sex`, `ageGroup`, `skinTone` and `hairLength` as
`model_sex`, `model_age_group`, `model_skin_tone` and `model_hair_length`. Keep the
choice in the conversation only. If the image does not come through, download
`portraitUrl` to `./catalog-output/models/` and use that file.

**Otherwise**, every shot of a product must show the same person, so the portrait is
generated once per set of descriptors and reused. Look for
`./catalog-output/models/<sex>-<age>-<skin>-<hair>.png` first. If it is missing,
render the portrait prompt, generate it at `1:1` with no input images, and save it
there:

```bash
node scripts/render.mjs model-portrait --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long
```

## Full set

Follow `references/shot-plan.md`. In short:

0. **Where it stands.** If the store offers `get_photo_plan_context`, call it with the
   model code, list the colors and their image counts, and plan the colors with 0
   images unless the person asks for more. Then pick the model (see *Model reference*).
1. **Features.** Detect them in the input photos (garment type, closure, hood,
   pockets, kangaroo pocket, high collar, logo, sleeve detail; ask about activewear
   and packable parts) and confirm in one line: "I see a hood and a zipper, no logo.
   Correct?" Leave out what you cannot tell.
2. **Plan.** `node scripts/plan.mjs plan --seed <model code> --model-sex <sex>
   --features '<json>' --inputs <input photos you have>`. Show the numbered list:
   position 1 is the cover, always a front view of the whole garment. Incompatible
   poses are already replaced, and the output names the input photos that would
   unlock skipped shots.
3. **Generate shot by shot.** Model shots render this recipe with the shot's
   variables (pose, framing, expression, backdrop, underlayer color); packshots
   render `img-floating-3d`; macros are the person's close-up input photos. Keep the
   same model reference, backdrop and t-shirt color throughout, and track in the
   conversation which shots are done.
4. **Check.** Classify each image into its shot class, tell the person what you see
   in each one, run `node scripts/plan.mjs check`, and warn about missing or
   duplicate shots.
5. **Publish** in the order the check returns.

One color at a time. A recolored variant is not a shortcut for another color's set:
shoot that color's input photos.

## One shot per photo

The pose comes from the photo, never from a guess or a random pick:

1. **Classify** each photo with the `classify-photo` recipe: render it
   (`node scripts/render.mjs classify-photo`), send it with that one photo to a model
   with vision (or read the photo yourself and answer the same JSON), and keep the
   JSON it returns. It names what the photo shows (`front_closed`, `back`, `hood`...)
   and the garment features it can see.
2. **Confirm** the features with the person in one line. Ask about activewear and
   packable parts; the classifier always leaves them null.
3. **Choose the pose** with the classification, the confirmed features, the poses the
   product already uses (`pose` of each image from `find_product`, plus the ones made
   in this session) and, when you know them, the poses of the store's recent shots of
   other products (`--recent`, for example the poses `find_product` returned for the
   products shot earlier in this conversation):

   ```bash
   node scripts/plan.mjs pose --classification @classified.json \
     --used front_hands_in_pockets,back_view --recent hand_at_collar,hand_at_collar \
     --features '{"isActivewear":false}'
   ```

   Without `--seed` the pick among equally good poses is random, so products of the
   same kind do not all get the same pose. Add `--seed "<model code>"` only to
   reproduce an earlier pick.

   Close-ups of fabric or zipper and feature demos are not turned into model shots:
   publish them as they are.
4. **Render** this recipe with the model descriptors plus the returned `variables`,
   and the background (see *Background*).
5. **Publish** with each image's pose (see *Publish*).

## Background

Pass `background` (a `#RRGGBB` hex) on every shot unless the person asks for the
studio backdrop:

- the color the person asks for, if they name one;
- otherwise the store's default, `defaultBackgroundHex` from `get_photo_plan_context`;
  a connected store that does not send it means white, `#FFFFFF`;
- with no store connected, ask once per session ("white background, or the gray
  studio backdrop?"), and use `#FFFFFF` for white.

Without `background` the recipe renders its gray vignette backdrop. Keep the same
background for every shot of a product.

## Get the prompt

**With a store MCP connected** that offers `get_image_recipe`, call it with
`{ "recipeId": "img-real-model", "variables": { ... } }` and use the returned
`rendered.prompt`, `rendered.images` and `rendered.params`. The store may pin a
version (1.0.0 and 1.1.0 render without a pose) or return default variables; prefer
them unless the person said otherwise.

**Otherwise** render the bundled copy from this skill's folder. Every shot is posed:
take the pose from `scripts/plan.mjs pose` (a classified photo, or
`--view front|profile|back`) or from the full-set plan, never by hand:

```bash
node scripts/render.mjs img-real-model --json \
  --var model_sex=female --var model_age_group=young \
  --var model_skin_tone=medium --var model_hair_length=long \
  --var pose=three_quarter_hand_in_hair --var framing=thigh_up --var expression=soft_smile \
  --var backdrop=light_gray_vignette --var underlayer_color=white
```

With `--var background=#RRGGBB` the shot gets that plain solid color instead of the
backdrop; use it when the store sets a background color. Without `pose` the recipe
picks one for `--var view=front|profile|back` (default front) among the poses that
suit any garment, and `--json` reports it in `variables` (add `--seed` to repeat it).
Record that pose for publishing. `--json` returns `prompt`, `images` (input order),
`params.aspectRatio` (`4:5`) and the recommended `models`. Use the prompt exactly as
rendered: do not translate, shorten or add to it.

## Generate

Follow `references/generate-images.md`: use the agent's own image tool if it has one,
send the garment photo first and the model reference second, ask for `4:5`, and save
each result with its JSON sidecar under `./catalog-output/img-real-model/`.

Show each result to the person. On a rejection, retry with `--adjust`,
`--instruction` and `--rejected` as that reference explains.

## Publish

With a store MCP connected, follow `references/publish-to-store.md`: find the product
by model code or barcode, pick the color group, classify every image and order it
from the shot plan (cover first), show the ordered list with what you detected in
each image and the mode (`append`, or `replace` only if the person asks to redo the gallery), wait for a yes, upload each file to its
signed URL with `curl`, then attach them in order with each image's pose in `poses`
(`null` for images that are not model shots), so later sessions can avoid repeats.

Without a store MCP, stop after saving and tell the person where the files are.

## Rules

- The garment is what the store sells: never change its color, print, logo, cut or
  details, whatever the person asks for in an instruction. A pose never hides the
  zipper, logos, pockets or print.
- Never plan a pose the garment does not support, and never invent parts the photos
  do not show (no open pose without a lining photo).
- The model is fictional. Never use a photo of a real, identifiable person as the
  model reference.
- Never use photos of other brands' products, even as examples or style references.
- Never print signed URLs, tokens or keys in chat.
