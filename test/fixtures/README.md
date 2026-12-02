# Parity fixtures

`parity.json` holds prompts produced by the production prompt builders these recipes
were copied from, for a spread of inputs: every model identity, every view, several
backgrounds, both replace-model variants, recolor with and without a garment description, and the modifiers (adjustments, free-text
instructions with messy whitespace, rejected attempts, and their combinations),
composed in the order production applies them.

The fixtures were generated once by running those builders as they were on
2026-11-30 (recolor cases on 2026-12-01), outside this repository. They are the v1.0 baseline: never edit them to
make a test pass. A recipe change that alters the rendered text is a new minor
version and gets its own fixtures.

Each case:

```json
{
  "id": "img-real-model#3",
  "recipe": "img-real-model",
  "variant": "full-swap",
  "variables": { "view": "back", "background": "#F2F2F2" },
  "modifiers": { "adjustments": ["keep_color"], "instruction": "...", "rejectedAttempt": true },
  "expected": "<the exact production prompt>"
}
```
