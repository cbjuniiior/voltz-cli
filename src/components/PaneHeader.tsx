import { useState, useRef, useEffect } from 'react';
import {
  Folder, History, Mic, MicOff, RotateCcw,
  X, MoreHorizontal, Star, Pencil,
  Palette, Check, ChevronRight, RotateCcw as ResetIcon,
  PanelTop, PanelBottom, PanelLeft, PanelRight,
  TerminalSquare, Globe, Columns2, Rows2, SplitSquareHorizontal,
  Loader2, Cpu, Gauge, Sparkles, UserRound, FolderTree,
} from 'lucide-react';
import { useAccountsStore } from '@/stores/claudeAccounts';
import { useClaudeStatusStore, type ClaudeStatus } from '@/stores/claudeStatus';
import type { PaneLeaf } from '@shared/types';
import type { SplitPosition } from '@/lib/layoutTree';
import { useWorkspaceStore } from '@/stores/workspace';
import { useSettingsStore } from '@/stores/settings';
import { useProjectCustomStore, selectCustom, DEFAULT_CUSTOM } from '@/stores/projectCustom';
import { getProjectColor } from '@/lib/projectColors';
import { TitleColorPopover } from './TitleColorPopover';
import { TERMINAL_THEMES, TERMINAL_THEME_GROUPS } from '@/lib/terminalThemes';
import { DevServerControl } from './DevServerControl';
import { ProjectEditPopover } from './ProjectEditPopover';
import { GitChip } from './GitChip';

interface Props {
  tabId: string;
  pane: PaneLeaf;
  onStartClaude: () => void;
  onResumeClaude: () => void;
  onResumeSession: (sessionId: string) => void;
  onToggleSpeech: () => void;
  onClearTerminal: () => void;
  hasTerminal: boolean;
  claudeRunning?: boolean;
  claudeModel?: string | null;
  accountId?: string;
  onSetAccount?: (accountId: string) => void;
  recording?: boolean;
  viewMode: 'terminal' | 'browser';
  onOpenBrowser: () => void;
  /** Torna a identidade do painel uma "alça" de arraste (reordenar painéis). */
  dragHandleProps?: {
    draggable: boolean;
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd: (e: React.DragEvent) => void;
  };
}

export function PaneHeader({
  tabId, pane, onStartClaude, onResumeClaude, onResumeSession, onToggleSpeech, onClearTerminal,
  hasTerminal, claudeRunning, claudeModel, accountId, onSetAccount, recording, viewMode, onOpenBrowser,
  dragHandleProps,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(false);
  const [editTitleOpen, setEditTitleOpen] = useState(false);
  const [splitOpen, setSplitOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLSpanElement>(null);
  const splitRef = useRef<HTMLDivElement>(null);
  const editAnchorRef = useRef<HTMLDivElement>(null);
  const splitPane = useWorkspaceStore((s) => s.splitPane);
  const splitPaneWith = useWorkspaceStore((s) => s.splitPaneWith);
  const closePane = useWorkspaceStore((s) => s.closePane);
  const updatePane = useWorkspaceStore((s) => s.updatePane);
  const toggleTreeFor = useWorkspaceStore((s) => s.toggleTreeFor);
  const treeHidden = useWorkspaceStore((s) => s.treeHidden);
  const treeProjectPath = useWorkspaceStore((s) => s.treeProject?.path ?? null);
  const treeActive = !treeHidden && !!pane.projectPath && treeProjectPath === pane.projectPath;
  const activeSkill = useClaudeStatusStore((s) => s.skillByPane[pane.id]);
  const liveStatus = useClaudeStatusStore((s) => s.byPane[pane.id]);

  function splitWith(orientation: 'horizontal' | 'vertical', mode: 'terminal' | 'browser') {
    splitPaneWith(tabId, pane.id, orientation, 'after', mode);
    setSplitOpen(false);
  }
  const toggleFavorite = useProjectCustomStore((s) => s.toggleFavorite);
  const defaultThemeId = useSettingsStore((s) => s.settings.terminalTheme);
  const activeThemeId = pane.terminalTheme ?? defaultThemeId;

  function doSplit(orientation: 'horizontal' | 'vertical', position: SplitPosition) {
    splitPane(tabId, pane.id, orientation, position);
    setMenuOpen(false);
    setThemeOpen(false);
  }

  const custom = useProjectCustomStore((s) =>
    pane.projectPath ? selectCustom(s.customs, pane.projectPath) : DEFAULT_CUSTOM
  );
  const autoColor = pane.projectName ? getProjectColor(pane.projectName) : null;
  // Cor por painel (customColor) tem prioridade sobre a cor do projeto.
  const accent = pane.customColor ?? custom.color ?? autoColor?.border ?? 'var(--accent)';
  const accentBadge = pane.customColor
    ? `${pane.customColor}26`
    : custom.color ? `${custom.color}26` : (autoColor?.badge ? `${autoColor.badge}26` : 'var(--accent-soft)');

  const displayName = pane.customTitle || pane.projectName || 'Sem projeto';
  const displayEmoji = custom.emoji;

  useEffect(() => {
    if (!menuOpen) return;
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [menuOpen]);

  useEffect(() => {
    if (!splitOpen) return;
    function onClick(e: MouseEvent) {
      if (splitRef.current && !splitRef.current.contains(e.target as Node)) setSplitOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [splitOpen]);

  return (
    <div className="flex flex-col border-b border-border-subtle bg-bg-surface">
      {/* ===== Linha 1 — identidade + ações ===== */}
      <div className="flex h-11 items-center gap-2.5 px-3">
      {/* ===== Identidade (alça de arraste para reordenar) ===== */}
      <div
        {...(dragHandleProps ?? {})}
        title={dragHandleProps ? 'Arraste para trocar a posição deste painel' : undefined}
        className={`flex min-w-0 flex-1 items-center gap-2.5 ${dragHandleProps ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
      <div
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px]"
        style={{
          background: accentBadge,
          color: accent,
          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${accent} 30%, transparent), 0 2px 8px -3px color-mix(in srgb, ${accent} 55%, transparent)`,
        }}
      >
        {displayEmoji
          ? <span className="text-[15px] leading-none">{displayEmoji}</span>
          : <Folder size={14} />}
      </div>

      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span
          ref={nameRef}
          onDoubleClick={() => setEditTitleOpen(true)}
          title="Duplo-clique para renomear e mudar a cor deste terminal"
          className="cursor-text truncate text-[13.5px] font-semibold tracking-[-0.01em] text-text-primary"
        >
          {displayName}
        </span>
        {editTitleOpen && nameRef.current && (
          <TitleColorPopover
            anchor={nameRef.current}
            initialTitle={pane.customTitle ?? ''}
            placeholder={pane.projectName ?? 'Terminal'}
            initialColor={pane.customColor ?? ''}
            onClose={() => setEditTitleOpen(false)}
            onSave={(title, color) => {
              updatePane(tabId, pane.id, {
                customTitle: title.trim() || undefined,
                customColor: color || undefined,
              });
              setEditTitleOpen(false);
            }}
          />
        )}
        {viewMode === 'terminal' && hasTerminal && (
          <StatusBadge status={liveStatus ?? (claudeRunning ? 'running' : undefined)} />
        )}
        {viewMode === 'terminal' && activeSkill && (
          <span
            title={`Skill em uso: ${activeSkill}`}
            className="flex shrink-0 items-center gap-1 rounded-full px-1.5 py-[3px] text-[9px] font-bold uppercase tracking-wider"
            style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Sparkles size={9} /> {activeSkill}
          </span>
        )}
      </div>
      </div>

      {/* ===== Ações ===== */}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {viewMode === 'terminal' && (
          <button
            onClick={onStartClaude}
            disabled={!hasTerminal}
            className="group flex h-7 items-center gap-1.5 rounded-lg px-3 text-[11.5px] font-semibold transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
            style={{
              background: 'linear-gradient(135deg, color-mix(in srgb, var(--accent) 88%, white 12%) 0%, var(--accent) 100%)',
              color: 'var(--accent-fg)',
              boxShadow: '0 2px 10px -3px color-mix(in srgb, var(--accent) 70%, transparent), inset 0 1px 0 0 rgba(255,255,255,0.15)',
            }}
            title="Iniciar Claude (nova sessão)"
          >
            <Sparkles size={12} className="transition-transform group-hover:rotate-12" />
            Claude
          </button>
        )}

        {viewMode === 'terminal' && (
          <div className="flex items-center gap-0.5 rounded-lg border border-border-subtle bg-bg-base/50 p-0.5 shadow-sm">
            {pane.projectPath && (
              <IconBtn
                onClick={() => toggleTreeFor(pane.projectPath!, pane.projectName ?? 'Projeto')}
                title="Mostrar/ocultar a árvore de arquivos deste projeto (Ctrl+B)"
                active={treeActive}
                activeColor="var(--accent)"
              >
                <FolderTree size={14} />
              </IconBtn>
            )}

            <ClaudeSessionsMenu
              projectPath={pane.projectPath}
              hasTerminal={!!hasTerminal}
              onContinue={onResumeClaude}
              onResume={onResumeSession}
              accountId={accountId}
            />

            {pane.projectPath && (
              <IconBtn onClick={onOpenBrowser} title="Abrir o Browser deste projeto ao lado (na URL do dev, se rodando)">
                <Globe size={14} />
              </IconBtn>
            )}

            {pane.projectPath && (
              <div className="relative" ref={splitRef}>
                <IconBtn
                  onClick={() => setSplitOpen((v) => !v)}
                  title="Dividir tela (terminal ou browser ao lado/abaixo)"
                  active={splitOpen}
                  activeColor="var(--accent)"
                >
                  <SplitSquareHorizontal size={14} />
                </IconBtn>
                {splitOpen && (
                  <div className="absolute right-0 top-full z-50 mt-1.5 w-60 overflow-hidden rounded-xl border border-border-default bg-bg-overlay shadow-lg">
                    <div className="px-3 pt-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Abrir ao lado / abaixo
                    </div>
                    {([
                      { mode: 'browser' as const, icon: <Globe size={13} />, label: 'Browser' },
                      { mode: 'terminal' as const, icon: <TerminalSquare size={13} />, label: 'Terminal' },
                    ]).map((s) => (
                      <div key={s.mode} className="flex items-center gap-1 px-2 py-1">
                        <span className="flex flex-1 items-center gap-2 px-1 text-[12px] text-text-secondary">
                          <span className="text-text-tertiary">{s.icon}</span>{s.label}
                        </span>
                        <button
                          onClick={() => splitWith('vertical', s.mode)}
                          title={`${s.label} ao lado`}
                          className="flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary"
                        >
                          <Columns2 size={13} />
                        </button>
                        <button
                          onClick={() => splitWith('horizontal', s.mode)}
                          title={`${s.label} abaixo`}
                          className="flex h-6 w-6 items-center justify-center rounded text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary"
                        >
                          <Rows2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <IconBtn onClick={onToggleSpeech} disabled={!hasTerminal}
              title={recording ? 'Parar gravação' : 'Ditar por voz (PT-BR)'}
              active={recording} activeColor="var(--danger)">
              {recording ? <MicOff size={14} className="claude-dot" /> : <Mic size={14} />}
            </IconBtn>

            <IconBtn onClick={onClearTerminal} title="Limpar terminal">
              <RotateCcw size={14} />
            </IconBtn>
          </div>
        )}

        <div className="relative" ref={menuRef}>
          <IconBtn onClick={() => setMenuOpen((v) => !v)} title="Mais opções">
            <MoreHorizontal size={14} />
          </IconBtn>

          {menuOpen && (
            <div className="absolute right-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-border-default bg-bg-overlay shadow-lg">
              {/* ===== Adicionar terminal — 4 direções ===== */}
              <div className="px-3 pt-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Adicionar terminal
              </div>
              <div className="grid grid-cols-2 gap-1 px-2 pb-2">
                <DirectionBtn
                  icon={<PanelTop size={14} />}
                  label="Acima"
                  onClick={() => doSplit('horizontal', 'before')}
                />
                <DirectionBtn
                  icon={<PanelBottom size={14} />}
                  label="Abaixo"
                  shortcut="Ctrl+Shift+_"
                  onClick={() => doSplit('horizontal', 'after')}
                />
                <DirectionBtn
                  icon={<PanelLeft size={14} />}
                  label="Esquerda"
                  onClick={() => doSplit('vertical', 'before')}
                />
                <DirectionBtn
                  icon={<PanelRight size={14} />}
                  label="Direita"
                  shortcut="Ctrl+Shift+\"
                  onClick={() => doSplit('vertical', 'after')}
                />
              </div>

              {/* ===== Projeto ===== */}
              {pane.projectPath && (
                <>
                  <div className="border-t border-border-subtle" />
                  <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Projeto
                  </div>
                  <MenuItem
                    icon={
                      <Star
                        size={13}
                        fill={custom.favorite ? 'currentColor' : 'none'}
                        style={{ color: custom.favorite ? 'var(--warning)' : undefined }}
                      />
                    }
                    label={custom.favorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                    onClick={() => {
                      if (pane.projectPath) void toggleFavorite(pane.projectPath);
                    }}
                  />
                  <div ref={editAnchorRef}>
                    <MenuItem
                      icon={<Pencil size={13} />}
                      label="Editar nome, cor e ícone"
                      onClick={() => {
                        setMenuOpen(false);
                        setThemeOpen(false);
                        setEditingProject(true);
                      }}
                    />
                  </div>
                </>
              )}

              {/* ===== Aparência (tema do terminal) ===== */}
              <div className="border-t border-border-subtle" />
              <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                Aparência
              </div>
              <button
                onClick={() => setThemeOpen((v) => !v)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-bg-hover"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Palette size={13} className="opacity-80" />
                <span className="flex-1 text-[12px]">Tema do terminal</span>
                <span className="truncate text-[10px] text-text-muted">
                  {TERMINAL_THEMES.find((t) => t.id === activeThemeId)?.label ?? 'Padrão'}
                </span>
                <ChevronRight
                  size={12}
                  className="transition-transform"
                  style={{ transform: themeOpen ? 'rotate(90deg)' : 'none' }}
                />
              </button>
              {themeOpen && (
                <div className="max-h-72 overflow-y-auto border-t border-border-subtle bg-bg-base/40">
                  {TERMINAL_THEME_GROUPS.map((group) => {
                    const items = TERMINAL_THEMES.filter((t) => t.group === group.id);
                    if (items.length === 0) return null;
                    return (
                      <div key={group.id}>
                        <div className="px-3 pt-2 pb-1 text-[9.5px] font-semibold uppercase tracking-wider text-text-muted">
                          {group.label}
                        </div>
                        {items.map((t) => {
                          const isActive = activeThemeId === t.id;
                          const [bg, fg, ac] = t.preview;
                          return (
                            <button
                              key={t.id}
                              onClick={() => {
                                updatePane(tabId, pane.id, { terminalTheme: t.id });
                                setMenuOpen(false);
                              }}
                              className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-bg-hover"
                            >
                              <span
                                className="flex h-5 w-7 shrink-0 items-center justify-center overflow-hidden rounded border border-border-subtle text-[8.5px] font-bold"
                                style={{ background: bg, color: fg }}
                              >
                                &gt;_
                                <span
                                  className="ml-0.5 inline-block h-1 w-1 rounded-full"
                                  style={{ background: ac }}
                                />
                              </span>
                              <span className="flex-1 truncate text-[11.5px] text-text-secondary">
                                {t.label}
                              </span>
                              {isActive && <Check size={11} className="shrink-0 text-accent" />}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  {pane.terminalTheme && (
                    <button
                      onClick={() => {
                        updatePane(tabId, pane.id, { terminalTheme: undefined });
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 border-t border-border-subtle px-3 py-2 text-left text-text-muted transition-colors hover:bg-bg-hover hover:text-text-secondary"
                    >
                      <ResetIcon size={11} />
                      <span className="text-[11px]">Usar tema padrão das configurações</span>
                    </button>
                  )}
                </div>
              )}

              {/* ===== Destrutivo ===== */}
              <div className="border-t border-border-subtle" />
              <MenuItem
                icon={<X size={13} />}
                label="Fechar terminal"
                shortcut="Ctrl+W"
                tone="danger"
                onClick={() => { closePane(tabId, pane.id); setMenuOpen(false); }}
              />
            </div>
          )}
          {editingProject && pane.projectPath && (editAnchorRef.current || menuRef.current) && (
            <ProjectEditPopover
              projectPath={pane.projectPath}
              projectName={pane.projectName ?? ''}
              anchor={(editAnchorRef.current ?? menuRef.current)!}
              onClose={() => setEditingProject(false)}
            />
          )}
        </div>
      </div>
      </div>

      {/* ===== Linha 2 — contexto (conta · modelo · git · dev) ===== */}
      {pane.projectPath && (
        <div
          className="flex h-10 items-center gap-2 border-t border-border-subtle px-3"
          style={{ background: 'linear-gradient(180deg, color-mix(in srgb, var(--bg-base) 35%, transparent) 0%, transparent 100%)' }}
        >
          {viewMode === 'terminal' && onSetAccount && (
            <AccountChip accountId={accountId} onSelect={onSetAccount} accent={accent} />
          )}
          {viewMode === 'terminal' && (
            <ModelUsageChip model={claudeModel ?? null} accent={accent} accountId={accountId} />
          )}
          {viewMode === 'terminal' && onSetAccount && (
            <span className="h-4 w-px shrink-0 bg-border-subtle" />
          )}
          <GitChip projectPath={pane.projectPath} />
          {viewMode === 'terminal' && (
            <DevServerControl projectPath={pane.projectPath} variant="header" accent={accent} />
          )}
        </div>
      )}
    </div>
  );
}

/** Pílula de status do terminal: "ativo" · "responder" (aguarda você) · "pronto". */
function StatusBadge({ status }: { status?: ClaudeStatus }) {
  if (status === 'running') {
    return (
      <span
        title="Claude trabalhando"
        className="flex shrink-0 items-center gap-1 rounded-full px-1.5 py-[3px] text-[9px] font-bold uppercase tracking-wider"
        style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
      >
        <span className="claude-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 6px var(--success)' }} />
        ativo
      </span>
    );
  }
  if (status === 'approval') {
    return (
      <span
        title="O Claude está aguardando sua confirmação"
        className="flex shrink-0 items-center gap-1 rounded-full px-1.5 py-[3px] text-[9px] font-bold uppercase tracking-wider"
        style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
      >
        <span className="claude-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--warning)', boxShadow: '0 0 6px var(--warning)' }} />
        responder
      </span>
    );
  }
  return (
    <span
      title="Terminal pronto"
      className="flex shrink-0 items-center gap-1 rounded-full px-1.5 py-[3px] text-[9px] font-semibold uppercase tracking-wider text-text-muted"
      style={{ background: 'var(--bg-active)' }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--text-disabled)' }} />
      pronto
    </span>
  );
}

function relTime(ms: number): string {
  const diff = Date.now() - ms;
  const m = Math.round(diff / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `${m}min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  return `${d}d`;
}

function ClaudeSessionsMenu({
  projectPath, hasTerminal, onContinue, onResume, accountId,
}: {
  projectPath: string | null;
  hasTerminal: boolean;
  onContinue: () => void;
  onResume: (sessionId: string) => void;
  accountId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [sessions, setSessions] = useState<Array<{ id: string; preview: string; mtimeMs: number }>>([]);
  const [loading, setLoading] = useState(false);
  // Config dir da conta deste terminal: as sessões ficam em <configDir>/projects,
  // então a busca (e o --resume) precisa olhar nessa conta, não só na ~/.claude.
  const configDir = useAccountsStore((s) => s.dirFor(accountId));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && projectPath) {
      setLoading(true);
      try {
        setSessions(await window.api.claude.sessions(projectPath, configDir || undefined));
      } finally {
        setLoading(false);
      }
    }
  }

  return (
    <div className="relative" ref={ref}>
      <IconBtn onClick={() => void toggle()} disabled={!hasTerminal} title="Histórico de sessões do Claude" active={open} activeColor="var(--accent)">
        <History size={14} />
      </IconBtn>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-80 overflow-hidden rounded-xl border border-border-default bg-bg-overlay shadow-lg">
          <button
            onClick={() => { onContinue(); setOpen(false); }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[12px] text-text-secondary transition-colors hover:bg-bg-hover"
          >
            <History size={13} className="text-accent" />
            Continuar última sessão
            <span className="ml-auto font-mono text-[10px] text-text-muted">--continue</span>
          </button>
          <div className="border-t border-border-subtle" />
          <div className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Sessões anteriores
          </div>
          <div className="max-h-72 overflow-y-auto pb-1.5">
            {loading && (
              <div className="flex items-center justify-center gap-1.5 px-3 py-3 text-[11px] text-text-muted">
                <Loader2 size={13} className="animate-spin" /> carregando…
              </div>
            )}
            {!loading && sessions.length === 0 && (
              <div className="px-3 py-3 text-center text-[11px] text-text-muted">Nenhuma sessão encontrada</div>
            )}
            {!loading && sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => { onResume(s.id); setOpen(false); }}
                className="flex w-full flex-col gap-0.5 px-3 py-1.5 text-left transition-colors hover:bg-bg-hover"
                title={s.id}
              >
                <div className="flex items-center gap-2">
                  <span className="flex-1 truncate text-[12px] text-text-secondary">{s.preview || '(sem prévia)'}</span>
                  <span className="shrink-0 text-[10px] text-text-muted">{relTime(s.mtimeMs)}</span>
                </div>
                <span className="truncate font-mono text-[9px] text-text-muted">{s.id.slice(0, 8)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AccountChip({
  accountId, onSelect, accent,
}: {
  accountId?: string;
  onSelect: (id: string) => void;
  accent: string;
}) {
  const accounts = useAccountsStore((s) => s.accounts);
  const defaultId = useAccountsStore((s) => s.defaultId);
  const identities = useAccountsStore((s) => s.identities);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Só faz sentido mostrar se há mais de uma conta.
  if (accounts.length < 2) return null;

  const current = accounts.find((a) => a.id === accountId)
    ?? accounts.find((a) => a.id === defaultId)
    ?? accounts[0];
  const currentIdent = current ? identities[current.id] : undefined;
  const label = current ? (currentIdent?.planLabel ?? current.label) : 'Conta';

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        title="Conta do Claude usada neste terminal"
        className="flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors hover:border-border-default"
        style={{ borderColor: open ? accent : 'var(--border-subtle)', background: 'var(--bg-base)', color: 'var(--text-secondary)' }}
      >
        <UserRound size={12} style={{ color: current?.color ?? accent }} />
        <span className="max-w-[120px] truncate">{label}</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-64 overflow-hidden rounded-xl border border-border-default bg-bg-overlay shadow-lg">
          <div className="px-3 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Conta neste terminal
          </div>
          {accounts.map((a) => {
            const ident = identities[a.id];
            const isCurrent = a.id === (current?.id);
            return (
              <button
                key={a.id}
                onClick={() => { onSelect(a.id); setOpen(false); }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-bg-hover"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md" style={{ background: a.color ? `color-mix(in srgb, ${a.color} 18%, transparent)` : 'var(--bg-active)' }}>
                  <UserRound size={12} style={{ color: a.color ?? 'var(--text-tertiary)' }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12px] font-medium text-text-secondary">{a.label}</span>
                  <span className="block truncate text-[10px] text-text-muted">
                    {ident?.connected
                      ? `${ident.planLabel ?? '—'}${ident.email ? ` · ${ident.email}` : ''}`
                      : 'não conectada'}
                  </span>
                </span>
                {isCurrent && <Check size={13} className="shrink-0 text-accent" />}
              </button>
            );
          })}
          <div className="border-t border-border-subtle px-3 py-2 text-[10px] text-text-muted">
            Gerencie as contas em <span className="font-semibold text-text-tertiary">Contas Claude</span> na barra lateral.
          </div>
        </div>
      )}
    </div>
  );
}

interface UsageWindow { key: string; label: string; utilization: number; resetsAt: string | null }
interface UsageData {
  ok: boolean;
  windows: UsageWindow[];
  extraUsage?: { enabled: boolean; utilization: number | null } | null;
  error?: string;
}

/** Cor da barra conforme a utilização. */
function barColor(util: number): string {
  if (util >= 95) return 'var(--danger)';
  if (util >= 80) return 'var(--warning)';
  return 'var(--info)';
}

/** "reseta em 36min" / "em 2h" / "em 4d". */
function fmtReset(resetsAt: string | null): string | null {
  if (!resetsAt) return null;
  const ms = new Date(resetsAt).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const min = Math.round(ms / 60_000);
  if (min < 60) return `reseta em ${min}min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `reseta em ${h}h`;
  const d = Math.round(h / 24);
  return `reseta em ${d}d`;
}

function ModelUsageChip({
  model, accent, accountId,
}: {
  model: string | null;
  accent: string;
  accountId?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const resolvedId = useAccountsStore((s) => s.accountFor(accountId)?.id ?? '');
  const usage = useAccountsStore((s) => (resolvedId ? s.usage[resolvedId] : undefined)) as UsageData | undefined;
  const loading = open && !usage;

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && resolvedId) void useAccountsStore.getState().refreshUsage(resolvedId);
  }

  const label = model ?? 'Claude';

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        onClick={() => void toggle()}
        title="Modelo em uso e consumo do Claude"
        className="flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors hover:border-border-default"
        style={{ borderColor: open ? accent : 'var(--border-subtle)', background: 'var(--bg-base)', color: 'var(--text-secondary)' }}
      >
        <Cpu size={12} style={{ color: accent }} />
        <span className="max-w-[140px] truncate">{label}</span>
        <Gauge size={11} className="opacity-50" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-xl border border-border-default bg-bg-overlay shadow-lg">
          {/* Modelo */}
          <div className="flex items-center gap-2 border-b border-border-subtle px-3 py-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)` }}>
              <Sparkles size={13} style={{ color: accent }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] font-semibold text-text-primary">{label}</div>
              <div className="text-[10px] text-text-muted">Modelo deste terminal</div>
            </div>
          </div>

          {loading && (
            <div className="flex items-center justify-center gap-1.5 px-3 py-4 text-[11px] text-text-muted">
              <Loader2 size={13} className="animate-spin" /> buscando uso…
            </div>
          )}

          {!loading && usage && !usage.ok && (
            <div className="px-3 py-3.5 text-[11px] leading-relaxed text-text-tertiary">
              Não consegui ler o uso do plano
              {usage.error ? <span className="text-text-muted"> ({usage.error})</span> : null}.
              <br />Faça login no Claude Code (rode <span className="font-mono text-text-tertiary">claude</span> uma vez).
            </div>
          )}

          {!loading && usage?.ok && (
            <div className="px-3 py-2.5">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-text-muted">Uso do plano</div>
              {usage.windows.length === 0 && (
                <p className="py-1 text-[11px] text-text-muted">Sem dados de uso.</p>
              )}
              {usage.windows.map((w) => (
                <UsageBar key={w.key} window={w} />
              ))}
              {usage.extraUsage?.enabled && typeof usage.extraUsage.utilization === 'number' && (
                <UsageBar
                  window={{ key: 'extra', label: 'Créditos extras', utilization: usage.extraUsage.utilization, resetsAt: null }}
                />
              )}
              <p className="mt-2 text-[9.5px] leading-relaxed text-text-muted">
                Limites reais do plano (mesmo dado do <span className="font-mono text-text-tertiary">/status</span>).
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function UsageBar({ window: w }: { window: UsageWindow }) {
  const color = barColor(w.utilization);
  const reset = fmtReset(w.resetsAt);
  const pct = Math.max(0, Math.min(100, w.utilization));
  return (
    <div className="py-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[12px] font-medium text-text-secondary">{w.label}</span>
        <span className="text-[12px] font-bold tabular-nums" style={{ color }}>{Math.round(w.utilization)}%</span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-active">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
      {reset && <div className="mt-0.5 text-[9.5px] text-text-muted">{reset}</div>}
    </div>
  );
}

function IconBtn({
  children, onClick, disabled, title, active, activeColor,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title: string;
  active?: boolean;
  activeColor?: string;
}) {
  const inactiveColor = 'var(--text-tertiary)';
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex h-7 w-7 items-center justify-center rounded-lg transition-all disabled:cursor-not-allowed disabled:opacity-25"
      style={{
        background: active ? `color-mix(in srgb, ${activeColor} 18%, transparent)` : 'transparent',
        color: active ? activeColor : inactiveColor,
        border: active ? `1px solid color-mix(in srgb, ${activeColor} 40%, transparent)` : '1px solid transparent',
      }}
      onMouseEnter={(e) => {
        if (disabled) return;
        if (!active) {
          e.currentTarget.style.background = 'var(--bg-hover)';
          e.currentTarget.style.color = 'var(--text-primary)';
        }
      }}
      onMouseLeave={(e) => {
        if (!active) {
          e.currentTarget.style.background = 'transparent';
          e.currentTarget.style.color = inactiveColor;
        }
      }}
    >
      {children}
    </button>
  );
}

function DirectionBtn({
  icon, label, shortcut, onClick,
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      title={shortcut ? `${label} · ${shortcut}` : label}
      className="flex items-center gap-2 rounded-lg border border-border-subtle bg-bg-base px-2.5 py-2 text-left transition-colors hover:border-border-default hover:bg-bg-hover"
    >
      <span className="text-text-tertiary">{icon}</span>
      <span className="flex-1 text-[11.5px] font-medium text-text-secondary">{label}</span>
    </button>
  );
}

function MenuItem({
  icon, label, shortcut, onClick, tone = 'default',
}: {
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  const color = tone === 'danger' ? 'var(--danger)' : 'var(--text-secondary)';
  const hoverBg = tone === 'danger' ? 'var(--danger-soft)' : 'var(--bg-hover)';
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors"
      style={{ color }}
      onMouseEnter={(e) => { e.currentTarget.style.background = hoverBg; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <span className="opacity-80">{icon}</span>
      <span className="flex-1 text-[12px]">{label}</span>
      {shortcut && (
        <span className="font-mono text-[10px] text-text-muted">{shortcut}</span>
      )}
    </button>
  );
}
