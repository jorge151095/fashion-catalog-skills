#!/usr/bin/env node
// Renders a recipe from the command line.
//
//   node renderer/cli.mjs img-real-model --var model_sex=female --var model_age_group=young \
//     --var model_skin_tone=medium --var model_hair_length=long --var view=back
//   node renderer/cli.mjs img-floating-3d --adjust keep_color --instruction "keep the hood up" --json
//   node renderer/cli.mjs --list
import { renderPrompt, RecipeError } from "./index.mjs";
import { DEFAULT_RECIPES_DIR, listRecipeIds, loadRecipeSet } from "./load.mjs";

const USAGE = `Usage: render <recipe-id> [options]
       render --list

Options:
  --variant <name>        Recipe variant (e.g. full-swap, masked-face)
  --recipe-version <x.y.z> Pin an earlier recipe version (default: latest)
  --var <key=value>       Variable, repeatable (e.g. --var pose=back_view)
  --seed <text>           Seed for variables the recipe picks when left out (e.g. the
                          pose for a view); without it the pick is random
  --adjust <a,b,...>      Adjustments for a retry (keep_garment, cleaner_background,
                          natural_face, keep_color)
  --instruction <text>    The store owner's own correction, in their words
  --rejected              A rejected attempt is attached as the last image
  --json                  Print prompt, params, models and image order as JSON
  --describe              Print the recipe's variables and variants
  --recipes <dir>         Recipes folder (default: ${DEFAULT_RECIPES_DIR})
`;

function parse(argv) {
  const opts = { variables: {}, modifiers: {}, json: false, list: false, describe: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value === undefined) throw new RecipeError(`${arg} needs a value.`);
      return value;
    };
    switch (arg) {
      case "--variant": opts.variant = next(); break;
      case "--recipe-version": opts.version = next(); break;
      case "--seed": opts.seed = next(); break;
      case "--var": {
        const pair = next();
        const eq = pair.indexOf("=");
        if (eq < 1) throw new RecipeError(`--var expects key=value (got "${pair}").`);
        opts.variables[pair.slice(0, eq)] = pair.slice(eq + 1);
        break;
      }
      case "--adjust": opts.modifiers.adjustments = next().split(",").map((s) => s.trim()).filter(Boolean); break;
      case "--instruction": opts.modifiers.instruction = next(); break;
      case "--rejected": opts.modifiers.rejectedAttempt = true; break;
      case "--json": opts.json = true; break;
      case "--list": opts.list = true; break;
      case "--describe": opts.describe = true; break;
      case "--recipes": opts.dir = next(); break;
      case "-h": case "--help": opts.help = true; break;
      default:
        if (arg.startsWith("--")) throw new RecipeError(`Unknown option ${arg}.`);
        rest.push(arg);
    }
  }
  opts.id = rest[0];
  return opts;
}

async function main() {
  const opts = parse(process.argv.slice(2));
  if (opts.help) return void process.stdout.write(USAGE);
  const dir = opts.dir ?? DEFAULT_RECIPES_DIR;
  if (opts.list) {
    for (const id of await listRecipeIds(dir)) process.stdout.write(`${id}\n`);
    return;
  }
  if (!opts.id) {
    process.stderr.write(USAGE);
    process.exitCode = 2;
    return;
  }
  const set = await loadRecipeSet(opts.id, dir, opts.version);
  if (opts.describe) {
    const { recipe } = set;
    const out = {
      id: recipe.id,
      version: recipe.version,
      title: recipe.title,
      description: recipe.description,
      variables: recipe.variables,
      variants: recipe.variants
        ? Object.fromEntries(Object.entries(recipe.variants).map(([k, v]) => [k, { title: v.title, inputs: v.inputs }]))
        : undefined,
      defaultVariant: recipe.defaultVariant,
      inputs: recipe.inputs,
      params: recipe.params
    };
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    return;
  }
  const result = renderPrompt(set, opts);
  process.stdout.write(opts.json ? `${JSON.stringify(result, null, 2)}\n` : `${result.prompt}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof RecipeError ? "" : "Error: "}${error.message}\n`);
  process.exitCode = 1;
});
