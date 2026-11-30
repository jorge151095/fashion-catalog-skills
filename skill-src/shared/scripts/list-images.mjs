#!/usr/bin/env node
// Lists the images an agent is about to publish, in order, with the cover first.
// No dependencies. Prints a table for the person and, with --json, the data the
// upload steps need (content type, byte size, sha256, pixel size).
//
//   node list-images.mjs ./photos/red              # a folder, natural name order
//   node list-images.mjs a.png b.png c.png         # explicit files, in the given order
//   node list-images.mjs --downloads 4             # last 4 images in ~/Downloads, oldest first
//   node list-images.mjs --downloads 4 --dir ~/Pictures --json
import { createHash } from "node:crypto";
import { open, readdir, readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const TYPES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

export function contentTypeOf(file) {
  return TYPES[path.extname(file).toLowerCase()] ?? null;
}

/** Reads width and height from a PNG, JPEG or WebP header. Returns null if unknown. */
export async function imageSize(file) {
  const handle = await open(file, "r");
  try {
    const head = Buffer.alloc(64 * 1024);
    const { bytesRead } = await handle.read(head, 0, head.length, 0);
    return sizeFromBuffer(head.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

export function sizeFromBuffer(b) {
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47) {
    return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const len = b.readUInt16BE(i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (isSof) return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + len;
    }
    return null;
  }
  if (b.length >= 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (chunk === "VP8L") {
      const bits = b.readUInt32LE(21);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
  }
  return null;
}

const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

async function imagesIn(folder) {
  const names = (await readdir(folder)).filter((n) => !n.startsWith(".") && contentTypeOf(n));
  return names.sort(natural.compare).map((n) => path.join(folder, n));
}

async function lastDownloads(count, folder) {
  const files = await imagesIn(folder);
  const withTimes = await Promise.all(files.map(async (f) => ({ f, t: (await stat(f)).mtimeMs })));
  return withTimes
    .sort((a, b) => b.t - a.t)
    .slice(0, count)
    .sort((a, b) => a.t - b.t) // oldest first: the order they were generated or saved
    .map((x) => x.f);
}

export async function describe(files) {
  return Promise.all(
    files.map(async (file, index) => {
      const info = await stat(file);
      const bytes = await readFile(file);
      return {
        position: index + 1,
        cover: index === 0,
        path: path.resolve(file),
        fileName: path.basename(file),
        contentType: contentTypeOf(file),
        byteSize: info.size,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        ...(sizeFromBuffer(bytes) ?? { width: null, height: null }),
        modifiedAt: info.mtime.toISOString()
      };
    })
  );
}

function parseArgs(argv) {
  const opts = { inputs: [], json: false, dir: path.join(os.homedir(), "Downloads") };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") opts.json = true;
    else if (a === "--downloads") opts.downloads = Number(argv[++i]);
    else if (a === "--dir") opts.dir = argv[++i].replace(/^~(?=$|\/)/, os.homedir());
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`);
    else opts.inputs.push(a);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let files = [];
  if (opts.downloads) {
    if (!Number.isInteger(opts.downloads) || opts.downloads < 1) throw new Error("--downloads needs a positive whole number");
    files = await lastDownloads(opts.downloads, opts.dir);
  }
  for (const input of opts.inputs) {
    const s = await stat(input);
    if (s.isDirectory()) files.push(...(await imagesIn(input)));
    else if (contentTypeOf(input)) files.push(input);
    else throw new Error(`Not a PNG, JPEG or WebP image: ${input}`);
  }
  if (files.length === 0) throw new Error("No images found.");
  const list = await describe(files);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(list, null, 2)}\n`);
    return;
  }
  for (const item of list) {
    const size = item.width ? `${item.width}x${item.height}` : "?";
    const kb = Math.round(item.byteSize / 1024);
    process.stdout.write(`${String(item.position).padStart(2)}. ${item.cover ? "[cover] " : "        "}${item.fileName}  ${size}  ${kb} KB\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("list-images.mjs")) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
