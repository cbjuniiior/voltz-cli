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
  // macOS/Linux: as opções de shell do Windows (pwsh/cmd) não existem aqui.
  // Como `pwsh` é o padrão das configs, tentá-lo no Mac mata o terminal na hora
  // ("[processo encerrado]"). Usamos sempre o shell de login do usuário com `-l`
  // — isso carrega o PATH dele (.zprofile/.zshrc), igual ao Terminal.app, e é o
  // que faz o `claude` ser encontrado quando o app é aberto pelo Finder/Dock.
  const sysShell = process.env.SHELL || '/bin/zsh';
  if (shell === 'bash') return { file: 'bash', args: ['-l'] };
  if (shell === 'cmd') return { file: '/bin/sh', args: ['-l'] };
  return { file: sysShell, args: ['-l'] };
}

export interface PtyCallbacks {
  onData: (id: string, data: string) => void;
  onExit: (id: string, code: number) => void;
}

/**
 * Remove as variáveis `npm_*` que o npm injeta quando o app é iniciado por
 * `npm run dev`/`npm start`. Sem isso o `npm_config_prefix` vaza para o shell
 * do terminal e o nvm reclama ("nvm is not compatible with npm_config_prefix").
 */
function cleanEnv(extra?: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    if (k.startsWith('npm_')) continue;
    env[k] = v;
  }
  return { ...env, ...(extra || {}) };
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
      env: cleanEnv(opts.env),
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
