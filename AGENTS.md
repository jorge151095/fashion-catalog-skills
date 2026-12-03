# Working on this repository

Instructions for coding agents (Codex, Claude Code, Gemini CLI) that change this repo.
To *use* the skills, install them instead (see README.md).

## Layout

- `recipes/`: the source of truth. One JSON file per recipe plus
  `recipes/shared/fragments.json` and `recipes/shared/modifiers.json`.
- `recipes/versions/<id>/<version>.json`: earlier versions of a recipe, kept verbatim
  so they can be pinned.
- `recipes/catalog/shots.json`: the shot catalog (poses, expressions, framings,
  backdrops, model-free shots, input photos, shot lists, substitutions), validated by
  `schema/catalog.schema.json`.
- `renderer/`: dependency-free renderer (`index.mjs` is pure, `load.mjs` reads files,
  `cli.mjs` is the command line, `shots.mjs` is the shot planner and `plan-cli.mjs`
  its command line).
- `skills/<name>/SKILL.md`: hand-written skill instructions.
- `skills/<name>/{recipes,scripts,references}/`: generated copies. Never edit them;
  change the source and run `npm run bundle`.
- `skill-src/shared/`: sources of the shared skill scripts and references.
- `docs/mcp-contract.md`: the open MCP contract the skills expect from a store.
- `docs/agent-rules/pr-review.md`: the pull request review standard.
- `.agents/skills/`: skills for working on this repo (linked from `.claude/skills`),
  not part of the published plugin.
- `evals/`: evaluation layout, checklist schema and runner stub.

## Rules

- Recipe text is behaviour. Any change to what a recipe renders bumps its `version`
  (at least minor), adds a `changelog` entry, and updates the root `CHANGELOG.md`.
  Before bumping, copy the current file to `recipes/versions/<id>/<old version>.json`
  (fix its `$schema` path) so the old version stays renderable.
- Shot-plan rules (cover, compatibility, expression runs, seeding, fallbacks) live in
  `renderer/shots.mjs` and are tested in `test/shots.test.mjs`. Poses and lists are
  data in the catalog; bump the catalog `version` when you change them.
- v1.0.x recipes must render exactly the production prompts captured in
  `test/fixtures/parity.json`. Do not edit that file to make a test pass. A recipe
  change that alters the text is a new minor version, with new fixtures for it.
- No dependencies in `renderer/` or the skill scripts: Node 26 (LTS) standard library only.
- No credentials, customer data, internal URLs or store names anywhere. No photos of
  other brands' products, not even as test inputs.

## Checks

```bash
npm test          # parity, renderer and skill bundle tests
npm run bundle    # refresh the copies inside skills/
```
