import * as nodePty from '@homebridge/node-pty-prebuilt-multiarch';
import type { IPty } from '@homebridge/node-pty-prebuilt-multiarch';
import type { PtyCreateOptions, ShellKind } from '../../shared/types';

export interface ManagedPty {
  id: string;
  pty: IPty;
}

const ptys = new Map<string, ManagedPty>();

function shellExecutable(shell: ShellKind): { file: string; args: string[] } {
  if (process.platform === 'win32') {
    if (shell === 'cmd') return { file: 'cmd.exe', args: [] };
    if (shell === 'bash') return { file: 'bash.exe', args: ['-l'] };
    return { file: 'powershell.exe', args: ['-NoLogo'] };
  }
  if (shell === 'cmd') return { file: 'sh', args: [] };
  if (shell === 'pwsh') return { file: 'pwsh', args: ['-NoLogo'] };
  return { file: process.env.SHELL || 'bash', args: [] };
}

export interface PtyCallbacks {
  onData: (id: string, data: string) => void;
  onExit: (id: string, code: number) => void;
}

export function createPty(opts: PtyCreateOptions, cb: PtyCallbacks): { ok: true } | { ok: false; error: string } {
  if (ptys.has(opts.id)) return { ok: false, error: `pty ${opts.id} ja existe` };
  const { file, args } = shellExecutable(opts.shell);
  try {
    const pty = nodePty.spawn(file, args, {
      name: 'xterm-256color',
      cols: Math.max(20, opts.cols | 0),
      rows: Math.max(5, opts.rows | 0),
      cwd: opts.cwd,
      env: { ...process.env, ...(opts.env || {}) } as Record<string, string>,
    });

    pty.onData((data) => cb.onData(opts.id, data));
    pty.onExit(({ exitCode }) => {
      ptys.delete(opts.id);
      cb.onExit(opts.id, exitCode);
    });

    ptys.set(opts.id, { id: opts.id, pty });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export function writePty(id: string, data: string) {
  const m = ptys.get(id);
  if (!m) return;
  m.pty.write(data);
}

export function resizePty(id: string, cols: number, rows: number) {
  const m = ptys.get(id);
  if (!m) return;
  try {
    m.pty.resize(Math.max(20, cols | 0), Math.max(5, rows | 0));
  } catch {
    /* ignore */
  }
}

export function killPty(id: string) {
  const m = ptys.get(id);
  if (!m) return;
  try {
    m.pty.kill();
  } catch {
    /* ignore */
  }
  ptys.delete(id);
}

export function killAllPtys() {
  for (const id of [...ptys.keys()]) killPty(id);
}
