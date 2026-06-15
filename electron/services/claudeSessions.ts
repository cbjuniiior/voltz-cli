import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

export interface ClaudeSessionInfo {
  id: string;
  preview: string;
  mtimeMs: number;
}

export interface GlobalClaudeSession extends ClaudeSessionInfo {
  /** Diretório de trabalho da sessão (cwd gravado no transcript). */
  cwd: string | null;
  /** Nome amigável do projeto (basename do cwd). */
  projectName: string;
}

interface TranscriptLine {
  type?: string;
  summary?: string;
  cwd?: string;
  message?: { content?: unknown };
}

/** Como o Claude Code nomeia a pasta do projeto: não-alfanuméricos viram '-'. */
function encode(p: string): string {
  return p.replace(/[^a-zA-Z0-9]/g, '-');
}

/** Lê o início do .jsonl e extrai cwd + uma prévia (summary ou 1ª msg do user). */
async function readHead(file: string): Promise<{ cwd: string | null; preview: string }> {
  let cwd: string | null = null;
  let summary = '';
  let firstUser = '';
  try {
    const fh = await fs.open(file, 'r');
    const buf = Buffer.alloc(65536);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    await fh.close();
    const text = buf.subarray(0, bytesRead).toString('utf8');
    for (const line of text.split('\n')) {
      const s = line.trim();
      if (!s) continue;
      let obj: TranscriptLine;
      try { obj = JSON.parse(s) as TranscriptLine; } catch { continue; }
      if (!cwd && typeof obj.cwd === 'string') cwd = obj.cwd;
      if (!summary && obj.type === 'summary' && typeof obj.summary === 'string') summary = obj.summary;
      if (!firstUser && obj.type === 'user' && obj.message) {
        const c = obj.message.content;
        if (typeof c === 'string') firstUser = c;
        else if (Array.isArray(c)) {
          const t = (c as Array<{ text?: unknown }>).find((x) => typeof x?.text === 'string');
          if (t && typeof t.text === 'string') firstUser = t.text;
        }
      }
    }
  } catch { /* ignore */ }
  const preview = (summary || firstUser || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { cwd, preview };
}

const norm = (p: string) => p.replace(/[\\/]+$/, '').toLowerCase();

/** Acha a pasta de sessões do projeto em ~/.claude/projects. */
async function findProjectDir(base: string, dirs: string[], projectPath: string): Promise<string | null> {
  const raw = encode(projectPath);
  const lowerDrive = raw.charAt(0).toLowerCase() + raw.slice(1);
  const candidates = new Set([raw, lowerDrive]);
  let match = dirs.find((d) => candidates.has(d)) ?? null;
  if (!match) {
    const target = norm(projectPath);
    for (const d of dirs) {
      try {
        const files = (await fs.readdir(path.join(base, d))).filter((f) => f.endsWith('.jsonl'));
        if (!files.length) continue;
        const head = await readHead(path.join(base, d, files[0]));
        if (head.cwd && norm(head.cwd) === target) { match = d; break; }
      } catch { /* ignore */ }
    }
  }
  return match;
}

/** "claude-opus-4-8" → "Opus 4.8"; "claude-fable-5" → "Fable 5". */
function friendlyModel(id: string): string | null {
  const m = /claude-(opus|sonnet|haiku|fable)-(\d+)(?:[-.](\d+))?/i.exec(id);
  if (!m) return null;
  const fam = m[1][0].toUpperCase() + m[1].slice(1);
  const ver = m[3] ? `${m[2]}.${m[3]}` : m[2];
  return `${fam} ${ver}`;
}

/**
 * Modelo realmente em uso no projeto: lê o transcript da sessão mais recente e
 * pega o `message.model` da última mensagem do assistant. 100% confiável (é o
 * que o Claude gravou), ao contrário de parsear o banner do terminal.
 */
export async function getCurrentModel(projectPath: string, configDir?: string): Promise<string | null> {
  const base = path.join(configDir || path.join(os.homedir(), '.claude'), 'projects');
  let dirs: string[];
  try { dirs = await fs.readdir(base); } catch { return null; }
  const dir = await findProjectDir(base, dirs, projectPath);
  if (!dir) return null;

  let files: Array<{ f: string; mtimeMs: number }> = [];
  try {
    const names = (await fs.readdir(path.join(base, dir))).filter((f) => f.endsWith('.jsonl'));
    for (const f of names) {
      try { const st = await fs.stat(path.join(base, dir, f)); files.push({ f, mtimeMs: st.mtimeMs }); }
      catch { /* ignore */ }
    }
  } catch { return null; }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);

  // Procura nas 2 sessões mais recentes (da mais nova para a mais antiga).
  for (const { f } of files.slice(0, 2)) {
    try {
      const st = await fs.stat(path.join(base, dir, f));
      if (st.size > 25 * 1024 * 1024) continue;
      const text = await fs.readFile(path.join(base, dir, f), 'utf8');
      const lines = text.split('\n');
      for (let i = lines.length - 1; i >= 0; i--) {
        const s = lines[i].trim();
        if (!s || !s.includes('"model"')) continue;
        let obj: { model?: string; message?: { model?: string } };
        try { obj = JSON.parse(s); } catch { continue; }
        const id = obj.message?.model ?? obj.model;
        if (typeof id === 'string') {
          const label = friendlyModel(id);
          if (label) return label;
        }
      }
    } catch { /* ignore */ }
  }
  return null;
}

export interface UsageWindow {
  key: string;
  label: string;
  utilization: number;        // 0–100
  resetsAt: string | null;    // ISO 8601
}

export interface ClaudeUsage {
  ok: boolean;
  windows: UsageWindow[];
  extraUsage?: { enabled: boolean; utilization: number | null } | null;
  error?: string;
}

const USAGE_WINDOW_LABELS: Record<string, string> = {
  five_hour: 'Sessão · 5h',
  seven_day: 'Semanal · 7 dias',
  seven_day_opus: 'Semanal · Opus',
  seven_day_sonnet: 'Semanal · Sonnet',
};
// Ordem de exibição.
const USAGE_WINDOW_ORDER = ['five_hour', 'seven_day', 'seven_day_opus', 'seven_day_sonnet'];

/**
 * Uso real do plano (limites do Claude Max), buscado do mesmo endpoint OAuth que
 * o /status do Claude Code consome — janelas de 5h, 7 dias e 7 dias por modelo,
 * cada uma com % de utilização e horário de reset. Usa o token de
 * ~/.claude/.credentials.json.
 */
export async function getClaudeUsage(configDir?: string): Promise<ClaudeUsage> {
  const dir = configDir || path.join(os.homedir(), '.claude');
  let token: string | null = null;
  try {
    const credPath = path.join(dir, '.credentials.json');
    const raw = JSON.parse(await fs.readFile(credPath, 'utf8')) as {
      claudeAiOauth?: { accessToken?: string };
    };
    token = raw.claudeAiOauth?.accessToken ?? null;
  } catch { /* ignore */ }
  if (!token) return { ok: false, windows: [], error: 'sem-credenciais' };

  try {
    const res = await fetch('https://api.anthropic.com/api/oauth/usage', {
      headers: { Authorization: `Bearer ${token}`, 'anthropic-beta': 'oauth-2025-04-20' },
    });
    if (!res.ok) return { ok: false, windows: [], error: `http-${res.status}` };
    const data = await res.json() as Record<string, { utilization?: number; resets_at?: string | null } | null> & {
      extra_usage?: { is_enabled?: boolean; utilization?: number | null } | null;
    };

    const windows: UsageWindow[] = [];
    for (const key of USAGE_WINDOW_ORDER) {
      const w = data[key];
      if (w && typeof w.utilization === 'number') {
        windows.push({
          key,
          label: USAGE_WINDOW_LABELS[key] ?? key,
          utilization: w.utilization,
          resetsAt: w.resets_at ?? null,
        });
      }
    }

    const eu = data.extra_usage;
    const extraUsage = eu ? { enabled: !!eu.is_enabled, utilization: eu.utilization ?? null } : null;
    return { ok: true, windows, extraUsage };
  } catch (e) {
    return { ok: false, windows: [], error: (e as Error).message };
  }
}

export async function listClaudeSessions(projectPath: string): Promise<ClaudeSessionInfo[]> {
  const base = path.join(os.homedir(), '.claude', 'projects');
  let dirs: string[];
  try { dirs = await fs.readdir(base); } catch { return []; }

  // 1) Tenta casar pelo nome codificado (com e sem a letra do drive minúscula).
  const raw = encode(projectPath);
  const lowerDrive = raw.charAt(0).toLowerCase() + raw.slice(1);
  const candidates = new Set([raw, lowerDrive]);
  let matchDir = dirs.find((d) => candidates.has(d)) ?? null;

  // 2) Fallback: confirma lendo o cwd gravado dentro das sessões.
  if (!matchDir) {
    const target = norm(projectPath);
    for (const d of dirs) {
      const full = path.join(base, d);
      let files: string[];
      try { files = (await fs.readdir(full)).filter((f) => f.endsWith('.jsonl')); } catch { continue; }
      if (files.length === 0) continue;
      const head = await readHead(path.join(full, files[0]));
      if (head.cwd && norm(head.cwd) === target) { matchDir = d; break; }
    }
  }
  if (!matchDir) return [];

  const dirFull = path.join(base, matchDir);
  let files: string[];
  try { files = (await fs.readdir(dirFull)).filter((f) => f.endsWith('.jsonl')); } catch { return []; }

  const stats: ClaudeSessionInfo[] = [];
  for (const f of files) {
    try {
      const st = await fs.stat(path.join(dirFull, f));
      stats.push({ id: f.replace(/\.jsonl$/, ''), preview: '', mtimeMs: st.mtimeMs });
    } catch { /* ignore */ }
  }
  stats.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const top = stats.slice(0, 25);
  // Prévia só das mais recentes (evita ler tudo).
  for (const s of top) {
    s.preview = (await readHead(path.join(dirFull, `${s.id}.jsonl`))).preview;
  }
  return top;
}

/**
 * Lista as sessões mais recentes do Claude entre TODOS os projetos, ordenadas
 * por data (desc). Lê o head só das `limit` mais recentes para extrair
 * cwd + prévia. Alimenta o painel "Sessões" agrupado por tempo.
 */
export async function listAllClaudeSessions(limit = 60): Promise<GlobalClaudeSession[]> {
  const base = path.join(os.homedir(), '.claude', 'projects');
  let dirs: string[];
  try { dirs = await fs.readdir(base); } catch { return []; }

  // 1) Coleta (dir, arquivo, mtime) de todas as sessões — barato (só stat).
  const all: Array<{ dir: string; id: string; mtimeMs: number }> = [];
  for (const d of dirs) {
    const full = path.join(base, d);
    let files: string[];
    try { files = (await fs.readdir(full)).filter((f) => f.endsWith('.jsonl')); } catch { continue; }
    for (const f of files) {
      try {
        const st = await fs.stat(path.join(full, f));
        all.push({ dir: d, id: f.replace(/\.jsonl$/, ''), mtimeMs: st.mtimeMs });
      } catch { /* ignore */ }
    }
  }

  // 2) Ordena globalmente e lê o head só das `limit` mais recentes.
  all.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const top = all.slice(0, limit);

  const out: GlobalClaudeSession[] = [];
  for (const s of top) {
    const head = await readHead(path.join(base, s.dir, `${s.id}.jsonl`));
    const projectName = head.cwd
      ? (head.cwd.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).pop() ?? head.cwd)
      : 'Projeto desconhecido';
    out.push({ id: s.id, mtimeMs: s.mtimeMs, preview: head.preview, cwd: head.cwd, projectName });
  }
  return out;
}
