import { ipcMain } from 'electron';
import { spawn } from 'node:child_process';

function runGit(args: string[], cwd: string): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('git', args, { cwd, windowsHide: true });
    } catch {
      resolve({ code: -1, stdout: '', stderr: 'git indisponível' });
      return;
    }
    let out = '';
    let err = '';
    child.stdout.on('data', (b) => { out += b.toString('utf8'); });
    child.stderr.on('data', (b) => { err += b.toString('utf8'); });
    child.on('close', (code) => resolve({ code: code ?? -1, stdout: out, stderr: err }));
    child.on('error', () => resolve({ code: -1, stdout: '', stderr: 'git não encontrado' }));
  });
}

export interface GitInfo {
  isRepo: boolean;
  branch: string | null;
  changes: number;
}

export interface GitFile {
  path: string;
  /** Status no índice (staged). */
  index: string;
  /** Status na árvore de trabalho. */
  work: string;
}

async function getInfo(root: string): Promise<GitInfo> {
  const branchRes = await runGit(['rev-parse', '--abbrev-ref', 'HEAD'], root);
  if (branchRes.code !== 0) return { isRepo: false, branch: null, changes: 0 };
  const branch = branchRes.stdout.trim() || null;
  const statusRes = await runGit(['status', '--porcelain'], root);
  const changes = statusRes.stdout.split('\n').filter((l) => l.trim().length > 0).length;
  return { isRepo: true, branch, changes };
}

export function registerGitIpc() {
  ipcMain.handle('git:info', (_evt, root: string) => getInfo(root));

  ipcMain.handle('git:branches', async (_evt, root: string): Promise<string[]> => {
    const res = await runGit(['branch', '--format=%(refname:short)'], root);
    if (res.code !== 0) return [];
    return res.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
  });

  ipcMain.handle('git:checkout', async (_evt, root: string, branch: string) => {
    const res = await runGit(['checkout', branch], root);
    if (res.code !== 0) {
      const msg = (res.stderr || res.stdout).trim() || 'Falha ao trocar de branch.';
      return { ok: false as const, error: msg };
    }
    return { ok: true as const };
  });

  ipcMain.handle('git:status', async (_evt, root: string) => {
    const res = await runGit(['status', '--porcelain=v1', '--branch'], root);
    if (res.code !== 0) {
      return { isRepo: false, branch: null as string | null, ahead: 0, behind: 0, files: [] as GitFile[] };
    }
    let branch: string | null = null;
    let ahead = 0;
    let behind = 0;
    const files: GitFile[] = [];
    for (const line of res.stdout.split('\n')) {
      if (!line) continue;
      if (line.startsWith('## ')) {
        let head = line.slice(3);
        const sp = head.indexOf(' ');
        if (sp >= 0) head = head.slice(0, sp);
        branch = head.split('...')[0] || null;
        const am = line.match(/ahead (\d+)/);
        const bm = line.match(/behind (\d+)/);
        if (am) ahead = Number(am[1]);
        if (bm) behind = Number(bm[1]);
        continue;
      }
      const index = line[0];
      const work = line[1];
      let p = line.slice(3);
      if (p.includes(' -> ')) p = p.split(' -> ')[1];
      if (p.startsWith('"') && p.endsWith('"')) p = p.slice(1, -1);
      files.push({ path: p, index, work });
    }
    return { isRepo: true, branch, ahead, behind, files };
  });

  ipcMain.handle('git:stage', async (_evt, root: string, paths: string[]) => {
    if (!paths.length) return { ok: true as const };
    const res = await runGit(['add', '--', ...paths], root);
    if (res.code !== 0) return { ok: false as const, error: (res.stderr || res.stdout).trim() };
    return { ok: true as const };
  });

  ipcMain.handle('git:unstage', async (_evt, root: string, paths: string[]) => {
    if (!paths.length) return { ok: true as const };
    const res = await runGit(['reset', '-q', 'HEAD', '--', ...paths], root);
    if (res.code !== 0) return { ok: false as const, error: (res.stderr || res.stdout).trim() };
    return { ok: true as const };
  });

  ipcMain.handle('git:commit', async (_evt, root: string, message: string) => {
    const msg = message.trim();
    if (!msg) return { ok: false as const, error: 'Mensagem de commit vazia.' };
    const res = await runGit(['commit', '-m', msg], root);
    if (res.code !== 0) return { ok: false as const, error: (res.stderr || res.stdout).trim() || 'Falha no commit.' };
    return { ok: true as const };
  });

  ipcMain.handle('git:push', async (_evt, root: string) => {
    const res = await runGit(['push'], root);
    if (res.code !== 0) return { ok: false as const, error: (res.stderr || res.stdout).trim() || 'Falha no push.' };
    return { ok: true as const };
  });

  ipcMain.handle('git:pull', async (_evt, root: string) => {
    const res = await runGit(['pull'], root);
    if (res.code !== 0) return { ok: false as const, error: (res.stderr || res.stdout).trim() || 'Falha no pull.' };
    return { ok: true as const };
  });
}
