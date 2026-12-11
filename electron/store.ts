import { app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

function getStorePath(): string {
  return path.join(app.getPath('userData'), 'led-studio-state.json');
}

export function loadState(): unknown | null {
  try {
    const filePath = getStorePath();
    if (!fs.existsSync(filePath)) {
      return null;
    }
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as unknown;
  } catch (err) {
    console.error('[store] Failed to load persisted state:', err);
    return null;
  }
}

export function saveState(data: unknown): void {
  try {
    const filePath = getStorePath();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.error('[store] Failed to save persisted state:', err);
  }
}
