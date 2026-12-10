# Planning a product's photo set

A full set is planned per color: which shots, in which pose, framing and expression,
and in which order. The plan comes from the shot catalog
(`recipes/catalog/shots.json`) through `scripts/plan.mjs`, so the same garment and seed
always give the same list. Never improvise poses outside the plan.

## 1. Detect the garment's features and confirm them

Look at the input photos and fill in what you can see:

| Feature | Values | How to tell |
| --- | --- | --- |
| `garmentType` | jacket, hoodie, vest, sweatshirt, other | Sleeves and how it closes |
| `closure` | zip, buttons, none | Full-length zipper or buttons down the front |
| `hasHood` | true, false | Hood at the collar |
| `hasPockets` | true, false | Hand pockets on the front |
| `hasKangarooPocket` | true, false | One pouch across the belly |
| `hasHighCollar` | true, false | Stand-up or funnel collar |
| `hasLogo` | true, false | Logo, patch or detail on chest or shoulder |
| `hasSleeveDetail` | true, false | Print, panel or pocket on a sleeve or side |
| `isActivewear` | true, false | Ask; do not infer from color |
| `hasFeatureDemo` | true, false | Packable or detachable parts; ask |

Say what you detected in one line and ask the person to confirm or correct it, for
example: "I see a hood and a zipper, two front pockets, no logo. Correct?" Leave out
anything you cannot tell: unknown features never unlock a pose, and a slot with
nothing safe falls back to `front_relaxed_arms`.

## 2. Build the plan

```bash
node scripts/plan.mjs plan --seed "<model code>" --model-sex female \
  --features '{"garmentType":"jacket","closure":"zip","hasHood":true,"hasPockets":true,"hasLogo":true}' \
  --inputs front_closed,back,closeup_fabric_zip,open_lining
```

- `--seed`: the product's model code, so a new chat rebuilds the same list.
- `--inputs`: the input photos you actually have. Shots that need a missing one (the
  open pose needs the lining photo, macros need the close-up) are left out, and the
  output says which photos would unlock them.
- `--json` gives each shot's `source`: the recipe, version and variables to render it
  with, or the input photo that is the shot.

Show the numbered plan before generating. Position 1 is the cover and is always a
front view showing the whole garment.

## 2b. Or: one model shot per input photo

When the person wants a model shot of each of their photos instead of a planned set,
the pose comes from what each photo shows:

1. Render `classify-photo` and send it with the photo to a model with vision (or
   answer the same JSON yourself from the photo): `photo` (the kind of photo),
   `confidence`, `features` (null when not visible) and `notes`. `plan.mjs pose`
   checks it against the catalog and refuses anything else.
2. Confirm the features with the person; ask about activewear and packable parts.
3. Run `node scripts/plan.mjs pose --classification @classified.json
   --used <poses the product already has> --recent <poses of the store's recent shots>`.
   It returns the pose, framing, expression and the `variables` to render
   `img-real-model` with, or `modelShot: false` for a close-up or feature demo, which
   is published as it is. Without `--seed` the pick among equally good poses is
   random; `--recent` (when you know the store's recent poses) keeps products from
   repeating each other, within the photo's best poses.

Pass a background color as `background`: the one the person asks for, else the
store's `defaultBackgroundHex` from `get_photo_plan_context` (white, `#FFFFFF`, when
a connected store does not send it).

The person's photo is the input. Publish the photo itself only when they ask for the
original explicitly; when it is unclear, ask whether they want the original or the
shot generated with the model.

Without a photo to classify (the person just wants a front, profile or back shot),
run `node scripts/plan.mjs pose --view front|profile|back`: the pose is random among
those that suit any garment in that view. (Rendering `img-real-model` with only
`view` makes the same kind of pick; read the pose it chose from the `--json` output.)

## 3. Generate shot by shot

For each model shot, render `img-real-model` with the model descriptors plus the
shot's `source.variables` (pose, framing, expression, backdrop, underlayer color):

```bash
node scripts/render.mjs img-real-model --json \
  --var model_sex=female --var model_age_group=young --var model_skin_tone=medium --var model_hair_length=long \
  --var pose=front_hands_in_pockets --var framing=knee_up --var expression=soft_smile \
  --var backdrop=light_gray_vignette --var underlayer_color=white
```

Ghost-mannequin shots render `img-floating-3d` with the variables in the plan. Macro and
feature-demo shots are the person's own close-up input photos: do not generate them.

Use the same model reference, backdrop and underlayer color for every shot of the
product. Keep track in the conversation of which shots are done and which are left.

## 4. Classify every image and check the set

Before publishing, look at each image (generated or uploaded) and assign one class:

`front`, `open_lining`, `three_quarter`, `closeup`, `hood`, `back`, `profile`,
`sleeve_detail`, `full_body`, `movement`, `macro`, `packshot`, `feature`

(`node scripts/plan.mjs classes` prints the current list.) Tell the person what you
detected in each image, then check the set against the plan:

```bash
node scripts/plan.mjs check --plan plan.json --images images.json
```

with `images.json` like `[{"file": "catalog-output/.../front.png", "class": "front"}]`.
The result gives the upload order (1 = cover), the planned shots with no image, the
images that duplicate a shot, and images the plan does not include. Warn about each
missing or duplicate shot and let the person decide before publishing.
