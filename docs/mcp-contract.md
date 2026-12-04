# Open MCP contract for catalog images

**Contract version 1.1.** A generic contract any online store can implement as an MCP
server so that agents (Claude Code, Codex CLI, Gemini CLI, or any MCP client) can
read image recipes, find a product and publish its photos. The skills in this
repository speak this contract; nothing in it is specific to one store or platform.

Four tools:

| Tool | Kind | Purpose |
| --- | --- | --- |
| `get_image_recipe` | read | The recipe (and optionally the rendered prompt) the store wants used |
| `find_product` | read | Resolve a model code or a barcode to a product and its color groups |
| `request_product_image_upload` | write | Get a short-lived signed URL to upload one image file |
| `attach_product_images` | write | Attach uploaded images to a color group, in order, replacing or appending |

## Design principles

1. **Bytes never pass through the model.** The store issues a signed URL; the agent
   uploads the file with a shell command such as `curl`. Tool calls carry only
   metadata (name, type, size, checksum). This keeps images out of the context
   window, avoids base64 bloat and keeps uploads exact.
2. **Images belong to a color group.** All sizes of one color share one ordered
   gallery. The first image is the cover.
3. **Writes are explicit.** `attach_product_images` requires `mode: "replace"` or
   `mode: "append"`; there is no default. Clients must show the plan (files, order,
   cover, mode) and get the person's confirmation before calling it.
4. **Recipes are data.** The store may pin a recipe version and set default
   variables, so every agent that generates for that store renders the same prompt
   the store's own tools would.

## Conventions

- Tool inputs and outputs are JSON objects; field names are `camelCase`.
- Identifiers (`productId`, `colorGroupId`, `uploadId`, `imageId`) are opaque
  strings. Clients must not parse them.
- Times are ISO 8601 in UTC.
- A server returns errors as an MCP tool error whose structured content is:

  ```json
  { "error": { "code": "NOT_FOUND", "message": "No product with model code JK-204.", "retryable": false } }
  ```

| Code | Meaning |
| --- | --- |
| `INVALID_INPUT` | Missing or malformed field. `message` names it. |
| `NOT_FOUND` | No product, color group, recipe or upload with that identifier. |
| `AMBIGUOUS` | More than one product matches; `candidates` lists them. |
| `FORBIDDEN` | The credentials lack the needed scope. |
| `UNSUPPORTED_TYPE` | Content type not accepted. |
| `TOO_LARGE` | File larger than `maxBytes`. |
| `UPLOAD_EXPIRED` | The signed URL or the upload expired before it was attached. |
| `UPLOAD_NOT_RECEIVED` | `attach_product_images` named an upload whose bytes never arrived. |
| `CHECKSUM_MISMATCH` | The uploaded bytes do not match the declared `sha256`. |
| `LIMIT_EXCEEDED` | The color group would exceed the store's image limit. |
| `RATE_LIMITED` | Too many calls; retry after `retryAfterSeconds`. |

## Authentication and scopes

Authentication is the MCP transport's job (for example OAuth on a remote server) and
is out of scope here. A server should separate read and write access:

| Scope (suggested name) | Tools |
| --- | --- |
| `catalog:read` | `get_image_recipe`, `find_product` |
| `catalog:images:write` | `request_product_image_upload`, `attach_product_images` |

Servers should mark the write tools as non-read-only and the attach tool as
destructive when `mode` is `replace` (MCP tool annotations), so clients ask for
confirmation.

---

## `get_image_recipe`

Returns a recipe in the format of `schema/recipe.schema.json`, together with the
shared fragments and modifiers it renders with. When `variables` are given, the
server also returns the rendered prompt.

### Input

```json
{
  "recipeId": "img-real-model",
  "version": "1.0.0",
  "variables": { "view": "front", "model_sex": "female", "model_age_group": "young", "model_skin_tone": "medium", "model_hair_length": "long" },
  "modifiers": { "adjustments": ["keep_color"], "instruction": "keep the hood down", "rejectedAttempt": false }
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `recipeId` | yes | A recipe id from this repository, or a store-specific one. |
| `version` | no | Exact semver. Omit to get the version the store has pinned. |
| `variant` | no | For recipes with variants. Omit for the recipe's default. |
| `variables` | no | When present, the server renders the prompt. Merged over `defaults`. |
| `modifiers` | no | Same shape as the renderer's `modifiers` option. |

### Output

```json
{
  "recipeId": "img-real-model",
  "version": "1.0.0",
  "recipe": { "...": "the recipe document" },
  "fragments": { "...": "recipes/shared/fragments.json" },
  "modifiers": { "...": "recipes/shared/modifiers.json" },
  "defaults": { "variables": { "background": "#F4F4F4" } },
  "rendered": {
    "prompt": "The first image is a photo of one garment ...",
    "images": ["garment", "model_reference"],
    "params": { "aspectRatio": "4:5", "size": "auto" },
    "models": { "default": "google", "google": { "model": "gemini-3.1-flash-image" } },
    "variant": null,
    "variables": { "model_sex": "female", "model_age_group": "young", "model_skin_tone": "medium", "model_hair_length": "long", "view": "front", "background": "#F4F4F4" },
    "modifiers": ["adjustments"]
  }
}
```

- `defaults.variables` are the store's preferences (its background color, a fixed
  model identity). Clients apply them unless the person chose otherwise.
- `rendered` is present only when `variables` were sent. It must be byte-for-byte
  what `renderer/index.mjs` produces for the same recipe version and inputs.
- A server that has no recipes of its own can serve this repository's files at a
  pinned version; the skills fall back to their bundled copy when the tool is absent.

---

## `find_product`

Finds one product by exactly one key.

### Input

```json
{ "modelCode": "JK-204" }
```

or

```json
{ "barcode": "7501234567890" }
```

Sending both, or neither, is `INVALID_INPUT`.

### Output

```json
{
  "matchedBy": "barcode",
  "matchedColorGroupId": "cg_8f2",
  "product": {
    "productId": "prd_41c",
    "modelCode": "JK-204",
    "title": "Quilted puffer jacket",
    "colorGroups": [
      {
        "colorGroupId": "cg_8f2",
        "colorName": "Olive",
        "colorHex": "#5B5F3A",
        "variants": [
          { "variantId": "var_1", "barcode": "7501234567890", "size": "S" },
          { "variantId": "var_2", "barcode": "7501234567891", "size": "M" }
        ],
        "images": [
          { "imageId": "img_a", "url": "https://cdn.example.com/a.jpg", "position": 1, "pose": "front_hands_in_pockets" }
        ],
        "maxImages": 12
      }
    ]
  }
}
```

- `matchedColorGroupId` is set when the match was by barcode: the color group of that
  variant.
- `images` are in gallery order; `position` 1 is the cover.
- `pose` (since 1.1, optional) is the shot-catalog pose the image was generated with,
  as it was sent to `attach_product_images`, or `null` when unknown or not a model
  shot. Agents read it to avoid repeating poses: pass the product's poses to
  `choosePose` as `usedPoses`.
- `maxImages` is optional; when present, attaching beyond it is `LIMIT_EXCEEDED`.
- A model code shared by several products returns `AMBIGUOUS` with
  `candidates: [{ productId, modelCode, title }]`.

---

## `request_product_image_upload`

Reserves one upload and returns a signed URL for its bytes. One call per file.

### Input

```json
{
  "productId": "prd_41c",
  "colorGroupId": "cg_8f2",
  "fileName": "20261130-154210-front.png",
  "contentType": "image/png",
  "byteSize": 1843221,
  "sha256": "9c1185a5c5e9fc54612808977ee8f548b2258d31..."
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `productId`, `colorGroupId` | yes | From `find_product`. |
| `fileName` | yes | For the person's reference; the server picks the stored name. |
| `contentType` | yes | At least `image/jpeg`, `image/png` and `image/webp` should be accepted. |
| `byteSize` | yes | Exact size in bytes. |
| `sha256` | recommended | Hex digest. When given, the server verifies it. |

### Output

```json
{
  "uploadId": "upl_77d",
  "uploadUrl": "https://uploads.example.com/...signed...",
  "method": "PUT",
  "headers": { "Content-Type": "image/png" },
  "expiresAt": "2026-11-30T21:52:10Z",
  "maxBytes": 15728640
}
```

The client uploads the file with exactly that method and those headers:

```bash
curl --fail --silent --show-error -X PUT \
  -H "Content-Type: image/png" \
  --data-binary @"20261130-154210-front.png" \
  "$UPLOAD_URL"
```

Requirements for servers:

- The URL is single-use, short-lived (minutes, not hours) and bound to the declared
  content type and size.
- An upload that is never attached expires and is discarded.
- The URL must not grant access to anything else (no listing, no other objects).

Clients must not echo signed URLs in chat or logs.

---

## `attach_product_images`

Attaches uploaded images to one color group, in order. Applies to every variant (size)
in that color group.

### Input

```json
{
  "productId": "prd_41c",
  "colorGroupId": "cg_8f2",
  "uploadIds": ["upl_77d", "upl_77e", "upl_77f"],
  "poses": ["front_hands_in_pockets", "back_view", null],
  "mode": "replace",
  "dryRun": false
}
```

| Field | Required | Notes |
| --- | --- | --- |
| `uploadIds` | yes | Ordered. The first becomes the cover in `replace` mode. |
| `poses` | no | Since 1.1. Same length and order as `uploadIds`: the shot-catalog pose each image was generated with (`recipes/catalog/shots.json`), or `null` for a photo that is not a model shot. Servers store it with the image and return it as `pose`; a server that does not store poses ignores the field. |
| `mode` | yes | `replace`: the gallery becomes exactly these images, in this order. `append`: they are added after the current images, in this order; the cover stays unless the gallery was empty. |
| `dryRun` | no | When true, validate and return the resulting gallery without changing anything. Servers should support it. |

### Output

```json
{
  "colorGroupId": "cg_8f2",
  "mode": "replace",
  "dryRun": false,
  "images": [
    { "imageId": "img_x", "url": "https://cdn.example.com/x.png", "position": 1, "pose": "front_hands_in_pockets" },
    { "imageId": "img_y", "url": "https://cdn.example.com/y.png", "position": 2, "pose": "back_view" },
    { "imageId": "img_z", "url": "https://cdn.example.com/z.png", "position": 3, "pose": null }
  ],
  "coverImageId": "img_x",
  "removedImageIds": ["img_a"]
}
```

Requirements for servers:

- The call is atomic: either every upload is attached in order or nothing changes.
- Each `uploadId` can be attached once. Repeating a successful call with the same ids
  returns the same result instead of duplicating images.
- In `replace` mode, removed images may be kept for recovery for a while; say so in
  the tool description.

---

## Typical flow

```
find_product({ modelCode })                        -> productId, colorGroups
  person picks the color group and confirms files, order, cover and mode
for each file, in order:
  request_product_image_upload({ ... })            -> uploadId, uploadUrl
  curl -X PUT --data-binary @file "$uploadUrl"
attach_product_images({ uploadIds, poses, mode })  -> gallery, cover
```

## Implementing the contract

A store implementing this contract needs:

1. Recipes: serve this repository's `recipes/` at a pinned version (or its own
   recipes in the same format), rendered with `renderer/index.mjs` or a port of it
   that passes `test/parity.test.mjs`.
2. A product lookup by model code and by barcode that knows each variant's color.
3. Object storage that can issue single-use signed upload URLs.
4. An ordered image gallery per color group.

## Versioning

The contract follows semantic versioning. Adding optional fields or error codes is a
minor change; renaming, removing or changing the meaning of a field is a major one.
Servers should state the contract version they implement in their tool descriptions.

- **1.1**: optional `poses` on `attach_product_images` and optional `pose` on every
  returned image.
- **1.0**: initial contract.
