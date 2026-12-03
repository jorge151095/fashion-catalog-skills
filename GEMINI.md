# fashion-catalog-skills (Gemini CLI extension)

This extension adds five fashion product-photo skills. Each one lives in
`skills/<name>/SKILL.md` inside this extension's folder. Gemini CLI versions with
Agent Skills support load them directly; on older versions, read the matching
`SKILL.md` when the person asks for one of these tasks and follow it step by step.

| Skill | Use it when the person wants to |
| --- | --- |
| `img-real-model` | put a garment from a phone photo on a fictional model |
| `img-floating-3d` | make a ghost-mannequin (invisible mannequin) photo of a garment |
| `img-replace-model` | replace the person in an on-model photo with a fictional model |
| `img-remove-bg` | put a product photo on a plain solid background |
| `img-recolor` | show a garment in another color the store sells |

Every skill can also publish existing images (a path, the last N files in Downloads,
or a folder) to a store whose MCP server implements `docs/mcp-contract.md`.

Gemini CLI has no built-in image output. Generate with an image-generation MCP server
if one is connected; otherwise print the rendered prompt and the input order so the
person can generate in the Gemini app, then continue with the upload mode
(`--downloads N`). See `skills/<name>/references/generate-images.md`.

Render prompts with `node skills/<name>/scripts/render.mjs <recipe-id> --json`. Use
the rendered prompt exactly as it is.

For a full product page, `img-real-model` plans a seeded list of shots with
`node skills/img-real-model/scripts/plan.mjs plan --seed <model code> --features '<json>'`.
Confirm the detected garment features with the person first, and show the upload
order (1 = cover) before publishing. See `references/shot-plan.md` and
`references/input-photo-guide.md` in each skill.
