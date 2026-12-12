import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import QRCode from 'qrcode';

export interface RemoteNetworkUrl {
  name: string;
  address: string;
  url: string;
  qrDataUrl: string;
}

export interface RemoteStatus {
  running: boolean;
  port: number;
  pin: string;
  requirePin: boolean;
  urls: RemoteNetworkUrl[];
  clientCount: number;
  error: string | null;
}

export type RemoteCommand =
  | { type: 'activateSource'; sourceId: string }
  | { type: 'take' }
  | { type: 'toggleBlackout' }
  | { type: 'toggleFreeze' }
  | { type: 'toggleStudioMode' }
  | { type: 'setTransitionType'; transitionType: 'cut' | 'fade' }
  | { type: 'toggleOutput' }
  | { type: 'setMasterVolume'; volume: number }
  | { type: 'toggleMasterMute' }
  | { type: 'mediaTogglePlay'; sourceId: string }
  | { type: 'mediaPrev'; sourceId: string }
  | { type: 'mediaNext'; sourceId: string }
  | { type: 'mediaCycleLoop'; sourceId: string }
  | { type: 'mediaSelectIndex'; sourceId: string; index: number }
  | { type: 'timerStart' }
  | { type: 'timerPause' }
  | { type: 'timerReset' }
  | { type: 'timerAdjust'; deltaMs: number }
  | { type: 'timerSetMode'; mode: 'countdown' | 'countup' }
  | { type: 'timerSetTime'; minutes: number; seconds: number }
  | { type: 'timerToggleCountUpBlink'; enabled: boolean }
  | { type: 'overlayToggle'; key: 'ticker' | 'clock' | 'logo' | 'timerPip' }
  | { type: 'overlayTickerText'; text: string }
  | { type: 'overlayTimerPipScale'; scale: number };

export interface RemoteServerConfig {
  onCommand: (cmd: RemoteCommand) => void;
  capturePreview: () => Promise<Buffer | null>;
  onStatusChange: (status: RemoteStatus) => void;
  getOutputStatus: () => { open: boolean; displayId: number | null };
  getLatestState: () => unknown;
}

const VALID_COMMAND_TYPES = new Set<RemoteCommand['type']>([
  'activateSource',
  'take',
  'toggleBlackout',
  'toggleFreeze',
  'toggleStudioMode',
  'setTransitionType',
  'toggleOutput',
  'setMasterVolume',
  'toggleMasterMute',
  'mediaTogglePlay',
  'mediaPrev',
  'mediaNext',
  'mediaCycleLoop',
  'mediaSelectIndex',
  'timerStart',
  'timerPause',
  'timerReset',
  'timerAdjust',
  'timerSetMode',
  'timerSetTime',
  'timerToggleCountUpBlink',
  'overlayToggle',
  'overlayTickerText',
  'overlayTimerPipScale',
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

const DEFAULT_PORT = 3456;
const MAX_PORT_ATTEMPTS = 11;
const MAX_BODY_BYTES = 32 * 1024;
const PREVIEW_CACHE_MS = 350;

let config: RemoteServerConfig | null = null;
let server: http.Server | null = null;
let running = false;
let currentPort = DEFAULT_PORT;
let currentPin = generatePin();
let requirePin = true;
let lastError: string | null = null;
let cachedUrls: RemoteNetworkUrl[] = [];

const validTokens = new Set<string>();
const sseClients = new Set<http.ServerResponse>();
let heartbeatTimer: NodeJS.Timeout | null = null;

let lastPreviewAt = 0;
let lastPreviewBuffer: Buffer | null = null;
let pendingCapturePromise: Promise<Buffer | null> | null = null;

function generatePin(): string {
  return String(crypto.randomInt(1000, 10000));
}

function getAppVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, '..', 'package.json');
    const raw = fs.readFileSync(pkgPath, 'utf-8');
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? '1.0.6';
  } catch {
    return '1.0.6';
  }
}

function scoreInterface(name: string, address: string): number {
  const lower = name.toLowerCase();
  if (address.startsWith('169.254.')) return -100;
  if (
    lower.includes('vethernet') ||
    lower.includes('vmware') ||
    lower.includes('virtualbox') ||
    lower.includes('wsl') ||
    lower.includes('hyper-v') ||
    lower.includes('tailscale') ||
    lower.includes('zerotier') ||
    lower.includes('npcap') ||
    lower.includes('loopback')
  ) {
    return -50;
  }
  if (lower.includes('wi-fi') || lower.includes('wifi') || lower.includes('wlan') || lower.includes('wireless')) {
    return 100;
  }
  if (lower.includes('local area connection*')) {
    return 90;
  }
  if (lower.includes('ethernet') || lower.includes('lan')) {
    return 70;
  }
  return 20;
}

async function buildNetworkUrls(port: number): Promise<RemoteNetworkUrl[]> {
  const ifaces = os.networkInterfaces();
  const candidates: Array<{ name: string; address: string; score: number }> = [];

  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family !== 'IPv4' || info.internal) continue;
      candidates.push({
        name,
        address: info.address,
        score: scoreInterface(name, info.address),
      });
    }
  }

  const nonLinkLocal = candidates.filter((c) => !c.address.startsWith('169.254.'));
  const filtered = nonLinkLocal.length > 0 ? nonLinkLocal : candidates;
  filtered.sort((a, b) => b.score - a.score);

  const results: RemoteNetworkUrl[] = [];
  for (const item of filtered) {
    const url = `http://${item.address}:${port}/?view=remote`;
    const qrDataUrl = await QRCode.toDataURL(url, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#09090b', light: '#ffffff' },
    });
    results.push({
      name: item.name,
      address: item.address,
      url,
      qrDataUrl,
    });
  }

  return results;
}

function emitStatusChange(): void {
  if (config) {
    config.onStatusChange(getRemoteStatus());
  }
}

function sendJson(res: http.ServerResponse, statusCode: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

function extractToken(req: http.IncomingMessage, parsedUrl: URL): string {
  const headerToken = req.headers['x-remote-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  return parsedUrl.searchParams.get('token')?.trim() ?? '';
}

function isAuthorized(req: http.IncomingMessage, parsedUrl: URL): boolean {
  if (!requirePin) return true;
  const token = extractToken(req, parsedUrl);
  return Boolean(token && validTokens.has(token));
}

function disconnectAllSseClients(reason?: 'auth_reset'): void {
  for (const client of sseClients) {
    try {
      if (reason === 'auth_reset') {
        client.write('event: auth_reset\ndata: {}\n\n');
      }
      client.end();
    } catch {
      // Ignore closed client write errors
    }
  }
  sseClients.clear();
}

function serveDistFile(reqPath: string, res: http.ServerResponse): void {
  const distDir = path.resolve(__dirname, '..', 'dist');
  const cleanPath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(distDir, cleanPath);

  if (resolved !== distDir && !resolved.startsWith(distDir + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let targetFile = resolved;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    targetFile = path.join(distDir, 'index.html');
  }

  if (!fs.existsSync(targetFile)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('dist/index.html not found. Run npm run build first.');
    return;
  }

  const ext = path.extname(targetFile).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(targetFile).pipe(res);
}

function proxyOrServeStatic(
  req: http.IncomingMessage,
  parsedUrl: URL,
  res: http.ServerResponse
): void {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    try {
      const target = new URL(parsedUrl.pathname + parsedUrl.search, devUrl);
      const proxyReq = http.request(
        target,
        { method: 'GET', headers: { host: target.host } },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode ?? 200, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );
      proxyReq.on('error', () => {
        serveDistFile(parsedUrl.pathname, res);
      });
      proxyReq.end();
      return;
    } catch {
      // Fallback to dist static serving
    }
  }

  serveDistFile(parsedUrl.pathname, res);
}

async function getCachedPreview(): Promise<Buffer | null> {
  if (!config) return null;
  const now = Date.now();
  if (now - lastPreviewAt < PREVIEW_CACHE_MS && lastPreviewBuffer !== null) {
    return lastPreviewBuffer;
  }
  if (pendingCapturePromise) {
    return pendingCapturePromise;
  }

  pendingCapturePromise = config
    .capturePreview()
    .then((buf) => {
      lastPreviewAt = Date.now();
      lastPreviewBuffer = buf;
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      pendingCapturePromise = null;
    });

  return pendingCapturePromise;
}

async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase();
  const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
  const pathname = parsedUrl.pathname;

  if (method === 'GET' && pathname === '/api/info') {
    sendJson(res, 200, {
      appName: 'LED Screen Studio',
      requirePin,
      version: getAppVersion(),
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/auth') {
    try {
      const body = (await readJsonBody(req)) as { pin?: string };
      const submittedPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      if (!requirePin || submittedPin === currentPin) {
        const token = crypto.randomBytes(24).toString('hex');
        validTokens.add(token);
        sendJson(res, 200, { ok: true, token });
      } else {
        sendJson(res, 401, { ok: false, error: 'รหัส PIN ไม่ถูกต้อง' });
      }
    } catch {
      sendJson(res, 400, { ok: false, error: 'Invalid request body' });
    }
    return;
  }

  if (pathname.startsWith('/api/')) {
    if (!isAuthorized(req, parsedUrl)) {
      sendJson(res, 401, { ok: false, error: 'unauthorized' });
      return;
    }

    if (method === 'GET' && pathname === '/api/state') {
      sendJson(res, 200, {
        state: config?.getLatestState() ?? null,
        outputStatus: config?.getOutputStatus() ?? { open: false, displayId: null },
        serverTime: Date.now(),
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });

      const snapshot = JSON.stringify({
        type: 'snapshot',
        state: config?.getLatestState() ?? null,
        outputStatus: config?.getOutputStatus() ?? { open: false, displayId: null },
        serverTime: Date.now(),
      });
      res.write(`data: ${snapshot}\n\n`);

      sseClients.add(res);
      emitStatusChange();

      req.on('close', () => {
        if (sseClients.delete(res)) {
          emitStatusChange();
        }
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/command') {
      try {
        const cmd = (await readJsonBody(req)) as RemoteCommand;
        if (!cmd || typeof cmd !== 'object' || !VALID_COMMAND_TYPES.has(cmd.type)) {
          sendJson(res, 400, { ok: false, error: 'Unknown command' });
          return;
        }
        config?.onCommand(cmd);
        sendJson(res, 200, { ok: true });
      } catch {
        sendJson(res, 400, { ok: false, error: 'Invalid command payload' });
      }
      return;
    }

    if (method === 'GET' && pathname === '/api/preview.jpg') {
      const buf = await getCachedPreview();
      if (!buf || buf.length === 0) {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
      });
      res.end(buf);
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
    return;
  }

  if (method === 'GET' || method === 'HEAD') {
    proxyOrServeStatic(req, parsedUrl, res);
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
}

function tryListen(httpServer: http.Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const attempt = (candidatePort: number, remaining: number) => {
      const onError = (err: NodeJS.ErrnoException) => {
        httpServer.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && remaining > 0) {
          attempt(candidatePort + 1, remaining - 1);
          return;
        }
        reject(err);
      };

      const onListening = () => {
        httpServer.removeListener('error', onError);
        resolve(candidatePort);
      };

      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(candidatePort, '0.0.0.0');
    };

    attempt(port, MAX_PORT_ATTEMPTS - 1);
  });
}

export function configureRemoteServer(nextConfig: RemoteServerConfig): void {
  config = nextConfig;
}

export function getRemoteStatus(): RemoteStatus {
  return {
    running,
    port: currentPort,
    pin: currentPin,
    requirePin,
    urls: cachedUrls,
    clientCount: sseClients.size,
    error: lastError,
  };
}

export async function startRemoteServer(preferredPort = DEFAULT_PORT): Promise<RemoteStatus> {
  if (running && server) {
    cachedUrls = await buildNetworkUrls(currentPort);
    const status = getRemoteStatus();
    emitStatusChange();
    return status;
  }

  lastError = null;
  const httpServer = http.createServer((req, res) => {
    void handleRequest(req, res);
  });

  try {
    const boundPort = await tryListen(httpServer, preferredPort);
    server = httpServer;
    currentPort = boundPort;
    running = true;
    cachedUrls = await buildNetworkUrls(boundPort);

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      for (const client of sseClients) {
        try {
          client.write(': ping\n\n');
        } catch {
          sseClients.delete(client);
        }
      }
    }, 15000);
  } catch (err) {
    running = false;
    server = null;
    cachedUrls = [];
    lastError = err instanceof Error ? err.message : 'ไม่สามารถเปิดเซิร์ฟเวอร์รีโมทได้';
    try {
      httpServer.close();
    } catch {
      // Ignore cleanup errors
    }
  }

  const status = getRemoteStatus();
  emitStatusChange();
  return status;
}

export async function stopRemoteServer(): Promise<RemoteStatus> {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  disconnectAllSseClients();
  validTokens.clear();
  lastPreviewBuffer = null;
  lastPreviewAt = 0;

  const activeServer = server;
  server = null;
  running = false;
  cachedUrls = [];
  lastError = null;

  if (activeServer) {
    await new Promise<void>((resolve) => {
      activeServer.close(() => resolve());
    });
  }

  const status = getRemoteStatus();
  emitStatusChange();
  return status;
}

export function regenerateRemotePin(): RemoteStatus {
  currentPin = generatePin();
  validTokens.clear();
  disconnectAllSseClients('auth_reset');
  const status = getRemoteStatus();
  emitStatusChange();
  return status;
}

export function setRemoteRequirePin(nextRequirePin: boolean): RemoteStatus {
  requirePin = Boolean(nextRequirePin);
  if (requirePin) {
    validTokens.clear();
    disconnectAllSseClients('auth_reset');
  }
  const status = getRemoteStatus();
  emitStatusChange();
  return status;
}

export function broadcastRemoteState(
  state: unknown,
  outputStatus: { open: boolean; displayId: number | null }
): void {
  if (!running || sseClients.size === 0) return;

  const payload = JSON.stringify({
    type: 'snapshot',
    state,
    outputStatus,
    serverTime: Date.now(),
  });
  const frame = `data: ${payload}\n\n`;

  for (const client of sseClients) {
    try {
      client.write(frame);
    } catch {
      sseClients.delete(client);
    }
  }
}
