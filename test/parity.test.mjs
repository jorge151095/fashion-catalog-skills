// Parity: v1.0 recipes must render exactly the prompt text of the production builders
// they were copied from. The fixtures were produced by running those builders; see
// test/fixtures/README.md. Every case is rendered with version 1.0.0 pinned, and the
// latest version of each recipe is checked for backward compatibility where it promises it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderPrompt } from "../renderer/index.mjs";
import { loadRecipeSet } from "../renderer/load.mjs";

const BASELINE = "1.0.0";
const fixtures = JSON.parse(await readFile(new URL("./fixtures/parity.json", import.meta.url), "utf8"));
const sets = new Map();
const setFor = async (id, version) => {
  const key = `${id}@${version ?? "latest"}`;
  if (!sets.has(key)) sets.set(key, await loadRecipeSet(id, undefined, version));
  return sets.get(key);
};
const render = async (c, version) =>
  renderPrompt(await setFor(c.recipe, version), {
    variant: c.variant,
    variables: c.variables,
    modifiers: c.modifiers
  }).prompt;

test("fixtures cover every recipe", async () => {
  const ids = new Set(fixtures.cases.map((c) => c.recipe));
  for (const id of ["img-real-model", "img-floating-3d", "img-replace-model", "img-remove-bg", "img-recolor", "model-portrait"]) {
    assert.ok(ids.has(id), `no fixture for ${id}`);
  }
  assert.equal(fixtures.cases.length, fixtures.count);
});

for (const c of fixtures.cases) {
  test(`parity ${c.id} @${BASELINE}`, async () => {
    const set = await setFor(c.recipe, BASELINE);
    assert.equal(set.recipe.version, BASELINE);
    assert.equal(await render(c, BASELINE), c.expected);
  });
}

// img-real-model 1.1.0 promises that, without a pose, it renders the 1.0.0 prompt.
// (1.2.0 always renders a posed shot; the unposed prompt lives on in 1.0.0 and 1.1.0.)
for (const c of fixtures.cases.filter((x) => x.recipe === "img-real-model")) {
  test(`backward compatible ${c.id} @1.1.0`, async () => {
    assert.equal(await render(c, "1.1.0"), c.expected);
  });
}
