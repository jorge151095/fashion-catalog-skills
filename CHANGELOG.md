# Changelog

All notable changes to the recipes, the renderer and the MCP contract. Recipes are
versioned one by one (each file has its own `version` and `changelog`); this file
records repository releases. Format: [Keep a Changelog](https://keepachangelog.com/),
versions: [Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-03

### Breaking

- `img-real-model` 2.0.0 requires `pose` and no longer has a `view` variable.
  Rendering it without a pose throws a `RecipeError` that points to `choosePose`. The
  unposed prompt stays available in the archived 1.0.0 and 1.1.0
  (`recipes/versions/img-real-model/`), so callers pinned to them see no change and
  the 127 parity fixtures are untouched.

### Migration

- Pick the pose with `choosePose` from `fashion-catalog-skills/shots` and pass its
  `variables` (`pose`, `framing`, `expression`) to `img-real-model`.
  - With a photo: classify it with `classify-photo`, read the output with
    `readClassification`, then `choosePose(catalog, { photo, features, usedPoses, seed })`.
  - Without a photo: what used to be `view` goes to `choosePose`:
    `choosePose(catalog, { view: "front" | "profile" | "back", usedPoses })`.
- Send the store's background color as `background` (no default any more); leave it
  out to get the catalog backdrop.
- To keep the old unposed prompt, pin `img-real-model` 1.1.0 (or 1.0.0) with
  `loadRecipeSet("img-real-model", dir, "1.1.0")` or `--recipe-version 1.1.0`.

### Added

- `classify-photo` 1.0.0: a vision-in, JSON-out recipe that says which input photo a
  product photo is (`catalog.inputPhotos`) and which garment features it shows
  (`catalog.features`, null when not visible; `isActivewear` and `hasFeatureDemo`
  are always null). Output schema: `schema/classify-photo.output.schema.json`.
  Recipes can now declare `output` (`image` or `json`), returned by `renderPrompt`,
  and `missingHint` on a variable, added to the missing-variable error.
- `choosePose(catalog, options)`, `readClassification`, `posesForView` and
  `poseViews` in `./shots`, and `fcs-plan pose`:
  - with `photo`: deterministic; candidates from the photo kind, compatible with the
    garment, the least-used first, the safe pose as fallback; close-ups of fabric or
    zipper and feature demos return `modelShot: false`;
  - with `view` and no photo: random among the poses of that view that suit any
    garment (empty `compatibleWith`, no required input), the least-used first;
    reproducible with `seed` or an injected `random`, otherwise `Math.random`.
- TypeScript types for `./shots` (`renderer/shots.d.ts`): `ChoosePoseResult`
  (`ModelShotChoice | NoModelShotChoice`), `ClassifyPhotoOutput`, `Classification`,
  `ShotCatalog`, `ShotPlan` and the catalog id unions, checked against the catalog by
  a test.
- Shot catalog 1.2.0: each input photo kind has a `detect` hint, `modelShot`, its
  candidate `poses` in preference tiers, `implies` and `useAs`; `rules.viewFacing`
  maps views to pose facings; `rules.modelShotRecipe` is `img-real-model` 2.0.0.
- MCP contract 1.1: optional `poses` on `attach_product_images` and `pose` on every
  returned image, so agents can avoid repeating poses.
- Skills: `img-real-model` gains one-shot-per-photo and single-shot-in-a-view modes,
  and publishes with poses.

### Changed

- `img-real-model` 2.0.0 uses the solid `background` color when one is given,
  instead of the backdrop.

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
