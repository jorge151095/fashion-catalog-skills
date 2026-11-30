// File loading for Node. Kept apart from index.mjs so the renderer itself stays I/O-free.
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** The recipes folder next to this file's parent: <root>/recipes. */
export const DEFAULT_RECIPES_DIR = fileURLToPath(new URL("../recipes/", import.meta.url));

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

/** Loads one recipe plus the shared fragments and modifiers it renders with. */
export async function loadRecipeSet(id, dir = DEFAULT_RECIPES_DIR) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Invalid recipe id "${id}".`);
  const [recipe, fragments, modifiers] = await Promise.all([
    readJson(path.join(dir, `${id}.json`)),
    readJson(path.join(dir, "shared", "fragments.json")),
    readJson(path.join(dir, "shared", "modifiers.json"))
  ]);
  return { recipe, fragments, modifiers };
}

/** Lists the recipe ids in a folder. */
export async function listRecipeIds(dir = DEFAULT_RECIPES_DIR) {
  const entries = await readdir(dir);
  return entries
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .sort();
}
