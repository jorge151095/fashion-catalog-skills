# Publishing images to a store

Publishing needs a store MCP server that implements the open contract in
`docs/mcp-contract.md` of this repository (tools `find_product`,
`request_product_image_upload` and `attach_product_images`). Without one, keep the
images on disk and tell the person where they are.

Image bytes never pass through the model. The store hands out a signed URL and the
agent uploads the file with a shell command.

## 1. Choose the files

The files come from one of three places:

| The person says | Command |
| --- | --- |
| A path, or several | `node scripts/list-images.mjs a.png b.png` (keeps the given order) |
| "The last N in Downloads" | `node scripts/list-images.mjs --downloads N` (oldest first) |
| A folder | `node scripts/list-images.mjs ./folder` (natural name order) |
| Images this skill just generated | `node scripts/list-images.mjs` with the saved paths, in the order below |

`scripts/list-images.mjs` lives in this skill's folder. Add `--json` to get each
file's content type, byte size, sha256 and pixel size for the upload calls.

**Classify and order.** Look at every image, generated or uploaded, assign its shot
class (`front`, `open_lining`, `three_quarter`, `closeup`, `hood`, `back`, `profile`,
`sleeve_detail`, `full_body`, `movement`, `macro`, `packshot`, `feature`) and tell the
person what you detected in each one. Then decide the order from the shot plan, as
`references/shot-plan.md` explains:

- If a plan exists for this product and color (or you can build one from the confirmed
  garment features and the model code as seed), run `node scripts/plan.mjs check` and
  use its order. Warn about every missing shot and every duplicate, and let the person
  decide before publishing.
- Without a plan, order by class: front (the cover), open lining, three-quarter,
  close-up, hood, back, profile, other model shots, macros, packshots.

The cover (position 1) must be a front view that shows the whole garment. If no image
qualifies, say so before publishing.

Recolored photos (`img-recolor`) show another color, so they never join this set:
they go to the color group of their target color, as a set of their own.

## 2. Find the product

Call `find_product` with exactly one of:

- `{ "modelCode": "<model code>" }` for the whole product, or
- `{ "barcode": "<barcode>" }`, which also tells you the color group of that variant.

Images belong to a **color group**: every size of one color shares the same images.
If the product has more than one color group and the person did not say which one,
ask. Never guess a color from the image.

## 3. Show the plan and wait for a yes

Before uploading anything, show the person:

- product (model code and title) and color group,
- the numbered list of files with the cover marked and the shot detected in each,
- any missing or duplicate shots from the check,
- the mode: `replace` (the color group's gallery becomes exactly this list) or
  `append` (added after the current images). Ask which one; there is no default.
- how many images the color group has now (from `find_product`).

Let them reorder, drop files or change the cover (the cover is always position 1).
Upload only after an explicit yes.

## 4. Upload each file

For each file, in order:

1. Call `request_product_image_upload` with `productId`, `colorGroupId`, `fileName`,
   `contentType`, `byteSize` and `sha256`.
2. Upload the bytes with the method, URL and headers it returns, for example:

   ```bash
   curl --fail --silent --show-error -X PUT \
     -H "Content-Type: image/png" \
     --data-binary @"catalog-output/img-real-model/20261130-154210-front.png" \
     "$UPLOAD_URL"
   ```

   Put the URL in a shell variable or quote it; never print it back in chat. Signed
   URLs expire quickly: if one does, ask for a new one.
3. Keep the returned `uploadId`, in order.

Never base64-encode an image into a tool call or read its bytes into the
conversation.

## 5. Attach in order

Call `attach_product_images` with `productId`, `colorGroupId`, the ordered
`uploadIds` and the `mode` the person chose. The first id becomes the cover. The
images apply to every size in the color group.

When the images come from the shot catalog, also send `poses`: one entry per upload,
in the same order, with the pose the image was generated with, or `null` for an image
that is not a model shot. The store returns it as `pose` on each image (contract 1.1),
and `find_product` gives it back later, so a new session can pass the product's poses
to `scripts/plan.mjs pose --used` and avoid repeats. Stores on contract 1.0 ignore it.

If the store supports `dryRun`, call it first with `dryRun: true` and show the
result when it differs from the plan.

## 6. Report

Tell the person what was published: product, color group, number of images, which is
the cover, and the mode. Mention any file that failed and why.
