import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPrompt, validateRecipe, RecipeError } from "../renderer/index.mjs";
import { listRecipeIds, listRecipeVersions, loadRecipeSet } from "../renderer/load.mjs";

const model = { model_sex: "female", model_age_group: "young", model_skin_tone: "medium", model_hair_length: "long" };

test("every recipe version passes validation", async () => {
  for (const id of await listRecipeIds()) {
    for (const version of await listRecipeVersions(id)) {
      const { recipe, fragments } = await loadRecipeSet(id, undefined, version);
      assert.deepEqual(validateRecipe(recipe, fragments), [], `${id}@${version}`);
      assert.equal(recipe.id, id, "file name must match id");
      assert.equal(recipe.version, version);
    }
  }
});

test("versions: latest by default, earlier ones pinned, unknown ones refused", async () => {
  assert.deepEqual(await listRecipeVersions("img-real-model"), ["1.0.0", "1.1.0", "1.2.0"]);
  assert.equal((await loadRecipeSet("img-real-model")).recipe.version, "1.2.0");
  const old = await loadRecipeSet("img-real-model", undefined, "1.0.0");
  assert.equal(old.recipe.variables.pose, undefined);
  await assert.rejects(loadRecipeSet("img-real-model", undefined, "0.9.0"), /no version 0.9.0/);
  const posed = renderPrompt(await loadRecipeSet("img-real-model"), {
    variables: { ...model, pose: "back_view" }
  });
  assert.ok(posed.prompt.includes("seen from behind, back view, face not visible, framed from the head to the knees."));
  assert.ok(!posed.prompt.includes("smile"), "no expression on a back view");
  assert.ok(posed.prompt.includes("Plain light gray studio background with a soft vignette."));
  assert.throws(() => renderPrompt(old, { variables: { ...model, pose: "back_view" } }), /no variable "pose"/);
});

test("nested sections on different variables", async () => {
  const set = await loadRecipeSet("img-real-model");
  const withExpr = renderPrompt(set, { variables: { ...model, pose: "front_relaxed_arms", expression: "open_smile" } }).prompt;
  assert.ok(withExpr.includes("framed from the head to the knees, with an open, relaxed smile (take the expression"));
  assert.ok(!withExpr.includes("{{"), "no unresolved tags");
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
  assert.equal(out.variables.background, undefined, "no default since 1.2.0");
  assert.ok(out.prompt.includes("Plain solid #FFFFFF background."), "white when left out without a pose");
  assert.deepEqual(out.output, { type: "image" });
});

test("img-real-model 1.2.0: a posed shot takes the background color, else the backdrop", async () => {
  const latest = await loadRecipeSet("img-real-model");
  const pinned = await loadRecipeSet("img-real-model", undefined, "1.1.0");
  const posed = { ...model, pose: "front_relaxed_arms" };
  const colored = renderPrompt(latest, { variables: { ...posed, background: "#1F3A5F" } }).prompt;
  assert.ok(colored.includes("simplify the pose. Plain solid #1F3A5F background. "));
  assert.ok(!colored.includes("vignette"));
  const backdrop = renderPrompt(latest, { variables: posed }).prompt;
  assert.equal(backdrop, renderPrompt(pinned, { variables: posed }).prompt, "no color: same as 1.1.0");
  for (const view of ["front", "profile", "back"]) {
    for (const background of [undefined, "#FFFFFF", "#123456"]) {
      const variables = { ...model, view, ...(background ? { background } : {}) };
      assert.equal(renderPrompt(latest, { variables }).prompt, renderPrompt(pinned, { variables }).prompt, `${view} ${background}`);
    }
  }
});

test("classify-photo returns JSON and names its output schema", async () => {
  const out = renderPrompt(await loadRecipeSet("classify-photo"));
  assert.deepEqual(out.output, { type: "json", schema: "schema/classify-photo.output.schema.json" });
  assert.deepEqual(out.images, ["photo"]);
  assert.equal(out.models.google.model, "gemini-2.5-flash");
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
