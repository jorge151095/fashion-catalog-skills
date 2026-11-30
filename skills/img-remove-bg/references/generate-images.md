# Generating with your agent's own image tool

These skills never call a paid image API by themselves. They render the prompt and
let the agent you are already using generate the image, so a subscription can cover
the cost. Use the first route that works in your agent.

## 1. Pick the route

| Agent | Route | Notes |
| --- | --- | --- |
| Codex CLI signed in with a ChatGPT plan | Built-in image generation | No API key. Attach the input images in the order the recipe lists them, then send the rendered prompt. |
| Any agent with an image-generation MCP server connected | That server's tool | Pass the input images in order and the recipe's `params.aspectRatio` if the tool accepts it. |
| Claude Code, Gemini CLI, or any agent without an image tool | Hand-off | Print the prompt and the image order. The person generates in the ChatGPT or Gemini app, downloads the results, and you continue with the upload mode (`--downloads N`). |
| Paid API (fallback) | The provider's API | Only when the person asks for it and has their own key. Never ask for a key in chat. |

## 2. Send the inputs in order

Prompts refer to "the first image", "the second image" and "the LAST image". The
order comes from the render output (`images` in `--json`), for example:

```
garment, model_reference                      # img-real-model
garment, model_reference, rejected_attempt    # img-real-model retry with --rejected
```

Never reorder them, and never send an image the recipe does not list.

## 3. Aspect ratio

Pass `params.aspectRatio` (for example `4:5`) to the tool as a parameter when it
accepts one. Do not add it to the prompt text: v1.0 recipes must stay word-for-word
identical to the production prompts. If the tool cannot set it, say so, keep the
result, and let the person decide whether to crop.

## 4. Save locally, with a sidecar

Save every result under `./catalog-output/<recipe-id>/` in the current folder:

```
catalog-output/img-real-model/20261130-154210-front.png
catalog-output/img-real-model/20261130-154210-front.json
```

The `.json` sidecar is the reproducible record: recipe id, version, variant,
variables, modifiers, provider and model, the input file names in order, and the
full prompt. Write it from the renderer's `--json` output plus the provider used.

Without a connected store MCP the skill stops here: the images stay on disk.

## 5. Retry

If the person rejects a result, render again with what went wrong:

- `--adjust keep_garment|cleaner_background|natural_face|keep_color` for the usual
  problems (at most four).
- `--instruction "<their own words>"` for anything else. Quote them; do not rephrase.
- `--rejected` and attach the rejected image as the LAST input, so the model sees
  what to avoid. The edit still starts from the original photo.
