// Types for renderer/shots.mjs (package export "./shots").
// The string unions mirror recipes/catalog/shots.json 1.3.0; test/shots.test.mjs
// fails when they drift from the catalog.

import type { Box2d, PhotoLighting } from "./colors";

/** Input-photo kinds, catalog.inputPhotos.shots[].id. */
export type PhotoKind =
  | "front_closed"
  | "back"
  | "closeup_fabric_zip"
  | "open_lining"
  | "logo_closeup"
  | "hood"
  | "sleeve_detail"
  | "feature_demo";

/** Poses, keys of catalog.poses (jacket_over_shoulder is unsupported and never chosen). */
export type PoseId =
  | "front_hands_in_pockets"
  | "front_relaxed_arms"
  | "open_front_show_lining"
  | "three_quarter_hand_in_hair"
  | "hand_at_collar"
  | "hood_up_adjusting"
  | "side_profile_head_to_camera"
  | "back_view"
  | "back_look_over_shoulder"
  | "over_shoulder_closeup"
  | "jacket_over_shoulder"
  | "arm_raised_sleeve_detail"
  | "hands_in_kangaroo_pocket"
  | "full_body_stance"
  | "dynamic_crouch";

/** Framings, keys of catalog.framings. */
export type Framing = "knee_up" | "thigh_up" | "full_body" | "chest_up_closeup";

/** Expressions, keys of catalog.expressions (serious_editorial is unsupported). */
export type Expression = "soft_smile" | "open_smile" | "calm_closed_mouth" | "looking_off_camera" | "serious_editorial";

/** Model-free shots a photo is published as when it is not a model shot. */
export type ModelFreeShotId =
  | "ghost_packshot_front"
  | "packshot_back"
  | "macro_zip"
  | "macro_fabric"
  | "macro_logo"
  | "feature_demo"
  | "color_lineup";

/** Views choosePose accepts without a photo, keys of catalog.rules.viewFacing. */
export type PoseView = "front" | "profile" | "back";

export type GarmentType = "jacket" | "hoodie" | "vest" | "sweatshirt" | "other";
export type Closure = "zip" | "buttons" | "none";
export type ModelSex = "female" | "male";

/** Garment features, catalog.features. A missing key means unknown. */
export interface GarmentFeatures {
  garmentType?: GarmentType;
  closure?: Closure;
  hasHood?: boolean;
  hasPockets?: boolean;
  hasKangarooPocket?: boolean;
  hasHighCollar?: boolean;
  hasLogo?: boolean;
  hasSleeveDetail?: boolean;
  isActivewear?: boolean;
  hasFeatureDemo?: boolean;
}

/** Features as callers may pass them: null also means unknown. */
export type GarmentFeaturesInput = { [K in keyof GarmentFeatures]?: GarmentFeatures[K] | null };

/** The shot catalog document (recipes/catalog/shots.json); see schema/catalog.schema.json. */
export interface ShotCatalog {
  kind: "shot-catalog";
  version: string;
  features: Record<string, { type: "boolean" | "enum"; values?: string[]; label: string; detect: string }>;
  poses: Record<string, Record<string, unknown>>;
  modelFreeShots: Record<string, Record<string, unknown>>;
  expressions: Record<string, Record<string, unknown>>;
  framings: Record<string, Record<string, unknown>>;
  backdrops: Record<string, Record<string, unknown>>;
  styling: Record<string, unknown>;
  inputPhotos: {
    optimal: number;
    minimum: number;
    shots: InputPhotoKind[];
    lighting: string[];
    reminder: string;
    choosePoseNote?: string;
  };
  rules: {
    modelShotRecipe: { recipe: string; version: string };
    safePose: PoseId;
    maxSameExpressionRun: number;
    cover: Record<string, unknown>;
    expressionFallbacks: Expression[];
    viewFacing: Record<PoseView, Array<"front" | "three_quarter" | "side" | "back">>;
  };
  shotLists: Record<string, unknown>;
  [key: string]: unknown;
}

export interface InputPhotoKind {
  id: PhotoKind;
  label: string;
  required: boolean;
  when?: Array<Record<string, string | boolean>>;
  instructions: string;
  detect: string;
  modelShot: boolean;
  poses?: PoseId[][];
  useAs?: ModelFreeShotId;
  implies?: GarmentFeatures;
}

// ---------------------------------------------------------------------------
// classify-photo output (schema/classify-photo.output.schema.json)

/** Exactly what the classify-photo recipe returns: every feature key, null when not visible. */
export interface ClassifyPhotoOutput {
  photo: PhotoKind;
  /** 0 to 1. */
  confidence: number;
  features: {
    garmentType: GarmentType | null;
    closure: Closure | null;
    hasHood: boolean | null;
    hasPockets: boolean | null;
    hasKangarooPocket: boolean | null;
    hasHighCollar: boolean | null;
    hasLogo: boolean | null;
    hasSleeveDetail: boolean | null;
    /** Always null: the store owner confirms it. */
    isActivewear: null;
    /** Always null: the store owner confirms it. */
    hasFeatureDemo: null;
  };
  /** At most 200 characters. */
  notes?: string;
  /** Since classify-photo 1.1.0: one entry per distinct fabric color, largest first, at most 4. */
  colors?: ClassifiedColorZone[];
  /** Since classify-photo 1.1.0: the light the photo was taken under. */
  lighting?: PhotoLighting;
}

/** A color zone: where it is and a box on a plain area of it, to measure on the photo. */
export interface ClassifiedColorZone {
  part: string;
  box_2d: Box2d;
}

/** readClassification's result: unknown (null) features dropped, ready for choosePose. */
export interface Classification {
  photo: PhotoKind;
  confidence: number;
  features: GarmentFeatures;
  notes: string;
  /** Valid color zones, when the output had `colors` (classify-photo 1.1.0). */
  colors?: ClassifiedColorZone[];
  /** When the output had a valid `lighting`. */
  lighting?: PhotoLighting;
}

// ---------------------------------------------------------------------------
// choosePose

export interface ChoosePoseOptions {
  /** What a classified photo shows; takes precedence over `view`. Reproducible with a seed. */
  photo?: PhotoKind | null;
  /** Without a photo: random pose among those that suit any garment in this view. */
  view?: PoseView;
  features?: GarmentFeaturesInput;
  modelSex?: ModelSex;
  /** Poses already used on the product; repeats count and are avoided first. */
  usedPoses?: string[];
  /** Photo mode: poses of the store's recent shots (other products). Breaks ties within a preference tier; never overrides the tier. */
  recentPoses?: string[];
  /** Seed for a reproducible pick (e.g. the model code). Without one the pick among equal candidates is random. */
  seed?: string;
  /** Random source returning [0, 1), used when there is no seed. Defaults to Math.random. */
  random?: () => number;
}

/** Variables to merge into the img-real-model render (with the model descriptors and `background`). */
export interface PoseVariables {
  pose: PoseId;
  framing: Framing;
  expression?: Expression;
}

interface ChoosePoseBase {
  catalogVersion: string;
  /** "photo": chosen from a classified photo; "view": random for a requested view. */
  mode: "photo" | "view";
  photo: PhotoKind | null;
  /** Set in view mode. */
  view?: PoseView;
  /** The features used: the caller's, plus what the photo kind implies when unknown. */
  features: GarmentFeatures;
}

export interface ModelShotChoice extends ChoosePoseBase {
  modelShot: true;
  pose: PoseId;
  label: string;
  class: string;
  framing: Framing;
  /** null when the face is not visible (e.g. back_view). */
  expression: Expression | null;
  /** Photo mode: set when no candidate fitted and the safe pose was used. */
  fallback?: true;
  /** True when the chosen pose is already in usedPoses (every candidate was used). */
  alreadyUsed: boolean;
  /** Photo mode: acceptable poses, best first. View mode: the view's whole pool. */
  candidates: PoseId[];
  /** Photo mode only. */
  rejected?: Array<{ pose: PoseId; why: "unsupported" | "incompatible" | "needs another input photo" }>;
  /** Recipe and version the variables are for (img-real-model 1.2.0). */
  recipe: { recipe: string; version: string };
  variables: PoseVariables;
}

export interface NoModelShotChoice extends ChoosePoseBase {
  mode: "photo";
  photo: PhotoKind;
  modelShot: false;
  /** Publish the photo as it is, as this model-free shot. */
  useAs: ModelFreeShotId;
  pose: null;
  variables: null;
  reason: string;
}

export type ChoosePoseResult = ModelShotChoice | NoModelShotChoice;

// ---------------------------------------------------------------------------
// Shot plan

export interface PlanOptions {
  seed: string;
  features?: GarmentFeaturesInput;
  modelSex?: ModelSex;
  /** Input photos available; shots needing a missing one are skipped. */
  inputs?: PhotoKind[];
  list?: string;
  variety?: boolean;
  backdrop?: string;
  underlayerColor?: string;
}

export interface PlannedShot {
  position: number;
  cover: boolean;
  slot: number;
  id: string;
  label: string;
  class: string;
  kind: "model" | "model_free";
  substitution?: string;
  fallback?: true;
  inserted?: true;
  requiresInput?: PhotoKind[];
  framing?: Framing;
  expression?: Expression | null;
  expressionAdjusted?: true;
  source:
    | { recipe: string; version: string; variables: Record<string, string> }
    | { input: PhotoKind };
}

export interface ShotPlan {
  catalogVersion: string;
  list: string;
  seed: string;
  features: GarmentFeatures;
  modelSex?: ModelSex;
  backdrop: string;
  underlayerColor: string;
  shots: PlannedShot[];
  skipped: Array<{ slot: number; candidates: string[]; reason: string }>;
  inputsNeeded: PhotoKind[];
  inputsMissing?: PhotoKind[];
  inputsRecommended?: PhotoKind[];
}

export interface ShotSetCheck {
  ordered: Array<{ position: number; cover: boolean; file: string; class: string; plannedPosition: number; shot: string }>;
  missing: Array<{ position: number; shot: string; class: string }>;
  duplicates: Array<{ file: string; class: string }>;
  extras: Array<{ file: string; class: string }>;
  coverOk: boolean;
}

export interface InputPhotoGuide {
  minimum: number;
  optimal: number;
  shots: Array<Pick<InputPhotoKind, "id" | "label" | "required" | "instructions" | "detect">>;
  lighting: string[];
  reminder: string;
}

// ---------------------------------------------------------------------------
// Functions

export class PlanError extends Error {}

/** Features the classifier always returns as null. */
export const OWNER_CONFIRMED: readonly ["isActivewear", "hasFeatureDemo"];

export function choosePose(catalog: ShotCatalog, options: ChoosePoseOptions): ChoosePoseResult;
export function readClassification(catalog: ShotCatalog, output: string | ClassifyPhotoOutput | unknown): Classification;
export function photoKinds(catalog: ShotCatalog): PhotoKind[];
export function poseViews(catalog: ShotCatalog): PoseView[];
export function posesForView(catalog: ShotCatalog, view: PoseView): PoseId[];
export function planShots(catalog: ShotCatalog, options: PlanOptions): ShotPlan;
export function checkShotSet(plan: ShotPlan, images: Array<{ file: string; class: string }>): ShotSetCheck;
export function inputPhotoPlan(catalog: ShotCatalog, features?: GarmentFeaturesInput): InputPhotoGuide;
export function normalizeFeatures(catalog: ShotCatalog, features?: GarmentFeaturesInput): GarmentFeatures;
export function shotClasses(catalog: ShotCatalog): string[];
