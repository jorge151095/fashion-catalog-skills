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

  test(`${skill}: bundled renderer works on its own`, async () => {
    const { stdout } = await run("node", [`skills/${skill}/scripts/render.mjs`, skill, "--json",
      ...(skill === "img-real-model"
        ? ["--var", "model_sex=male", "--var", "model_age_group=adult", "--var", "model_skin_tone=dark", "--var", "model_hair_length=short"]
        : skill === "img-recolor" ? ["--var", "target_color=#1F3A5F"] : [])], { cwd: root });
    const out = JSON.parse(stdout);
    assert.equal(out.recipeId, skill);
    assert.ok(out.prompt.length > 100);
  });
}
