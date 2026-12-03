# Evals

Measures whether a recipe produces usable catalog photos, and compares providers
(gpt-image-2 and Nano Banana) on the same inputs and recipe version. v1.0 is a
scaffold: the layout, schemas, checklists and rubric are in place; there are no
images yet.

## Layout

```
evals/
  cases/          one JSON per input set (schema/case.schema.json)
  checklists/     what each recipe's output must satisfy (schema/checklist.schema.json)
  rubric/judge.md LLM-as-judge criteria, prompt and output format
  inputs/         input photos (not committed until real, owned photos are added)
  runs/<run-id>/  generated images and report.json per run (git-ignored)
  run.mjs         runner
```

## Checks

| Check | Kind | Status in v1.0 |
| --- | --- | --- |
| `aspect_ratio` | auto | Implemented (reads PNG, JPEG and WebP headers) |
| `min_resolution` | auto | Implemented |
| `background_color` | auto | Stub: needs pixel decoding |
| `garment_color` | auto | Stub: needs garment segmentation and CIEDE2000 |
| `judge_*` | LLM judge | Stub: rubric written, model call not wired |

## Workflow

1. Add a case in `cases/` with your own input photos under `inputs/`.
2. `node evals/run.mjs --plan` prints, for each case and provider, the rendered
   prompt, the input order and the parameters.
3. Generate `samples` images per provider and save them as
   `runs/<run-id>/<case-id>/<provider>-<n>.png`.
4. `node evals/run.mjs --run <run-id>` runs the checks and writes
   `runs/<run-id>/report.json`.

Judge a prompt change on several generations of several cases, never on one result.

To compare recipe versions, pin `recipeVersion` in two copies of a case (for example
`img-real-model` 1.0.0 with `view=back` and 1.1.0 with `pose=back_view`). Checks with
`onlyWithVariable` or `onlyWithoutVariable` run only on the cases they fit: the posed
criteria `pose_match` and `garment_unobstructed` apply only when a pose is set.

## Inputs

Only photos you own or have permission to use. Never photos of other brands'
products, not even as inputs. The example case points at placeholder file names on
purpose.
