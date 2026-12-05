// Garment colors in words, for the img-real-model `garment_colors` variable.
// Pure functions, no I/O, no dependencies.
//
// Why words measured from pixels: image models drift dark garments toward navy or
// black unless the prompt says what the color is, and a vision model naming the color
// itself is unstable (the same photo comes back charcoal, brown or near black). So the
// classify-photo recipe (1.1.0) only points at a plain area of each color zone
// (`colors[].box_2d`); the caller reads those pixels, and these functions turn their
// median CIELAB into fixed words. The same pixels always give the same words.

/** Gemini box_2d scale: [ymin, xmin, ymax, xmax] on 0..1000. */
export const BOX_SCALE = 1000;

/** Share of each side of a box left out before measuring, so edges and seams don't count. */
export const BOX_TRIM = 0.15;

// Limits on classify-photo's `colors` and `lighting`, shared by readClassification
// (renderer/shots.mjs) and kept equal to schema/classify-photo.output.schema.json by a test.
/** Most color zones read from one photo. */
export const MAX_COLOR_ZONES = 4;
/** Longest zone name ("body", "collar lining"). */
export const MAX_ZONE_PART_LENGTH = 40;
/** Longest lighting cast ("yellow", "cool blue-green"). */
export const MAX_CAST_LENGTH = 60;
/** Plain words only: these strings go into the image prompt, and a photo may carry text. */
export const PLAIN_WORDS = /^[A-Za-z][A-Za-z ,-]*$/;

// Thresholds on CIELAB (D65). Lightness buckets on L*, saturation on chroma C*ab,
// hue family on the CIELAB hue angle (not HSV). The lightness words are
// calibrated to how image models render them, not to dictionary meaning: told
// "dark", gemini-3.1-flash-image paints about L*30, "medium-dark" about L*40 and
// "medium" about L*50, so each bucket is centred on what its word produces. With
// textbook buckets a teal at L*40 came back about 10 L* darker.
const LIGHTNESS = [
  [15, "near-black"],
  [26, "very dark"],
  [35, "dark"],
  [45, "medium-dark"],
  [55, "medium"],
  [66, "medium-light"],
  [78, "light"],
  [92, "very light"],
  [Infinity, "near-white"]
];
const HUES = [
  [20, "red-purple"],
  [45, "red"],
  [70, "orange"],
  [95, "yellow-brown"],
  [110, "yellow"],
  [135, "olive"],
  [165, "green"],
  [200, "teal-green"],
  [230, "teal"],
  [250, "teal-blue"],
  [290, "blue"],
  [315, "violet"],
  [345, "purple"],
  [361, "red-purple"]
];
const NEUTRAL_CHROMA = 1.5;
const TINT_CHROMA = 9;
const MUTED_CHROMA = 18;
const VIVID_CHROMA = 35;

function srgbToLinear(channel) {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** sRGB [0..255] x3 -> CIELAB [L*, a*, b*] (D65). */
export function rgbToLab([r, g, b]) {
  const R = srgbToLinear(r);
  const G = srgbToLinear(g);
  const B = srgbToLinear(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/**
 * Pixel rectangle to measure for a classify-photo box_2d in an image of the given
 * size, with BOX_TRIM taken off each side. Returns null for a box that is not four
 * numbers in order on the 0..1000 scale or that leaves nothing after the trim.
 */
export function colorBoxRegion(box, width, height, trim = BOX_TRIM) {
  if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)) return null;
  const [ymin, xmin, ymax, xmax] = box.map((v) => Math.min(BOX_SCALE, Math.max(0, v)) / BOX_SCALE);
  if (ymax <= ymin || xmax <= xmin) return null;
  const dy = (ymax - ymin) * trim;
  const dx = (xmax - xmin) * trim;
  const left = Math.round((xmin + dx) * width);
  const top = Math.round((ymin + dy) * height);
  const right = Math.round((xmax - dx) * width);
  const bottom = Math.round((ymax - dy) * height);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Median CIELAB of raw interleaved pixels (RGB or RGBA, `channels` per pixel).
 * The median ignores stray seams, lint and specular highlights. null when empty.
 */
export function medianLab(pixels, channels = 3) {
  if (!pixels || pixels.length < channels) return null;
  const L = [];
  const A = [];
  const B = [];
  for (let i = 0; i + 2 < pixels.length; i += channels) {
    const [l, a, b] = rgbToLab([pixels[i], pixels[i + 1], pixels[i + 2]]);
    L.push(l);
    A.push(a);
    B.push(b);
  }
  const median = (values) => values.sort((p, q) => p - q)[Math.floor(values.length / 2)];
  return [median(L), median(A), median(B)];
}

/** CIELAB -> plain words, e.g. "very dark grey with a faint red-purple tint". */
export function describeColor([L, a, b]) {
  const chroma = Math.hypot(a, b);
  const angle = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const lightness = LIGHTNESS.find(([limit]) => L < limit)[1];
  const hue = HUES.find(([limit]) => angle < limit)[1];
  if (chroma < NEUTRAL_CHROMA) return `${lightness} neutral grey`;
  if (chroma < TINT_CHROMA) return `${lightness} grey with a faint ${hue} tint`;
  if (chroma < MUTED_CHROMA) return `${lightness} muted ${hue}`;
  if (chroma < VIVID_CHROMA) return `${lightness} ${hue}`;
  return `${lightness} vivid ${hue}`;
}

/**
 * The `garment_colors` variable from measured zones: "body: dark teal-blue; collar: ...".
 * Zones without a color are skipped; returns undefined when none is left, so the
 * variable stays unset.
 */
export function describeGarmentColors(zones) {
  const parts = (zones ?? [])
    .filter((zone) => zone && zone.lab)
    .map((zone) => `${zone.part}: ${describeColor(zone.lab)}`);
  return parts.length ? parts.join("; ") : undefined;
}

const LIGHTING_KINDS = {
  daylight: "daylight",
  warm_indoor: "warm indoor light",
  cool_fluorescent: "cool fluorescent light",
  flash: "camera flash",
  mixed: "mixed light",
  shade: "shade"
};
const EXPOSURE = { dark: "underexposed", bright: "overexposed" };

/**
 * The `photo_lighting` variable from classify-photo's `lighting`:
 * e.g. "warm indoor light with a yellow cast, underexposed". undefined when absent.
 */
export function describeLighting(lighting) {
  if (!lighting || !LIGHTING_KINDS[lighting.kind]) return undefined;
  const words = [LIGHTING_KINDS[lighting.kind]];
  const cast = typeof lighting.cast === "string" ? lighting.cast.trim() : "";
  if (cast && cast.toLowerCase() !== "none") words[0] += ` with a ${cast} cast`;
  if (EXPOSURE[lighting.exposure]) words.push(EXPOSURE[lighting.exposure]);
  return words.join(", ");
}

/** Kinds of light classify-photo may report. */
export const LIGHTING_KIND_IDS = Object.freeze(Object.keys(LIGHTING_KINDS));
/** Exposure values classify-photo may report. */
export const EXPOSURE_IDS = Object.freeze(["dark", "normal", "bright"]);
