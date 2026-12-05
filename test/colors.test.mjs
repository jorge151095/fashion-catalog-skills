import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  BOX_SCALE,
  colorBoxRegion,
  describeColor,
  describeGarmentColors,
  describeLighting,
  EXPOSURE_IDS,
  LIGHTING_KIND_IDS,
  MAX_CAST_LENGTH,
  MAX_COLOR_ZONES,
  MAX_ZONE_PART_LENGTH,
  medianLab,
  PLAIN_WORDS,
  rgbToLab
} from "../renderer/colors.mjs";

const schema = JSON.parse(await readFile(new URL("../schema/classify-photo.output.schema.json", import.meta.url), "utf8"));
const pixel = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

test("describeColor: the measured fleece and windbreaker colors in words the image model renders back", () => {
  // Medians measured on the eval photos: a teal fleece and a dark plum-grey windbreaker.
  assert.equal(describeColor(rgbToLab(pixel("#3d617f"))), "medium-dark blue");
  assert.equal(describeColor(rgbToLab(pixel("#4a4143"))), "dark grey with a faint red-purple tint");
});

test("describeColor: neutrals, tints, muted, plain and vivid colors", () => {
  assert.equal(describeColor(rgbToLab([128, 128, 128])), "medium neutral grey");
  assert.equal(describeColor(rgbToLab([250, 250, 250])), "near-white neutral grey");
  assert.equal(describeColor(rgbToLab([10, 10, 10])), "near-black neutral grey");
  assert.equal(describeColor(rgbToLab([200, 30, 30])), "medium-dark vivid red");
  assert.match(describeColor(rgbToLab([90, 110, 60])), /muted olive|olive/);
  assert.match(describeColor(rgbToLab([20, 30, 70])), /navy|blue|violet/);
});

test("medianLab ignores stray pixels and reads RGB or RGBA", () => {
  const body = [61, 97, 127];
  const rgb = [...body, ...body, ...body, 255, 255, 255, ...body];
  assert.deepEqual(medianLab(Uint8Array.from(rgb), 3), rgbToLab(body));
  const rgba = [...body, 255, ...body, 255, 0, 0, 0, 255];
  assert.deepEqual(medianLab(Uint8Array.from(rgba), 4), rgbToLab(body));
  assert.equal(medianLab(new Uint8Array(0)), null);
  assert.equal(medianLab(null), null);
});

test("colorBoxRegion: box_2d to pixels, trimmed, refusing bad boxes", () => {
  assert.deepEqual(colorBoxRegion([0, 0, 1000, 1000], 1000, 2000, 0), { left: 0, top: 0, width: 1000, height: 2000 });
  assert.deepEqual(colorBoxRegion([500, 250, 700, 450], 2000, 1000), { left: 560, top: 530, width: 280, height: 140 });
  assert.deepEqual(colorBoxRegion([-50, -50, 2000, 2000], 100, 100, 0), { left: 0, top: 0, width: 100, height: 100 }, "clamped");
  for (const bad of [null, [1, 2, 3], [700, 250, 500, 450], [500, 450, 700, 250], [0, 0, "a", 1], [500, 500, 500, 500]]) {
    assert.equal(colorBoxRegion(bad, 100, 100), null, JSON.stringify(bad));
  }
  assert.equal(colorBoxRegion([500, 500, 501, 501], 100, 100), null, "nothing left after the trim");
});

test("describeGarmentColors: one entry per zone, unmeasured zones skipped", () => {
  const teal = rgbToLab(pixel("#3d617f"));
  const grey = rgbToLab([200, 200, 200]);
  assert.equal(describeGarmentColors([{ part: "body", lab: teal }]), "body: medium-dark blue");
  assert.equal(describeGarmentColors([{ part: "body", lab: teal }, { part: "collar", lab: grey }, { part: "trim", lab: null }]), "body: medium-dark blue; collar: very light neutral grey");
  assert.equal(describeGarmentColors([{ part: "body", lab: null }]), undefined);
  assert.equal(describeGarmentColors(undefined), undefined);
});

test("describeLighting: kind, cast and exposure in words", () => {
  assert.equal(describeLighting({ kind: "daylight", cast: "none", exposure: "normal" }), "daylight");
  assert.equal(describeLighting({ kind: "warm_indoor", cast: "yellow", exposure: "dark" }), "warm indoor light with a yellow cast, underexposed");
  assert.equal(describeLighting({ kind: "candle", cast: "none", exposure: "normal" }), undefined);
  assert.equal(describeLighting({ kind: "shade", cast: " None ", exposure: "normal" }), "shade", "no cast, whatever its case");
  assert.equal(describeLighting(undefined), undefined);
});

test("lighting ids match the output schema", () => {
  assert.deepEqual(schema.properties.lighting.properties.kind.enum, [...LIGHTING_KIND_IDS]);
  assert.deepEqual(schema.properties.lighting.properties.exposure.enum, [...EXPOSURE_IDS]);
});

test("color limits match the output schema", () => {
  const { colors, lighting } = schema.properties;
  assert.equal(colors.maxItems, MAX_COLOR_ZONES);
  assert.equal(colors.items.properties.part.maxLength, MAX_ZONE_PART_LENGTH);
  assert.equal(colors.items.properties.part.pattern, PLAIN_WORDS.source);
  assert.equal(colors.items.properties.box_2d.items.maximum, BOX_SCALE);
  assert.equal(lighting.properties.cast.maxLength, MAX_CAST_LENGTH);
  assert.equal(lighting.properties.cast.pattern, PLAIN_WORDS.source);
});

test("img-real-model takes photo_lighting in the same plain words", async () => {
  const recipe = JSON.parse(await readFile(new URL("../recipes/img-real-model.json", import.meta.url), "utf8"));
  assert.equal(recipe.variables.photo_lighting.pattern, PLAIN_WORDS.source);
});
