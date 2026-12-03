#!/usr/bin/env node
// Eval runner (scaffold). v1.0 renders each case's prompt, writes a generation plan,
// and runs the automatic checks that need no image decoding. Background color,
// garment color and the LLM judge are stubs that report "not_implemented".
//
//   node evals/run.mjs --plan                 # what to generate, per case and provider
//   node evals/run.mjs --run 2026-12-01       # check images in evals/runs/2026-12-01/
//
// Expected image layout for a run:
//   evals/runs/<run>/<case-id>/<provider>-<sample>.png   (sample starts at 1)
import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderPrompt } from "../renderer/index.mjs";
import { loadRecipeSet } from "../renderer/load.mjs";
import { imageSize } from "../skill-src/shared/scripts/list-images.mjs";

const EVALS = fileURLToPath(new URL(".", import.meta.url));
const ROOT = path.dirname(EVALS.replace(/\/$/, ""));

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

async function loadCases() {
  const dir = path.join(EVALS, "cases");
  const names = (await readdir(dir)).filter((n) => n.endsWith(".json")).sort();
  return Promise.all(names.map((n) => readJson(path.join(dir, n))));
}

const ratioOf = (r) => {
  const [w, h] = r.split(":").map(Number);
  return w / h;
};

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

/** Automatic checks. Each returns { status: pass|fail|skipped|not_implemented, detail }. */
const AUTO = {
  async aspect_ratio({ image, params, inputs }) {
    const size = await imageSize(image);
    if (!size) return { status: "skipped", detail: "unknown image format" };
    let expected;
    if (params.expected === "input") {
      const first = Object.values(inputs)[0];
      const inputSize = first && (await exists(path.join(ROOT, first))) ? await imageSize(path.join(ROOT, first)) : null;
      if (!inputSize) return { status: "skipped", detail: "input image not available" };
      expected = inputSize.width / inputSize.height;
    } else {
      expected = ratioOf(params.expected);
    }
    const actual = size.width / size.height;
    const error = Math.abs(actual - expected) / expected;
    return {
      status: error <= (params.tolerance ?? 0.02) ? "pass" : "fail",
      detail: `${size.width}x${size.height} (ratio ${actual.toFixed(3)}, expected ${expected.toFixed(3)})`
    };
  },
  async min_resolution({ image, params }) {
    const size = await imageSize(image);
    if (!size) return { status: "skipped", detail: "unknown image format" };
    const ok = size.width >= (params.minWidth ?? 0) && size.height >= (params.minHeight ?? 0);
    return { status: ok ? "pass" : "fail", detail: `${size.width}x${size.height}` };
  },
  // TODO: decode pixels (PNG/JPEG) and compare corner samples to the background variable.
  async background_color() {
    return { status: "not_implemented", detail: "needs pixel decoding" };
  },
  // TODO: segment the garment and compare its median color to garmentHex (CIEDE2000).
  async garment_color() {
    return { status: "not_implemented", detail: "needs garment segmentation" };
  }
};

// TODO: send inputs + generated image + rubric to a vision model and parse its JSON.
async function judge() {
  return { status: "not_implemented", detail: "LLM judge not wired yet; see evals/rubric/judge.md" };
}

async function plan(cases) {
  const out = [];
  for (const c of cases) {
    const set = await loadRecipeSet(c.recipeId, undefined, c.recipeVersion);
    const rendered = renderPrompt(set, { variant: c.variant, variables: c.variables, modifiers: c.modifiers });
    const providers = c.providers ?? Object.keys(rendered.models).filter((k) => k !== "default");
    out.push({
      caseId: c.id,
      recipe: `${rendered.recipeId}@${rendered.version}${rendered.variant ? `#${rendered.variant}` : ""}`,
      providers: providers.map((p) => ({ provider: p, model: rendered.models[p]?.model ?? null })),
      samples: c.samples ?? 1,
      images: rendered.images.map((role) => ({ role, path: c.inputs[role] ?? null })),
      params: rendered.params,
      prompt: rendered.prompt
    });
  }
  return out;
}

async function run(runId, cases) {
  const runDir = path.join(EVALS, "runs", runId);
  const report = { runId, createdAt: new Date().toISOString(), results: [] };
  for (const c of cases) {
    const checklist = await readJson(path.join(EVALS, "checklists", `${c.recipeId}.json`));
    const caseDir = path.join(runDir, c.id);
    const files = (await exists(caseDir)) ? (await readdir(caseDir)).filter((n) => /\.(png|jpe?g|webp)$/i.test(n)) : [];
    for (const name of files.sort()) {
      const image = path.join(caseDir, name);
      const checks = {};
      for (const check of checklist.checks) {
        const has = (name) => c.variables?.[name] !== undefined;
        if ((check.onlyWithVariable && !has(check.onlyWithVariable)) || (check.onlyWithoutVariable && has(check.onlyWithoutVariable))) {
          checks[check.id] = { status: "skipped", detail: "does not apply to this case" };
          continue;
        }
        checks[check.id] = check.kind === "auto"
          ? await (AUTO[check.id] ?? (async () => ({ status: "not_implemented" })))({ image, params: check.params ?? {}, inputs: c.inputs, testCase: c })
          : await judge({ image, check, testCase: c });
      }
      report.results.push({ caseId: c.id, image: path.relative(ROOT, image), checks });
    }
    if (files.length === 0) report.results.push({ caseId: c.id, image: null, checks: {}, note: "no generated images found" });
  }
  const file = path.join(runDir, "report.json");
  if (await exists(runDir)) await writeFile(file, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

const args = process.argv.slice(2);
const cases = await loadCases();
if (args.includes("--run")) {
  const runId = args[args.indexOf("--run") + 1];
  if (!runId) throw new Error("--run needs a run id (a folder under evals/runs/)");
  process.stdout.write(`${JSON.stringify(await run(runId, cases), null, 2)}\n`);
} else {
  process.stdout.write(`${JSON.stringify(await plan(cases), null, 2)}\n`);
}
