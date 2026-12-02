// Parity: v1.0 recipes must render exactly the prompt text of the production builders
// they were copied from. The fixtures were produced by running those builders; see
// test/fixtures/README.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderPrompt } from "../renderer/index.mjs";
import { loadRecipeSet } from "../renderer/load.mjs";

const fixtures = JSON.parse(await readFile(new URL("./fixtures/parity.json", import.meta.url), "utf8"));
const sets = new Map();
const setFor = async (id) => {
  if (!sets.has(id)) sets.set(id, await loadRecipeSet(id));
  return sets.get(id);
};

test("fixtures cover every recipe", async () => {
  const ids = new Set(fixtures.cases.map((c) => c.recipe));
  for (const id of ["img-real-model", "img-floating-3d", "img-replace-model", "img-remove-bg", "img-recolor", "model-portrait"]) {
    assert.ok(ids.has(id), `no fixture for ${id}`);
  }
  assert.equal(fixtures.cases.length, fixtures.count);
});

for (const c of fixtures.cases) {
  test(`parity ${c.id}`, async () => {
    const { prompt } = renderPrompt(await setFor(c.recipe), {
      variant: c.variant,
      variables: c.variables,
      modifiers: c.modifiers
    });
    assert.equal(prompt, c.expected);
  });
}
