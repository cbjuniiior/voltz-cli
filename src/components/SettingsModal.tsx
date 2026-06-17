import { useEffect, useState } from 'react';
import { FolderPlus, Search, Trash2, X, Sun, Moon, Monitor as MonitorIcon, Check, RefreshCw } from 'lucide-react';
import { useSettingsStore } from '@/stores/settings';
import { useProjectsStore } from '@/stores/projects';
import { useUpdateStore } from '@/stores/update';
import type { ClaudeDetectResult, ShellKind, ThemeMode } from '@shared/types';
import { TERMINAL_THEMES, TERMINAL_THEME_GROUPS } from '@/lib/terminalThemes';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: Props) {
  const settings = useSettingsStore((s) => s.settings);
  const update = useSettingsStore((s) => s.update);
  const scan = useProjectsStore((s) => s.scan);
  const [detect, setDetect] = useState<ClaudeDetectResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void runDetect();
  }, [open]);

  async function runDetect() {
    setBusy(true);
    try {
      const r = await window.api.claude.detect();
      setDetect(r);
      if (!settings.claudePath && r.path) {
        await update({ claudePath: r.path });
      }
    } finally {
      setBusy(false);
    }
  }

  async function addRoot() {
    const folder = await window.api.dialog.pickFolder();
    if (!folder) return;
    if (settings.rootFolders.includes(folder)) return;
    const next = [...settings.rootFolders, folder];
    await update({ rootFolders: next });
    await scan(next);
  }

  async function removeRoot(p: string) {
    const next = settings.rootFolders.filter((r) => r !== p);
    await update({ rootFolders: next });
    await scan(next);
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border-subtle bg-bg-surface shadow-lg">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-4">
          <h2 className="text-base font-bold tracking-tight text-text-primary">Configurações</h2>
          <button
            onClick={onClose}
            className="rounded-md p-1.5 text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary"
            aria-label="Fechar"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 space-y-7 overflow-y-auto p-5">
          <Section label="Aparência" sublabel="Tema da interface">
            <div className="grid grid-cols-3 gap-2">
              <ThemeOption mode="system" current={settings.theme} onSelect={(m) => update({ theme: m })}>
                <MonitorIcon size={16} /> Sistema
              </ThemeOption>
              <ThemeOption mode="light" current={settings.theme} onSelect={(m) => update({ theme: m })}>
                <Sun size={16} /> Claro
              </ThemeOption>
              <ThemeOption mode="dark" current={settings.theme} onSelect={(m) => update({ theme: m })}>
                <Moon size={16} /> Escuro
              </ThemeOption>
            </div>
          </Section>

          <Section label="Pastas raiz de projetos" sublabel="O app lista subpastas (profundidade 1) de cada raiz.">
            <div className="space-y-1.5">
              {settings.rootFolders.length === 0 && (
                <div className="rounded-lg border border-dashed border-border-default px-4 py-4 text-center text-xs text-text-muted">
                  Nenhuma pasta cadastrada.
                </div>
              )}
              {settings.rootFolders.map((r) => (
                <div
                  key={r}
                  className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-xs"
                >
                  <span className="truncate text-text-primary" title={r}>{r}</span>
                  <button
                    onClick={() => removeRoot(r)}
                    className="ml-2 rounded p-1 text-text-muted transition-colors hover:bg-danger/10 hover:text-danger"
                    aria-label="Remover"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={addRoot}
              className="mt-2 flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-xs font-medium text-text-secondary transition-colors hover:border-accent hover:text-text-primary"
            >
              <FolderPlus size={13} /> Adicionar pasta raiz
            </button>
          </Section>

          <Section label="Claude CLI">
            <div className="mb-2 flex items-center gap-2 text-xs">
              <span className="text-text-muted">Detectado:</span>
              <code className="flex-1 truncate rounded-md border border-border-subtle bg-bg-base px-2 py-1 text-text-primary">
                {detect?.path || (busy ? 'detectando…' : 'não encontrado')}
              </code>
              <button
                onClick={() => void runDetect()}
                className="flex items-center gap-1 rounded-md border border-border-subtle bg-bg-base px-2.5 py-1 text-text-secondary transition-colors hover:border-accent hover:text-text-primary"
              >
                <Search size={11} /> Detectar
              </button>
            </div>
            <Field label="Caminho do binário (opcional)">
              <Input
                value={settings.claudePath ?? ''}
                onChange={(v) => update({ claudePath: v || null })}
                placeholder="C:\\Users\\…\\claude.exe"
              />
            </Field>
            <Field label="Comando alternativo (usado quando o caminho está vazio)">
              <Input
                value={settings.claudeCommand}
                onChange={(v) => update({ claudeCommand: v })}
                placeholder="claude  ou  bun x @anthropic-ai/claude-code"
              />
            </Field>
          </Section>

          <Section label="Terminal">
            <Field label="Shell padrão">
              <select
                value={settings.defaultShell}
                onChange={(e) => update({ defaultShell: e.target.value as ShellKind })}
                className="w-full rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-xs text-text-primary outline-none transition-colors focus:border-accent"
              >
                {window.api.app.platform === 'win32' ? (
                  <>
                    <option value="pwsh">PowerShell (Windows)</option>
                    <option value="cmd">cmd.exe</option>
                    <option value="bash">Bash (Git Bash / WSL)</option>
                  </>
                ) : (
                  <>
                    <option value="zsh">zsh (shell de login)</option>
                    <option value="bash">bash</option>
                  </>
                )}
              </select>
            </Field>
            <Field label={`Tamanho da fonte (${settings.fontSize}px)`}>
              <input
                type="range"
                min={10}
                max={20}
                value={settings.fontSize}
                onChange={(e) => update({ fontSize: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </Field>
            <Field label="Tema do terminal (padrão para novos terminais — cada pane pode trocar individualmente)">
              <TerminalThemePicker
                current={settings.terminalTheme}
                onSelect={(id) => update({ terminalTheme: id })}
              />
            </Field>
          </Section>

          <Section label="Notificações">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-bg-base px-3 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] font-medium text-text-primary">Avisar quando o Claude terminar</span>
                <span className="text-[10.5px] text-text-tertiary">
                  Mostra um indicador na aba e, se o app estiver em segundo plano, dispara notificação + som.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.notifyClaudeIdle}
                onChange={(e) => update({ notifyClaudeIdle: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </Section>

          <Section label="Dev server">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-bg-base px-3 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] font-medium text-text-primary">Abrir o Browser automaticamente</span>
                <span className="text-[10.5px] text-text-tertiary">
                  Quando o dev server expõe a URL, o painel troca para o Browser interno já navegando nela.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.autoOpenBrowserOnDev}
                onChange={(e) => update({ autoOpenBrowserOnDev: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
          </Section>

          <Section label="Editor de código">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-bg-base px-3 py-2.5">
              <div className="flex flex-col gap-0.5">
                <span className="text-[12px] font-medium text-text-primary">Auto-save</span>
                <span className="text-[10.5px] text-text-tertiary">
                  Salva o arquivo automaticamente {settings.editorAutoSaveDelayMs}ms depois de você parar de digitar.
                </span>
              </div>
              <input
                type="checkbox"
                checked={settings.editorAutoSave}
                onChange={(e) => update({ editorAutoSave: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
            </label>
            {settings.editorAutoSave && (
              <Field label={`Atraso do auto-save (${settings.editorAutoSaveDelayMs}ms)`}>
                <input
                  type="range"
                  min={300}
                  max={3000}
                  step={100}
                  value={settings.editorAutoSaveDelayMs}
                  onChange={(e) => update({ editorAutoSaveDelayMs: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]"
                />
              </Field>
            )}
          </Section>

          <Section label="Ditado por voz (Whisper)" sublabel={
            <>
              Compatível com qualquer endpoint OpenAI/Whisper.{' '}
              <span className="text-accent">Groq tem free tier generoso</span> em{' '}
              <code className="text-text-secondary">api.groq.com/openai/v1</code> — crie uma chave em{' '}
              <code className="text-text-secondary">console.groq.com</code>.
            </>
          }>
            <Field label="API key">
              <Input
                type="password"
                value={settings.whisperApiKey ?? ''}
                onChange={(v) => update({ whisperApiKey: v || null })}
                placeholder="gsk_…"
              />
            </Field>
            <Field label="Endpoint base">
              <Input
                value={settings.whisperApiBase}
                onChange={(v) => update({ whisperApiBase: v })}
                placeholder="https://api.groq.com/openai/v1"
              />
            </Field>
            <Field label="Modelo">
              <Input
                value={settings.whisperModel}
                onChange={(v) => update({ whisperModel: v })}
                placeholder="whisper-large-v3-turbo  ou  whisper-1"
              />
            </Field>
          </Section>

          <Section label="Atualizações" sublabel="O app verifica sozinho ao abrir e a cada 6h. Aqui você pode forçar uma checagem.">
            <UpdatesSettings />
          </Section>
        </div>

        <div className="flex justify-end gap-2 border-t border-border-subtle bg-bg-base px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg px-4 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}

function UpdatesSettings() {
  const appVersion = useUpdateStore((s) => s.appVersion);
  const status = useUpdateStore((s) => s.status);
  const check = useUpdateStore((s) => s.check);
  const install = useUpdateStore((s) => s.install);
  const simulate = useUpdateStore((s) => s.simulate);
  const [checking, setChecking] = useState(false);

  const label =
    status.state === 'checking' ? 'Verificando…'
      : status.state === 'downloading' ? `Baixando atualização… ${status.percent ?? 0}%`
      : status.state === 'ready' ? `Atualização ${status.version ? `v${status.version}` : ''} pronta`
      : status.state === 'error' ? 'Não foi possível verificar agora'
      : checking ? 'Verificando…'
      : 'Você está na versão mais recente';

  function onCheck() {
    setChecking(true);
    check();
    setTimeout(() => setChecking(false), 2500);
  }

  const working = checking || status.state === 'checking' || status.state === 'downloading';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between rounded-lg border border-border-subtle bg-bg-base px-3 py-2.5">
        <div className="flex flex-col gap-0.5">
          <span className="text-[12px] font-medium text-text-primary">
            Voltz CLI {appVersion ? `v${appVersion}` : ''}
          </span>
          <span className="text-[10.5px] text-text-tertiary">{label}</span>
        </div>
        {status.state === 'ready' ? (
          <button
            onClick={install}
            className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[11.5px] font-semibold"
            style={{ background: 'var(--accent)', color: 'var(--accent-fg, #fff)' }}
          >
            <RefreshCw size={12} /> Reiniciar para atualizar
          </button>
        ) : (
          <button
            onClick={onCheck}
            disabled={working}
            className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-base px-2.5 py-1.5 text-[11.5px] font-medium text-text-secondary transition-colors hover:border-accent hover:text-text-primary disabled:opacity-50"
          >
            <RefreshCw size={12} className={working ? 'animate-spin' : ''} /> Verificar
          </button>
        )}
      </div>
      {import.meta.env.DEV && (
        <button
          onClick={simulate}
          className="text-[10px] text-text-muted underline-offset-2 hover:text-accent hover:underline"
        >
          Pré-visualizar banner (dev)
        </button>
      )}
    </div>
  );
}

function Section({
  label, sublabel, children,
}: {
  label: string;
  sublabel?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-1 text-[11px] font-bold uppercase tracking-[0.1em] text-text-muted">
        {label}
      </h3>
      {sublabel && <p className="mb-3 text-[11px] text-text-tertiary">{sublabel}</p>}
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium text-text-tertiary">{label}</label>
      {children}
    </div>
  );
}

function Input({
  value, onChange, placeholder, type = 'text',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-border-subtle bg-bg-base px-3 py-2 text-xs text-text-primary outline-none transition-colors focus:border-accent"
    />
  );
}

function TerminalThemePicker({
  current, onSelect,
}: {
  current: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      {TERMINAL_THEME_GROUPS.map((group) => {
        const items = TERMINAL_THEMES.filter((t) => t.group === group.id);
        if (items.length === 0) return null;
        return (
          <div key={group.id}>
            <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              {group.label}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {items.map((t) => {
                const active = current === t.id;
                const [bg, fg, ac] = t.preview;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelect(t.id)}
                    className="group flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors"
                    style={{
                      background: active ? 'var(--bg-active)' : 'var(--bg-base)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className="flex h-7 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border-subtle text-[10px] font-bold"
                      style={{ background: bg, color: fg }}
                      title={t.id}
                    >
                      <span className="opacity-80">&gt;_</span>
                      <span
                        className="ml-1 inline-block h-1.5 w-1.5 rounded-full"
                        style={{ background: ac }}
                      />
                    </span>
                    <span className="flex-1 truncate text-[11.5px] font-medium text-text-primary">
                      {t.label}
                    </span>
                    {active && <Check size={13} className="shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ThemeOption({
  mode, current, onSelect, children,
}: {
  mode: ThemeMode;
  current: ThemeMode;
  onSelect: (m: ThemeMode) => void;
  children: React.ReactNode;
}) {
  const active = mode === current;
  return (
    <button
      onClick={() => onSelect(mode)}
      className="flex flex-col items-center gap-2 rounded-lg border px-3 py-3 text-xs font-medium transition-all"
      style={{
        background: active ? 'var(--accent-soft)' : 'var(--bg-base)',
        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
        color: active ? 'var(--accent)' : 'var(--text-secondary)',
      }}
    >
      {children}
    </button>
  );
}
