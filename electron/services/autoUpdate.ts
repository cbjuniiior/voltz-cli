import { app } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { autoUpdater } from 'electron-updater';

function log(msg: string) {
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'voltz-diag.log'), `[${new Date().toISOString()}] update: ${msg}\n`);
  } catch { /* ignore */ }
}

/**
 * Auto-update via electron-updater + GitHub Releases.
 *
 * Só roda em produção (app empacotado). Baixa a nova versão em segundo plano e
 * notifica o usuário; a instalação acontece ao fechar o app.
 *
 * No macOS sem assinatura/notarização a verificação falha (capturada em
 * 'error') e o app simplesmente não se atualiza — comportamento esperado.
 */
export function initAutoUpdate() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('error', (err) => log(`error ${err?.message ?? err}`));
  autoUpdater.on('update-available', (info) => log(`available ${info.version}`));
  autoUpdater.on('update-downloaded', (info) => log(`downloaded ${info.version} — instala ao sair`));

  const check = () => { void autoUpdater.checkForUpdatesAndNotify().catch((e) => log(`check failed ${e?.message ?? e}`)); };
  check();
  // Reverifica periodicamente enquanto o app fica aberto.
  setInterval(check, 6 * 60 * 60 * 1000);
}
