import { createWriteStream, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { finished } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const MEDIAMTX_VERSION = 'v1.23.0';
const ASSET_NAME = `mediamtx_${MEDIAMTX_VERSION}_windows_amd64.zip`;
const DOWNLOAD_URL = `https://github.com/bluenviron/mediamtx/releases/download/${MEDIAMTX_VERSION}/${ASSET_NAME}`;

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = join(__dirname, '..');
const binDir = join(rootDir, 'resources', 'bin');
const targetExe = join(binDir, 'mediamtx.exe');

async function main() {
  if (process.platform !== 'win32') {
    console.log('[fetch-mediamtx] Skipping Windows binary download on non-Windows platform.');
    return;
  }

  if (existsSync(targetExe) && statSync(targetExe).size > 1_000_000) {
    console.log(`[fetch-mediamtx] Already present: ${targetExe}`);
    return;
  }

  mkdirSync(binDir, { recursive: true });
  const zipPath = join(binDir, ASSET_NAME);
  const extractDir = join(binDir, '_extract_tmp');

  console.log(`[fetch-mediamtx] Downloading MediaMTX ${MEDIAMTX_VERSION}...`);
  const res = await fetch(DOWNLOAD_URL, {
    headers: { 'User-Agent': 'LEDScreenStudio-Build' },
    redirect: 'follow',
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download MediaMTX (${res.status} ${res.statusText})`);
  }

  const fileStream = createWriteStream(zipPath);
  await finished(Readable.fromWeb(res.body).pipe(fileStream));

  if (existsSync(extractDir)) {
    rmSync(extractDir, { recursive: true, force: true });
  }
  mkdirSync(extractDir, { recursive: true });

  console.log('[fetch-mediamtx] Extracting mediamtx.exe...');
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force; Copy-Item -LiteralPath '${join(extractDir, 'mediamtx.exe').replace(/'/g, "''")}' -Destination '${targetExe.replace(/'/g, "''")}' -Force`,
    ],
    { stdio: 'inherit' }
  );

  rmSync(zipPath, { force: true });
  rmSync(extractDir, { recursive: true, force: true });

  if (!existsSync(targetExe)) {
    throw new Error('mediamtx.exe was not found after extraction.');
  }
  const sizeMb = (statSync(targetExe).size / (1024 * 1024)).toFixed(1);
  console.log(`[fetch-mediamtx] Ready: ${targetExe} (${sizeMb} MB)`);
}

main().catch((err) => {
  console.error('[fetch-mediamtx] Error:', err);
  process.exit(1);
});
