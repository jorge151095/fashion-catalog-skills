import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const guide = JSON.parse(await read("recipes/mcp/photo-session.json"));
const contract = await read("docs/mcp-contract.md");
const text = `${guide.instructions}\n${guide.prompt.template}`;

test("mcp photo-session guide: shape the server relies on", () => {
  assert.equal(guide.id, "mcp-photo-session");
  assert.match(guide.version, /^[0-9]+$/);
  assert.ok(guide.instructions.length > 0 && guide.instructions.length <= 1500, `${guide.instructions.length} chars`);
  assert.equal(guide.prompt.name, "photo_session");
  assert.deepEqual(guide.prompt.arguments.map((a) => [a.name, a.required]), [["productCode", false]]);
  const placeholders = [...guide.prompt.template.matchAll(/\{\{([^}]*)\}\}/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(placeholders)], ["productCode"], "only the declared argument is a placeholder");
});

test("mcp photo-session guide: MCP tools only, all of them in the contract", () => {
  assert.doesNotMatch(text, /scripts\/|\.mjs|\bnode\b|\bnpm\b|catalog-output/, "no local scripts or files");
  const tools = new Set(text.match(/\b[a-z]+(?:_[a-z]+)+\b/g).filter((name) => contract.includes(`## \`${name}\``)));
  for (const tool of ["get_photo_plan_context", "find_product", "list_ai_models", "get_image_recipe",
    "request_product_image_upload", "attach_product_images", "get_upload_link"]) {
    assert.ok(tools.has(tool), `${tool} is named and defined in docs/mcp-contract.md`);
  }
  assert.ok(contract.includes("`defaultBackgroundHex`"));
});

test("mcp photo-session guide: carries the session rules in both texts", () => {
  for (const [name, body] of [["instructions", guide.instructions], ["template", guide.prompt.template]]) {
    assert.match(body, /original/i, `${name}: original only on request`);
    assert.match(body, /defaultBackgroundHex/, `${name}: store background`);
    assert.match(body, /#FFFFFF/, `${name}: white fallback`);
    assert.match(body, /identityId/, `${name}: model per session`);
    assert.match(body, /nothing is stored/i, `${name}: no stored model`);
    assert.match(body, /replace/, `${name}: replace only on redo`);
    assert.match(body, /get_upload_link/, `${name}: upload link without files`);
    assert.match(body, /pose/i, `${name}: vary poses`);
    assert.match(body, /person's language/, `${name}: reply language`);
  }
  assert.doesNotMatch(text, /https?:\/\/|\bwww\./i, "store-agnostic: no URLs");
});
