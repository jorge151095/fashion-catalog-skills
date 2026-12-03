// File loading for Node. Kept apart from index.mjs so the renderer itself stays I/O-free.
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** The recipes folder next to this file's parent: <root>/recipes. */
export const DEFAULT_RECIPES_DIR = fileURLToPath(new URL("../recipes/", import.meta.url));

async function readJson(file) {
  return JSON.parse(await readFile(file, "utf8"));
}

/**
 * Loads one recipe plus the shared fragments and modifiers it renders with.
 * `recipes/<id>.json` holds the latest version; earlier versions are kept in
 * `recipes/versions/<id>/<version>.json`. Pass `version` to pin one.
 */
export async function loadRecipeSet(id, dir = DEFAULT_RECIPES_DIR, version) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Invalid recipe id "${id}".`);
  if (version !== undefined && !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Invalid version "${version}".`);
  }
  const [latest, fragments, modifiers] = await Promise.all([
    readJson(path.join(dir, `${id}.json`)),
    readJson(path.join(dir, "shared", "fragments.json")),
    readJson(path.join(dir, "shared", "modifiers.json"))
  ]);
  let recipe = latest;
  if (version !== undefined && version !== latest.version) {
    try {
      recipe = await readJson(path.join(dir, "versions", id, `${version}.json`));
    } catch {
      throw new Error(`Recipe "${id}" has no version ${version} (latest is ${latest.version}).`);
    }
  }
  return { recipe, fragments, modifiers };
}

/** Lists the versions available for a recipe, oldest first. */
export async function listRecipeVersions(id, dir = DEFAULT_RECIPES_DIR) {
  const latest = await readJson(path.join(dir, `${id}.json`));
  let archived = [];
  try {
    archived = (await readdir(path.join(dir, "versions", id)))
      .filter((name) => name.endsWith(".json"))
      .map((name) => name.slice(0, -".json".length));
  } catch {
    archived = [];
  }
  const byNumber = (a, b) => {
    const pa = a.split(".").map(Number);
    const pb = b.split(".").map(Number);
    return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2];
  };
  return [...new Set([...archived, latest.version])].sort(byNumber);
}

/** Loads the shot catalog (poses, expressions, shot lists, input-photo guide). */
export async function loadShotCatalog(dir = DEFAULT_RECIPES_DIR) {
  return readJson(path.join(dir, "catalog", "shots.json"));
}

/** Lists the recipe ids in a folder. */
export async function listRecipeIds(dir = DEFAULT_RECIPES_DIR) {
  const entries = await readdir(dir);
  return entries
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .sort();
}
