import { app, net, shell } from 'electron';
import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const GITHUB_OWNER = 'SatapatB';
const GITHUB_REPO = 'SecondScreenDisplayControl';
const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASES_PAGE_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'error';

export interface UpdateStatus {
  phase: UpdatePhase;
  currentVersion: string;
  latestVersion: string | null;
  releaseName: string | null;
  releaseNotes: string | null;
  releaseUrl: string;
  publishedAt: string | null;
  assetName: string | null;
  assetSize: number;
  downloadProgress: number;
  downloadedBytes: number;
  totalBytes: number;
  downloadedFilePath: string | null;
  isPortable: boolean;
  isPackaged: boolean;
  error: string | null;
  lastCheckedAt: number | null;
}

interface GithubAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

interface GithubRelease {
  tag_name: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GithubAsset[];
}

let statusListener: ((status: UpdateStatus) => void) | null = null;
let activeAssetUrl: string | null = null;
let downloadAbort: AbortController | null = null;

function getIsPortable(): boolean {
  return Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
}

let cachedAppVersion: string | null = null;
function getCurrentAppVersion(): string {
  if (cachedAppVersion) return cachedAppVersion;
  if (app.isPackaged) {
    cachedAppVersion = app.getVersion();
    return cachedAppVersion;
  }
  try {
    const pkgPath = path.join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    if (pkg.version) {
      cachedAppVersion = pkg.version;
      return cachedAppVersion;
    }
  } catch {
    // fallback
  }
  cachedAppVersion = app.getVersion();
  return cachedAppVersion;
}

let currentStatus: UpdateStatus = {
  phase: 'idle',
  currentVersion: getCurrentAppVersion(),
  latestVersion: null,
  releaseName: null,
  releaseNotes: null,
  releaseUrl: RELEASES_PAGE_URL,
  publishedAt: null,
  assetName: null,
  assetSize: 0,
  downloadProgress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  downloadedFilePath: null,
  isPortable: getIsPortable(),
  isPackaged: app.isPackaged,
  error: null,
  lastCheckedAt: null,
};

function emitStatus(patch: Partial<UpdateStatus>): UpdateStatus {
  currentStatus = {
    ...currentStatus,
    ...patch,
    currentVersion: getCurrentAppVersion(),
    isPortable: getIsPortable(),
    isPackaged: app.isPackaged,
  };
  if (statusListener) {
    statusListener({ ...currentStatus });
  }
  return { ...currentStatus };
}

export function configureUpdater(onStatusChange: (status: UpdateStatus) => void): void {
  statusListener = onStatusChange;
}

export function getUpdateStatus(): UpdateStatus {
  return {
    ...currentStatus,
    currentVersion: getCurrentAppVersion(),
    isPortable: getIsPortable(),
    isPackaged: app.isPackaged,
  };
}

function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

function compareSemver(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function pickBestWindowsAsset(assets: GithubAsset[], isPortable: boolean): GithubAsset | null {
  const exes = assets.filter((a) => a.name.toLowerCase().endsWith('.exe'));
  if (exes.length === 0) return null;

  const setupExe = exes.find((a) => /setup/i.test(a.name));
  const portableExe = exes.find((a) => !/setup/i.test(a.name));

  if (isPortable) {
    return portableExe ?? setupExe ?? exes[0];
  }
  return setupExe ?? portableExe ?? exes[0];
}

export async function checkForUpdates(): Promise<UpdateStatus> {
  if (currentStatus.phase === 'downloading' || currentStatus.phase === 'installing') {
    return getUpdateStatus();
  }

  emitStatus({ phase: 'checking', error: null });

  try {
    const res = await net.fetch(RELEASES_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `LEDScreenStudio/${app.getVersion()}`,
      },
    });

    if (!res.ok) {
      throw new Error(`GitHub API ตอบกลับ ${res.status} (${res.statusText})`);
    }

    const release = (await res.json()) as GithubRelease;
    const latestVersion = normalizeVersion(release.tag_name || '');
    if (!latestVersion) {
      throw new Error('ไม่พบข้อมูลเวอร์ชันล่าสุดบน GitHub');
    }

    const isPortable = getIsPortable();
    const asset = pickBestWindowsAsset(release.assets ?? [], isPortable);
    activeAssetUrl = asset?.browser_download_url ?? null;

    const isNewer = compareSemver(latestVersion, getCurrentAppVersion()) > 0;

    return emitStatus({
      phase: isNewer ? 'available' : 'up-to-date',
      latestVersion,
      releaseName: release.name || `v${latestVersion}`,
      releaseNotes: (release.body || '').trim() || null,
      releaseUrl: release.html_url || RELEASES_PAGE_URL,
      publishedAt: release.published_at || null,
      assetName: asset?.name ?? null,
      assetSize: asset?.size ?? 0,
      downloadProgress: 0,
      downloadedBytes: 0,
      totalBytes: asset?.size ?? 0,
      downloadedFilePath: null,
      error: null,
      lastCheckedAt: Date.now(),
    });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบอัปเดตได้ (กรุณาเช็คอินเทอร์เน็ต)';
    return emitStatus({
      phase: 'error',
      error: msg,
      lastCheckedAt: Date.now(),
    });
  }
}

export async function downloadUpdate(): Promise<UpdateStatus> {
  if (currentStatus.phase === 'downloading') {
    return getUpdateStatus();
  }

  if (!activeAssetUrl || !currentStatus.assetName) {
    const checked = await checkForUpdates();
    if (checked.phase !== 'available' || !activeAssetUrl || !checked.assetName) {
      return checked;
    }
  }

  const updateDir = path.join(os.tmpdir(), 'led-screen-studio-update');
  fs.mkdirSync(updateDir, { recursive: true });
  const targetFile = path.join(updateDir, currentStatus.assetName!);
  const tempFile = `${targetFile}.part`;

  downloadAbort = new AbortController();
  emitStatus({
    phase: 'downloading',
    downloadProgress: 0,
    downloadedBytes: 0,
    totalBytes: currentStatus.assetSize,
    downloadedFilePath: null,
    error: null,
  });

  try {
    const res = await net.fetch(activeAssetUrl!, {
      headers: { 'User-Agent': `LEDScreenStudio/${app.getVersion()}` },
      signal: downloadAbort.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`ดาวน์โหลดไม่สำเร็จ (HTTP ${res.status})`);
    }

    const headerLen = Number(res.headers.get('content-length') || 0);
    const totalBytes = headerLen > 0 ? headerLen : currentStatus.assetSize;
    const writer = fs.createWriteStream(tempFile);

    const reader = res.body.getReader();
    let downloadedBytes = 0;
    let lastEmit = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          writer.write(Buffer.from(value));
          downloadedBytes += value.byteLength;
          const now = Date.now();
          if (now - lastEmit >= 120) {
            lastEmit = now;
            const pct =
              totalBytes > 0 ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
            emitStatus({
              phase: 'downloading',
              downloadedBytes,
              totalBytes,
              downloadProgress: pct,
            });
          }
        }
      }
    } finally {
      await new Promise<void>((resolve, reject) => {
        writer.end(() => resolve());
        writer.on('error', reject);
      });
    }

    if (fs.existsSync(targetFile)) {
      fs.rmSync(targetFile, { force: true });
    }
    fs.renameSync(tempFile, targetFile);

    return emitStatus({
      phase: 'downloaded',
      downloadedBytes,
      totalBytes: totalBytes || downloadedBytes,
      downloadProgress: 100,
      downloadedFilePath: targetFile,
      error: null,
    });
  } catch (err) {
    try {
      if (fs.existsSync(tempFile)) fs.rmSync(tempFile, { force: true });
    } catch {
      // ignore
    }
    if (downloadAbort?.signal.aborted) {
      return emitStatus({
        phase: 'available',
        downloadProgress: 0,
        downloadedBytes: 0,
        error: null,
      });
    }
    return emitStatus({
      phase: 'error',
      error: err instanceof Error ? err.message : 'ดาวน์โหลดไฟล์อัปเดตไม่สำเร็จ',
    });
  } finally {
    downloadAbort = null;
  }
}

export function cancelUpdateDownload(): UpdateStatus {
  if (downloadAbort) {
    downloadAbort.abort();
  }
  return getUpdateStatus();
}

export function installDownloadedUpdate(): { ok: boolean; error?: string } {
  const filePath = currentStatus.downloadedFilePath;
  if (!filePath || !fs.existsSync(filePath)) {
    return { ok: false, error: 'ไม่พบไฟล์อัปเดตที่ดาวน์โหลดไว้' };
  }

  emitStatus({ phase: 'installing', error: null });

  try {
    const portableExe = process.env.PORTABLE_EXECUTABLE_FILE;
    const isSetupExe = /setup/i.test(path.basename(filePath));
    const updateDir = path.dirname(filePath);
    const scriptPath = path.join(updateDir, 'apply-update.ps1');
    const esc = (s: string) => s.replace(/'/g, "''");

    if (portableExe && !isSetupExe && app.isPackaged) {
      // Portable in-place replacement & relaunch
      const psScript = [
        `$pidToWait = ${process.pid}`,
        `$newExe = '${esc(filePath)}'`,
        `$targetExe = '${esc(portableExe)}'`,
        `for ($i = 0; $i -lt 60; $i++) {`,
        `  if (-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)) { break }`,
        `  Start-Sleep -Milliseconds 250`,
        `}`,
        `Start-Sleep -Milliseconds 400`,
        `$replaced = $false`,
        `for ($j = 0; $j -lt 12; $j++) {`,
        `  try {`,
        `    Copy-Item -LiteralPath $newExe -Destination $targetExe -Force -ErrorAction Stop`,
        `    $replaced = $true`,
        `    break`,
        `  } catch {`,
        `    Start-Sleep -Milliseconds 400`,
        `  }`,
        `}`,
        `if ($replaced) {`,
        `  Remove-Item -LiteralPath $newExe -Force -ErrorAction SilentlyContinue`,
        `  Start-Process -FilePath $targetExe`,
        `} else {`,
        `  Start-Process -FilePath $newExe`,
        `}`,
      ].join('\r\n');

      fs.writeFileSync(scriptPath, psScript, 'utf8');
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
        { detached: true, stdio: 'ignore', windowsHide: true }
      );
      child.unref();
      app.quit();
      return { ok: true };
    }

    if (isSetupExe && app.isPackaged) {
      // NSIS installed silent update & relaunch
      const relaunchExe = process.execPath;
      const psScript = [
        `$pidToWait = ${process.pid}`,
        `$installer = '${esc(filePath)}'`,
        `$relaunch = '${esc(relaunchExe)}'`,
        `for ($i = 0; $i -lt 60; $i++) {`,
        `  if (-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)) { break }`,
        `  Start-Sleep -Milliseconds 250`,
        `}`,
        `Start-Sleep -Milliseconds 400`,
        `Start-Process -FilePath $installer -ArgumentList '/S' -Wait`,
        `if (Test-Path -LiteralPath $relaunch) {`,
        `  Start-Process -FilePath $relaunch`,
        `}`,
      ].join('\r\n');

      fs.writeFileSync(scriptPath, psScript, 'utf8');
      const child = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
        { detached: true, stdio: 'ignore', windowsHide: true }
      );
      child.unref();
      app.quit();
      return { ok: true };
    }

    // Fallback (dev mode or non-matching exe): launch the downloaded installer/exe directly
    void shell.openPath(filePath);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ไม่สามารถเริ่มการติดตั้งอัปเดตได้';
    emitStatus({ phase: 'error', error: msg });
    return { ok: false, error: msg };
  }
}

export function openReleasesPage(): void {
  void shell.openExternal(currentStatus.releaseUrl || RELEASES_PAGE_URL);
}
