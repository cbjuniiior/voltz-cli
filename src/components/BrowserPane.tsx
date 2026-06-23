import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, RotateCw, X as XIcon,
  ExternalLink, Globe, Play, Loader2, Square,
  Zap, Bug, Eraser, Plus, Lock, Search, Smartphone,
} from 'lucide-react';
import { useDevServersStore, selectDevServer } from '@/stores/devServers';
import { useSettingsStore } from '@/stores/settings';
import { newId } from '@/lib/layoutTree';

// Minimal subset of Electron's WebviewTag we use.
interface WebviewEl extends HTMLElement {
  src: string;
  loadURL(url: string): Promise<void>;
  getURL(): string;
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
  reload(): void;
  reloadIgnoringCache(): void;
  stop(): void;
  openDevTools(): void;
  closeDevTools(): void;
  isDevToolsOpened(): boolean;
  setUserAgent(userAgent: string): void;
  getUserAgent(): string;
}

/** UA de iPhone — faz sites que olham o user-agent servirem a versão mobile. */
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
/** Largura de viewport simulada no modo mobile (iPhone ~390px). */
const MOBILE_WIDTH = 390;

interface BrowserTab {
  id: string;
  url: string;
  title: string;
  favicon: string | null;
}

interface Props {
  /** Stable id (pane id) — used to persist the last URL. */
  paneId: string;
  projectPath: string;
  projectName?: string;
  /** Cor de destaque do projeto (para o chip de identidade). */
  accentColor?: string;
  initialUrl?: string;
  /** A aba está ativa E mostrando o browser? O <webview> só é montado quando
   *  visível — webviews em abas ocultas causam tela preta (bug do Electron). */
  visible: boolean;
  onUrlChange: (url: string) => void;
  /** Fecha este painel (botão no canto da barra de abas). */
  onClose?: () => void;
  /** Torna o chip do projeto uma "alça" de arraste (reordenar painéis). */
  dragHandleProps?: {
    draggable: boolean;
    onDragStart: (e: React.DragEvent) => void;
    onDragEnd: (e: React.DragEvent) => void;
  };
}

function normaliseUrl(input: string): string {
  const v = input.trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^localhost(:\d+)?/i.test(v) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?/.test(v)) return `http://${v}`;
  if (/^[\w-]+\.[\w.-]+/.test(v)) return `https://${v}`;
  // Sem ponto e sem esquema → trata como busca no Google.
  return `https://www.google.com/search?q=${encodeURIComponent(v)}`;
}

/** Rótulo curto e amigável para a aba (título da página ou host da URL). */
function tabLabel(tab: BrowserTab): string {
  if (tab.title) return tab.title;
  if (!tab.url) return 'Nova aba';
  try {
    const u = new URL(tab.url);
    return u.host + (u.pathname !== '/' ? u.pathname : '');
  } catch {
    return tab.url;
  }
}

export function BrowserPane({
  paneId, projectPath, projectName, accentColor, initialUrl, visible, onUrlChange, onClose, dragHandleProps,
}: Props) {
  void paneId;
  const webviewRef = useRef<WebviewEl | null>(null);
  // O <webview> só aceita loadURL/getWebContentsId DEPOIS do 'dom-ready'; antes
  // disso lançam síncrono e derrubam o React (tela preta).
  const readyRef = useRef(false);
  const addressRef = useRef<HTMLInputElement | null>(null);
  // User-agent original do webview (para restaurar ao sair do modo mobile).
  const defaultUaRef = useRef<string>('');

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [
    { id: newId('tab'), url: initialUrl ?? '', title: '', favicon: null },
  ]);
  const [activeId, setActiveId] = useState<string>(() => tabs[0].id);
  const active = tabs.find((t) => t.id === activeId) ?? tabs[0];

  const [address, setAddress] = useState(active.url);
  const [loading, setLoading] = useState(false);
  const [canBack, setCanBack] = useState(false);
  const [canFwd, setCanFwd] = useState(false);
  const [crashed, setCrashed] = useState(false);
  // Modo mobile (viewport estreito + UA de iPhone). Ref espelha para o listener
  // de dom-ready (registrado uma vez) reaplicar o UA em navegações seguintes.
  const [mobile, setMobile] = useState(false);
  const mobileRef = useRef(mobile);
  mobileRef.current = mobile;

  const hasUrl = !!active.url;
  const accent = accentColor || 'var(--accent)';

  const devServer = useDevServersStore((s) => selectDevServer(s.byPath, projectPath));
  const startDev = useDevServersStore((s) => s.start);
  const devUrl = devServer?.url ?? null;
  const devPhase = devServer?.phase ?? 'idle';
  const devRunning = devPhase === 'running' && !!devUrl;
  const devBusy = devPhase === 'installing' || devPhase === 'starting';

  // Atualiza campos da aba ativa.
  function patchActive(patch: Partial<BrowserTab>) {
    setTabs((ts) => ts.map((t) => (t.id === activeId ? { ...t, ...patch } : t)));
  }

  // Auto-navega para a URL quando o dev server sobe (se habilitado).
  const autoOpen = useSettingsStore((s) => s.settings.autoOpenBrowserOnDev);
  const prevDevUrlRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevDevUrlRef.current;
    prevDevUrlRef.current = devUrl;
    if (autoOpen && devRunning && devUrl && devUrl !== prev) {
      navigate(devUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devUrl, devRunning, autoOpen]);

  function onDevButton() {
    if (devRunning && devUrl) navigate(devUrl);
    else if (!devBusy) void startDev(projectPath);
  }

  // Liga os eventos do webview ao montar / trocar de aba.
  useEffect(() => {
    const wv = webviewRef.current;
    if (!wv) return;
    setCrashed(false);
    readyRef.current = false;
    const onReady = () => {
      readyRef.current = true;
      try {
        if (!defaultUaRef.current) defaultUaRef.current = wv.getUserAgent();
        // Reaplica o UA mobile em webviews recém-montados (ex.: troca de aba).
        if (mobileRef.current) wv.setUserAgent(MOBILE_UA);
      } catch { /* ignore */ }
    };
    const onStart = () => setLoading(true);
    const syncNav = () => {
      try {
        const u = wv.getURL();
        if (u && u !== 'about:blank') {
          patchActive({ url: u });
          setAddress(u);
          onUrlChange(u);
        }
        setCanBack(wv.canGoBack());
        setCanFwd(wv.canGoForward());
      } catch { /* ignore */ }
    };
    const onStop = () => { setLoading(false); syncNav(); };
    const onTitle = (e: Event) => {
      const title = (e as unknown as { title?: string }).title;
      if (title) patchActive({ title });
    };
    const onFavicon = (e: Event) => {
      const favs = (e as unknown as { favicons?: string[] }).favicons;
      if (favs && favs.length) patchActive({ favicon: favs[0] });
    };
    // Nova navegação principal → zera o favicon antigo até o novo chegar.
    const onDidNavigate = () => { patchActive({ favicon: null }); syncNav(); };
    const onCrash = () => { setCrashed(true); setLoading(false); };
    wv.addEventListener('dom-ready', onReady);
    wv.addEventListener('did-start-loading', onStart);
    wv.addEventListener('did-stop-loading', onStop);
    wv.addEventListener('did-navigate', onDidNavigate);
    wv.addEventListener('did-navigate-in-page', syncNav);
    wv.addEventListener('page-title-updated', onTitle as EventListener);
    wv.addEventListener('page-favicon-updated', onFavicon as EventListener);
    wv.addEventListener('crashed', onCrash);
    wv.addEventListener('render-process-gone', onCrash as EventListener);
    wv.addEventListener('unresponsive', onCrash);
    return () => {
      readyRef.current = false;
      wv.removeEventListener('dom-ready', onReady);
      wv.removeEventListener('did-start-loading', onStart);
      wv.removeEventListener('did-stop-loading', onStop);
      wv.removeEventListener('did-navigate', onDidNavigate);
      wv.removeEventListener('did-navigate-in-page', syncNav);
      wv.removeEventListener('page-title-updated', onTitle as EventListener);
      wv.removeEventListener('page-favicon-updated', onFavicon as EventListener);
      wv.removeEventListener('crashed', onCrash);
      wv.removeEventListener('render-process-gone', onCrash as EventListener);
      wv.removeEventListener('unresponsive', onCrash);
    };
    // Re-liga sempre que o <webview> (re)aparece (aba ativa muda → key muda).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, activeId, hasUrl]);

  function navigate(raw: string) {
    const url = normaliseUrl(raw);
    if (!url) return;
    setAddress(url);
    patchActive({ url });
    onUrlChange(url);
    const wv = webviewRef.current;
    // Webview pronto → loadURL; senão o binding src={active.url} carrega ao montar.
    if (wv && readyRef.current) {
      try { void wv.loadURL(url).catch(() => {}); }
      catch { /* ainda não pronto — o src cobre */ }
    }
  }

  // ===== Operações de aba =====
  function newTab() {
    const id = newId('tab');
    setTabs((ts) => [...ts, { id, url: '', title: '', favicon: null }]);
    setActiveId(id);
    setAddress('');
    setCanBack(false); setCanFwd(false); setCrashed(false); setLoading(false);
    setTimeout(() => addressRef.current?.focus(), 30);
  }

  function selectTab(id: string) {
    if (id === activeId) return;
    const t = tabs.find((x) => x.id === id);
    setActiveId(id);
    setAddress(t?.url ?? '');
    setCanBack(false); setCanFwd(false); setCrashed(false); setLoading(false);
  }

  function closeTab(id: string) {
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const next = tabs.filter((t) => t.id !== id);
    if (next.length === 0) {
      const fresh = { id: newId('tab'), url: '', title: '', favicon: null };
      setTabs([fresh]); setActiveId(fresh.id); setAddress('');
      setCanBack(false); setCanFwd(false); setCrashed(false); setLoading(false);
      return;
    }
    setTabs(next);
    if (id === activeId) {
      const neighbor = next[Math.min(idx, next.length - 1)];
      setActiveId(neighbor.id);
      setAddress(neighbor.url);
      setCanBack(false); setCanFwd(false); setCrashed(false); setLoading(false);
    }
  }

  function openExternal() {
    if (active.url) void window.api.devServer.openUrl(active.url);
  }

  function recover() {
    setCrashed(false);
    try { webviewRef.current?.reload(); } catch { /* ignore */ }
  }

  function hardRefresh() { webviewRef.current?.reloadIgnoringCache(); }

  function toggleDevTools() {
    const wv = webviewRef.current;
    if (!wv) return;
    try {
      if (wv.isDevToolsOpened()) wv.closeDevTools();
      else wv.openDevTools();
    } catch { /* ignore */ }
  }

  async function clearCache() {
    await window.api.browser.clearCache();
    webviewRef.current?.reloadIgnoringCache();
  }

  // Alterna o modo mobile: estreita o viewport (CSS) + troca o UA e recarrega
  // (para sites que servem layout por user-agent, além do responsivo por largura).
  function toggleMobile() {
    const next = !mobile;
    setMobile(next);
    const wv = webviewRef.current;
    if (!wv || !readyRef.current) return;
    try {
      if (!defaultUaRef.current) defaultUaRef.current = wv.getUserAgent();
      wv.setUserAgent(next ? MOBILE_UA : defaultUaRef.current);
      wv.reload();
    } catch { /* ignore */ }
  }

  const isSecure = /^https:\/\//i.test(active.url);
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)/i.test(active.url);

  return (
    <div className="flex h-full flex-col bg-bg-base">
      {/* ===== Barra de abas (header do painel) ===== */}
      <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-border-subtle bg-bg-surface pl-2 pr-1.5">
        {/* Chip de identidade do projeto (alça de arraste para reordenar) */}
        {projectName && (
          <div
            {...(dragHandleProps ?? {})}
            title={dragHandleProps ? 'Arraste para trocar a posição deste painel' : undefined}
            className={`flex min-w-0 shrink-0 items-center gap-1.5 pr-1 ${dragHandleProps ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            <span
              className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px]"
              style={{ background: `color-mix(in srgb, ${accent} 22%, transparent)`, color: accent }}
            >
              <Globe size={10} />
            </span>
            <span className="max-w-[110px] truncate text-[11px] font-semibold text-text-secondary">{projectName}</span>
            <span className="h-3.5 w-px bg-border-subtle" />
          </div>
        )}

        {/* Abas */}
        <div className="flex flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <TabPill
              key={t.id}
              tab={t}
              active={t.id === activeId}
              loading={loading && t.id === activeId}
              closable={tabs.length > 1}
              onSelect={() => selectTab(t.id)}
              onClose={() => closeTab(t.id)}
            />
          ))}
          <button
            onClick={newTab}
            title="Nova aba (abre uma página em branco)"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-bg-hover hover:text-text-primary"
          >
            <Plus size={14} />
          </button>
        </div>

        {/* Controle do painel */}
        {onClose && (
          <button
            onClick={onClose}
            title="Fechar painel do navegador"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-danger-soft hover:text-danger"
          >
            <XIcon size={14} />
          </button>
        )}
      </div>

      {/* ===== Toolbar de navegação ===== */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border-subtle bg-bg-surface px-2.5">
        {/* Navegação */}
        <div className="flex items-center">
          <NavBtn disabled={!canBack} onClick={() => webviewRef.current?.goBack()} title="Voltar">
            <ArrowLeft size={15} />
          </NavBtn>
          <NavBtn disabled={!canFwd} onClick={() => webviewRef.current?.goForward()} title="Avançar">
            <ArrowRight size={15} />
          </NavBtn>
          <NavBtn
            onClick={() => (loading ? webviewRef.current?.stop() : webviewRef.current?.reload())}
            title={loading ? 'Parar' : 'Recarregar'}
          >
            {loading ? <XIcon size={15} /> : <RotateCw size={15} />}
          </NavBtn>
        </div>

        {/* Barra de endereço */}
        <div className="flex flex-1 items-center gap-2 rounded-lg border border-border-subtle bg-bg-base px-3 py-1.5 transition-colors focus-within:border-accent">
          {loading
            ? <Loader2 size={12} className="shrink-0 animate-spin text-text-muted" />
            : hasUrl
              ? (isSecure || isLocal
                  ? <Lock size={11} className="shrink-0 text-success" />
                  : <Globe size={12} className="shrink-0 text-text-muted" />)
              : <Search size={12} className="shrink-0 text-text-muted" />}
          <input
            ref={addressRef}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') navigate(address); }}
            onFocus={(e) => e.target.select()}
            placeholder="Buscar ou digitar endereço…  ( localhost:5173 · https://… )"
            className="flex-1 bg-transparent text-[12px] text-text-primary outline-none placeholder:text-text-muted"
            spellCheck={false}
          />
          {active.url && (
            <button onClick={openExternal} title="Abrir no navegador externo" className="shrink-0 text-text-muted transition-colors hover:text-text-primary">
              <ExternalLink size={13} />
            </button>
          )}
        </div>

        {/* Ferramentas */}
        <div className="flex items-center gap-0.5 rounded-lg border border-border-subtle bg-bg-base/50 p-0.5">
          <NavBtn onClick={hardRefresh} title="Hard refresh (ignora o cache)">
            <Zap size={14} />
          </NavBtn>
          <NavBtn onClick={() => void clearCache()} title="Limpar cache e recarregar">
            <Eraser size={14} />
          </NavBtn>
          <NavBtn
            onClick={toggleMobile}
            active={mobile}
            title={mobile ? `Sair do modo mobile` : `Simular versão mobile (${MOBILE_WIDTH}px + UA de iPhone)`}
          >
            <Smartphone size={14} />
          </NavBtn>
          <NavBtn onClick={toggleDevTools} title="Abrir/fechar DevTools (console)">
            <Bug size={14} />
          </NavBtn>
        </div>

        {/* Dev server */}
        <button
          onClick={onDevButton}
          disabled={devBusy}
          title={devRunning ? `Abrir dev server (${devUrl})` : 'Iniciar dev server do projeto'}
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition-colors disabled:cursor-wait"
          style={
            devRunning
              ? { background: 'var(--bg-base)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
              : { background: 'color-mix(in srgb, var(--success) 14%, transparent)', borderColor: 'color-mix(in srgb, var(--success) 40%, transparent)', color: 'var(--success)' }
          }
        >
          {devBusy
            ? <><Loader2 size={12} className="animate-spin" /> {devPhase === 'installing' ? 'instalando…' : 'iniciando…'}</>
            : devRunning
              ? <><span className="claude-dot h-1.5 w-1.5 rounded-full" style={{ background: 'var(--success)', boxShadow: '0 0 5px var(--success)' }} /> <span className="font-mono text-text-tertiary">{devUrl?.replace(/^https?:\/\//, '')}</span></>
              : <><Play size={12} fill="currentColor" /> Iniciar dev</>}
        </button>
        {devRunning && (
          <NavBtn onClick={() => void useDevServersStore.getState().stop(projectPath)} title="Parar dev server">
            <Square size={12} fill="currentColor" />
          </NavBtn>
        )}
      </div>

      {/* ===== Conteúdo ===== */}
      <div className="relative flex-1 overflow-hidden bg-white">
        {!hasUrl ? (
          <BrowserEmptyState
            devRunning={devRunning}
            devBusy={devBusy}
            devPhase={devPhase}
            devUrl={devUrl}
            onDev={onDevButton}
            onOpen={(u) => navigate(u)}
          />
        ) : visible ? (
          <div
            className="flex h-full w-full justify-center"
            style={mobile ? { background: 'var(--bg-active)' } : undefined}
          >
            <webview
              key={activeId}
              ref={webviewRef as unknown as React.Ref<HTMLElement>}
              src={active.url}
              {...({ allowpopups: 'true' } as Record<string, string>)}
              partition="persist:voltz-browser"
              style={{
                display: 'flex',
                height: '100%',
                width: mobile ? MOBILE_WIDTH : '100%',
                maxWidth: '100%',
                ...(mobile ? { boxShadow: '0 0 0 1px var(--border-default), 0 10px 40px rgba(0,0,0,0.45)' } : {}),
              }}
            />
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-bg-base p-6 text-center">
            <Globe size={20} className="text-text-disabled" />
            <p className="text-[12px] text-text-tertiary">Navegador pausado</p>
            <p className="max-w-xs text-[11px] text-text-muted">Volte para esta aba para retomar a página.</p>
          </div>
        )}

        {crashed && visible && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-bg-base/95 p-6 text-center backdrop-blur">
            <div className="rounded-2xl p-3" style={{ background: 'var(--danger-soft)' }}>
              <Bug size={22} className="text-danger" />
            </div>
            <p className="text-[13px] font-semibold text-text-secondary">A página travou</p>
            <p className="max-w-xs text-[11.5px] text-text-tertiary">
              O conteúdo do navegador interno parou de responder. Recarregue para tentar de novo.
            </p>
            <button
              onClick={recover}
              className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12px] font-semibold"
              style={{ background: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <RotateCw size={13} /> Recarregar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ícone da aba: favicon real do site, com fallback para o globo. */
function TabIcon({ favicon, loading, active }: { favicon: string | null; loading: boolean; active: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [favicon]);

  if (loading) return <Loader2 size={11} className="shrink-0 animate-spin text-accent" />;
  if (favicon && !failed) {
    return (
      <img
        src={favicon}
        alt=""
        onError={() => setFailed(true)}
        className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
      />
    );
  }
  return <Globe size={11} className={`shrink-0 ${active ? 'text-accent' : 'text-text-muted'}`} />;
}

/** Aba estilo navegador moderno. */
function TabPill({
  tab, active, loading, closable, onSelect, onClose,
}: {
  tab: BrowserTab;
  active: boolean;
  loading: boolean;
  closable: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  return (
    <div
      onClick={onSelect}
      onMouseDown={(e) => { if (e.button === 1) { e.preventDefault(); onClose(); } }} // botão do meio fecha
      title={tab.url || 'Nova aba'}
      className="group flex min-w-0 max-w-[180px] shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 transition-colors"
      style={{
        height: 26,
        background: active ? 'var(--bg-base)' : 'transparent',
        boxShadow: active ? 'inset 0 0 0 1px var(--border-subtle)' : 'none',
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--bg-hover)'; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}
    >
      <TabIcon favicon={tab.favicon} loading={loading} active={active} />
      <span className={`min-w-0 flex-1 truncate text-[11px] ${active ? 'font-medium text-text-primary' : 'text-text-tertiary'}`}>
        {tabLabel(tab)}
      </span>
      {closable && (
        <button
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          title="Fechar aba"
          className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-text-muted opacity-0 transition-all hover:bg-bg-active hover:text-text-primary group-hover:opacity-100"
          style={{ opacity: active ? 1 : undefined }}
        >
          <XIcon size={11} />
        </button>
      )}
    </div>
  );
}

function BrowserEmptyState({
  devRunning, devBusy, devPhase, devUrl, onDev, onOpen,
}: {
  devRunning: boolean;
  devBusy: boolean;
  devPhase: string;
  devUrl: string | null;
  onDev: () => void;
  onOpen: (url: string) => void;
}) {
  const [q, setQ] = useState('');
  const shortcuts = [
    { label: 'localhost:3000', url: 'localhost:3000' },
    { label: 'localhost:5173', url: 'localhost:5173' },
    { label: 'localhost:8080', url: 'localhost:8080' },
  ];
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 bg-bg-base p-6">
      <div className="flex flex-col items-center gap-2">
        <div className="rounded-2xl p-3.5" style={{ background: 'var(--accent-soft)' }}>
          <Globe size={26} className="text-accent" />
        </div>
        <p className="text-[14px] font-semibold text-text-secondary">Navegador interno</p>
        <p className="text-[11.5px] text-text-muted">Pré-visualize seu projeto sem sair do app</p>
      </div>

      <div className="flex w-full max-w-md items-center gap-2 rounded-xl border border-border-subtle bg-bg-surface px-3 py-2.5 shadow-sm focus-within:border-accent">
        <Search size={14} className="text-text-muted" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) onOpen(q); }}
          placeholder="Buscar ou digitar um endereço e Enter…"
          className="flex-1 bg-transparent text-[12.5px] text-text-primary outline-none placeholder:text-text-muted"
          spellCheck={false}
        />
      </div>

      <button
        onClick={onDev}
        disabled={devBusy}
        className="flex items-center gap-2 rounded-lg px-4 py-2.5 text-[12.5px] font-semibold transition-all hover:brightness-110 disabled:cursor-wait"
        style={{
          background: devRunning ? 'var(--success)' : 'var(--accent)',
          color: 'var(--accent-fg)',
          boxShadow: `0 2px 12px -3px color-mix(in srgb, ${devRunning ? 'var(--success)' : 'var(--accent)'} 60%, transparent)`,
        }}
      >
        {devBusy
          ? <><Loader2 size={14} className="animate-spin" /> {devPhase === 'installing' ? 'Instalando…' : 'Iniciando…'}</>
          : devRunning && devUrl
            ? <><Play size={14} fill="currentColor" /> Abrir dev server · {devUrl.replace(/^https?:\/\//, '')}</>
            : <><Play size={14} fill="currentColor" /> Iniciar dev server</>}
      </button>

      <div className="flex items-center gap-1.5">
        {shortcuts.map((s) => (
          <button
            key={s.url}
            onClick={() => onOpen(s.url)}
            className="rounded-md border border-border-subtle bg-bg-surface px-2.5 py-1 font-mono text-[10.5px] text-text-tertiary transition-colors hover:border-border-default hover:text-text-secondary"
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function NavBtn({
  children, onClick, disabled, title, active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title: string;
  active?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-bg-hover disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent ${active ? '' : 'text-text-tertiary hover:text-text-primary'}`}
      style={active ? { color: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 16%, transparent)' } : undefined}
    >
      {children}
    </button>
  );
}
