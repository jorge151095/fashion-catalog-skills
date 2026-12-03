#!/usr/bin/env node
// Shot planning from the command line.
//
//   node renderer/plan-cli.mjs plan --seed JK-204 --model-sex female \
//     --features '{"garmentType":"jacket","closure":"zip","hasHood":true,"hasPockets":true,"hasLogo":true}'
//   node renderer/plan-cli.mjs inputs --features '{"closure":"zip","hasHood":true}'
//   node renderer/plan-cli.mjs check --plan plan.json --images images.json
//   node renderer/plan-cli.mjs classes
import { readFile } from "node:fs/promises";
import { checkShotSet, inputPhotoPlan, planShots, shotClasses, PlanError } from "./shots.mjs";
import { DEFAULT_RECIPES_DIR, loadShotCatalog } from "./load.mjs";

const USAGE = `Usage:
  plan    --seed <model code> [--features <json|@file>] [--model-sex female|male]
          [--inputs a,b,c] [--backdrop <key>] [--underlayer <color>] [--no-variety] [--json]
  inputs  [--features <json|@file>] [--json]
  check   --plan <file> --images <file> [--json]
  classes

Features: garmentType (jacket, hoodie, vest, sweatshirt, other), closure (zip, buttons,
none), hasHood, hasPockets, hasKangarooPocket, hasHighCollar, hasLogo, hasSleeveDetail,
isActivewear, hasFeatureDemo. Leave out what you do not know.
Images for check: [{"file": "a.png", "class": "front"}, ...]
`;

async function jsonArg(value, name) {
  if (value === undefined) return undefined;
  try {
    return JSON.parse(value.startsWith("@") ? await readFile(value.slice(1), "utf8") : value);
  } catch (error) {
    throw new PlanError(`${name} is not valid JSON: ${error.message}`);
  }
}

function parse(argv) {
  const [command, ...rest] = argv;
  const opts = { command: ["-h", "--help"].includes(command) ? "help" : command, json: false, variety: true };
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    const next = () => {
      const value = rest[++i];
      if (value === undefined) throw new PlanError(`${arg} needs a value.`);
      return value;
    };
    switch (arg) {
      case "--seed": opts.seed = next(); break;
      case "--features": opts.features = next(); break;
      case "--model-sex": opts.modelSex = next(); break;
      case "--inputs": opts.inputs = next().split(",").map((s) => s.trim()).filter(Boolean); break;
      case "--backdrop": opts.backdrop = next(); break;
      case "--underlayer": opts.underlayerColor = next(); break;
      case "--no-variety": opts.variety = false; break;
      case "--plan": opts.plan = next(); break;
      case "--images": opts.images = next(); break;
      case "--recipes": opts.dir = next(); break;
      case "--json": opts.json = true; break;
      case "-h": case "--help": opts.command = "help"; break;
      default: throw new PlanError(`Unknown option ${arg}.`);
    }
  }
  return opts;
}

const line = (s) => process.stdout.write(`${s}\n`);

async function main() {
  const opts = parse(process.argv.slice(2));
  if (!opts.command || opts.command === "help") return void process.stdout.write(USAGE);
  const catalog = await loadShotCatalog(opts.dir ?? DEFAULT_RECIPES_DIR);
  const features = await jsonArg(opts.features, "--features");

  if (opts.command === "plan") {
    const plan = planShots(catalog, { ...opts, features });
    if (opts.json) return line(JSON.stringify(plan, null, 2));
    for (const s of plan.shots) {
      const detail = s.kind === "model"
        ? `${s.framing}${s.expression ? `, ${s.expression}` : ""}`
        : s.source.recipe ? `${s.source.recipe} ${JSON.stringify(s.source.variables)}` : `input photo: ${s.source.input}`;
      const notes = [s.substitution && `substitution: ${s.substitution}`, s.fallback && "safe pose", s.expressionAdjusted && "expression varied"].filter(Boolean);
      line(`${String(s.position).padStart(2)}. ${s.cover ? "[cover] " : ""}${s.id} (${detail})${notes.length ? `  <- ${notes.join(", ")}` : ""}`);
    }
    for (const s of plan.skipped) line(`    skipped slot ${s.slot}: ${s.reason}`);
    line(`Input photos needed: ${plan.inputsNeeded.join(", ")}`);
    if (plan.inputsMissing?.length) line(`Input photos missing: ${plan.inputsMissing.join(", ")}`);
    if (plan.inputsRecommended?.length) line(`Add these input photos to unlock more shots: ${plan.inputsRecommended.join(", ")}`);
    return;
  }
  if (opts.command === "inputs") {
    const guide = inputPhotoPlan(catalog, features);
    if (opts.json) return line(JSON.stringify(guide, null, 2));
    line(`Input photos per color: ${guide.optimal} optimal, ${guide.minimum} minimum.`);
    guide.shots.forEach((s, i) => line(`${i + 1}. ${s.label}${s.required ? " (required)" : ""}: ${s.instructions}`));
    line("Lighting:");
    for (const l of guide.lighting) line(`- ${l}`);
    return;
  }
  if (opts.command === "check") {
    if (!opts.plan || !opts.images) throw new PlanError("check needs --plan and --images.");
    const plan = await jsonArg(`@${opts.plan}`, "--plan");
    const images = await jsonArg(`@${opts.images}`, "--images");
    const result = checkShotSet(plan, images);
    if (opts.json) return line(JSON.stringify(result, null, 2));
    for (const o of result.ordered) line(`${String(o.position).padStart(2)}. ${o.cover ? "[cover] " : ""}${o.file}  (${o.class}, planned ${o.shot})`);
    if (!result.coverOk) line("WARNING: the planned cover shot has no image.");
    for (const m of result.missing) line(`missing: ${m.shot} (${m.class})`);
    for (const d of result.duplicates) line(`duplicate: ${d.file} (${d.class})`);
    for (const e of result.extras) line(`not in plan: ${e.file} (${e.class})`);
    return;
  }
  if (opts.command === "classes") {
    for (const c of shotClasses(catalog)) line(c);
    return;
  }
  throw new PlanError(`Unknown command "${opts.command}".\n${USAGE}`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof PlanError ? "" : "Error: "}${error.message}\n`);
  process.exitCode = 1;
});
