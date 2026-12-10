// Shot planner: builds a product's ordered photo set from the shot catalog
// (recipes/catalog/shots.json) and the garment's features, and checks a set of
// classified images against that plan. Pure functions, no I/O, no dependencies.
//
// Rules enforced here, each covered by test/shots.test.mjs:
//   - the cover (position 1) is front-facing and shows the whole garment;
//   - a pose or shot whose compatibility the garment does not meet is never used;
//     unknown features count as not met;
//   - a slot whose poses all fail falls back to the safe pose (once), else is skipped;
//   - no expression appears in more than `maxSameExpressionRun` consecutive shots;
//   - the same seed and inputs always give the same plan.
//
// choosePose (one classified photo -> one pose) follows the same compatibility rules,
// prefers poses the product does not use yet, and falls back to the safe pose. Without
// a photo it picks at random, for a requested view, among poses that suit any garment.

import { EXPOSURE_IDS, LIGHTING_KIND_IDS, MAX_CAST_LENGTH, MAX_COLOR_ZONES, MAX_ZONE_PART_LENGTH, PLAIN_WORDS } from "./colors.mjs";
import { hashSeed, seededRandom } from "./index.mjs";

export class PlanError extends Error {
  constructor(message) {
    super(message);
    this.name = "PlanError";
  }
}

// Shared with the renderer so a seeded view pick gives the same pose in both.
const hash = hashSeed;
const prng = seededRandom;

/** True when every key of `condition` equals the context's value. */
function matches(condition, context) {
  return Object.entries(condition).every(([key, value]) => context[key] === value);
}

/** An empty list means "compatible with everything"; otherwise any condition may match. */
function anyMatches(conditions, context) {
  if (!conditions || conditions.length === 0) return true;
  return conditions.some((condition) => matches(condition, context));
}

/** Validates garment features against the catalog and returns a clean copy. */
export function normalizeFeatures(catalog, features = {}) {
  const out = {};
  for (const [key, value] of Object.entries(features)) {
    const def = catalog.features[key];
    if (!def) throw new PlanError(`Unknown garment feature "${key}". Known: ${Object.keys(catalog.features).join(", ")}.`);
    if (value === undefined || value === null) continue;
    if (def.type === "boolean" && typeof value !== "boolean") {
      throw new PlanError(`Feature "${key}" must be true or false.`);
    }
    if (def.type === "enum" && !def.values.includes(value)) {
      throw new PlanError(`Feature "${key}" must be one of ${def.values.join(", ")}.`);
    }
    out[key] = value;
  }
  return out;
}

/** The image classes an agent sorts photos into, from the catalog. */
export function shotClasses(catalog) {
  const classes = new Set();
  for (const entry of [...Object.values(catalog.poses), ...Object.values(catalog.modelFreeShots)]) {
    if (entry.supported !== false) classes.add(entry.class);
  }
  return [...classes];
}

/** Input photos to ask for, given the garment's features. */
export function inputPhotoPlan(catalog, features = {}) {
  const context = normalizeFeatures(catalog, features);
  const guide = catalog.inputPhotos;
  const shots = guide.shots
    .filter((shot) => shot.required || anyMatches(shot.when, context))
    .map(({ when, poses, implies, useAs, modelShot, ...shot }) => shot);
  return {
    minimum: guide.minimum,
    optimal: guide.optimal,
    shots,
    lighting: guide.lighting,
    reminder: guide.reminder
  };
}

function entryFor(catalog, id) {
  if (catalog.poses[id]) return { kind: "model", entry: catalog.poses[id] };
  if (catalog.modelFreeShots[id]) return { kind: "model_free", entry: catalog.modelFreeShots[id] };
  throw new PlanError(`The catalog has no pose or shot "${id}".`);
}

/**
 * Builds the ordered shot list.
 *
 * @param {object} catalog The shot catalog.
 * @param {object} options
 * @param {string} options.seed Seed for the reproducible choices (e.g. the model code).
 * @param {object} [options.features] Garment features (see catalog.features). Unknown ones count as not met.
 * @param {"female"|"male"} [options.modelSex] Sex of the model identity used for every shot.
 * @param {string[]} [options.inputs] Input photo ids available. When given, shots that need a missing one are skipped.
 * @param {string} [options.list] Shot list key. Default: "standard_9".
 * @param {boolean} [options.variety] false always takes the first pose and expression of each slot. Default true.
 * @param {string} [options.backdrop] Backdrop key. Default: the catalog's default.
 * @param {string} [options.underlayerColor] T-shirt color under the garment. Default: the catalog's default.
 */
export function planShots(catalog, options = {}) {
  const { seed, modelSex, inputs, list = "standard_9", variety = true } = options;
  if (seed === undefined || seed === null || String(seed).trim() === "") {
    throw new PlanError("A seed is required (for example the product's model code).");
  }
  if (modelSex !== undefined && !["female", "male"].includes(modelSex)) {
    throw new PlanError('modelSex must be "female" or "male".');
  }
  const shotList = catalog.shotLists[list];
  if (!shotList) throw new PlanError(`Unknown shot list "${list}".`);

  const features = normalizeFeatures(catalog, options.features);
  const context = { ...features, ...(modelSex ? { modelSex } : {}) };
  const rules = catalog.rules;
  const defaultOf = (group) => Object.keys(group).find((key) => group[key].default);
  const backdrop = options.backdrop ?? defaultOf(catalog.backdrops);
  if (!catalog.backdrops[backdrop] || catalog.backdrops[backdrop].supported === false) {
    throw new PlanError(`Backdrop "${backdrop}" is not available.`);
  }
  const underlayerColor = options.underlayerColor ?? catalog.styling.underlayerColor.default;
  const random = prng(seed);
  const pick = (choices) => (variety && choices.length > 1 ? choices[Math.floor(random() * choices.length)] : choices[0]);

  const available = new Set(inputs ?? []);
  const acceptable = (id) => {
    const { entry } = entryFor(catalog, id);
    if (entry.supported === false) return false;
    if (!anyMatches(entry.compatibleWith, context)) return false;
    if (inputs && (entry.requiresInput ?? []).some((input) => !available.has(input))) return false;
    return true;
  };
  const isCoverable = (id) => {
    const { kind, entry } = entryFor(catalog, id);
    return kind === "model" && entry.facing === rules.cover.facing && entry.showsFullGarment === rules.cover.showsFullGarment;
  };

  const used = new Set();
  const skipped = [];
  const resolved = [];

  const resolve = (slot, candidates, substitution, allowFallback = true) => {
    let choices = candidates.filter((id) => acceptable(id) && !used.has(id));
    if (slot.cover) choices = choices.filter(isCoverable);
    let id = choices.length ? pick(choices) : null;
    let fallback = false;
    const isModelSlot = candidates.some((c) => catalog.poses[c]);
    if (!id && allowFallback && isModelSlot && !used.has(rules.safePose) && acceptable(rules.safePose)) {
      id = rules.safePose;
      fallback = true;
    }
    if (!id) return null;
    used.add(id);
    const { kind, entry } = entryFor(catalog, id);
    const shot = { slot: slot.slot, id, label: entry.label, class: entry.class, kind };
    if (substitution) shot.substitution = substitution;
    if (fallback) shot.fallback = true;
    if (entry.requiresInput) shot.requiresInput = entry.requiresInput;
    if (kind === "model") {
      const keepSlotFraming = !substitution && !fallback;
      shot.framing = keepSlotFraming && slot.framing ? slot.framing : entry.defaultFraming;
      const faceVisible = entry.faceVisible !== false;
      const expressions = slot.expressions?.length ? slot.expressions : [defaultOf(catalog.expressions)];
      shot.expressionOptions = faceVisible ? expressions : [];
      shot.expression = faceVisible ? pick(expressions) : null;
    }
    return shot;
  };

  const substitutionFor = (slotNumber) =>
    (shotList.substitutions ?? []).find((s) => s.slot === slotNumber && anyMatches(s.when, context));

  for (const slot of shotList.slots) {
    const sub = substitutionFor(slot.slot);
    const base = slot.poses ?? slot.shots;
    // A substitution whose poses do not fit gives way to the slot's own poses,
    // and only then to the safe pose.
    const shot = (sub && resolve(slot, sub.use ?? sub.options, sub.id, false)) || resolve(slot, base);
    if (shot) resolved.push(shot);
    else skipped.push({ slot: slot.slot, candidates: [...(sub ? sub.use ?? sub.options : []), ...base], reason: "no compatible pose or shot left for this garment" });
  }

  for (const sub of shotList.substitutions ?? []) {
    if (sub.insertAfter === undefined || !anyMatches(sub.when, context)) continue;
    const shot = resolve({ slot: sub.insertAfter }, sub.use, sub.id, false);
    if (!shot) {
      skipped.push({ slot: sub.insertAfter, candidates: sub.use, reason: "inserted shot not compatible or missing its input photo" });
      continue;
    }
    let index = resolved.findLastIndex((s) => s.slot <= sub.insertAfter);
    resolved.splice(index + 1, 0, { ...shot, inserted: true });
  }

  // No expression in more than maxSameExpressionRun consecutive shots. A shot
  // without a face (back view, model-free) breaks the run.
  const maxRun = rules.maxSameExpressionRun;
  let run = 0;
  let previous = null;
  for (const shot of resolved) {
    if (!shot.expression) {
      run = 0;
      previous = null;
      continue;
    }
    if (shot.expression === previous && run >= maxRun) {
      const options = [...shot.expressionOptions, ...rules.expressionFallbacks];
      const replacement = options.find((e) => e !== previous && catalog.expressions[e]?.supported !== false);
      shot.expression = replacement;
      shot.expressionAdjusted = true;
    }
    run = shot.expression === previous ? run + 1 : 1;
    previous = shot.expression;
  }

  const modelRecipe = rules.modelShotRecipe;
  const shots = resolved.map((shot, index) => {
    const { expressionOptions, ...rest } = shot;
    const { entry } = entryFor(catalog, shot.id);
    let source;
    if (shot.kind === "model") {
      source = {
        recipe: modelRecipe.recipe,
        version: modelRecipe.version,
        variables: {
          pose: shot.id,
          framing: shot.framing,
          ...(shot.expression ? { expression: shot.expression } : {}),
          backdrop,
          underlayer_color: underlayerColor
        }
      };
    } else if (entry.source.recipe) {
      source = {
        recipe: entry.source.recipe,
        version: entry.source.version,
        variables: {
          ...entry.source.variables,
          ...(entry.source.backdropAsBackground ? { background: catalog.backdrops[backdrop].hex } : {})
        }
      };
    } else {
      source = { input: entry.source.input };
    }
    return { position: index + 1, cover: index === 0, ...rest, source };
  });

  if (shots.length === 0 || !isCoverable(shots[0].id)) {
    throw new PlanError("The plan has no front-facing cover that shows the whole garment.");
  }

  const neededInputs = new Set(inputPhotoPlan(catalog, features).shots.filter((s) => s.required).map((s) => s.id));
  for (const shot of shots) for (const input of shot.requiresInput ?? []) neededInputs.add(input);

  return {
    catalogVersion: catalog.version,
    list,
    seed: String(seed),
    features,
    ...(modelSex ? { modelSex } : {}),
    backdrop,
    underlayerColor,
    shots,
    skipped,
    inputsNeeded: [...neededInputs],
    ...(inputs
      ? {
          inputsMissing: [...neededInputs].filter((i) => !available.has(i)),
          // Optional photos that apply to this garment and would unlock more shots.
          inputsRecommended: inputPhotoPlan(catalog, features)
            .shots.filter((s) => !s.required && !available.has(s.id))
            .map((s) => s.id)
        }
      : {})
  };
}

/**
 * Matches classified images to a plan and returns the upload order.
 *
 * @param {object} plan A result of planShots.
 * @param {{file: string, class: string}[]} images Images with the class an agent assigned.
 * @returns {{ordered: object[], missing: object[], duplicates: object[], extras: object[], coverOk: boolean}}
 *   ordered: images in plan order (position 1 is the cover); missing: planned shots with no
 *   image; duplicates: images of a class the plan already has enough of; extras: images of
 *   a class the plan does not contain.
 */
export function checkShotSet(plan, images) {
  const slots = plan.shots.map((shot) => ({ shot, image: null }));
  const planned = new Set(plan.shots.map((s) => s.class));
  const duplicates = [];
  const extras = [];
  for (const image of images) {
    if (!image || typeof image.file !== "string" || typeof image.class !== "string") {
      throw new PlanError('Each image needs a "file" and a "class".');
    }
    if (!planned.has(image.class)) {
      extras.push(image);
      continue;
    }
    const free = slots.find((s) => s.shot.class === image.class && !s.image);
    if (free) free.image = image;
    else duplicates.push(image);
  }
  const filled = slots.filter((s) => s.image);
  const ordered = filled.map((s, index) => ({
    position: index + 1,
    cover: index === 0,
    file: s.image.file,
    class: s.image.class,
    plannedPosition: s.shot.position,
    shot: s.shot.id
  }));
  const missing = slots.filter((s) => !s.image).map((s) => ({ position: s.shot.position, shot: s.shot.id, class: s.shot.class }));
  return {
    ordered,
    missing,
    duplicates,
    extras,
    coverOk: Boolean(slots[0]?.image)
  };
}

/**
 * Checks the JSON the classify-photo recipe returned (a string or a parsed object)
 * against the catalog, the same rules as schema/classify-photo.output.schema.json.
 * Returns { photo, confidence, features, notes } with unknown (null) features
 * dropped, ready for choosePose. Throws PlanError on anything else.
 *
 * Since classify-photo 1.1.0 the output may also carry `colors` (color zones with a
 * box to measure) and `lighting`. They are hints for the image prompt, not for the
 * pose, so a malformed one never fails the read: bad color entries are dropped and a
 * bad lighting object is left out. The result has `colors` (possibly empty) when the
 * output had the key, and `lighting` when it was valid.
 */
export function readClassification(catalog, output) {
  let value = output;
  if (typeof value === "string") {
    const text = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    try {
      value = JSON.parse(text);
    } catch {
      throw new PlanError("The classification is not valid JSON.");
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PlanError("The classification must be a JSON object.");
  const allowed = new Set(["photo", "confidence", "features", "notes", "colors", "lighting"]);
  const extra = Object.keys(value).filter((key) => !allowed.has(key));
  if (extra.length) throw new PlanError(`Unexpected classification keys: ${extra.join(", ")}.`);
  if (!photoKinds(catalog).includes(value.photo)) {
    throw new PlanError(`"photo" must be one of ${photoKinds(catalog).join(", ")}.`);
  }
  if (typeof value.confidence !== "number" || value.confidence < 0 || value.confidence > 1) {
    throw new PlanError('"confidence" must be a number from 0 to 1.');
  }
  if (value.notes !== undefined && (typeof value.notes !== "string" || value.notes.length > 200)) {
    throw new PlanError('"notes" must be a string of at most 200 characters.');
  }
  const raw = value.features;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new PlanError('"features" must be an object.');
  const missing = Object.keys(catalog.features).filter((key) => !(key in raw));
  if (missing.length) throw new PlanError(`"features" is missing ${missing.join(", ")}.`);
  for (const key of OWNER_CONFIRMED) {
    if (raw[key] !== null) throw new PlanError(`"${key}" must be null: the store owner confirms it.`);
  }
  const read = {
    photo: value.photo,
    confidence: value.confidence,
    features: normalizeFeatures(catalog, raw),
    notes: value.notes ?? ""
  };
  if (value.colors !== undefined) read.colors = readColorZones(value.colors);
  const lighting = readLighting(value.lighting);
  if (lighting) read.lighting = lighting;
  return read;
}

/**
 * Valid color zones only: { part, box_2d } with a non-empty part and four numbers.
 * Models sometimes wrap the box in one more array ([[ymin, xmin, ymax, xmax]]).
 */
function readColorZones(colors) {
  if (!Array.isArray(colors)) return [];
  return colors
    .map((zone) => (zone && Array.isArray(zone.box_2d?.[0]) && zone.box_2d.length === 1 ? { ...zone, box_2d: zone.box_2d[0] } : zone))
    .filter(
      (zone) =>
        zone &&
        typeof zone.part === "string" &&
        PLAIN_WORDS.test(zone.part.trim()) &&
        zone.part.trim().length <= MAX_ZONE_PART_LENGTH &&
        Array.isArray(zone.box_2d) &&
        zone.box_2d.length === 4 &&
        zone.box_2d.every(Number.isFinite)
    )
    .slice(0, MAX_COLOR_ZONES)
    .map((zone) => ({ part: zone.part.trim(), box_2d: [...zone.box_2d] }));
}

/** { kind, cast, exposure } when every field is valid, else undefined. */
function readLighting(lighting) {
  if (!lighting || typeof lighting !== "object") return undefined;
  const { kind, cast, exposure } = lighting;
  if (!LIGHTING_KIND_IDS.includes(kind) || !EXPOSURE_IDS.includes(exposure)) return undefined;
  if (typeof cast !== "string" || !PLAIN_WORDS.test(cast.trim()) || cast.trim().length > MAX_CAST_LENGTH) return undefined;
  return { kind, cast: cast.trim(), exposure };
}

/** Features a photo cannot prove; the classifier always returns null for them. */
export const OWNER_CONFIRMED = Object.freeze(["isActivewear", "hasFeatureDemo"]);

/** Ids of the photo kinds a classifier may return (catalog.inputPhotos.shots). */
export function photoKinds(catalog) {
  return catalog.inputPhotos.shots.map((shot) => shot.id);
}

/**
 * Chooses the pose for a model shot.
 *
 * With `photo` (what a classified input photo shows) candidates come from the photo
 * kind's `poses` tiers in the catalog. A pose is kept only if it is supported, the
 * garment meets its compatibility (unknown features do not), and any input it
 * requires is this photo. Among the kept poses the one used least in `usedPoses` (this
 * product) wins, then the earlier tier, then the one used least in `recentPoses` (the
 * store's recent shots of other products). Equal candidates are settled by a hash of
 * the seed, so a seeded call is reproducible; without a seed the pick among them is
 * random (`random`, else Math.random). With no candidate left, the safe pose is used.
 * Photos that cannot become a model shot (`modelShot: false`) return `modelShot: false`
 * and no pose.
 *
 * Without `photo`, `view` (front, profile or back) is required and the pose is random
 * among the supported poses of that view that suit any garment (empty compatibleWith,
 * no required input), preferring the ones used least. `random` (a function returning
 * [0, 1)) or `seed` makes it reproducible; with neither it uses Math.random.
 *
 * @param {object} catalog The shot catalog.
 * @param {object} options
 * @param {string} [options.photo] What the photo shows: one of photoKinds(catalog).
 * @param {"front"|"profile"|"back"} [options.view] Requested view when there is no photo.
 * @param {object} [options.features] Garment features; null or missing means unknown.
 * @param {"female"|"male"} [options.modelSex] Sex of the model.
 * @param {string[]} [options.usedPoses] Poses already used on the product (repeats count).
 * @param {string[]} [options.recentPoses] Photo mode: poses of the store's recent shots.
 * @param {string} [options.seed] Makes the pick reproducible in both modes.
 * @param {() => number} [options.random] Random source when there is no seed.
 */
export function choosePose(catalog, options = {}) {
  const { photo, modelSex, usedPoses = [], recentPoses = [], seed = "", random } = options;
  if (modelSex !== undefined && !["female", "male"].includes(modelSex)) {
    throw new PlanError('modelSex must be "female" or "male".');
  }
  if (!Array.isArray(usedPoses) || usedPoses.some((p) => typeof p !== "string")) {
    throw new PlanError("usedPoses must be an array of pose ids.");
  }
  if (!Array.isArray(recentPoses) || recentPoses.some((p) => typeof p !== "string")) {
    throw new PlanError("recentPoses must be an array of pose ids.");
  }
  if (random !== undefined && typeof random !== "function") throw new PlanError("random must be a function returning a number in [0, 1).");
  if (photo === undefined || photo === null) return choosePoseForView(catalog, options);
  const kind = catalog.inputPhotos.shots.find((shot) => shot.id === photo);
  if (!kind) throw new PlanError(`Unknown photo kind "${photo}". Known: ${photoKinds(catalog).join(", ")}.`);
  const known = normalizeFeatures(catalog, options.features ?? {});
  const features = { ...(kind.implies ?? {}), ...known };
  const base = { catalogVersion: catalog.version, mode: "photo", photo, features };

  if (kind.modelShot === false) {
    return { ...base, modelShot: false, useAs: kind.useAs, pose: null, variables: null,
      reason: "The whole garment is not visible in this photo, so it is published as it is." };
  }

  const context = { ...features, ...(modelSex ? { modelSex } : {}) };
  const uses = (id) => usedPoses.filter((p) => p === id).length;
  const recent = (id) => recentPoses.filter((p) => p === id).length;
  const rejected = [];
  const candidates = [];
  (kind.poses ?? []).forEach((tier, tierIndex) => {
    for (const id of tier) {
      const pose = catalog.poses[id];
      if (!pose) throw new PlanError(`Photo kind "${photo}" lists unknown pose "${id}".`);
      let why = null;
      if (pose.supported === false) why = "unsupported";
      else if (!anyMatches(pose.compatibleWith, context)) why = "incompatible";
      else if ((pose.requiresInput ?? []).some((input) => input !== photo)) why = "needs another input photo";
      if (why) rejected.push({ pose: id, why });
      else candidates.push({ id, tier: tierIndex, uses: uses(id), recent: recent(id), tie: hash(`${seed ?? ""}|${photo}|${id}`) });
    }
  });
  // Product repeats first, then the photo's preference tier, then the store's recent
  // shots. Equal candidates: the seed decides reproducibly; without one, a random pick.
  const rank = (a, b) => a.uses - b.uses || a.tier - b.tier || a.recent - b.recent;
  candidates.sort((a, b) => rank(a, b) || a.tie - b.tie || (a.id < b.id ? -1 : 1));

  const fallback = candidates.length === 0;
  let id = fallback ? catalog.rules.safePose : candidates[0].id;
  if (!fallback && (seed === null || seed === "")) {
    const best = candidates.filter((c) => rank(c, candidates[0]) === 0);
    const value = (random ?? Math.random)();
    if (typeof value !== "number" || !(value >= 0 && value < 1)) throw new PlanError("random must return a number in [0, 1).");
    id = best[Math.floor(value * best.length)].id;
  }
  return modelShotChoice(catalog, base, id, {
    fallback,
    alreadyUsed: uses(id) > 0,
    candidates: candidates.map((c) => c.id),
    rejected
  });
}

/** The model-shot result shared by both choosePose modes. */
function modelShotChoice(catalog, base, id, extra) {
  const pose = catalog.poses[id];
  const framing = pose.defaultFraming;
  const defaultExpression = Object.keys(catalog.expressions).find((key) => catalog.expressions[key].default);
  const expression = pose.faceVisible === false ? null : defaultExpression;
  const { fallback, ...rest } = extra;
  return {
    ...base,
    modelShot: true,
    pose: id,
    label: pose.label,
    class: pose.class,
    framing,
    expression,
    ...(fallback ? { fallback: true } : {}),
    ...rest,
    recipe: { ...catalog.rules.modelShotRecipe },
    variables: { pose: id, framing, ...(expression ? { expression } : {}) }
  };
}

/** The views choosePose accepts without a photo, from catalog.rules.viewFacing. */
export function poseViews(catalog) {
  return Object.keys(catalog.rules.viewFacing ?? {});
}

/** Poses that suit any garment in a view: supported, empty compatibleWith, no required input. */
export function posesForView(catalog, view) {
  const facings = catalog.rules.viewFacing?.[view];
  if (!facings) throw new PlanError(`Unknown view "${view}". Known: ${poseViews(catalog).join(", ")}.`);
  return Object.entries(catalog.poses)
    .filter(([, pose]) => pose.supported !== false
      && facings.includes(pose.facing)
      && (pose.compatibleWith ?? []).length === 0
      && (pose.requiresInput ?? []).length === 0)
    .map(([id]) => id);
}

function choosePoseForView(catalog, options) {
  const { view, usedPoses = [], seed, random } = options;
  if (view === undefined || view === null) {
    throw new PlanError(`choosePose needs a photo (${photoKinds(catalog).join(", ")}) or a view (${poseViews(catalog).join(", ")}).`);
  }
  if (random !== undefined && typeof random !== "function") throw new PlanError("random must be a function returning a number in [0, 1).");
  const pool = posesForView(catalog, view);
  if (pool.length === 0) throw new PlanError(`The catalog has no pose for view "${view}" that suits every garment.`);
  const features = normalizeFeatures(catalog, options.features ?? {});
  const uses = (id) => usedPoses.filter((p) => p === id).length;
  const least = Math.min(...pool.map(uses));
  const candidates = pool.filter((id) => uses(id) === least);
  const draw = random ?? (seed !== undefined && seed !== "" ? prng(`${seed}|${view}`) : Math.random);
  const value = draw();
  if (typeof value !== "number" || !(value >= 0 && value < 1)) throw new PlanError("random must return a number in [0, 1).");
  const id = candidates[Math.floor(value * candidates.length)];
  return modelShotChoice(catalog, { catalogVersion: catalog.version, mode: "view", photo: null, view, features }, id, {
    alreadyUsed: least > 0,
    candidates: pool
  });
}
