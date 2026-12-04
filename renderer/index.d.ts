export type ImageRole = string;

export interface RecipeVariable {
  type: "enum" | "string";
  values?: string[];
  table?: string;
  default?: string;
  required?: boolean;
  pattern?: string;
  normalize?: "collapse_whitespace" | "none";
  maxLength?: number;
  /** Pick a value when the caller leaves this variable out (see schema/recipe.schema.json). */
  pick?: {
    by: string;
    choices: Record<string, string[]>;
    set?: Record<string, Record<string, string>>;
    note?: string;
  };
  description: string;
}

export interface ProviderModel {
  model: string;
  label: string;
  access: Array<"api" | "codex-chatgpt-plan" | "chatgpt-app" | "gemini-app">;
  notes?: string;
}

export type Models = { default: string } & Record<string, ProviderModel | string>;

export interface RecipeParams {
  aspectRatio?: string | null;
  size?: string;
  notes?: string;
}

export interface RecipeInputs {
  images: Array<{ role: ImageRole; required: boolean; description: string }>;
  mask?: { required: boolean; description: string };
}

export interface RecipeBody {
  title: string;
  description?: string;
  inputs?: RecipeInputs;
  variables?: Record<string, RecipeVariable>;
  template: string;
  params?: RecipeParams;
  models: Models;
  modifiers?: string[];
  /** What the model returns; omitted means an image. */
  output?: RecipeOutput;
}

export interface RecipeOutput {
  type: "image" | "json";
  /** Path, from the package root, of the JSON Schema a json output must match. */
  schema?: string;
}

export interface Recipe extends Partial<RecipeBody> {
  id: string;
  version: string;
  title: string;
  description: string;
  defaultVariant?: string;
  variants?: Record<string, RecipeBody>;
  changelog: Array<{ version: string; date: string; changes: string[] }>;
}

export interface FragmentsDocument {
  kind: "fragments";
  version: string;
  fragments: Record<string, { text: string; description?: string }>;
  tables: Record<string, Record<string, string>>;
}

export interface ModifiersDocument {
  kind: "modifiers";
  version: string;
  order: string[];
  separator: string;
  modifiers: {
    adjustments?: {
      description?: string;
      table: Record<string, string>;
      maxItems?: number;
      instruction: { template: string; normalize?: "collapse_whitespace" | "none"; maxLength?: number };
    };
    rejected_attempt?: {
      description?: string;
      text: string;
      appendsImage?: { role: ImageRole; position: "last" };
    };
  };
}

export interface RecipeSet {
  recipe: Recipe;
  fragments: FragmentsDocument;
  modifiers: ModifiersDocument;
}

export interface RenderOptions {
  variant?: string;
  variables?: Record<string, string>;
  modifiers?: {
    adjustments?: string[];
    instruction?: string;
    rejectedAttempt?: boolean;
  };
  /** Seed for variables the recipe picks when left out (e.g. img-real-model's pose). */
  seed?: string;
  /** Random source in [0, 1) for those picks; wins over `seed`. Default: Math.random. */
  random?: () => number;
}

export interface RenderResult {
  recipeId: string;
  version: string;
  variant: string | null;
  prompt: string;
  variables: Record<string, string>;
  /** Variables the renderer picked because the caller left them out (e.g. pose, framing, expression). */
  picked: string[];
  modifiers: string[];
  images: ImageRole[];
  mask: boolean;
  params: RecipeParams;
  models: Models;
  output: RecipeOutput;
}

export class RecipeError extends Error {}

export function renderPrompt(set: RecipeSet, options?: RenderOptions): RenderResult;
export function resolveVariant(recipe: Recipe, variant?: string): Recipe & RecipeBody & { variant: string | null };
export function validateRecipe(recipe: Recipe, fragments: FragmentsDocument): string[];
export function hashSeed(seed: string): number;
export function seededRandom(seed: string): () => number;
