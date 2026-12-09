#!/usr/bin/env node
// Shot planning from the command line.
//
//   node renderer/plan-cli.mjs plan --seed JK-204 --model-sex female \
//     --features '{"garmentType":"jacket","closure":"zip","hasHood":true,"hasPockets":true,"hasLogo":true}'
//   node renderer/plan-cli.mjs inputs --features '{"closure":"zip","hasHood":true}'
//   node renderer/plan-cli.mjs check --plan plan.json --images images.json
//   node renderer/plan-cli.mjs classes
//   node renderer/plan-cli.mjs pose --classification @classified.json --used back_view --seed P-1
//   node renderer/plan-cli.mjs pose --view front
import { readFile } from "node:fs/promises";
import { checkShotSet, choosePose, inputPhotoPlan, planShots, readClassification, shotClasses, PlanError } from "./shots.mjs";
import { DEFAULT_RECIPES_DIR, loadShotCatalog } from "./load.mjs";

const USAGE = `Usage:
  plan    --seed <model code> [--features <json|@file>] [--model-sex female|male]
          [--inputs a,b,c] [--backdrop <key>] [--underlayer <color>] [--no-variety] [--json]
  inputs  [--features <json|@file>] [--json]
  check   --plan <file> --images <file> [--json]
  classes
  pose    (--classification <json|@file> | --photo <kind> | --view front|profile|back)
          [--features <json|@file>] [--model-sex female|male] [--used pose,pose]
          [--recent pose,pose] [--seed <id>] [--json]
          Picks the pose for one photo: classify it with the classify-photo recipe,
          then pass its JSON here. --features (confirmed by the person) override it.
          --used: poses this product already has (avoided first). --recent: poses of
          the store's recent shots of other products (preferred less within the
          photo's best tier). Among equal candidates the pick is random, or
          reproducible with --seed. With --view and no photo, the pose is random
          among those that suit any garment in that view.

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
      case "--classification": opts.classification = next(); break;
      case "--photo": opts.photo = next(); break;
      case "--view": opts.view = next(); break;
      case "--used": opts.usedPoses = next().split(",").map((s) => s.trim()).filter(Boolean); break;
      case "--recent": opts.recentPoses = next().split(",").map((s) => s.trim()).filter(Boolean); break;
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
  if (opts.command === "pose") {
    let photo = opts.photo;
    let detected = {};
    if (opts.classification) {
      const raw = opts.classification.startsWith("@") ? await readFile(opts.classification.slice(1), "utf8") : opts.classification;
      const read = readClassification(catalog, raw);
      photo = photo ?? read.photo;
      detected = read.features;
    }
    if (!photo && !opts.view) throw new PlanError("pose needs --classification, --photo or --view.");
    const choice = choosePose(catalog, { photo, view: opts.view, features: { ...detected, ...(features ?? {}) }, modelSex: opts.modelSex, usedPoses: opts.usedPoses, recentPoses: opts.recentPoses, seed: opts.seed });
    if (opts.json) return line(JSON.stringify(choice, null, 2));
    if (!choice.modelShot) return line(`${photo}: no model shot. ${choice.reason} Publish it as ${choice.useAs}.`);
    line(`${photo ?? `view ${opts.view} (random)`}: ${choice.pose} (${choice.framing}${choice.expression ? `, ${choice.expression}` : ""})${choice.fallback ? "  <- safe pose" : ""}${choice.alreadyUsed ? "  <- already used on this product" : ""}`);
    line(`Render: ${choice.recipe.recipe}@${choice.recipe.version} ${Object.entries(choice.variables).map(([k, v]) => `--var ${k}=${v}`).join(" ")}`);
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
