import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import ffmpegStatic from 'ffmpeg-static';
import { configureDshowHardware } from './dshowComHelper';

export interface DshowDeviceInfo {
  name: string;
  alternativeName?: string;
}

export interface DshowSourceConfig {
  deviceName: string;
  crossbarPin: number;
  videoStandard: 'auto' | 'pal' | 'ntsc';
  deinterlace: boolean;
}

export interface DshowSessionStatus {
  status: 'stopped' | 'starting' | 'streaming' | 'error';
  error: string | null;
  streamUrl: string | null;
}

interface DshowSession {
  sourceId: string;
  config: DshowSourceConfig;
  configKey: string;
  proc: ChildProcess | null;
  clients: Set<http.ServerResponse>;
  status: 'stopped' | 'starting' | 'streaming' | 'error';
  error: string | null;
  lastFrame: Buffer | null;
  frameBuffer: Buffer;
  idleTimer: NodeJS.Timeout | null;
  lastStderrLines: string[];
  intentionallyStopped: boolean;
  retriedWithoutPin: boolean;
  startupTimer: NodeJS.Timeout | null;
  startupRetries: number;
  stoppingPromise: Promise<void> | null;
  generation: number;
}

const BOUNDARY = 'ledframe';
const IDLE_STOP_MS = 3000;
const FIRST_FRAME_TIMEOUT_MS = 5000;
const MAX_STARTUP_RETRIES = 5;
const RETRY_DELAY_MS = 500;
const STOP_WAIT_TIMEOUT_MS = 4000;
const DIALOG_TIMEOUT_MS = 45000;
const MAX_BUFFER_BYTES = 4 * 1024 * 1024;
const SOI_MARKER = Buffer.from([0xff, 0xd8]);
const EOI_MARKER = Buffer.from([0xff, 0xd9]);

let httpServer: http.Server | null = null;
let httpPort = 0;
let serverStartPromise: Promise<number> | null = null;
let activeDialogProc: ChildProcess | null = null;
const sessions = new Map<string, DshowSession>();

export function resolveFfmpegPath(): string {
  if (typeof ffmpegStatic === 'string' && ffmpegStatic.length > 0) {
    const unpacked = ffmpegStatic.replace('app.asar', 'app.asar.unpacked');
    if (fs.existsSync(unpacked)) {
      return unpacked;
    }
    if (fs.existsSync(ffmpegStatic)) {
      return ffmpegStatic;
    }
  }
  return 'ffmpeg';
}

const CAPTURE_CARD_PRIORITY_RE =
  /aver|polaris|volar|analog|capture|ezmaker|elgato|blackmagic|magewell|usb\s*video/i;

export function sanitizeDshowDeviceName(raw: string): string {
  return raw
    .trim()
    .replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')
    .trim();
}

function makeConfigKey(config: DshowSourceConfig): string {
  return JSON.stringify({
    deviceName: sanitizeDshowDeviceName(config.deviceName),
    crossbarPin: config.crossbarPin,
    videoStandard: config.videoStandard,
    deinterlace: Boolean(config.deinterlace),
  });
}

function makeStreamUrl(sourceId: string): string | null {
  if (!httpPort) return null;
  return `http://127.0.0.1:${httpPort}/stream/${encodeURIComponent(sourceId)}.mjpg`;
}

function formatDshowError(rawLines: string[], deviceName: string): string {
  const meaningfulLines = rawLines
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/\[swscaler @/i.test(l) && !/deprecated pixel format/i.test(l));
  const joined = meaningfulLines.join('\n');
  const lower = joined.toLowerCase();
  const detail = meaningfulLines.slice(-1)[0];

  if (lower.includes('could not find video device') || lower.includes('no such file or directory')) {
    return `ไม่พบอุปกรณ์ DirectShow "${deviceName}" — ตรวจสอบการเสียบ USB และไดรเวอร์${
      detail ? ` [${detail}]` : ''
    }`;
  }
  if (
    lower.includes('in use') ||
    lower.includes('could not run filter') ||
    lower.includes('error opening input')
  ) {
    return `ไม่สามารถเปิด "${deviceName}" (อาจถูกโปรแกรมอื่นใช้งานอยู่ หรือเลือก Pin Crossbar ไม่ตรง)${
      detail ? ` [${detail}]` : ''
    }`;
  }
  if (lower.includes('crossbar') || lower.includes('pin')) {
    return `ไม่สามารถเลือกขา Crossbar ที่กำหนดได้ — ลองเปลี่ยน Pin หรือเปิดหน้าต่าง Crossbar${
      detail ? ` [${detail}]` : ''
    }`;
  }

  return detail
    ? `เปิด "${deviceName}" ไม่สำเร็จ: ${detail}`
    : `ไม่สามารถรับสัญญาณภาพจาก "${deviceName}" ได้`;
}

export function parseDshowDeviceList(stderrText: string): DshowDeviceInfo[] {
  const lines = stderrText.split(/\r?\n/);
  const results: DshowDeviceInfo[] = [];
  const seenNames = new Set<string>();
  let inLegacyVideoSection = false;
  let lastEntryKept = false;
  let lastEntryWasNone = false;

  for (const line of lines) {
    if (/DirectShow video devices/i.test(line)) {
      inLegacyVideoSection = true;
      lastEntryKept = false;
      lastEntryWasNone = false;
      continue;
    }
    if (/DirectShow audio devices/i.test(line)) {
      inLegacyVideoSection = false;
      lastEntryKept = false;
      lastEntryWasNone = false;
      continue;
    }

    // FFmpeg v5+: [dshow @ ...] "Device Name" (video | audio | none | video, audio)
    const v5Match = line.match(/\]\s+"([^"]+)"\s+\(([^)]+)\)/i);
    if (v5Match) {
      const name = v5Match[1].trim();
      const kind = v5Match[2].toLowerCase().trim();
      const isVideoOrUnknown = kind.includes('video') || kind === 'none';

      if (isVideoOrUnknown && name && !seenNames.has(name)) {
        seenNames.add(name);
        results.push({ name });
        lastEntryKept = true;
        lastEntryWasNone = kind === 'none';
      } else {
        lastEntryKept = false;
        lastEntryWasNone = false;
      }
      continue;
    }

    // Alternative name line immediately following a kept device
    const altMatch = line.match(/Alternative name\s+"([^"]+)"/i);
    if (altMatch && lastEntryKept && results.length > 0) {
      const altName = altMatch[1].trim();
      // Filter out DirectShow Audio Input Category GUID (CLSID_AudioInputDeviceCategory) for (none) entries
      if (lastEntryWasNone && /33d9a762/i.test(altName)) {
        const removed = results.pop();
        if (removed) {
          seenNames.delete(removed.name);
        }
      } else if (!results[results.length - 1].alternativeName) {
        results[results.length - 1].alternativeName = altName;
      }
      lastEntryKept = false;
      lastEntryWasNone = false;
      continue;
    }

    // FFmpeg v4 legacy section parsing
    if (inLegacyVideoSection) {
      const legacyMatch = line.match(/\]\s+"([^"]+)"\s*$/);
      if (legacyMatch) {
        const name = legacyMatch[1].trim();
        if (name && !seenNames.has(name)) {
          seenNames.add(name);
          results.push({ name });
          lastEntryKept = true;
          lastEntryWasNone = false;
        }
        continue;
      }
    }

    lastEntryKept = false;
    lastEntryWasNone = false;
  }

  // Sort capture cards before built-in webcams while keeping relative order within each group
  return results
    .map((item, idx) => ({
      item,
      idx,
      priority: CAPTURE_CARD_PRIORITY_RE.test(item.name) ? 0 : 1,
    }))
    .sort((a, b) => a.priority - b.priority || a.idx - b.idx)
    .map((entry) => entry.item);
}

export function listDshowDevices(): Promise<DshowDeviceInfo[]> {
  return new Promise((resolve) => {
    const ffmpegPath = resolveFfmpegPath();
    let proc: ChildProcess;

    try {
      proc = spawn(
        ffmpegPath,
        ['-hide_banner', '-list_devices', 'true', '-f', 'dshow', '-i', 'dummy'],
        { windowsHide: true }
      );
    } catch {
      resolve([]);
      return;
    }

    let stderrText = '';
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      resolve(parseDshowDeviceList(stderrText));
    };

    const timeoutId = setTimeout(() => {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore kill error
      }
      finish();
    }, 8000);

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf-8');
    });
    proc.on('error', () => finish());
    proc.on('close', () => finish());
  });
}

function ensureHttpServer(): Promise<number> {
  if (httpServer && httpPort > 0) {
    return Promise.resolve(httpPort);
  }
  if (serverStartPromise) {
    return serverStartPromise;
  }

  serverStartPromise = new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const urlPath = (req.url ?? '/').split('?')[0];
      const match = urlPath.match(/^\/stream\/(.+)\.mjpg$/);
      if (!match) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }

      const sourceId = decodeURIComponent(match[1]);
      const session = sessions.get(sourceId);
      if (!session) {
        res.writeHead(404);
        res.end('Stream session not found');
        return;
      }

      res.writeHead(200, {
        'Content-Type': `multipart/x-mixed-replace; boundary=${BOUNDARY}`,
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        Pragma: 'no-cache',
        Connection: 'keep-alive',
      });

      if (session.idleTimer) {
        clearTimeout(session.idleTimer);
        session.idleTimer = null;
      }

      session.clients.add(res);

      if (session.lastFrame) {
        writeFrameToClient(res, session.lastFrame);
      }

      if (!session.proc && session.status !== 'starting' && session.config.deviceName.trim()) {
        void startFfmpegForSession(session);
      }

      req.on('close', () => {
        session.clients.delete(res);
        if (session.clients.size === 0 && !session.idleTimer) {
          session.idleTimer = setTimeout(() => {
            session.idleTimer = null;
            if (session.clients.size === 0) {
              void stopSessionProcess(session);
              session.status = 'stopped';
            }
          }, IDLE_STOP_MS);
        }
      });
    });

    srv.once('error', (err) => {
      serverStartPromise = null;
      reject(err);
    });

    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        serverStartPromise = null;
        reject(new Error('Failed to bind MJPEG server address'));
        return;
      }
      httpServer = srv;
      httpPort = addr.port;
      serverStartPromise = null;
      resolve(httpPort);
    });
  });

  return serverStartPromise;
}

function writeFrameToClient(res: http.ServerResponse, frame: Buffer): void {
  if (res.destroyed || res.writableEnded || res.writableNeedDrain) {
    return;
  }
  try {
    const header = Buffer.from(
      `--${BOUNDARY}\r\nContent-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`,
      'ascii'
    );
    const footer = Buffer.from('\r\n', 'ascii');
    res.write(Buffer.concat([header, frame, footer]));
  } catch {
    // Client socket closing
  }
}

function broadcastFrame(session: DshowSession, frame: Buffer): void {
  if (session.startupTimer) {
    clearTimeout(session.startupTimer);
    session.startupTimer = null;
  }
  session.startupRetries = 0;
  session.lastFrame = frame;
  session.status = 'streaming';
  session.error = null;
  for (const client of session.clients) {
    writeFrameToClient(client, frame);
  }
}

async function stopSessionProcess(session: DshowSession, forceImmediate = false): Promise<void> {
  session.generation += 1;
  if (session.startupTimer) {
    clearTimeout(session.startupTimer);
    session.startupTimer = null;
  }

  const proc = session.proc;
  session.proc = null;

  if (proc) {
    session.intentionallyStopped = true;
    const waitClose =
      proc.exitCode !== null
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            let settled = false;
            const done = () => {
              if (settled) return;
              settled = true;
              clearTimeout(hardTimeout);
              clearTimeout(graceTimer);
              resolve();
            };

            const hardTimeout = setTimeout(done, STOP_WAIT_TIMEOUT_MS);
            proc.once('close', done);
            proc.once('error', done);

            let graceTimer: NodeJS.Timeout | undefined;
            if (forceImmediate) {
              try {
                if (!proc.killed) proc.kill('SIGKILL');
              } catch {
                // Ignore
              }
            } else {
              try {
                if (proc.stdin && !proc.stdin.destroyed && proc.stdin.writable) {
                  proc.stdin.write('q\n');
                  proc.stdin.end();
                }
              } catch {
                // Ignore stdin write failure
              }
              graceTimer = setTimeout(() => {
                try {
                  if (proc.exitCode === null && !proc.killed) {
                    proc.kill('SIGKILL');
                  }
                } catch {
                  // Ignore
                }
              }, 450);
            }
          });

    const prevStop = session.stoppingPromise ?? Promise.resolve();
    const chained = prevStop
      .catch(() => {})
      .then(() => waitClose)
      .finally(() => {
        if (session.stoppingPromise === chained) {
          session.stoppingPromise = null;
        }
      });
    session.stoppingPromise = chained;
  }

  if (session.stoppingPromise) {
    await session.stoppingPromise;
  }
}

async function startFfmpegForSession(
  session: DshowSession,
  skipCrossbarPin = false,
  isRetry = false
): Promise<void> {
  session.status = 'starting';
  session.error = null;

  await stopSessionProcess(session, isRetry);

  const myGen = ++session.generation;

  if (!isRetry) {
    session.startupRetries = 0;
    if (!skipCrossbarPin) {
      session.retriedWithoutPin = false;
    }
  } else {
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }

  if (session.generation !== myGen || !sessions.has(session.sourceId)) {
    return;
  }

  const deviceName = sanitizeDshowDeviceName(session.config.deviceName);
  if (!deviceName) {
    session.status = 'error';
    session.error = 'ยังไม่ได้ระบุชื่ออุปกรณ์ DirectShow';
    return;
  }

  const hwCfg = await configureDshowHardware(
    deviceName,
    skipCrossbarPin ? -1 : session.config.crossbarPin,
    session.config.videoStandard
  );

  if (session.generation !== myGen || !sessions.has(session.sourceId)) {
    return;
  }

  const args: string[] = [
    '-hide_banner',
    '-loglevel',
    'warning',
    '-f',
    'dshow',
    '-rtbufsize',
    '128M',
  ];

  if (
    !hwCfg.configuredCrossbar &&
    !skipCrossbarPin &&
    Number.isFinite(session.config.crossbarPin) &&
    session.config.crossbarPin >= 0
  ) {
    args.push('-crossbar_video_input_pin_number', String(session.config.crossbarPin));
  }

  if (!hwCfg.configuredDecoder) {
    if (session.config.videoStandard === 'pal') {
      args.push('-video_size', '720x576', '-framerate', '25');
    } else if (session.config.videoStandard === 'ntsc') {
      args.push('-video_size', '720x480', '-framerate', '29.97');
    }
  }

  args.push('-i', `video=${deviceName}`);

  if (session.config.deinterlace) {
    args.push('-vf', 'yadif=0:-1:0');
  }

  args.push(
    '-an',
    '-f',
    'image2pipe',
    '-pix_fmt',
    'yuvj420p',
    '-vcodec',
    'mjpeg',
    '-q:v',
    '5',
    '-r',
    '25',
    'pipe:1'
  );

  session.frameBuffer = Buffer.alloc(0);
  session.lastStderrLines = [];
  session.status = 'starting';
  session.error = null;
  session.intentionallyStopped = false;

  const ffmpegPath = resolveFfmpegPath();
  let proc: ChildProcess;

  try {
    proc = spawn(ffmpegPath, args, { windowsHide: true });
  } catch (err) {
    session.status = 'error';
    session.error =
      err instanceof Error ? err.message : 'ไม่สามารถเริ่มการทำงานของ FFmpeg ได้';
    return;
  }

  session.proc = proc;

  session.startupTimer = setTimeout(() => {
    session.startupTimer = null;
    if (
      session.proc !== proc ||
      session.generation !== myGen ||
      session.lastFrame ||
      session.intentionallyStopped
    ) {
      return;
    }
    if (session.startupRetries < MAX_STARTUP_RETRIES) {
      session.startupRetries += 1;
      void startFfmpegForSession(session, skipCrossbarPin, true);
    } else {
      void stopSessionProcess(session, true);
      session.status = 'error';
      session.error = `การ์ด "${deviceName}" ไม่ส่งสัญญาณภาพออกมา (ลองถอดเสียบ USB ใหม่หรือตรวจการตั้งค่า Crossbar)`;
    }
  }, FIRST_FRAME_TIMEOUT_MS);

  proc.stdout?.on('data', (chunk: Buffer) => {
    if (session.proc !== proc || session.generation !== myGen) return;

    session.frameBuffer =
      session.frameBuffer.length > 0 ? Buffer.concat([session.frameBuffer, chunk]) : chunk;

    if (session.frameBuffer.length > MAX_BUFFER_BYTES) {
      session.frameBuffer = Buffer.alloc(0);
      return;
    }

    while (true) {
      const startIdx = session.frameBuffer.indexOf(SOI_MARKER);
      if (startIdx === -1) {
        session.frameBuffer = Buffer.alloc(0);
        break;
      }

      const endIdx = session.frameBuffer.indexOf(EOI_MARKER, startIdx + 2);
      if (endIdx === -1) {
        if (startIdx > 0) {
          session.frameBuffer = session.frameBuffer.subarray(startIdx);
        }
        break;
      }

      const frame = session.frameBuffer.subarray(startIdx, endIdx + 2);
      session.frameBuffer = session.frameBuffer.subarray(endIdx + 2);
      broadcastFrame(session, frame);
    }
  });

  proc.stderr?.on('data', (chunk: Buffer) => {
    const lines = chunk
      .toString('utf-8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 0) {
      session.lastStderrLines.push(...lines);
      if (session.lastStderrLines.length > 15) {
        session.lastStderrLines = session.lastStderrLines.slice(-15);
      }
    }
  });

  proc.on('error', (err) => {
    if (session.proc !== proc) return;
    if (session.startupTimer) {
      clearTimeout(session.startupTimer);
      session.startupTimer = null;
    }
    session.proc = null;
    session.status = 'error';
    session.error = `ไม่สามารถรัน FFmpeg ได้: ${err.message}`;
  });

  proc.on('close', () => {
    if (session.proc !== proc) return;
    if (session.startupTimer) {
      clearTimeout(session.startupTimer);
      session.startupTimer = null;
    }
    session.proc = null;
    if (!session.intentionallyStopped && session.clients.size > 0 && !session.lastFrame) {
      if (!skipCrossbarPin && session.config.crossbarPin >= 0 && !session.retriedWithoutPin) {
        session.retriedWithoutPin = true;
        void startFfmpegForSession(session, true, true);
        return;
      }
      if (session.startupRetries < MAX_STARTUP_RETRIES) {
        session.startupRetries += 1;
        void startFfmpegForSession(session, skipCrossbarPin, true);
        return;
      }
    }
    if (!session.intentionallyStopped && session.clients.size > 0) {
      session.status = 'error';
      session.error = formatDshowError(session.lastStderrLines, deviceName);
    } else if (session.intentionallyStopped) {
      session.status = 'stopped';
    }
  });
}

export async function ensureDshowStream(
  sourceId: string,
  config: DshowSourceConfig
): Promise<{ streamUrl: string; configKey: string }> {
  await ensureHttpServer();

  const configKey = makeConfigKey(config);
  let session = sessions.get(sourceId);

  if (!session) {
    session = {
      sourceId,
      config: { ...config },
      configKey,
      proc: null,
      clients: new Set(),
      status: 'starting',
      error: null,
      lastFrame: null,
      frameBuffer: Buffer.alloc(0),
      idleTimer: null,
      lastStderrLines: [],
      intentionallyStopped: false,
      retriedWithoutPin: false,
      startupTimer: null,
      startupRetries: 0,
      stoppingPromise: null,
      generation: 0,
    };
    sessions.set(sourceId, session);
    void startFfmpegForSession(session);
  } else {
    const changed = session.configKey !== configKey;
    session.config = { ...config };
    session.configKey = configKey;
    if (changed || session.status === 'error' || (!session.proc && session.status !== 'starting')) {
      session.lastFrame = null;
      void startFfmpegForSession(session);
    }
  }

  return {
    streamUrl: makeStreamUrl(sourceId) ?? '',
    configKey,
  };
}

export function stopDshowStream(sourceId: string): void {
  const session = sessions.get(sourceId);
  if (!session) return;
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
  void stopSessionProcess(session, true);
  for (const client of session.clients) {
    try {
      client.end();
    } catch {
      // Ignore
    }
  }
  session.clients.clear();
  sessions.delete(sourceId);
}

export function getDshowStatus(sourceId: string): DshowSessionStatus {
  const session = sessions.get(sourceId);
  if (!session) {
    return { status: 'stopped', error: null, streamUrl: null };
  }
  return {
    status: session.status,
    error: session.error,
    streamUrl: makeStreamUrl(sourceId),
  };
}

export async function openDshowDialog(
  sourceId: string,
  deviceName: string,
  dialogType: 'crossbar' | 'video'
): Promise<{ ok: boolean; error?: string }> {
  const cleanName = sanitizeDshowDeviceName(deviceName);
  if (!cleanName) {
    return { ok: false, error: 'กรุณาเลือกอุปกรณ์ก่อนเปิดหน้าต่างตั้งค่า' };
  }

  // Terminate any leftover dialog process before launching a new one
  if (activeDialogProc) {
    try {
      if (activeDialogProc.exitCode === null && !activeDialogProc.killed) {
        activeDialogProc.kill('SIGKILL');
      }
    } catch {
      // Ignore
    }
    activeDialogProc = null;
  }

  // Pause any active ffmpeg process holding the same capture device and wait for exit
  const pausedSessions: DshowSession[] = [];
  for (const s of sessions.values()) {
    if (
      (s.sourceId === sourceId || sanitizeDshowDeviceName(s.config.deviceName) === cleanName) &&
      (s.proc || s.status === 'starting')
    ) {
      pausedSessions.push(s);
    }
  }
  await Promise.all(pausedSessions.map((s) => stopSessionProcess(s)));
  await new Promise((r) => setTimeout(r, 300));

  const flag =
    dialogType === 'crossbar'
      ? '-show_video_crossbar_connection_dialog'
      : '-show_video_device_dialog';

  const result = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
    const ffmpegPath = resolveFfmpegPath();
    let proc: ChildProcess;

    try {
      proc = spawn(
        ffmpegPath,
        [
          '-hide_banner',
          '-f',
          'dshow',
          flag,
          'true',
          '-i',
          `video=${cleanName}`,
          '-t',
          '0.1',
          '-f',
          'null',
          '-',
        ],
        { windowsHide: true }
      );
      activeDialogProc = proc;
    } catch (err) {
      resolve({
        ok: false,
        error: err instanceof Error ? err.message : 'ไม่สามารถเปิดหน้าต่างตั้งค่าได้',
      });
      return;
    }

    let stderrText = '';
    const timeoutId = setTimeout(() => {
      if (activeDialogProc === proc) activeDialogProc = null;
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore
      }
      resolve({ ok: true });
    }, DIALOG_TIMEOUT_MS);

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrText += chunk.toString('utf-8');
    });

    proc.on('error', (err) => {
      clearTimeout(timeoutId);
      if (activeDialogProc === proc) activeDialogProc = null;
      resolve({ ok: false, error: err.message });
    });

    proc.on('close', (code) => {
      clearTimeout(timeoutId);
      if (activeDialogProc === proc) activeDialogProc = null;
      if (code !== 0 && /could not find|error/i.test(stderrText)) {
        resolve({ ok: false, error: stderrText.trim().split(/\r?\n/).slice(-1)[0] });
        return;
      }
      resolve({ ok: true });
    });
  });

  // Restart paused streams so live view resumes immediately after dialog closes
  for (const s of pausedSessions) {
    if (sessions.has(s.sourceId) && s.clients.size > 0) {
      s.startupRetries = 0;
      void startFfmpegForSession(s);
    }
  }

  return result;
}

export async function destroyAllDshowStreams(): Promise<void> {
  if (activeDialogProc) {
    try {
      if (activeDialogProc.exitCode === null && !activeDialogProc.killed) {
        activeDialogProc.kill('SIGKILL');
      }
    } catch {
      // Ignore
    }
    activeDialogProc = null;
  }
  await Promise.all(Array.from(sessions.values()).map((s) => stopSessionProcess(s, true)));
  for (const sourceId of Array.from(sessions.keys())) {
    stopDshowStream(sourceId);
  }
  const srv = httpServer;
  httpServer = null;
  httpPort = 0;
  serverStartPromise = null;

  if (srv) {
    await new Promise<void>((resolve) => {
      srv.close(() => resolve());
    });
  }
}
