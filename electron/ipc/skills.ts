import { ipcMain } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';

// .claude/skills/<id>/SKILL.md — the canonical layout that Claude Code
// auto-discovers per project. We only ever touch this subtree.
const SKILLS_SUBDIR = '.claude/skills';

function sanitiseSkillId(id: string): string | null {
  // Allow lowercase ASCII letters, digits and hyphens. Reject anything
  // that could escape the skills folder (..,  /,  \, ...).
  if (!id || typeof id !== 'string') return null;
  if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(id)) return null;
  return id;
}

async function isDirectory(p: string): Promise<boolean> {
  try {
    const stat = await fs.stat(p);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

export function registerSkillsIpc() {
  ipcMain.handle('skills:install',
    async (_evt, projectPath: string, skillId: string, body: string) => {
      try {
        if (!await isDirectory(projectPath)) {
          return { ok: false, error: 'Caminho do projeto não existe.' };
        }
        const safeId = sanitiseSkillId(skillId);
        if (!safeId) return { ok: false, error: `ID de skill inválido: ${skillId}` };
        if (typeof body !== 'string' || body.length === 0) {
          return { ok: false, error: 'Conteúdo da skill vazio.' };
        }

        const skillDir = path.join(projectPath, SKILLS_SUBDIR, safeId);
        await fs.mkdir(skillDir, { recursive: true });
        await fs.writeFile(path.join(skillDir, 'SKILL.md'), body, 'utf8');
        return { ok: true as const };
      } catch (err) {
        return { ok: false, error: (err as Error).message };
      }
    });

  ipcMain.handle('skills:listInstalled', async (_evt, projectPath: string) => {
    try {
      if (!await isDirectory(projectPath)) return [];
      const skillsRoot = path.join(projectPath, SKILLS_SUBDIR);
      if (!await isDirectory(skillsRoot)) return [];
      const entries = await fs.readdir(skillsRoot, { withFileTypes: true });
      const installed: string[] = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const skillFile = path.join(skillsRoot, entry.name, 'SKILL.md');
        try {
          const stat = await fs.stat(skillFile);
          if (stat.isFile()) installed.push(entry.name);
        } catch { /* skip dirs without SKILL.md */ }
      }
      return installed;
    } catch {
      return [];
    }
  });

  ipcMain.handle('skills:uninstall', async (_evt, projectPath: string, skillId: string) => {
    try {
      if (!await isDirectory(projectPath)) {
        return { ok: false, error: 'Caminho do projeto não existe.' };
      }
      const safeId = sanitiseSkillId(skillId);
      if (!safeId) return { ok: false, error: `ID de skill inválido: ${skillId}` };

      const skillDir = path.join(projectPath, SKILLS_SUBDIR, safeId);
      if (!await isDirectory(skillDir)) {
        // Already gone — treat as success.
        return { ok: true as const };
      }
      await fs.rm(skillDir, { recursive: true, force: true });
      return { ok: true as const };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  });
}
