#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const assetRoot = path.join(root, "assets");
const ignoredDirs = new Set([
  ".git",
  ".codex",
  "dist",
  "node_modules",
  "tmp",
  "__pycache__",
]);
const textExtensions = new Set([
  ".js",
  ".mjs",
  ".cjs",
  ".css",
  ".html",
  ".md",
  ".yml",
  ".yaml",
  ".json",
  ".conf",
  ".py",
  ".txt",
  ".toml",
]);
const assetRefPattern =
  /(?:\.\/)?(assets\/[A-Za-z0-9_ .()/-]+\.(?:png|jpg|jpeg|gif|ogg|mp3|wav|aseprite|txt|md|py|pyc))/g;

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirs.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
      continue;
    }

    files.push(fullPath);
  }

  return files;
}

function toRepoPath(filePath) {
  return path.relative(root, filePath).replaceAll(path.sep, "/");
}

function isTextFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const base = path.basename(filePath);
  return (
    textExtensions.has(ext) ||
    base === "Dockerfile" ||
    base === ".gitignore" ||
    base === ".dockerignore"
  );
}

function bucketFor(assetPath) {
  if (
    assetPath.startsWith("assets/game/boss-demoness/") &&
    /-frame-\d+\.png$/.test(assetPath)
  ) {
    return "boss_frames";
  }

  if (
    assetPath.startsWith("assets/game/boss-demoness/") &&
    /(review|preview|analysis|card)\.png$/.test(assetPath)
  ) {
    return "boss_reviews";
  }

  if (assetPath.startsWith("assets/game/boss-demoness/")) {
    return "boss_misc";
  }

  if (assetPath.startsWith("assets/audio/libraries/")) {
    return "audio_library_unused";
  }

  if (assetPath.startsWith("assets/rpg-pack/")) {
    return "rpg_pack_unused";
  }

  if (assetPath.startsWith("assets/audio/bgm/")) {
    return "bgm_unused";
  }

  if (
    assetPath.startsWith("assets/game/mage/") ||
    assetPath.startsWith("assets/sprites/")
  ) {
    return "mage_source_unused";
  }

  return "other";
}

if (!fs.existsSync(assetRoot)) {
  console.error("No assets directory found in the current working directory.");
  process.exit(1);
}

const repoFiles = walk(root);
const assetFiles = repoFiles
  .filter((filePath) => filePath.startsWith(`${assetRoot}${path.sep}`))
  .map(toRepoPath)
  .sort();

const referencedBy = new Map();

for (const filePath of repoFiles) {
  if (!isTextFile(filePath)) {
    continue;
  }

  const repoPath = toRepoPath(filePath);
  const text = fs.readFileSync(filePath, "utf8");
  for (const match of text.matchAll(assetRefPattern)) {
    const assetPath = match[1];
    if (!referencedBy.has(assetPath)) {
      referencedBy.set(assetPath, new Set());
    }
    referencedBy.get(assetPath).add(repoPath);
  }
}

const referenced = [];
const unreferenced = [];

for (const assetPath of assetFiles) {
  if (referencedBy.has(assetPath)) {
    referenced.push(assetPath);
  } else {
    unreferenced.push(assetPath);
  }
}

const buckets = {};
for (const assetPath of unreferenced) {
  const bucket = bucketFor(assetPath);
  if (!buckets[bucket]) {
    buckets[bucket] = [];
  }
  buckets[bucket].push(assetPath);
}

const summary = {
  root,
  totalAssets: assetFiles.length,
  referencedAssets: referenced.length,
  unreferencedAssets: unreferenced.length,
  buckets: Object.fromEntries(
    Object.entries(buckets)
      .sort((left, right) => right[1].length - left[1].length)
      .map(([bucket, assetPaths]) => [
        bucket,
        {
          count: assetPaths.length,
          samples: assetPaths.slice(0, 12),
        },
      ]),
  ),
};

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(summary, null, 2));
  process.exit(0);
}

console.log(`Asset audit for ${root}`);
console.log(`- Total asset files: ${summary.totalAssets}`);
console.log(`- Referenced by repo text: ${summary.referencedAssets}`);
console.log(`- Unreferenced asset files: ${summary.unreferencedAssets}`);

for (const [bucket, data] of Object.entries(summary.buckets)) {
  console.log(`\n${bucket} (${data.count})`);
  for (const assetPath of data.samples) {
    console.log(`- ${assetPath}`);
  }
  if (data.count > data.samples.length) {
    console.log(`- ... ${data.count - data.samples.length} more`);
  }
}
