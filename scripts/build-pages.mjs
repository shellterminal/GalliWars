#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const distDir = path.join(root, "dist");
const staticEntryFiles = ["index.html", "style.css", "main.js", "LICENSE"];
const assetSources = ["index.html", "style.css", "main.js"];
const assetPattern =
  /(?:\.\/)?(assets\/[A-Za-z0-9_ .()/-]+\.(?:png|jpg|jpeg|gif|ogg|mp3|wav))/g;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function copyFile(relativePath) {
  const srcPath = path.join(root, relativePath);
  if (!fs.existsSync(srcPath)) {
    return false;
  }

  const destPath = path.join(distDir, relativePath);
  ensureDir(path.dirname(destPath));
  fs.copyFileSync(srcPath, destPath);
  return true;
}

function collectAssetPaths() {
  const assetPaths = new Set();

  for (const relativePath of assetSources) {
    const filePath = path.join(root, relativePath);
    const text = fs.readFileSync(filePath, "utf8");
    for (const match of text.matchAll(assetPattern)) {
      assetPaths.add(match[1]);
    }
  }

  return [...assetPaths].sort();
}

fs.rmSync(distDir, { recursive: true, force: true });
ensureDir(distDir);

const copiedRootFiles = staticEntryFiles.filter(copyFile);
const copiedAssets = collectAssetPaths().filter(copyFile);

fs.writeFileSync(path.join(distDir, ".nojekyll"), "");

console.log(`Built GitHub Pages publish directory at ${distDir}`);
console.log(`- Root files copied: ${copiedRootFiles.length}`);
console.log(`- Assets copied: ${copiedAssets.length}`);
