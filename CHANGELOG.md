# Changelog

All notable changes to the recipes, the renderer and the MCP contract. Recipes are
versioned one by one (each file has its own `version` and `changelog`); this file
records repository releases. Format: [Keep a Changelog](https://keepachangelog.com/),
versions: [Semantic Versioning](https://semver.org/).

## [1.4.0] - 2026-12-09

### Changed

- `choosePose` with a photo: without a seed, the pick among equally good poses is
  random (`random`, else Math.random), so a store's products no longer all get the same
  front pose. With a seed it stays reproducible, as before. New `recentPoses` (CLI
  `--recent`): the store's recent shots of other products, which break ties within the
  photo's preference tier and never move the pick to a lower tier.
- `img-real-model` skill: a garment photo is an input. The skill generates the
  on-model shot by default and uploads the photo itself only on an explicit request
  ("súbela tal cual"); when unclear it asks whether to publish the original or the
  generated shot. It passes a background on every shot: the person's color, else the
  store's `defaultBackgroundHex` (white, `#FFFFFF`, when a connected store omits it),
  else, with no store, it asks. The per-photo flow
  no longer passes a seed by default.

### Added

- `recipes/mcp/photo-session.json` (schema `schema/mcp-guide.schema.json`): the
  guided photo session for a store's MCP server to serve as-is, as server
  `instructions` and a `photo_session` prompt with an optional `productCode`. MCP tools
  only, no local scripts. Imported as `fashion-catalog-skills/recipes/mcp/photo-session.json`.
- READMEs: "From your phone (Codex Remote)", running a photo session from the phone
  with the skills on the desktop.
- MCP contract 1.3: optional `defaultBackgroundHex` on `get_photo_plan_context`;
  clients treat a missing value as white.

No recipe renders differently; the recipe's own default backdrop is unchanged. Callers
of `choosePose` with a photo and no seed now get a random pick among equal poses; pass
a seed to keep the old reproducible behaviour.

## [1.3.1] - 2026-12-09

### Added

- MCP contract 1.2: optional photo-session tools `get_photo_plan_context` (each color
  group with its `galleryId` and `imageCount`), `list_ai_models` (the store's model
  identities; with an `identityId`, that model's portrait as an image block) and
  `get_upload_link` (a short-lived link to the store's upload page, with optional
  ordered `shots` labels; the page always appends).
- Skills: start a session with `get_photo_plan_context` when the store offers it and
  plan the colors with no images; ask which model to use in every session through
  `list_ai_models` and use its portrait as the model reference (nothing is stored);
  in chat apps without file access, send the person a `get_upload_link` with the
  planned shots.

### Changed

- `attach_product_images.mode` is optional in contract 1.2 and defaults to `append`.
  The skills always send it (older stores require it): `append`, or `replace` only
  when the person asks to redo a gallery. They no longer ask "replace or append?".

No recipe renders differently.

## [1.3.0] - 2026-12-05

### Changed

- `img-real-model` 1.3.0 (1.2.0 is kept in `recipes/versions/img-real-model/`) takes
  two optional variables, `garment_colors` and `photo_lighting`, states them in the
  prompt and asks to remove only the photo's color cast: same hue, depth and
  saturation, no drift toward navy or black. "Soft even lighting" becomes neutral
  white light that renders colors true to life (inline; the shared `studio_style`
  fragment, used by other recipes, is unchanged). Both variables accept plain words
  only. Without them the prompt still carries the new color rules.
- `classify-photo` 1.1.0 (1.0.0 is kept in `recipes/versions/classify-photo/`) also
  returns `colors`, one entry per distinct fabric color with a `box_2d` on the
  largest plain area of it (lit and shaded parts together, so the median is
  representative), and `lighting` (kind, cast, exposure). The model does not
  name colors: its names were unstable and wrong names made the image drift.
- `readClassification` accepts `colors` and `lighting` and drops malformed entries
  instead of failing, so a bad color hint never costs the pose.
- Shot catalog 1.3.0 points model shots at `img-real-model` 1.3.0.

### Added

- `fashion-catalog-skills/colors`: `colorBoxRegion` (box_2d to pixels), `medianLab`
  (raw pixels to CIELAB), `describeColor`, `describeGarmentColors` and
  `describeLighting` (fixed words, so the same pixels always give the same prompt).
  The lightness words are calibrated to what gemini-3.1-flash-image renders for
  each word ("dark" about L\*30, "medium-dark" about L\*40), not to their
  dictionary meaning.

## [1.2.0] - 2026-12-03

### Changed

- `img-real-model` 1.2.0 (a new recipe version; 1.0.0 and 1.1.0 are kept in
  `recipes/versions/img-real-model/` and can be pinned) always renders a posed shot.
  `pose` stays optional and `view` stays:
  - without a pose, the renderer picks one for `view` (default `front`) among the
    poses that suit any garment, with the catalog's default framing and expression for
    that pose, and returns them in `variables` (and their names in `picked`) so
    callers can store them. The pick is random unless the render option `seed` (or
    `random`) is given;
  - a given `background` color replaces the backdrop; `background` has no default.

  The latest version therefore no longer renders the unposed 1.0.0 text. Callers that
  need it pin 1.1.0 or 1.0.0 (`loadRecipeSet(id, dir, "1.1.0")`,
  `--recipe-version 1.1.0`, or import `recipes/versions/img-real-model/1.0.0.json`).
  The 127 parity fixtures are unchanged.

### Added

- Recipe variables can declare `pick` (choices per value of another enum variable,
  plus variables to set for each choice). `renderPrompt` takes `seed` and `random`
  options for those picks and returns `picked`. `hashSeed` and `seededRandom` are
  exported so the shot planner and the renderer share one PRNG. The CLI takes
  `--seed`.
- `classify-photo` 1.0.0: a vision-in, JSON-out recipe that says which input photo a
  product photo is (`catalog.inputPhotos`) and which garment features it shows
  (`catalog.features`, null when not visible; `isActivewear` and `hasFeatureDemo`
  are always null). Output schema: `schema/classify-photo.output.schema.json`.
  Recipes can now declare `output` (`image` or `json`), returned by `renderPrompt`.
- `choosePose(catalog, options)`, `readClassification`, `posesForView` and
  `poseViews` in `./shots`, and `fcs-plan pose`:
  - with `photo`: deterministic; candidates from the photo kind, compatible with the
    garment, the least-used first, the safe pose as fallback; close-ups of fabric or
    zipper and feature demos return `modelShot: false`;
  - with `view` and no photo: random among the poses of that view that suit any
    garment, the least-used first; reproducible with `seed` or an injected `random`.
    With the same seed and no used poses it picks the same pose as the renderer.
- TypeScript types for `./shots` (`renderer/shots.d.ts`): `ChoosePoseResult`
  (`ModelShotChoice | NoModelShotChoice`), `ClassifyPhotoOutput`, `Classification`,
  `ShotCatalog`, `ShotPlan` and the catalog id unions, checked against the catalog by
  a test.
- Shot catalog 1.2.0: each input photo kind has a `detect` hint, `modelShot`, its
  candidate `poses` in preference tiers, `implies` and `useAs`; `rules.viewFacing`
  maps views to pose facings and is the source of the recipe's per-view choices
  (a test keeps them equal); `rules.modelShotRecipe` is `img-real-model` 1.2.0.
- MCP contract 1.1: optional `poses` on `attach_product_images` and `pose` on every
  returned image, so agents can avoid repeating poses.
- Skills: `img-real-model` gains one-shot-per-photo and single-shot-in-a-view modes,
  and publishes with poses.

## [1.1.0] - 2026-12-02

### Added

- Shot catalog `recipes/catalog/shots.json` (1.1.0) with its schema
  (`schema/catalog.schema.json`): poses tagged with the garments they suit,
  expressions, framings, backdrops, model-free shots, base styling, the input-photo
  guide, the 9-shot list for a hooded zip jacket and substitutions per garment type.
- Shot planner `renderer/shots.mjs` and its command line `fcs-plan`
  (`renderer/plan-cli.mjs`): the cover is always a front-facing shot of the whole
  garment, incompatible or unsupported poses are never used, no expression appears in
  more than 2 shots in a row, the same seed gives the same list, and missing data
  falls back to `front_relaxed_arms`. `checkShotSet` classifies a set of images
  against a plan and reports missing, duplicate and extra shots and the upload order.
- `img-real-model` 1.1.0: optional `pose`, `framing`, `expression`, `backdrop` and
  `underlayer_color`. Without a pose it renders exactly 1.0.0.
- Shared fragments 1.1.0: `posed_styling`, `pose_garment_priority` and the `pose`,
  `framing`, `expression` and `backdrop` tables.
- Earlier recipe versions are kept in `recipes/versions/<id>/<version>.json` and can
  be pinned with `loadRecipeSet(id, dir, version)` or `--recipe-version`.
- Nested template sections on different variables.
- Skills: `img-real-model` gains a Full set mode (detect and confirm garment features,
  plan, generate, check, publish); every skill classifies images into shots, warns
  about missing or duplicate shots and shows the upload order (1 = cover) before
  publishing. New references `shot-plan.md` and `input-photo-guide.md` (5 photos per
  color optimal, 3 minimum, 5000–5600 K, CRI 90+, no mixed light, white or gray card,
  no filters).
- Evals: `recipeVersion` in cases, `onlyWithVariable` and `onlyWithoutVariable` in
  checklists, judge criteria `pose_match` and `garment_unobstructed`, and a posed
  example case.

### Unchanged

- Every 1.0.x recipe still renders the 127 parity fixtures byte for byte.

## [1.0.0] - 2026-11-30

### Added

- Recipe format as JSON data with a JSON Schema (`schema/`): prompt template with
  named variables and shared fragments, lookup tables, parameters, recommended model
  per provider, variants, semantic version and changelog.
- Dependency-free renderer (`renderer/`) with a command line (`fcs-render`).
- Recipes `img-real-model`, `img-floating-3d`, `img-replace-model` (variants
  `full-swap` and `masked-face`), `img-remove-bg`, `img-recolor`, and the supporting
  `model-portrait`, all 1.0.0, copied verbatim from a production app.
- Template sections (`{{#var}}...{{/var}}`, `{{^var}}...{{/var}}`) and per-variable
  `normalize` and `maxLength`, for optional text such as the recolor garment description.
- Modifiers `adjustments` (preset corrections and the store owner's own words) and
  `rejected_attempt`.
- Parity tests: 127 fixtures rendered by the production builders.
- Skills for each recipe, packaged as a Claude Code plugin, a Codex skill set and a
  Gemini CLI extension, with generate and upload-existing modes.
- Open MCP contract (`docs/mcp-contract.md`): `get_image_recipe`, `find_product`,
  `request_product_image_upload`, `attach_product_images`.
- Evals scaffold: case and checklist schemas, per-recipe checklists, judge rubric,
  runner with aspect-ratio and resolution checks.
