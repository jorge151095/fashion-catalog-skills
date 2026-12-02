import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPrompt, validateRecipe, RecipeError } from "../renderer/index.mjs";
import { listRecipeIds, loadRecipeSet } from "../renderer/load.mjs";

const model = { model_sex: "female", model_age_group: "young", model_skin_tone: "medium", model_hair_length: "long" };

test("every recipe passes validation", async () => {
  for (const id of await listRecipeIds()) {
    const { recipe, fragments } = await loadRecipeSet(id);
    assert.deepEqual(validateRecipe(recipe, fragments), [], id);
    assert.equal(recipe.id, id, "file name must match id");
  }
});

test("returns params, models and image order", async () => {
  const out = renderPrompt(await loadRecipeSet("img-real-model"), {
    variables: model,
    modifiers: { rejectedAttempt: true }
  });
  assert.equal(out.params.aspectRatio, "4:5");
  assert.equal(out.models.default, "google");
  assert.deepEqual(out.images, ["garment", "model_reference", "rejected_attempt"]);
  assert.deepEqual(out.modifiers, ["rejected_attempt"]);
  assert.equal(out.variables.view, "front");
  assert.equal(out.variables.background, "#FFFFFF");
});

test("rejects unknown and invalid variables", async () => {
  const set = await loadRecipeSet("img-floating-3d");
  assert.throws(() => renderPrompt(set, { variables: { colour: "#FFFFFF" } }), RecipeError);
  assert.throws(() => renderPrompt(set, { variables: { view: "top" } }), RecipeError);
  assert.throws(() => renderPrompt(set, { variables: { background: "white" } }), RecipeError);
});

test("requires model descriptors", async () => {
  const set = await loadRecipeSet("img-real-model");
  assert.throws(() => renderPrompt(set, { variables: { view: "front" } }), /model_sex/);
});

test("rejects unknown adjustments and modifiers the recipe does not accept", async () => {
  assert.throws(() => renderPrompt({}, {}), /No recipe/);
  const real = await loadRecipeSet("img-remove-bg");
  assert.throws(() => renderPrompt(real, { modifiers: { adjustments: ["make_it_red"] } }), /Unknown adjustment/);
  const portrait = await loadRecipeSet("model-portrait");
  assert.throws(() => renderPrompt(portrait, { variables: model, modifiers: { rejectedAttempt: true } }), /does not accept/);
});

test("user text is inserted literally, never expanded", async () => {
  const set = await loadRecipeSet("img-remove-bg");
  const { prompt } = renderPrompt(set, { modifiers: { instruction: "keep {{>studio_style}} and {{background}}" } });
  assert.ok(prompt.includes('"keep {{>studio_style}} and {{background}}"'));
});

test("sections follow whether a variable has a value", async () => {
  const set = await loadRecipeSet("img-recolor");
  const main = renderPrompt(set, { variables: { target_color: "#112233" } });
  assert.ok(main.prompt.startsWith("Change only the main fabric color of the garment in this image"));
  assert.equal(main.variables.garment_description, undefined);
  const named = renderPrompt(set, { variables: { target_color: "#112233", garment_description: " the \n vest " } });
  assert.ok(named.prompt.includes('describes as "the vest" (leave every other garment'));
  assert.ok(!named.prompt.includes("main fabric color"));
  assert.equal(named.variables.garment_description, "the vest");
});

test("variable maxLength and required color", async () => {
  const set = await loadRecipeSet("img-recolor");
  assert.throws(() => renderPrompt(set, { variables: { target_color: "#112233", garment_description: "x".repeat(121) } }), /longer than 120/);
  assert.throws(() => renderPrompt(set, { variables: {} }), /target_color/);
});

test("variants: default and unknown", async () => {
  const set = await loadRecipeSet("img-replace-model");
  assert.equal(renderPrompt(set).variant, "full-swap");
  assert.equal(renderPrompt(set, { variant: "masked-face" }).mask, true);
  assert.throws(() => renderPrompt(set, { variant: "nope" }), /no variant/);
});
