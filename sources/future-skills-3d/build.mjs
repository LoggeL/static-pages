#!/usr/bin/env node
/**
 * Build script for future-skills-3d (BA3000 "Welches Grau war's?").
 * Produces a 100% offline-capable (file:// + GitHub Pages) static bundle into:
 *   - ../../public/future-skills-3d/
 *   - ../../docs/future-skills-3d/
 *
 * Uses esbuild with format: 'iife' so uebung.html opens cleanly via double-click offline
 * with zero CORS ES-module issues and zero external CDN dependencies.
 */

import * as esbuild from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const OUT_PUBLIC = path.join(REPO_ROOT, 'public', 'future-skills-3d');
const OUT_DOCS = path.join(REPO_ROOT, 'docs', 'future-skills-3d');

const args = new Set(process.argv.slice(2));
const isWatch = args.has('--watch');
const isCheckOnly = args.has('--check');

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

async function writeTarget(outDir, { jsCode, cssCode, htmlCode }) {
  await ensureDir(outDir);
  await Promise.all([
    fs.writeFile(path.join(outDir, 'app.js'), jsCode, 'utf8'),
    fs.writeFile(path.join(outDir, 'app.css'), cssCode, 'utf8'),
    fs.writeFile(path.join(outDir, 'uebung.html'), htmlCode, 'utf8')
  ]);
}

async function runBuild() {
  const t0 = performance.now();

  const jsResult = await esbuild.build({
    entryPoints: [path.join(__dirname, 'src', 'main.js')],
    bundle: true,
    format: 'iife',
    globalName: 'BA3000FutureSkills3D',
    platform: 'browser',
    target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
    charset: 'utf8',
    minify: true,
    sourcemap: false,
    write: false,
    logLevel: 'info'
  });

  const cssResult = await esbuild.build({
    entryPoints: [path.join(__dirname, 'src', 'styles.css')],
    bundle: true,
    charset: 'utf8',
    minify: true,
    write: false,
    logLevel: 'info'
  });

  const jsCode = jsResult.outputFiles[0].text;
  const cssCode = cssResult.outputFiles[0].text;
  const htmlCode = await fs.readFile(path.join(__dirname, 'index.html'), 'utf8');

  // Guardrail check: ensure zero external CDN URLs crept into HTML/CSS
  const forbiddenCdn = /https?:\/\/(fonts\.googleapis|cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare)/i;
  if (forbiddenCdn.test(htmlCode) || forbiddenCdn.test(cssCode)) {
    throw new Error('Build blocked: external CDN dependency detected in HTML or CSS.');
  }

  if (!isCheckOnly) {
    await writeTarget(OUT_PUBLIC, { jsCode, cssCode, htmlCode });
    await writeTarget(OUT_DOCS, { jsCode, cssCode, htmlCode });
  }

  const ms = Math.round(performance.now() - t0);
  const jsKb = (Buffer.byteLength(jsCode, 'utf8') / 1024).toFixed(1);
  const cssKb = (Buffer.byteLength(cssCode, 'utf8') / 1024).toFixed(1);

  console.log(
    `[future-skills-3d] ${isCheckOnly ? 'check ok' : 'built'} in ${ms}ms — app.js ${jsKb} kB, app.css ${cssKb} kB` +
      (isCheckOnly ? '' : ` -> public/future-skills-3d/ & docs/future-skills-3d/`)
  );
}

if (isWatch) {
  await runBuild();
  const srcDir = path.join(__dirname, 'src');
  console.log(`[future-skills-3d] watching ${srcDir} ...`);
  let timer = null;
  const trigger = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      runBuild().catch((err) => console.error('[future-skills-3d] build error:', err.message));
    }, 120);
  };
  const { watch } = await import('node:fs');
  watch(srcDir, { recursive: true }, trigger);
  watch(path.join(__dirname, 'index.html'), trigger);
} else {
  runBuild().catch((err) => {
    console.error('[future-skills-3d] build failed:', err);
    process.exit(1);
  });
}
