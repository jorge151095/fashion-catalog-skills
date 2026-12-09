import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { SKILLS, checkBundles } from "../scripts/bundle-skills.mjs";

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));

test("skill bundles match their sources", async () => {
  assert.deepEqual(await checkBundles(), []);
});

for (const skill of Object.keys(SKILLS)) {
  test(`${skill}: SKILL.md frontmatter`, async () => {
    const text = await readFile(new URL(`../skills/${skill}/SKILL.md`, import.meta.url), "utf8");
    const match = text.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/);
    assert.ok(match, "frontmatter with name and description");
    assert.equal(match[1], skill);
    assert.ok(match[2].length <= 1024, "description at most 1024 characters");
    for (const section of ["## Modes", "## Get the prompt", "## Generate", "## Publish", "## Rules"]) {
      assert.ok(text.includes(section), `${section} section`);
    }
  });

  test(`${skill}: bundled planner works on its own`, async () => {
    const { stdout } = await run("node", [`skills/${skill}/scripts/plan.mjs`, "plan", "--seed", "S-1", "--json",
      "--features", '{"garmentType":"jacket","closure":"zip","hasPockets":true}'], { cwd: root });
    const plan = JSON.parse(stdout);
    assert.equal(plan.shots[0].cover, true);
    for (const ref of ["shot-plan.md", "input-photo-guide.md", "publish-to-store.md"]) {
      await readFile(new URL(`../skills/${skill}/references/${ref}`, import.meta.url), "utf8");
    }
  });

  test(`${skill}: bundled renderer works on its own`, async () => {
    const { stdout } = await run("node", [`skills/${skill}/scripts/render.mjs`, skill, "--json",
      ...(skill === "img-real-model"
        ? ["--var", "model_sex=male", "--var", "model_age_group=adult", "--var", "model_skin_tone=dark", "--var", "model_hair_length=short", "--var", "pose=front_relaxed_arms"]
        : skill === "img-recolor" ? ["--var", "target_color=#1F3A5F"] : [])], { cwd: root });
    const out = JSON.parse(stdout);
    assert.equal(out.recipeId, skill);
    assert.ok(out.prompt.length > 100);
  });
}

test("img-real-model bundle classifies and picks a pose offline", async () => {
  const { stdout } = await run("node", ["skills/img-real-model/scripts/plan.mjs", "pose", "--photo", "back", "--used", "back_view", "--seed", "P-1", "--json"], { cwd: root });
  assert.equal(JSON.parse(stdout).pose, "back_look_over_shoulder");
  const classify = await run("node", ["skills/img-real-model/scripts/render.mjs", "classify-photo", "--json"], { cwd: root });
  assert.equal(JSON.parse(classify.stdout).output.type, "json");
});

test("img-real-model bundle pins 1.0.0 offline", async () => {
  const { stdout } = await run("node", ["skills/img-real-model/scripts/render.mjs", "img-real-model", "--json", "--recipe-version", "1.0.0",
    "--var", "model_sex=male", "--var", "model_age_group=adult", "--var", "model_skin_tone=dark", "--var", "model_hair_length=short"], { cwd: root });
  const out = JSON.parse(stdout);
  assert.equal(out.version, "1.0.0");
  assert.ok(out.prompt.includes("full upper body, standing naturally"));
});

test("publishing appends unless the person asks to redo a gallery (contract 1.2)", async () => {
  const guide = await readFile(new URL("../skill-src/shared/references/publish-to-store.md", import.meta.url), "utf8");
  for (const tool of ["get_photo_plan_context", "get_upload_link", "`shots`", 'mode: "append"']) {
    assert.ok(guide.includes(tool), `publish guide mentions ${tool}`);
  }
  assert.ok(!/there is no default/.test(guide), "no longer asks replace or append");
  for (const skill of Object.keys(SKILLS)) {
    const text = await readFile(new URL(`../skills/${skill}/SKILL.md`, import.meta.url), "utf8");
    assert.ok(!text.includes("the `replace` or `append` mode"), `${skill} does not offer replace by default`);
  }
  const model = await readFile(new URL("../skills/img-real-model/SKILL.md", import.meta.url), "utf8");
  assert.ok(model.includes("list_ai_models") && model.includes("get_photo_plan_context"));
});
