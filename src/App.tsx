import { useEffect, useState, useRef } from 'react';
import { Command, X, Plus, LayoutGrid, PanelLeft, PanelLeftClose, PanelRight, PanelRightClose, GitBranch, Globe, Loader2, Sparkles, ListChecks, Workflow } from 'lucide-react';
import { ActivityBar, type Activity } from './components/ActivityBar';
import { Sidebar } from './components/Sidebar';
import { ServersPane } from './components/ServersPane';
import { GitPane } from './components/GitPane';
import { SkillsPane } from './components/SkillsPane';
import { SessionsPane } from './components/SessionsPane';
import { AccountsPane } from './components/AccountsPane';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { TasksView, TasksPipPlaceholder } from './components/TasksPane';
import { TitleColorPopover } from './components/TitleColorPopover';
import { HomePane } from './components/HomePane';
import { QuickOpenModal } from './components/QuickOpenModal';
import { SearchModal } from './components/SearchModal';
import { WorkspaceProfiles } from './components/WorkspaceProfiles';
import { StatusOverview } from './components/StatusOverview';
import { InspectorDock } from './components/InspectorDock';
import { QuickTaskModal } from './components/QuickTaskModal';
import { Workspace } from './components/Workspace';
import { TerminalSwitcher, type SwitchItem } from './components/TerminalSwitcher';
import { Dashboard } from './components/Dashboard';
import { SettingsModal } from './components/SettingsModal';
import { CommandPalette } from './components/CommandPalette';
import { ToastContainer } from './components/ToastContainer';
import { UpdateBanner } from './components/UpdateBanner';
import { LayoutPickerModal, type LayoutId } from './components/LayoutPickerModal';
import { useSettingsStore } from './stores/settings';
import { useWorkspaceStore } from './stores/workspace';
import { useProjectsStore } from './stores/projects';
import { useEditorStore } from './stores/editor';
import { useTasksStore, todayKey } from './stores/tasks';
import { useAttentionStore } from './stores/attention';
import { useWorkspaceProfilesStore } from './stores/workspaceProfiles';
import { useAccountsStore } from './stores/claudeAccounts';
import { useAppUsageStore, startAppUsageTracking } from './stores/appUsage';
import { useGitStore, selectGit } from './stores/git';
import { useClaudeStatusStore, type ClaudeStatus } from './stores/claudeStatus';
import { ensureNotifyPermission, notifySystem } from './lib/notify';
import { usePomodoroStore } from './stores/pomodoro';
import { useProjectCustomStore, selectCustom, DEFAULT_CUSTOM } from './stores/projectCustom';
import { useDevServersStore } from './stores/devServers';
import { useUpdateStore } from './stores/update';
import { applyTheme, watchSystemTheme } from './lib/theme';
import { collectLeaves } from './lib/layoutTree';
import { getProjectColor } from './lib/projectColors';
import type { PaneNode } from '@shared/types';

/** Dispara o fim de cada fase do Pomodoro (beep + notificação), mesmo quando o
 *  painel de Tarefas não está visível. */
function usePomodoroDriver() {
  useEffect(() => {
    const id = setInterval(() => {
      const s = usePomodoroStore.getState();
      if (s.running && s.endsAt && Date.now() >= s.endsAt) {
        const wasFocus = s.phase === 'focus';
        s.complete();
        notifySystem(
          wasFocus ? 'Pomodoro · hora da pausa ☕' : 'Pomodoro · hora de focar 🍅',
          wasFocus ? 'Sessão de foco concluída.' : 'Pausa encerrada.',
        );
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);
}

export function App() {
  usePomodoroDriver();
  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const loadSettings = useSettingsStore((s) => s.load);
  const loadCustoms = useProjectCustomStore((s) => s.load);
  const settings = useSettingsStore((s) => s.settings);

  const wsLoaded = useWorkspaceStore((s) => s.loaded);
  const loadWorkspace = useWorkspaceStore((s) => s.load);
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const setActiveTab = useWorkspaceStore((s) => s.setActiveTab);
  const rawCloseTab = useWorkspaceStore((s) => s.closeTab);
  const closeTab = (tabId: string) => {
    const editor = useEditorStore.getState();
    if (editor.hasAnyDirty(tabId)) {
      const ok = window.confirm('Essa aba tem arquivos não salvos. Fechar mesmo assim?');
      if (!ok) return;
    }
    editor.closeAllForTab(tabId);
    rawCloseTab(tabId);
  };
  const newTab = useWorkspaceStore((s) => s.newTab);
  const splitPane = useWorkspaceStore((s) => s.splitPane);
  const closePane = useWorkspaceStore((s) => s.closePane);
  const newTabWithLayout = useWorkspaceStore((s) => s.newTabWithLayout);
  const customs = useProjectCustomStore((s) => s.customs);

  const scan = useProjectsStore((s) => s.scan);

  const [activity, setActivity] = useState<Activity>('home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const stored = Number(localStorage.getItem('voltz:sidebarWidth'));
    return Number.isFinite(stored) && stored >= 200 ? Math.min(stored, 600) : 280;
  });
  useEffect(() => { localStorage.setItem('voltz:sidebarWidth', String(sidebarWidth)); }, [sidebarWidth]);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() => localStorage.getItem('voltz:inspectorOpen') === '1');
  useEffect(() => { localStorage.setItem('voltz:inspectorOpen', inspectorOpen ? '1' : '0'); }, [inspectorOpen]);
  const [inspectorWidth, setInspectorWidth] = useState<number>(() => {
    const stored = Number(localStorage.getItem('voltz:inspectorWidth'));
    return Number.isFinite(stored) && stored >= 240 ? Math.min(stored, 520) : 320;
  });
  useEffect(() => { localStorage.setItem('voltz:inspectorWidth', String(inspectorWidth)); }, [inspectorWidth]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [layoutPickerOpen, setLayoutPickerOpen] = useState(false);
  const [claudePath, setClaudePath] = useState<string | null>(null);
  const [tasksPipOpen, setTasksPipOpen] = useState(false);
  const [switcher, setSwitcher] = useState<{ items: SwitchItem[]; idx: number } | null>(null);
  const switcherRef = useRef<{ items: SwitchItem[]; idx: number } | null>(null);
  switcherRef.current = switcher;
  const setActivePane = useWorkspaceStore((s) => s.setActivePane);
  const initialOpenRef = useRef(false);

  function openTasksPip() {
    void window.api.pip.openTasks();
    setTasksPipOpen(true);
  }
  function closeTasksPip() {
    void window.api.pip.closeTasks();
    setTasksPipOpen(false);
  }

  // Sincroniza o placeholder quando a janela flutuante é fechada pelo "X".
  useEffect(() => window.api.pip.onClosed(() => setTasksPipOpen(false)), []);

  // Ao voltar o foco para a janela, limpa o aviso da aba ativa.
  useEffect(() => {
    function onFocus() {
      const id = useWorkspaceStore.getState().activeTabId;
      if (id) useAttentionStore.getState().clear(id);
    }
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // Abrir projeto solicitado pela janela flutuante de Tarefas.
  useEffect(() => window.api.pip.onOpenProject((name, path) => {
    useWorkspaceStore.getState().openProjectInNewTab(name, path);
  }), []);

  useEffect(() => {
    void loadSettings();
    void loadWorkspace();
    void loadCustoms();
    void useEditorStore.getState().load();
    void useTasksStore.getState().load();
    void useWorkspaceProfilesStore.getState().load();
    void useAccountsStore.getState().load();
    void useAppUsageStore.getState().load();
    useUpdateStore.getState().init();
    ensureNotifyPermission();
    const unbind = useDevServersStore.getState().bind();
    // Wire the file watcher's events into the editor store so open buffers
    // get a "modified externally" marker when something edits the file.
    const offWatch = window.api.files.onWatchEvent((evt) => {
      if (evt.event === 'change') {
        useEditorStore.getState().noteExternalChange(evt.path);
      } else if (evt.event === 'unlink') {
        useEditorStore.getState().noteExternalChange(evt.path);
      }
    });
    return () => { unbind(); offWatch(); };
  }, [loadSettings, loadWorkspace, loadCustoms]);

  // Rastreia o tempo de app aberto (alimenta a dashboard do Home).
  useEffect(() => startAppUsageTracking(), []);

  // Theme application
  useEffect(() => {
    if (!settingsLoaded) return;
    applyTheme(settings.theme);
    if (settings.theme !== 'system') return;
    return watchSystemTheme(() => applyTheme('system'));
  }, [settingsLoaded, settings.theme]);

  useEffect(() => {
    if (!settingsLoaded) return;
    if (settings.rootFolders.length === 0 && !initialOpenRef.current) {
      setSettingsOpen(true);
      initialOpenRef.current = true;
    }
    if (!settings.claudePath) {
      void window.api.claude.detect().then((r) => {
        if (r.path) {
          setClaudePath(r.path);
          void useSettingsStore.getState().update({ claudePath: r.path });
        }
      });
    } else {
      setClaudePath(settings.claudePath);
    }
    void scan(settings.rootFolders);
  }, [settingsLoaded, settings.rootFolders, settings.claudePath, scan]);

  // Bulletproof shortcuts via Electron main-process before-input-event.
  useEffect(() => {
    const off = window.api.shortcuts.onInvoke((action) => {
      const tab = tabs.find((t) => t.id === activeTabId);
      switch (action) {
        case 'palette:toggle':
          setPaletteOpen((v) => !v);
          break;
        case 'quickopen:toggle':
          setQuickOpen((v) => !v);
          break;
        case 'search:toggle':
          setSearchOpen((v) => !v);
          break;
        case 'task:quickAdd':
          setQuickTaskOpen(true);
          break;
        case 'workspace:newTab':
          newTab('Novo');
          break;
        case 'settings:open':
          setSettingsOpen(true);
          break;
        case 'workspace:splitVertical':
          if (tab) {
            const id = findFirstLeafId(tab.root);
            if (id) splitPane(tab.id, id, 'vertical');
          }
          break;
        case 'workspace:splitHorizontal':
          if (tab) {
            const id = findFirstLeafId(tab.root);
            if (id) splitPane(tab.id, id, 'horizontal');
          }
          break;
        default:
          if (action.startsWith('goToTab:')) {
            const n = Number(action.slice('goToTab:'.length));
            const target = tabs[n];
            if (target) setActiveTab(target.id);
          }
          break;
      }
    });
    return off;
  }, [tabs, activeTabId, newTab, splitPane, setActiveTab]);

  // ===== Ctrl+Tab: switcher rápido entre terminais abertos =====
  function buildSwitchItems(): SwitchItem[] {
    const byPane = useClaudeStatusStore.getState().byPane;
    return useWorkspaceStore.getState().tabs.flatMap((t) =>
      collectLeaves(t.root)
        .filter((l) => l.projectPath || l.projectName || l.terminalId)
        .map((l) => ({
          tabId: t.id,
          paneId: l.id,
          title: l.customTitle || l.projectName || l.title || 'Terminal',
          project: l.projectPath ?? null,
          status: byPane[l.id],
        })),
    );
  }
  function pickSwitch(i: number) {
    setSwitcher((s) => (s ? { ...s, idx: i } : s));
  }
  function commitSwitch() {
    const s = switcherRef.current;
    if (!s) return;
    const it = s.items[s.idx];
    if (it) { setActiveTab(it.tabId); setActivePane(it.tabId, it.paneId); }
    setSwitcher(null);
  }
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        setSwitcher((s) => {
          if (!s) {
            const items = buildSwitchItems();
            if (items.length <= 1) return null;
            // começa no PRÓXIMO terminal (como Alt+Tab)
            return { items, idx: e.shiftKey ? items.length - 1 : 1 };
          }
          const n = s.items.length;
          return { ...s, idx: (s.idx + (e.shiftKey ? -1 : 1) + n) % n };
        });
      } else if (e.key === 'Escape' && switcherRef.current) {
        e.preventDefault();
        setSwitcher(null);
      } else if (e.key === 'Enter' && switcherRef.current) {
        e.preventDefault();
        commitSwitch();
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      // Soltar Ctrl confirma a escolha (padrão Alt/Ctrl+Tab).
      if ((e.key === 'Control' || e.key === 'Meta') && switcherRef.current) commitSwitch();
    }
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Window-level fallback (covers cases when before-input-event isn't wired yet during HMR).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen((v) => !v);
        return;
      }
      if (ctrl && !e.shiftKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        setQuickOpen((v) => !v);
        return;
      }
      if (ctrl && e.shiftKey && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        e.stopPropagation();
        setPaletteOpen((v) => !v);
        return;
      }
      if (ctrl && e.shiftKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        e.stopPropagation();
        setSearchOpen((v) => !v);
        return;
      }
      if (ctrl && e.shiftKey && (e.key === 'a' || e.key === 'A')) {
        e.preventDefault();
        e.stopPropagation();
        setQuickTaskOpen(true);
        return;
      }
      if (ctrl && !e.shiftKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const target = useWorkspaceStore.getState().tabs[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          useWorkspaceStore.getState().setActiveTab(target.id);
        }
        return;
      }
      if (ctrl && e.key === 'w' && activeTabId) {
        const tab = tabs.find((t) => t.id === activeTabId);
        if (!tab) return;
        e.preventDefault();
        const id = findFirstLeafId(tab.root);
        if (id) closePane(tab.id, id);
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [tabs, activeTabId, closePane]);

  // Soltar um arquivo FORA de uma zona de drop faria o Chromium/Electron navegar
  // a janela para file:// (e quebrar o app). Cancelamos o comportamento padrão
  // para drops de arquivo; as zonas que aceitam (ex.: terminal) tratam no próprio
  // handler React (preventDefault é idempotente, então não há conflito).
  useEffect(() => {
    const prevent = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;

  // Projeto ativo (para o Inspector à direita).
  const inspectorLeaf = activeTab ? collectLeaves(activeTab.root).find((l) => l.projectPath && l.projectName) : null;
  const inspectorProjectPath = inspectorLeaf?.projectPath ?? null;
  const inspectorProjectName = inspectorLeaf?.projectName ?? null;
  const inspectorAccent = (() => {
    if (!inspectorProjectPath) return 'var(--accent)';
    const c = selectCustom(customs, inspectorProjectPath);
    const auto = inspectorProjectName ? getProjectColor(inspectorProjectName) : null;
    return activeTab?.color ?? c.color ?? auto?.border ?? 'var(--accent)';
  })();

  if (!settingsLoaded || !wsLoaded) {
    return (
      <div className="flex h-full items-center justify-center bg-bg-base">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          <span className="text-xs text-text-muted">Carregando…</span>
        </div>
      </div>
    );
  }

  function activateActivity(a: Activity) {
    if (activity === a && sidebarOpen) {
      setSidebarOpen(false);
    } else {
      setActivity(a);
      setSidebarOpen(true);
    }
  }

  return (
    <div className="app-bg flex h-full w-full text-text-primary">
      {/* LEFT: Activity Bar */}
      <ActivityBar
        active={activity}
        onActivate={activateActivity}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* CENTER-LEFT: Sidebar (contextual, drag-resizable) */}
      {sidebarOpen && (
        <>
          <aside
            className="flex h-full shrink-0 flex-col border-r border-border-subtle bg-bg-surface"
            style={{ width: sidebarWidth }}
          >
            {activity === 'home' && (
              <HomePane
                onOpenPalette={() => setPaletteOpen(true)}
                onActivateProjects={() => setActivity('projects')}
                onActivateServers={() => setActivity('servers')}
              />
            )}
            {activity === 'projects' && <Sidebar onOpenPalette={() => setPaletteOpen(true)} />}
            {activity === 'servers' && <ServersPane />}
            {activity === 'git' && <GitPane />}
            {activity === 'sessions' && <SessionsPane />}
            {activity === 'accounts' && <AccountsPane />}
            {activity === 'skills' && <SkillsPane />}
            {activity === 'tasks' && (
              tasksPipOpen
                ? <TasksPipPlaceholder onReturn={closeTasksPip} />
                : <TasksView onTogglePip={openTasksPip} />
            )}
          </aside>
          <SidebarResizer width={sidebarWidth} onChange={setSidebarWidth} />
        </>
      )}

      {/* MAIN: Workspace */}
      <main className="flex flex-1 flex-col overflow-hidden">
        <WorkspaceHeader
          tabs={tabs}
          activeTabId={activeTabId}
          customs={customs}
          onActivate={(id) => { setActiveTab(id); if (activity === 'home') setActivity('projects'); }}
          onClose={closeTab}
          onNewTab={() => newTab('Novo')}
          onLayoutPicker={() => setLayoutPickerOpen(true)}
          onPalette={() => setPaletteOpen(true)}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          sidebarOpen={sidebarOpen}
          onToggleInspector={() => setInspectorOpen((v) => !v)}
          inspectorOpen={inspectorOpen}
        />
        <div className="relative flex-1 overflow-hidden">
          {tabs.length === 0 && (
            <Dashboard onOpenPalette={() => setPaletteOpen(true)} />
          )}
          {/* Keep every workspace tab MOUNTED in parallel so PTY listeners and
              xterm buffers stay alive across tab switches. Inactive tabs are
              just hidden — switching back doesn't reset Claude's output. */}
          {tabs.map((t) => {
            const isActive = t.id === activeTabId;
            return (
              <div
                key={t.id}
                className="absolute inset-0"
                style={{
                  visibility: isActive ? 'visible' : 'hidden',
                  pointerEvents: isActive ? 'auto' : 'none',
                  zIndex: isActive ? 1 : 0,
                }}
                aria-hidden={!isActive}
              >
                <Workspace tab={t} />
              </div>
            );
          })}

          {/* Dashboard de dados (Home) — overlay sobre o workspace, que segue
              montado por baixo (PTYs vivos). */}
          {activity === 'home' && (
            <div className="absolute inset-0 z-20">
              <AnalyticsDashboard onOpenPalette={() => setPaletteOpen(true)} />
            </div>
          )}
        </div>

        {/* Barra de métricas */}
        <StatusBar
          claudePath={claudePath}
          shell={settings.defaultShell}
          onActivateTasks={() => { setActivity('tasks'); setSidebarOpen(true); }}
        />
      </main>

      {/* RIGHT: Inspector dock (contexto do projeto ativo) */}
      {inspectorOpen && (
        <>
          <InspectorResizer width={inspectorWidth} onChange={setInspectorWidth} />
          <aside
            className="flex h-full shrink-0 flex-col border-l border-border-subtle bg-bg-surface"
            style={{ width: inspectorWidth }}
          >
            <InspectorDock
              projectPath={inspectorProjectPath}
              projectName={inspectorProjectName}
              accent={inspectorAccent}
            />
          </aside>
        </>
      )}

      {quickOpen && (() => {
        const tab = tabs.find((t) => t.id === activeTabId);
        if (!tab) return null;
        const leaf = collectLeaves(tab.root).find((l) => l.projectPath);
        if (!leaf?.projectPath) return null;
        return (
          <QuickOpenModal
            workspaceTabId={tab.id}
            projectRoot={leaf.projectPath}
            onClose={() => setQuickOpen(false)}
          />
        );
      })()}

      {searchOpen && (() => {
        const tab = tabs.find((t) => t.id === activeTabId);
        if (!tab) return null;
        const leaf = collectLeaves(tab.root).find((l) => l.projectPath);
        if (!leaf?.projectPath) return null;
        return (
          <SearchModal
            workspaceTabId={tab.id}
            projectRoot={leaf.projectPath}
            onClose={() => setSearchOpen(false)}
          />
        );
      })()}

      <UpdateBanner />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenLayoutPicker={() => setLayoutPickerOpen(true)}
        onQuickTask={() => setQuickTaskOpen(true)}
        onSearch={() => setSearchOpen(true)}
      />
      {switcher && <TerminalSwitcher items={switcher.items} activeIdx={switcher.idx} onPick={pickSwitch} />}
      {quickTaskOpen && <QuickTaskModal onClose={() => setQuickTaskOpen(false)} />}
      {layoutPickerOpen && (
        <LayoutPickerModal
          onClose={() => setLayoutPickerOpen(false)}
          onCreate={(layoutId: LayoutId, slots) => newTabWithLayout(layoutId, slots)}
        />
      )}
      <ToastContainer />
    </div>
  );
}

/**
 * App enxuto carregado na janela flutuante (BrowserWindow nativa alwaysOnTop,
 * aberta com #pip=tasks). Mostra apenas as Tarefas e aplica o tema. O estado
 * fica em sincronia com a janela principal via broadcast do store.
 */
export function TasksPipApp() {
  usePomodoroDriver();
  const settingsLoaded = useSettingsStore((s) => s.loaded);
  const settings = useSettingsStore((s) => s.settings);
  const loadSettings = useSettingsStore((s) => s.load);

  useEffect(() => {
    void loadSettings();
    void useTasksStore.getState().load();
  }, [loadSettings]);

  useEffect(() => {
    if (!settingsLoaded) return;
    applyTheme(settings.theme);
    // Carrega a lista de projetos (para o seletor de projeto da tarefa).
    void useProjectsStore.getState().scan(settings.rootFolders);
    if (settings.theme !== 'system') return;
    return watchSystemTheme(() => applyTheme('system'));
  }, [settingsLoaded, settings.theme, settings.rootFolders]);

  return (
    <div className="flex h-screen w-screen flex-col bg-bg-base text-text-primary">
      <TasksView />
      <ToastContainer />
    </div>
  );
}

function WorkspaceHeader({
  tabs, activeTabId, customs, onActivate, onClose,
  onNewTab, onLayoutPicker, onPalette, onToggleSidebar, sidebarOpen,
  onToggleInspector, inspectorOpen,
}: {
  tabs: ReturnType<typeof useWorkspaceStore.getState>['tabs'];
  activeTabId: string | null;
  customs: Record<string, ReturnType<typeof selectCustom>>;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onNewTab: () => void;
  onLayoutPicker: () => void;
  onPalette: () => void;
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
  onToggleInspector: () => void;
  inspectorOpen: boolean;
}) {
  const setTabCustom = useWorkspaceStore((s) => s.setTabCustom);
  const attention = useAttentionStore((s) => s.tabs);
  const clearAttention = useAttentionStore((s) => s.clear);
  const gitByPath = useGitStore((s) => s.byPath);
  const claudeByPane = useClaudeStatusStore((s) => s.byPane);
  const devByPath = useDevServersStore((s) => s.byPath);
  const [editing, setEditing] = useState<{ id: string; anchor: HTMLElement } | null>(null);
  const editingTab = editing ? tabs.find((t) => t.id === editing.id) ?? null : null;

  return (
    <header className="relative flex h-12 shrink-0 items-center gap-2 bg-bg-surface px-2">
      <button
        onClick={onToggleSidebar}
        title={sidebarOpen ? 'Esconder painel' : 'Mostrar painel'}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-tertiary transition-colors hover:bg-bg-hover hover:text-text-primary"
      >
        {sidebarOpen ? <PanelLeftClose size={15} /> : <PanelLeft size={15} />}
      </button>

      <div className="mx-1 h-5 w-px bg-border-subtle" />

      {/* Tabs */}
      <div className="flex h-full min-w-0 flex-1 items-end gap-0.5 overflow-x-auto">
        {tabs.length === 0 && (
          <span className="self-center px-2 text-[12px] text-text-muted">Sem abas — abra um projeto</span>
        )}
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const leaves = collectLeaves(tab.root);
          const firstNamed = leaves.find((l) => l.projectPath && l.projectName);
          const c = firstNamed?.projectPath
            ? selectCustom(customs, firstNamed.projectPath)
            : DEFAULT_CUSTOM;
          const auto = firstNamed?.projectName ? getProjectColor(firstNamed.projectName) : null;
          const accent = tab.color ?? c.color ?? auto?.border ?? 'var(--accent)';
          const title = tab.customTitle ?? firstNamed?.projectName ?? tab.title;
          const needsAttention = !!attention[tab.id] && !isActive;
          const git = firstNamed?.projectPath ? selectGit(gitByPath, firstNamed.projectPath) : null;
          const claude = claudeOfTab(tab.root, claudeByPane);
          const dev = firstNamed?.projectPath ? devByPath[firstNamed.projectPath] ?? null : null;
          const devRunning = dev?.phase === 'running';
          const devBusy = dev?.phase === 'installing' || dev?.phase === 'starting';

          return (
            <div
              key={tab.id}
              onClick={() => { onActivate(tab.id); clearAttention(tab.id); }}
              onDoubleClick={(e) => { e.stopPropagation(); setEditing({ id: tab.id, anchor: e.currentTarget }); }}
              title="Duplo-clique para renomear e mudar a cor"
              className="group relative flex h-10 cursor-pointer items-center gap-2.5 px-3.5 text-[13px] transition-colors"
              style={{
                background: isActive ? 'var(--bg-base)' : 'transparent',
                color: isActive ? 'var(--text-primary)' : 'var(--text-tertiary)',
                minWidth: 150,
                maxWidth: 220,
                borderTopLeftRadius: 10,
                borderTopRightRadius: 10,
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = 'var(--bg-hover)'; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              {/* Project color indicator: stronger for active, faded for inactive */}
              {c.emoji ? (
                <span className="text-base leading-none" style={{ opacity: isActive ? 1 : 0.7 }}>{c.emoji}</span>
              ) : (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: accent, opacity: isActive ? 1 : 0.55 }}
                />
              )}
              <span className="flex-1 truncate font-medium">{title}</span>

              {/* Status do Claude: roda (spinner) · pede aprovação (âmbar) · aguarda (verde) */}
              {claude === 'running' ? (
                <Loader2 size={12} className="shrink-0 animate-spin text-text-muted" />
              ) : claude === 'approval' ? (
                <span
                  className="claude-dot h-2 w-2 shrink-0 rounded-full"
                  style={{ background: 'var(--warning)', boxShadow: '0 0 6px var(--warning)' }}
                  title="O Claude precisa da sua confirmação nesta aba"
                />
              ) : (claude === 'waiting' || needsAttention) && (
                <span
                  className="claude-dot h-2 w-2 shrink-0 rounded-full"
                  style={{ background: 'var(--success)', boxShadow: '0 0 6px var(--success)' }}
                  title="Claude aguardando você nesta aba"
                />
              )}

              {/* Dev server: rodando (globe) ou subindo (loader) */}
              {devRunning ? (
                <span className="shrink-0" title={dev?.url ?? 'dev rodando'}>
                  <Globe size={12} className="text-success" />
                </span>
              ) : devBusy ? (
                <Loader2 size={12} className="shrink-0 animate-spin text-warning" />
              ) : null}

              {git && git.changes > 0 && (
                <span
                  className="flex items-center gap-0.5 rounded px-1 text-[9px] font-bold"
                  style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                  title={`${git.changes} alteração(ões) não commitada(s)${git.branch ? ` · ${git.branch}` : ''}`}
                >
                  <GitBranch size={8} /> {git.changes}
                </span>
              )}
              {leaves.length > 1 && (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                  style={{ background: 'var(--bg-active)', color: 'var(--text-muted)' }}
                >
                  {leaves.length}
                </span>
              )}
              <button
                onClick={(e) => { e.stopPropagation(); onClose(tab.id); }}
                className="flex h-5 w-5 items-center justify-center rounded-md transition-all hover:bg-bg-active hover:text-text-primary"
                style={{
                  color: 'var(--text-muted)',
                  opacity: isActive ? 0.7 : 0,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '1'; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = isActive ? '0.7' : '0'; }}
              >
                <X size={12} />
              </button>
              {/* Active indicator: 2px bar in the project color, anchored at the very bottom */}
              {isActive && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-3 bottom-0 h-[2px] rounded-t"
                  style={{ background: accent }}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Botões de ação — fora do container com overflow, senão os dropdowns
          (Visão geral / Perfis) ficam recortados e parecem não funcionar. */}
      <div className="flex shrink-0 items-center gap-0.5">
        <button
          onClick={onNewTab}
          title="Nova aba (Ctrl+T)"
          className="flex h-8 w-8 items-center justify-center rounded-md text-text-tertiary transition-colors hover:bg-bg-hover hover:text-text-primary"
        >
          <Plus size={15} />
        </button>
        <button
          onClick={onLayoutPicker}
          title="Novo layout multi-terminal"
          className="flex h-8 w-8 items-center justify-center rounded-md text-text-tertiary transition-colors hover:bg-bg-hover hover:text-text-primary"
        >
          <LayoutGrid size={14} />
        </button>
        {activeTabId && (() => {
          const at = tabs.find((t) => t.id === activeTabId);
          if (!at) return null;
          const on = !!at.canvasMode;
          return (
            <button
              onClick={() => useWorkspaceStore.getState().setCanvasMode(activeTabId, !on)}
              title={on ? 'Voltar para o layout em grade' : 'Ver como canvas (terminais livres + orquestração)'}
              className="flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-bg-hover"
              style={{ color: on ? 'var(--accent)' : 'var(--text-tertiary)' }}
            >
              <Workflow size={15} />
            </button>
          );
        })()}
        <StatusOverview />
        <WorkspaceProfiles />
        <button
          onClick={onToggleInspector}
          title={inspectorOpen ? 'Esconder painel de contexto' : 'Mostrar painel de contexto (Git · Dev · Tarefas · Sessões)'}
          className="flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-bg-hover"
          style={{ color: inspectorOpen ? 'var(--accent)' : 'var(--text-tertiary)' }}
        >
          {inspectorOpen ? <PanelRightClose size={15} /> : <PanelRight size={15} />}
        </button>
      </div>

      <button
        onClick={onPalette}
        title="Command Palette (Ctrl+K)"
        className="group flex h-8 items-center gap-2 rounded-lg border border-border-subtle bg-bg-base px-3 text-text-tertiary transition-all hover:border-border-default hover:text-text-secondary"
      >
        <Command size={13} />
        <span className="text-[12px]">Buscar tudo</span>
        <kbd className="rounded bg-bg-active px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
          Ctrl+K
        </kbd>
      </button>

      {/* Header bottom rule — sits behind the active tab's indicator */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-border-subtle" />

      {editing && editingTab && (
        <TitleColorPopover
          anchor={editing.anchor}
          initialTitle={editingTab.customTitle ?? ''}
          placeholder={editingTab.title || 'Aba'}
          initialColor={editingTab.color ?? ''}
          onClose={() => setEditing(null)}
          onSave={(title, color) => {
            setTabCustom(editing.id, {
              customTitle: title.trim() || undefined,
              color: color || undefined,
            });
            setEditing(null);
          }}
        />
      )}
    </header>
  );
}

/** Barra de métricas inferior: agrega o estado vivo de todos os projetos. */
function StatusBar({
  claudePath, shell, onActivateTasks,
}: {
  claudePath: string | null;
  shell: string;
  onActivateTasks: () => void;
}) {
  const tabs = useWorkspaceStore((s) => s.tabs);
  const claudeByPane = useClaudeStatusStore((s) => s.byPane);
  const devByPath = useDevServersStore((s) => s.byPath);
  const gitByPath = useGitStore((s) => s.byPath);
  const tasks = useTasksStore((s) => s.tasks);

  const waiting = tabs.filter((t) => {
    const s = claudeOfTab(t.root, claudeByPane);
    return s === 'waiting' || s === 'approval';
  }).length;
  const devRunning = Object.values(devByPath).filter((d) => d.phase === 'running').length;
  const gitChanges = Object.values(gitByPath).reduce((sum, g) => sum + (g?.changes ?? 0), 0);

  const today = todayKey();
  const todays = tasks.filter((t) => t.date === today);
  const tasksDone = todays.filter((t) => t.done).length;

  const shellLabel = shell === 'pwsh' ? 'PowerShell' : shell === 'cmd' ? 'CMD' : 'Bash';

  return (
    <div className="flex items-center gap-1 border-t border-border-subtle bg-bg-surface px-2 py-1 text-[10px] text-text-muted">
      <Metric
        icon={<Sparkles size={11} />}
        value={waiting}
        label="aguardando"
        active={waiting > 0}
        color="var(--success)"
        pulse={waiting > 0}
      />
      <Metric
        icon={<Globe size={11} />}
        value={devRunning}
        label="dev"
        active={devRunning > 0}
        color="var(--success)"
      />
      <Metric
        icon={<GitBranch size={11} />}
        value={gitChanges}
        label="alterações"
        active={gitChanges > 0}
        color="var(--warning)"
      />
      <button
        onClick={onActivateTasks}
        title="Abrir tarefas"
        className="flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-bg-hover hover:text-text-secondary"
      >
        <ListChecks size={11} />
        <span className="font-semibold text-text-tertiary">{tasksDone}/{todays.length}</span>
        <span>hoje</span>
      </button>

      {/* Direita: ambiente */}
      <span className="ml-auto flex items-center gap-1.5" title={claudePath ?? 'Claude não detectado'}>
        <span
          className={`h-1.5 w-1.5 rounded-full ${claudePath ? 'bg-success' : 'bg-danger'}`}
          style={{ boxShadow: claudePath ? '0 0 6px var(--success)' : '0 0 6px var(--danger)' }}
        />
        {claudePath ? claudePath.split(/[\\/]/).pop() : 'Claude não detectado'}
      </span>
      <span className="text-text-disabled">·</span>
      <span>{shellLabel}</span>
      <span className="text-text-disabled">·</span>
      <span className="text-text-disabled">v0.1.0</span>
    </div>
  );
}

function Metric({
  icon, value, label, active, color, pulse,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  active: boolean;
  color: string;
  pulse?: boolean;
}) {
  return (
    <span
      className={`flex items-center gap-1 rounded px-1.5 py-0.5 ${pulse ? 'claude-dot' : ''}`}
      style={{ color: active ? color : 'var(--text-muted)' }}
    >
      {icon}
      <span className="font-semibold">{value}</span>
      <span style={{ opacity: active ? 0.8 : 1 }}>{label}</span>
    </span>
  );
}

function findFirstLeafId(node: PaneNode): string | null {
  if (node.kind === 'pane') return node.id;
  for (const c of node.children) {
    const r = findFirstLeafId(c);
    if (r) return r;
  }
  return null;
}

/** Status agregado da aba. Prioridade: approval (precisa de você) > waiting > running. */
function claudeOfTab(root: PaneNode, byPane: Record<string, ClaudeStatus>): ClaudeStatus | null {
  let running = false, waiting = false;
  for (const l of collectLeaves(root)) {
    const st = byPane[l.id];
    if (st === 'approval') return 'approval';
    if (st === 'waiting') waiting = true;
    if (st === 'running') running = true;
  }
  return waiting ? 'waiting' : running ? 'running' : null;
}

const INSPECTOR_MIN = 240;
const INSPECTOR_MAX = 520;

/** Handle entre o workspace e o Inspector. Arrastar para a esquerda alarga o dock. */
function InspectorResizer({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  const [dragging, setDragging] = useState(false);
  const [hover, setHover] = useState(false);
  const startRef = useRef<{ x: number; w: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    function onMove(e: MouseEvent) {
      if (!startRef.current) return;
      const dx = e.clientX - startRef.current.x;
      const next = Math.max(INSPECTOR_MIN, Math.min(INSPECTOR_MAX, startRef.current.w - dx));
      onChange(next);
    }
    function onUp() {
      setDragging(false);
      startRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [dragging, onChange]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      onMouseDown={(e) => { startRef.current = { x: e.clientX, w: width }; setDragging(true); }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onDoubleClick={() => onChange(320)}
      title="Arraste para redimensionar · duplo-clique reseta"
      className="relative -mr-px h-full w-[3px] shrink-0 cursor-col-resize"
      style={{
        background: dragging ? 'var(--accent)' : hover ? 'var(--accent-strong)' : 'transparent',
        transition: dragging ? 'none' : 'background-color 150ms ease',
      }}
    >
      <span aria-hidden className="absolute inset-y-0 -left-1.5 -right-1.5" />
    </div>
  );
}

const SIDEBAR_MIN = 220;
const SIDEBAR_MAX = 600;

function SidebarResizer({ width, onChange }: { width: number; onChange: (w: number) => void }) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ x: number; w: number } | null>(null);

  useEffect(() => {
    if (!dragging) return;
    function onMove(e: MouseEvent) {
      if (!startRef.current) return;
      const dx = e.clientX - startRef.current.x;
      const next = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, startRef.current.w + dx));
      onChange(next);
    }
    function onUp() {
      setDragging(false);
      startRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
  }, [dragging, onChange]);

  const [hover, setHover] = useState(false);
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      onMouseDown={(e) => {
        startRef.current = { x: e.clientX, w: width };
        setDragging(true);
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onDoubleClick={() => onChange(280)}
      title="Arraste para redimensionar · duplo-clique reseta"
      className="relative -ml-px h-full w-[3px] shrink-0 cursor-col-resize"
      style={{
        background: dragging
          ? 'var(--accent)'
          : hover
          ? 'var(--accent-strong)'
          : 'transparent',
        transition: dragging ? 'none' : 'background-color 150ms ease',
      }}
    >
      {/* Wider invisible hit area for easier grabbing */}
      <span aria-hidden className="absolute inset-y-0 -left-1.5 -right-1.5" />
    </div>
  );
}
