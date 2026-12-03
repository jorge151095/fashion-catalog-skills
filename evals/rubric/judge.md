# LLM-as-judge rubric

The judge is a vision model that receives the input image(s), the generated image,
the recipe id and version, and the case's `garment` facts. It scores each criterion
from 1 to 5 and returns JSON only. Checklists in `evals/checklists/` pick the
criteria that apply to a recipe and the minimum score for each.

## Judge prompt

> You are reviewing an e-commerce product photo generated from the reference
> photo(s). The garment is what the store sells, so any change to it is a defect.
> Compare the GENERATED image with the INPUT image(s). Score each criterion below
> from 1 (fails) to 5 (indistinguishable from a professional photo that meets it).
> Be strict: a single moved pocket or a missing logo is at most 2 for
> `garment_fidelity`. Reply with JSON only, in the format shown.

## Criteria

| Key | 5 means | 1 means |
| --- | --- | --- |
| `garment_fidelity` | Same color and shade, fabric texture, quilting or stitching, seams, cut, length, sleeves, collar, hood, zipper and pull, buttons, number and position of pockets, cuffs, hem, trims, labels and logos (same size and place). | A detail is added, removed, moved or redesigned. |
| `garment_color` | Same hue and shade as the input under neutral light. | Visibly different color. |
| `worn_fit` | The garment wraps the body, shoulder seams on the shoulders, arms in the sleeves, natural folds. | Looks like a flat cut-out pasted on the person. |
| `pressed` | No creases, hanger marks or fold lines from the input; quilted panels evenly filled. | Input creases copied as if they were design. |
| `body_proportion` | Real human scale: head, shoulders and torso in natural proportion. | Oversized head or shrunken body. |
| `identity_match` | The person matches the model reference (face, hair, skin tone). | A different person. |
| `face_quality` | Natural, attractive skin with real texture; no artefacts. | Plastic, waxy, distorted or uncanny. |
| `background_clean` | Plain solid background of the requested color, nothing else left. | Walls, racks, other clothes or people remain. |
| `ghost_volume` | No person, hanger or hands; the garment holds a worn 3D shape, centered. | Person traces, flat garment or visible support. |
| `framing_preserved` | Shape, position and framing unchanged from the input. | Garment reshaped, moved or recropped. |
| `seam_free_swap` | The new head joins the neck and collar with no visible edge, lighting matches. | Visible seam, mismatched light or head size. |
| `recolor_target_only` | Only the target garment changed, to the target color; shadows, folds, texture, quilting, zippers, trims, logos, the person and the background are unchanged. | Wrong garment recolored, details recolored, or the color spilled onto skin or background. |
| `pose_match` | The pose, framing and expression match the shot that was asked for (for example back view framed head to knees). | A different pose, framing or expression. |
| `garment_unobstructed` | Hands, arms and hair leave the zipper, logos, pockets and print fully visible. | The pose hides a key garment detail. |
| `no_text` | No text, watermark or props added. | Text, watermark or props present. |

## Output format

```json
{
  "recipeId": "img-real-model",
  "recipeVersion": "1.0.0",
  "scores": {
    "garment_fidelity": { "score": 4, "reason": "Zipper pull slightly smaller than in the input." },
    "garment_color": { "score": 5, "reason": "Matches." }
  },
  "defects": ["zipper pull smaller"],
  "verdict": "pass"
}
```

`verdict` is `pass` only when every criterion the checklist requires meets its
`minScore`. Keep `reason` to one sentence.

## Calibration

Before trusting the judge on a new model or rubric change, score a small set of
images by hand and compare. Record agreement in the run report.
