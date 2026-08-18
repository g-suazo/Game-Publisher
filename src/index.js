require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const logger = require('./logger');
const { startImageWatcher } = require('./watchers/watch-images');
const { startCssWatcher } = require('./watchers/watch-css');
const { uploadToAllFtps } = require('./ftp/ftp');
const { ensureDownloadsDir, getLocalCssPath, downloadCssFromAllServers, openCssFilesInCode } = require('./ftp/download-css');
const { showBanner } = require('./ui/banner');
const { createPromptQueue } = require('./ui/prompts');
const { showUploadSummary } = require('./ui/progress');
const serversConfig = require('../config/servers.json');

const downloadsDir = path.join(__dirname, '..', 'downloads');
const CSS_DOWNLOAD_LOCK_TTL_MS = 10 * 60 * 1000;
const INTERNAL_CSS_EVENT_TTL_MS = 5000;
const cssWatcherState = {
  ignoredFiles: new Map(),
  syncingFiles: new Set(),
  activeDownloads: 0
};

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const { askConfirmation } = createPromptQueue({
  logger,
  readlineInterface: rl
});

function buildServersFromConfig() {
  return serversConfig.servers.map(server => ({
    name: server.name,
    host: process.env[server.hostEnv],
    user: process.env[server.userEnv],
    password: process.env[server.passwordEnv],
    remotePath: server.remotePath,
    cssRemotePath: server.cssRemotePath
  }));
}

function validateServers(servers) {
  const missingCreds = servers.filter(server => !server.host || !server.user || !server.password);
  const missingCssPath = servers.filter(server => !server.cssRemotePath);

  if (missingCreds.length > 0) {
    logger.error('Credenciales FTP incompletas en .env', {
      missing: missingCreds.map(server => server.name)
    });
    return false;
  }

  if (missingCssPath.length > 0) {
    logger.error('cssRemotePath incompleto en config/servers.json', {
      missing: missingCssPath.map(server => server.name)
    });
    return false;
  }

  return true;
}

function markCssPathAsInternal(localPath) {
  const resolvedPath = path.resolve(localPath);
  let stats;

  try {
    stats = fs.statSync(resolvedPath);
  } catch (err) {
    logger.warn('No se pudo registrar la version interna del CSS', {
      file: resolvedPath,
      error: err.message
    });
    return;
  }

  const internalVersion = {
    size: stats.size,
    mtimeMs: stats.mtimeMs
  };

  cssWatcherState.ignoredFiles.set(resolvedPath, internalVersion);

  setTimeout(() => {
    if (cssWatcherState.ignoredFiles.get(resolvedPath) === internalVersion) {
      cssWatcherState.ignoredFiles.delete(resolvedPath);
    }
  }, INTERNAL_CSS_EVENT_TTL_MS);
}

function keepSuccessfulCssDownloadsIgnored(results) {
  results
    .filter(result => result.success)
    .forEach((result) => {
      markCssPathAsInternal(result.localPath);
    });
}

function setCssDownloadsSyncing(servers, syncing) {
  servers.forEach((server) => {
    const resolvedPath = path.resolve(getLocalCssPath(downloadsDir, server.name));

    if (syncing) {
      cssWatcherState.syncingFiles.add(resolvedPath);
    } else {
      cssWatcherState.syncingFiles.delete(resolvedPath);
    }
  });
}

function shouldIgnoreCssEvent(filePath, stats) {
  const resolvedPath = path.resolve(filePath);

  if (cssWatcherState.syncingFiles.has(resolvedPath)) {
    return true;
  }

  const internalVersion = cssWatcherState.ignoredFiles.get(resolvedPath);

  if (!internalVersion || !stats) {
    return false;
  }

  return internalVersion.size === stats.size && internalVersion.mtimeMs === stats.mtimeMs;
}

function hasSharedCssDownloadLock() {
  try {
    const now = Date.now();
    return fs.readdirSync(downloadsDir)
      .filter(fileName => /^\.css-download\.\d+\.\d+\.lock$/.test(fileName))
      .some((fileName) => {
        const lockPath = path.join(downloadsDir, fileName);
        try {
          return now - fs.statSync(lockPath).mtimeMs < CSS_DOWNLOAD_LOCK_TTL_MS;
        } catch (err) {
          return false;
        }
      });
  } catch (err) {
    return false;
  }
}

function createCssDownloadLock() {
  const lockPath = path.join(downloadsDir, `.css-download.${process.pid}.${Date.now()}.lock`);
  fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
  return lockPath;
}

function removeCssDownloadLock(lockPath) {
  if (!lockPath) {
    return;
  }

  try {
    fs.unlinkSync(lockPath);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      logger.warn('No se pudo eliminar el bloqueo de descarga CSS', { error: err.message });
    }
  }
}

async function downloadAndOpenCssFiles(servers) {
  cssWatcherState.activeDownloads += 1;
  const downloadLockPath = createCssDownloadLock();
  setCssDownloadsSyncing(servers, true);

  let results = [];

  try {
    results = await downloadCssFromAllServers(servers, downloadsDir);
    keepSuccessfulCssDownloadsIgnored(results);
  } finally {
    setCssDownloadsSyncing(servers, false);
    cssWatcherState.activeDownloads = Math.max(0, cssWatcherState.activeDownloads - 1);
    removeCssDownloadLock(downloadLockPath);
  }

  const failedDownloads = results.filter(result => !result.success);
  const successfulDownloads = results.filter(result => result.success);

  if (failedDownloads.length > 0) {
    logger.warn('No se pudieron descargar todos los CSS', {
      failed: failedDownloads.map(result => result.server)
    });
  }

  if (successfulDownloads.length > 0) {
    openCssFilesInCode(downloadsDir, successfulDownloads.map(result => result.localPath));
  }
}

async function handleNewFile(fileInfo) {
  const { filePath, brand, relativePath, fileName } = fileInfo;

  try {
    const servers = buildServersFromConfig();

    if (!validateServers(servers)) {
      return;
    }

    logger.info('Iniciando carga a FTP...', { file: fileName, brand });

    const results = await uploadToAllFtps(
      servers,
      filePath,
      relativePath,
      () => askConfirmation('\nSubir archivo a todos los FTP configurados? (s/n): ')
    );

    showUploadSummary({ logger, results });

    if (results.all_success) {
      logger.info('Todas las cargas completadas exitosamente', {
        file: fileName,
        brand
      });
      await downloadAndOpenCssFiles(servers);
    } else {
      logger.warn('Algunas cargas fallaron', {
        file: fileName,
        brand,
        details: results.details.map(detail => ({
          server: detail.server,
          success: detail.success
        }))
      });
    }
  } catch (err) {
    logger.error('Error procesando archivo', {
      file: fileName,
      error: err.message,
      stack: err.stack
    });
  }
}

async function start() {
  try {
    const configuredWatchFolder = process.env.WATCH_FOLDER || serversConfig.watchFolder;
    const watchFolder = path.resolve(configuredWatchFolder);
    const servers = buildServersFromConfig();

    if (!fs.existsSync(watchFolder)) {
      logger.error(`Carpeta no encontrada: ${watchFolder}`, { folder: watchFolder });
      process.exit(1);
    }

    if (!validateServers(servers)) {
      process.exit(1);
    }

    ensureDownloadsDir(downloadsDir);

    showBanner({
      logger,
      watchFolder,
      downloadsFolder: downloadsDir,
      servers
    });

    startImageWatcher(watchFolder, handleNewFile);
    startCssWatcher(downloadsDir, servers, askConfirmation, {
      shouldIgnoreEvent: shouldIgnoreCssEvent,
      isDownloadActive: () => cssWatcherState.activeDownloads > 0 || hasSharedCssDownloadLock()
    });

    process.on('SIGINT', () => {
      logger.info('', {});
      logger.info('Cerrando aplicacion...', {});
      rl.close();
      process.exit(0);
    });
  } catch (err) {
    logger.error('Error iniciando aplicacion', {
      error: err.message,
      stack: err.stack
    });
    process.exit(1);
  }
}

start();
