# Changelog

All notable changes to the recipes, the renderer and the MCP contract. Recipes are
versioned one by one (each file has its own `version` and `changelog`); this file
records repository releases. Format: [Keep a Changelog](https://keepachangelog.com/),
versions: [Semantic Versioning](https://semver.org/).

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
