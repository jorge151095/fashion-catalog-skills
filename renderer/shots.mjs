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

export class PlanError extends Error {
  constructor(message) {
    super(message);
    this.name = "PlanError";
  }
}

/** FNV-1a 32-bit hash of a string. */
function hash(seed) {
  let h = 0x811c9dc5;
  for (const ch of String(seed)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small deterministic PRNG, identical on every JavaScript runtime. */
function prng(seed) {
  let a = hash(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
    .map(({ when, ...shot }) => shot);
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
