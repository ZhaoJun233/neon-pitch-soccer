import { copyFileSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

const MAX_DOSSIER_BYTES = Math.floor(1.5 * 1024 * 1024);

function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function copyTreeDeterministic(srcDir: string, dstDir: string): void {
  const srcStat = lstatSync(srcDir);
  if (!srcStat.isDirectory()) {
    throw new Error(`Expected directory at ${srcDir}`);
  }

  rmSync(dstDir, { recursive: true, force: true });
  mkdirSync(dstDir, { recursive: true });

  const entries = readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith('.'))
    .sort((a, b) => byCodeUnit(a.name, b.name));

  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    const st = lstatSync(srcPath);

    if (st.isDirectory()) {
      copyTreeDeterministic(srcPath, dstPath);
    } else if (st.isFile()) {
      copyFileSync(srcPath, dstPath);
    } else {
      throw new Error(`Unsupported special file: ${entry.name}`);
    }
  }
}

function main(): void {
  const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  mkdirSync(outputDir, { recursive: true });

  copyTreeDeterministic(join(REPO_ROOT, 'game'), join(outputDir, 'game'));
  copyTreeDeterministic(join(REPO_ROOT, 'screenshots'), join(outputDir, 'screenshots'));

  const dossierBytes = buildDossier(outputDir, DOSSIER_CAPS);
  if (dossierBytes.byteLength > MAX_DOSSIER_BYTES) {
    throw new Error(`dossier.json is ${dossierBytes.byteLength} bytes, exceeding ${MAX_DOSSIER_BYTES} byte limit`);
  }

  writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);
}

main();
