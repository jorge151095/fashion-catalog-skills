// Types for renderer/colors.mjs (package export "./colors").

/** CIELAB [L*, a*, b*] (D65). */
export type Lab = [number, number, number];

/** Gemini box_2d: [ymin, xmin, ymax, xmax] on a 0..1000 scale. */
export type Box2d = [number, number, number, number];

export interface PixelRegion {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface MeasuredColorZone {
  /** Where the color is, e.g. "body", "collar". */
  part: string;
  /** Median CIELAB of the zone's box, or null when it could not be measured. */
  lab: Lab | null;
}

export type LightingKind = "daylight" | "warm_indoor" | "cool_fluorescent" | "flash" | "mixed" | "shade";
export type Exposure = "dark" | "normal" | "bright";

export interface PhotoLighting {
  kind: LightingKind;
  /** The color cast in plain words, or "none". */
  cast: string;
  exposure: Exposure;
}

export const BOX_SCALE: 1000;
export const BOX_TRIM: number;
export const LIGHTING_KIND_IDS: readonly LightingKind[];
export const EXPOSURE_IDS: readonly Exposure[];

export function rgbToLab(rgb: [number, number, number]): Lab;
export function colorBoxRegion(box: unknown, width: number, height: number, trim?: number): PixelRegion | null;
export function medianLab(pixels: ArrayLike<number> | null | undefined, channels?: number): Lab | null;
export function describeColor(lab: Lab): string;
export function describeGarmentColors(zones: readonly MeasuredColorZone[] | null | undefined): string | undefined;
export function describeLighting(lighting: PhotoLighting | null | undefined): string | undefined;

/** Most color zones read from one photo. */
export declare const MAX_COLOR_ZONES: number;
/** Longest zone name. */
export declare const MAX_ZONE_PART_LENGTH: number;
/** Longest lighting cast. */
export declare const MAX_CAST_LENGTH: number;
/** Plain words only, for strings that go into the image prompt. */
export declare const PLAIN_WORDS: RegExp;
