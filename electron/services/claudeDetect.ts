import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { ClaudeDetectResult } from '../../shared/types';

const pExec = promisify(execFile);

async function whereClaude(): Promise<string | null> {
  if (process.platform !== 'win32') {
    try {
      const { stdout } = await pExec('which', ['claude']);
      const out = stdout.trim().split(/\r?\n/)[0];
      return out && fs.existsSync(out) ? out : null;
    } catch {
      return null;
    }
  }
  try {
    const { stdout } = await pExec('where.exe', ['claude']);
    const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      if (fs.existsSync(line)) return line;
    }
    return null;
  } catch {
    return null;
  }
}

function knownPaths(): string[] {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [
      path.join(home, '.local', 'bin', 'claude.exe'),   // instalador padrao Claude Code no Windows
      path.join(home, '.local', 'bin', 'claude'),
      path.join(localAppData, 'Programs', 'claude', 'claude.exe'),
      path.join(appData, 'npm', 'claude.cmd'),
      path.join(appData, 'npm', 'claude'),
      path.join(home, '.bun', 'bin', 'claude.exe'),
      path.join(home, '.bun', 'bin', 'claude'),
    ];
  }
  return [
    path.join(home, '.bun', 'bin', 'claude'),
    '/usr/local/bin/claude',
    '/opt/homebrew/bin/claude',
  ];
}

export async function detectClaude(): Promise<ClaudeDetectResult> {
  const fromWhere = await whereClaude();
  if (fromWhere) return { path: fromWhere, source: 'where' };

  for (const candidate of knownPaths()) {
    if (fs.existsSync(candidate)) {
      const lower = candidate.toLowerCase();
      const source = lower.includes('localappdata') || lower.includes('programs')
        ? 'localappdata'
        : lower.includes('npm')
        ? 'npm'
        : 'bun';
      return { path: candidate, source };
    }
  }
  return { path: null, source: 'none' };
}
