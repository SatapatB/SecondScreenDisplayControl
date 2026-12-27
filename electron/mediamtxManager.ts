import { app } from 'electron';
import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import QRCode from 'qrcode';

export const MEDIAMTX_RTMP_PORT = 1935;
export const MEDIAMTX_SRT_PORT = 8890;
export const MEDIAMTX_RTSP_PORT = 8554;
export const MEDIAMTX_WEBRTC_PORT = 8889;
export const MEDIAMTX_WEBRTC_UDP_PORT = 8189;
export const MEDIAMTX_API_PORT = 9997;

export interface StreamSourceConfig {
  /** Path name inside MediaMTX, e.g. "dji", "drone1", "phone1" */
  streamPath: string;
  /** Preset hint for UI instructions */
  preset?: 'dji' | 'phone' | 'custom';
}

export interface StreamNetworkEndpoint {
  name: string;
  address: string;
  kind: 'wifi' | 'hotspot' | 'lan' | 'tailscale' | 'other';
  rtmpUrl: string;
  srtUrl: string;
  qrDataUrl: string;
}

export interface MediamtxStatus {
  running: boolean;
  binaryFound: boolean;
  error: string | null;
  rtmpPort: number;
  srtPort: number;
  webrtcPort: number;
  endpoints: StreamNetworkEndpoint[];
  activePaths: string[];
}

export interface MediamtxPathStatus {
  running: boolean;
  ready: boolean;
  streamPath: string;
  whepUrl: string;
  sourceType: string | null;
  tracks: string[];
  bytesReceived: number;
  readersCount: number;
  error: string | null;
}

let mtxProc: ChildProcess | null = null;
let mtxReady = false;
let mtxError: string | null = null;
let startingPromise: Promise<MediamtxStatus> | null = null;

export function sanitizeStreamPath(raw: string): string {
  const cleaned = (raw || 'dji')
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-zA-Z0-9_\-/]/g, '');
  return cleaned || 'dji';
}

export function resolveMediamtxBinaryPath(): string | null {
  const candidates: string[] = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'bin', 'mediamtx.exe'));
  }
  try {
    candidates.push(path.join(app.getAppPath(), 'resources', 'bin', 'mediamtx.exe'));
  } catch {
    // ignore before app ready
  }
  candidates.push(path.join(process.cwd(), 'resources', 'bin', 'mediamtx.exe'));
  candidates.push(path.join(__dirname, '..', 'resources', 'bin', 'mediamtx.exe'));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function writeMediamtxConfig(): string {
  const dir = path.join(app.getPath('userData'), 'mediamtx');
  fs.mkdirSync(dir, { recursive: true });
  const cfgPath = path.join(dir, 'mediamtx.yml');

  const yaml = [
    'logLevel: warn',
    'logDestinations: [stdout]',
    '',
    'api: yes',
    `apiAddress: 127.0.0.1:${MEDIAMTX_API_PORT}`,
    '',
    'rtsp: yes',
    `rtspAddress: :${MEDIAMTX_RTSP_PORT}`,
    '',
    'rtmp: yes',
    `rtmpAddress: :${MEDIAMTX_RTMP_PORT}`,
    '',
    'hls: no',
    '',
    'webrtc: yes',
    `webrtcAddress: :${MEDIAMTX_WEBRTC_PORT}`,
    `webrtcAllowOrigins: ['*']`,
    `webrtcLocalUDPAddress: :${MEDIAMTX_WEBRTC_UDP_PORT}`,
    '',
    'srt: yes',
    `srtAddress: :${MEDIAMTX_SRT_PORT}`,
    '',
    'paths:',
    '  all_others: {}',
    '',
  ].join('\n');

  fs.writeFileSync(cfgPath, yaml, 'utf8');
  return cfgPath;
}

function httpGetJson<T>(url: string, timeoutMs = 1200): Promise<T | null> {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        resolve(null);
        return;
      }
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as T);
        } catch {
          resolve(null);
        }
      });
    });
    req.setTimeout(timeoutMs, () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function isTailscaleIp(address: string): boolean {
  const parts = address.split('.').map(Number);
  return parts.length === 4 && parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127;
}

function isVirtualAdapter(name: string): boolean {
  return /(vethernet|vmware|virtualbox|wsl|hyper-v|docker|loopback|default switch)/i.test(name);
}

function classifyInterface(
  name: string,
  address: string
): { kind: StreamNetworkEndpoint['kind']; priority: number; displayName: string } {
  if (isTailscaleIp(address) || /tailscale/i.test(name)) {
    return { kind: 'tailscale', priority: 3, displayName: 'Tailscale (4G/5G ระยะไกล)' };
  }
  if (address.startsWith('192.168.137.')) {
    return { kind: 'hotspot', priority: 1, displayName: `Hotspot (${name})` };
  }
  if (/wi-?fi|wlan|wireless/i.test(name)) {
    return { kind: 'wifi', priority: 0, displayName: `Wi-Fi (${name})` };
  }
  if (isVirtualAdapter(name)) {
    return { kind: 'other', priority: 9, displayName: name };
  }
  return { kind: 'lan', priority: 2, displayName: `LAN (${name})` };
}

export async function getNetworkEndpoints(streamPath = 'dji'): Promise<StreamNetworkEndpoint[]> {
  const cleanPath = sanitizeStreamPath(streamPath);
  const interfaces = os.networkInterfaces();
  const candidates: Array<{
    name: string;
    address: string;
    kind: StreamNetworkEndpoint['kind'];
    priority: number;
  }> = [];

  for (const [ifaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      if (entry.address.startsWith('169.254.')) continue;
      const meta = classifyInterface(ifaceName, entry.address);
      candidates.push({
        name: meta.displayName,
        address: entry.address,
        kind: meta.kind,
        priority: meta.priority,
      });
    }
  }

  candidates.sort((a, b) => a.priority - b.priority || a.address.localeCompare(b.address));

  const results: StreamNetworkEndpoint[] = [];
  for (const item of candidates) {
    const rtmpUrl = `rtmp://${item.address}:${MEDIAMTX_RTMP_PORT}/${cleanPath}`;
    const srtUrl = `srt://${item.address}:${MEDIAMTX_SRT_PORT}?streamid=publish:${cleanPath}`;
    let qrDataUrl = '';
    try {
      qrDataUrl = await QRCode.toDataURL(rtmpUrl, {
        margin: 1,
        width: 180,
        color: { dark: '#111111', light: '#ffffff' },
      });
    } catch {
      qrDataUrl = '';
    }
    results.push({
      name: item.name,
      address: item.address,
      kind: item.kind,
      rtmpUrl,
      srtUrl,
      qrDataUrl,
    });
  }

  return results;
}

async function listActivePathsFromApi(): Promise<string[]> {
  const data = await httpGetJson<{ items?: Array<{ name?: string; ready?: boolean }> }>(
    `http://127.0.0.1:${MEDIAMTX_API_PORT}/v3/paths/list`,
    900
  );
  if (!data?.items) return [];
  return data.items
    .filter((item) => item.ready && typeof item.name === 'string')
    .map((item) => item.name as string);
}

export async function getMediamtxStatus(streamPath = 'dji'): Promise<MediamtxStatus> {
  const binPath = resolveMediamtxBinaryPath();
  const [endpoints, activePaths] = await Promise.all([
    getNetworkEndpoints(streamPath),
    mtxReady ? listActivePathsFromApi() : Promise.resolve([]),
  ]);

  return {
    running: Boolean(mtxProc && !mtxProc.killed && mtxReady),
    binaryFound: Boolean(binPath),
    error: mtxError,
    rtmpPort: MEDIAMTX_RTMP_PORT,
    srtPort: MEDIAMTX_SRT_PORT,
    webrtcPort: MEDIAMTX_WEBRTC_PORT,
    endpoints,
    activePaths,
  };
}

export async function ensureMediamtxRunning(streamPath = 'dji'): Promise<MediamtxStatus> {
  if (mtxProc && !mtxProc.killed && mtxReady) {
    return getMediamtxStatus(streamPath);
  }

  if (startingPromise) {
    await startingPromise;
    return getMediamtxStatus(streamPath);
  }

  startingPromise = (async () => {
    const binPath = resolveMediamtxBinaryPath();
    if (!binPath) {
      mtxReady = false;
      mtxError = 'ไม่พบไฟล์ mediamtx.exe (กรุณารัน npm run fetch:mediamtx หรือติดตั้งเวอร์ชันล่าสุด)';
      return getMediamtxStatus(streamPath);
    }

    // Check if another MediaMTX instance is already serving our API port
    const existingApi = await httpGetJson<{ items?: unknown[] }>(
      `http://127.0.0.1:${MEDIAMTX_API_PORT}/v3/paths/list`,
      600
    );
    if (existingApi) {
      mtxReady = true;
      mtxError = null;
      return getMediamtxStatus(streamPath);
    }

    const cfgPath = writeMediamtxConfig();
    mtxError = null;
    mtxReady = false;

    const stderrLines: string[] = [];
    const child = spawn(binPath, [cfgPath], {
      cwd: path.dirname(cfgPath),
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    mtxProc = child;

    const captureLog = (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim();
      if (!text) return;
      for (const line of text.split(/\r?\n/)) {
        if (line.trim()) {
          stderrLines.push(line.trim());
          if (stderrLines.length > 15) stderrLines.shift();
        }
      }
    };
    child.stdout?.on('data', captureLog);
    child.stderr?.on('data', captureLog);

    child.on('error', (err) => {
      if (mtxProc === child) {
        mtxReady = false;
        mtxError = `เปิด MediaMTX ไม่สำเร็จ: ${err.message}`;
        mtxProc = null;
      }
    });

    child.on('exit', (code) => {
      if (mtxProc === child) {
        mtxReady = false;
        mtxProc = null;
        if (code && code !== 0 && !mtxError) {
          const last = stderrLines[stderrLines.length - 1];
          mtxError = last
            ? `MediaMTX หยุดทำงาน: ${last}`
            : `MediaMTX หยุดทำงาน (exit ${code})`;
        }
      }
    });

    // Wait up to 4.5s for MediaMTX API to respond
    const deadline = Date.now() + 4500;
    while (Date.now() < deadline) {
      if (!mtxProc || mtxProc !== child) break;
      const probe = await httpGetJson<{ items?: unknown[] }>(
        `http://127.0.0.1:${MEDIAMTX_API_PORT}/v3/paths/list`,
        500
      );
      if (probe) {
        mtxReady = true;
        mtxError = null;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!mtxReady && !mtxError) {
      const last = stderrLines[stderrLines.length - 1];
      mtxError = last || 'MediaMTX ไม่ตอบสนอง (อาจมีโปรแกรมอื่นใช้พอร์ต 1935 หรือ 8889 อยู่)';
    }

    return getMediamtxStatus(streamPath);
  })();

  try {
    return await startingPromise;
  } finally {
    startingPromise = null;
  }
}

export async function getMediamtxPathStatus(streamPath: string): Promise<MediamtxPathStatus> {
  const cleanPath = sanitizeStreamPath(streamPath);
  const whepUrl = `http://127.0.0.1:${MEDIAMTX_WEBRTC_PORT}/${encodeURIComponent(cleanPath)}/whep`;

  if (!mtxReady) {
    return {
      running: false,
      ready: false,
      streamPath: cleanPath,
      whepUrl,
      sourceType: null,
      tracks: [],
      bytesReceived: 0,
      readersCount: 0,
      error: mtxError,
    };
  }

  const info = await httpGetJson<{
    ready?: boolean;
    source?: { type?: string } | null;
    tracks?: string[];
    bytesReceived?: number;
    readers?: unknown[];
  }>(`http://127.0.0.1:${MEDIAMTX_API_PORT}/v3/paths/get/${encodeURIComponent(cleanPath)}`, 900);

  if (!info) {
    return {
      running: true,
      ready: false,
      streamPath: cleanPath,
      whepUrl,
      sourceType: null,
      tracks: [],
      bytesReceived: 0,
      readersCount: 0,
      error: null,
    };
  }

  return {
    running: true,
    ready: Boolean(info.ready),
    streamPath: cleanPath,
    whepUrl,
    sourceType: info.source?.type ?? null,
    tracks: Array.isArray(info.tracks) ? info.tracks : [],
    bytesReceived: typeof info.bytesReceived === 'number' ? info.bytesReceived : 0,
    readersCount: Array.isArray(info.readers) ? info.readers.length : 0,
    error: null,
  };
}

export function destroyMediamtx(): void {
  mtxReady = false;
  if (!mtxProc) return;
  const proc = mtxProc;
  mtxProc = null;
  try {
    proc.kill();
  } catch {
    // ignore
  }
}
