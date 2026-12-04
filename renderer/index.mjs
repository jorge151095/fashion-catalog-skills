// Recipe renderer: fills a recipe with variables and modifiers and returns the final prompt.
// Pure functions, no I/O and no dependencies, so any runtime (Node, Deno, Bun, a browser,
// an MCP server) can render the same text. File loading lives in ./load.mjs.

const TOKEN = /\{\{\s*(>?)\s*([A-Za-z0-9_]+)\s*\}\}/g;
// {{#name}}...{{/name}} keeps its text when the variable has a value;
// {{^name}}...{{/name}} keeps it when the variable has none. Sections on different
// variables may nest; a section may not nest inside one on the same variable.
const SECTION = /\{\{\s*([#^])\s*([A-Za-z0-9_]+)\s*\}\}([\s\S]*?)\{\{\s*\/\s*\2\s*\}\}/g;
const MAX_FRAGMENT_DEPTH = 8;
const MAX_SECTION_PASSES = 8;

export class RecipeError extends Error {
  constructor(message) {
    super(message);
    this.name = "RecipeError";
  }
}

const NORMALIZERS = {
  collapse_whitespace: (value) => value.replace(/\s+/g, " ").trim(),
  none: (value) => value
};

/**
 * Returns the effective recipe for a variant: the variant's fields override the
 * top-level ones. Recipes without variants return themselves.
 */
export function resolveVariant(recipe, variant) {
  if (!recipe.variants) {
    if (variant && variant !== "default") {
      throw new RecipeError(`Recipe "${recipe.id}" has no variants (asked for "${variant}").`);
    }
    return { ...recipe, variant: null };
  }
  const name = variant ?? recipe.defaultVariant;
  const chosen = recipe.variants[name];
  if (!chosen) {
    const known = Object.keys(recipe.variants).join(", ");
    throw new RecipeError(`Recipe "${recipe.id}" has no variant "${name}". Known: ${known}.`);
  }
  const { variants, defaultVariant, ...base } = recipe;
  return {
    ...base,
    ...chosen,
    variables: { ...(base.variables ?? {}), ...(chosen.variables ?? {}) },
    params: { ...(base.params ?? {}), ...(chosen.params ?? {}) },
    title: chosen.title ?? base.title,
    description: chosen.description ?? base.description,
    variant: name
  };
}

function resolveVariables(recipe, provided, tables) {
  const defs = recipe.variables ?? {};
  for (const key of Object.keys(provided)) {
    if (!(key in defs)) {
      throw new RecipeError(`Recipe "${recipe.id}" has no variable "${key}".`);
    }
  }
  const values = {};
  const text = {};
  for (const [key, def] of Object.entries(defs)) {
    const value = provided[key] ?? def.default;
    if (value === undefined || value === null) {
      if (def.required) throw new RecipeError(`Missing required variable "${key}" for "${recipe.id}".${def.missingHint ? ` ${def.missingHint}` : ""}`);
      continue;
    }
    if (typeof value !== "string") {
      throw new RecipeError(`Variable "${key}" must be a string.`);
    }
    if (def.maxLength !== undefined && value.trim().length > def.maxLength) {
      throw new RecipeError(`Variable "${key}" is longer than ${def.maxLength} characters.`);
    }
    if (def.normalize) {
      const normalize = NORMALIZERS[def.normalize];
      if (!normalize) throw new RecipeError(`Unknown normalizer "${def.normalize}".`);
      const cleaned = normalize(value);
      if (cleaned === "") {
        // Empty after normalizing counts as not given.
        if (def.required) throw new RecipeError(`Missing required variable "${key}" for "${recipe.id}".${def.missingHint ? ` ${def.missingHint}` : ""}`);
        continue;
      }
      if (def.pattern && !new RegExp(def.pattern).test(cleaned)) {
        throw new RecipeError(`Variable "${key}" does not match ${def.pattern} (got "${cleaned}").`);
      }
      values[key] = cleaned;
      text[key] = cleaned;
      continue;
    }
    if (def.type === "enum" && !def.values.includes(value)) {
      throw new RecipeError(`Variable "${key}" must be one of ${def.values.join(", ")} (got "${value}").`);
    }
    if (def.pattern && !new RegExp(def.pattern).test(value)) {
      throw new RecipeError(`Variable "${key}" does not match ${def.pattern} (got "${value}").`);
    }
    values[key] = value;
    if (def.table) {
      const table = tables?.[def.table];
      if (!table || !(value in table)) {
        throw new RecipeError(`Table "${def.table}" has no entry for "${value}".`);
      }
      text[key] = table[value];
    } else {
      text[key] = value;
    }
  }
  return { values, text };
}

function fill(template, text, fragments, depth, recipeId) {
  if (depth > MAX_FRAGMENT_DEPTH) {
    throw new RecipeError(`Fragments nest deeper than ${MAX_FRAGMENT_DEPTH} levels in "${recipeId}".`);
  }
  // Sections are resolved on the template text before any value is inserted, and
  // tokens in a single pass: substituted values are never scanned again, so user
  // text that happens to contain "{{...}}" is inserted literally.
  // Each pass resolves the outermost sections; nested ones surface in the next pass.
  let resolved = template;
  for (let pass = 0; pass < MAX_SECTION_PASSES; pass++) {
    const next = resolved.replace(SECTION, (_, kind, name, inner) => {
      const present = name in text;
      return (kind === "#") === present ? inner : "";
    });
    if (next === resolved) break;
    resolved = next;
  }
  return resolved.replace(TOKEN, (_, isFragment, name) => {
    if (isFragment) {
      const fragment = fragments?.[name];
      if (!fragment) throw new RecipeError(`Unknown fragment "${name}" in "${recipeId}".`);
      return fill(fragment.text, text, fragments, depth + 1, recipeId);
    }
    if (!(name in text)) {
      throw new RecipeError(`Variable "${name}" is used by "${recipeId}" but has no value.`);
    }
    return text[name];
  });
}

function applyModifiers(prompt, effective, shared, requested) {
  const allowed = new Set(effective.modifiers ?? []);
  const defs = shared?.modifiers ?? {};
  const separator = shared?.separator ?? " ";
  const applied = [];
  const extraImages = [];

  const adjustments = requested.adjustments ?? [];
  const instruction = requested.instruction;
  const wantsAdjust = adjustments.length > 0 || (instruction !== undefined && instruction !== null);
  const wantsRejected = requested.rejectedAttempt === true;

  for (const key of Object.keys(requested)) {
    if (!["adjustments", "instruction", "rejectedAttempt"].includes(key)) {
      throw new RecipeError(`Unknown modifier option "${key}".`);
    }
  }
  if (wantsAdjust && !allowed.has("adjustments")) {
    throw new RecipeError(`Recipe "${effective.id}" does not accept adjustments.`);
  }
  if (wantsRejected && !allowed.has("rejected_attempt")) {
    throw new RecipeError(`Recipe "${effective.id}" does not accept a rejected attempt.`);
  }

  let out = prompt;
  for (const name of shared?.order ?? []) {
    const def = defs[name];
    if (name === "adjustments" && allowed.has(name) && def) {
      if (def.maxItems !== undefined && adjustments.length > def.maxItems) {
        throw new RecipeError(`At most ${def.maxItems} adjustments are allowed.`);
      }
      const parts = [out];
      for (const adjustment of adjustments) {
        if (!(adjustment in def.table)) {
          throw new RecipeError(`Unknown adjustment "${adjustment}". Known: ${Object.keys(def.table).join(", ")}.`);
        }
        parts.push(def.table[adjustment]);
      }
      if (typeof instruction === "string") {
        const rule = def.instruction;
        if (rule.maxLength !== undefined && instruction.length > rule.maxLength) {
          throw new RecipeError(`The instruction is longer than ${rule.maxLength} characters.`);
        }
        const normalize = NORMALIZERS[rule.normalize ?? "none"];
        if (!normalize) throw new RecipeError(`Unknown normalizer "${rule.normalize}".`);
        const cleaned = normalize(instruction);
        if (cleaned) parts.push(rule.template.replace("{{instruction}}", () => cleaned));
      }
      out = parts.join(separator);
      if (wantsAdjust) applied.push(name);
    }
    if (name === "rejected_attempt" && wantsRejected && def) {
      out = `${out}${separator}${def.text}`;
      applied.push(name);
      if (def.appendsImage) extraImages.push(def.appendsImage.role);
    }
  }
  return { prompt: out, applied, extraImages };
}

/**
 * Renders a recipe.
 *
 * @param {{recipe: object, fragments: object, modifiers: object}} set
 *   The recipe document plus the shared fragments and modifiers documents.
 * @param {{variant?: string, variables?: Record<string,string>, modifiers?: {adjustments?: string[], instruction?: string, rejectedAttempt?: boolean}}} [options]
 */
export function renderPrompt(set, options = {}) {
  const { recipe, fragments, modifiers } = set;
  if (!recipe) throw new RecipeError("No recipe given.");
  const effective = resolveVariant(recipe, options.variant);
  const { values, text } = resolveVariables(effective, options.variables ?? {}, fragments?.tables);
  const base = fill(effective.template, text, fragments?.fragments, 0, effective.id);
  const { prompt, applied, extraImages } = applyModifiers(base, effective, modifiers, options.modifiers ?? {});
  const images = [...(effective.inputs?.images ?? []).map((image) => image.role), ...extraImages];
  return {
    recipeId: effective.id,
    version: effective.version,
    variant: effective.variant,
    prompt,
    variables: values,
    modifiers: applied,
    images,
    mask: Boolean(effective.inputs?.mask?.required),
    params: effective.params ?? {},
    models: effective.models ?? {},
    output: effective.output ?? { type: "image" }
  };
}

/**
 * Light structural checks that catch the usual mistakes in a recipe file without
 * a JSON Schema library. The full schema lives in schema/recipe.schema.json.
 * Returns a list of problems; an empty list means the recipe is usable.
 */
export function validateRecipe(recipe, fragments) {
  const problems = [];
  const need = (cond, msg) => {
    if (!cond) problems.push(msg);
  };
  need(typeof recipe.id === "string" && /^[a-z0-9-]+$/.test(recipe.id), "id must be kebab-case");
  need(/^\d+\.\d+\.\d+$/.test(recipe.version ?? ""), "version must be semver (x.y.z)");
  need(Array.isArray(recipe.changelog) && recipe.changelog[0]?.version === recipe.version,
    "changelog must start with an entry for the current version");
  const variants = recipe.variants ? Object.keys(recipe.variants) : [null];
  if (recipe.variants) need(variants.includes(recipe.defaultVariant), "defaultVariant must name a variant");
  for (const variant of variants) {
    const label = variant ? `variant "${variant}"` : "recipe";
    let effective;
    try {
      effective = resolveVariant(recipe, variant ?? undefined);
    } catch (error) {
      problems.push(error.message);
      continue;
    }
    need(typeof effective.template === "string" && effective.template.length > 0, `${label}: template is required`);
    need(effective.models && effective.models[effective.models.default], `${label}: models.default must name a provider`);
    for (const [name, def] of Object.entries(effective.variables ?? {})) {
      if (def.type === "enum") {
        need(Array.isArray(def.values) && def.values.length > 0, `${label}: enum "${name}" needs values`);
        if (def.table) {
          const table = fragments?.tables?.[def.table];
          need(table, `${label}: table "${def.table}" not found`);
          for (const v of def.values ?? []) need(table && v in table, `${label}: table "${def.table}" lacks "${v}"`);
        }
      }
    }
    const used = new Set();
    const walk = (template, depth) => {
      for (const [, , name] of template.matchAll(SECTION)) used.add(name);
      for (const [, isFragment, name] of template.matchAll(TOKEN)) {
        if (isFragment) {
          const fragment = fragments?.fragments?.[name];
          need(fragment, `${label}: unknown fragment "${name}"`);
          if (fragment && depth < MAX_FRAGMENT_DEPTH) walk(fragment.text, depth + 1);
        } else {
          used.add(name);
        }
      }
    };
    if (typeof effective.template === "string") walk(effective.template, 0);
    for (const name of used) need(name in (effective.variables ?? {}), `${label}: "${name}" is used but not declared`);
  }
  return problems;
}
