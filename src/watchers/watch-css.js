const chokidar = require('chokidar');
const path = require('path');
const logger = require('../logger');
const { CSS_DOWNLOADS } = require('../ftp/download-css');
const { uploadCssToAllServers } = require('../ftp/upload-css');

const WATCHED_CSS_FILES = new Set([
  CSS_DOWNLOADS.FTP1,
  CSS_DOWNLOADS.FTP2
]);

function isWatchedCssFile(filePath) {
  return WATCHED_CSS_FILES.has(path.basename(filePath).toLowerCase());
}

function startCssWatcher(downloadsDir, servers, confirmFn, options = {}) {
  let promptInProgress = false;
  let debounceTimer = null;

  const watcher = chokidar.watch(downloadsDir, {
    persistent: true,
    ignoreInitial: true,
    depth: 0,
    ignored: filePath => path.basename(filePath).startsWith('.'),
    awaitWriteFinish: {
      stabilityThreshold: 1000,
      pollInterval: 100
    }
  });

  async function handleCssChange(filePath, stats) {
    if (!isWatchedCssFile(filePath)) {
      return;
    }

    if (options.shouldIgnoreEvent && options.shouldIgnoreEvent(filePath, stats)) {
      logger.info('Cambio CSS ignorado por sincronizacion interna', { file: filePath });
      return;
    }

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      if (promptInProgress) {
        return;
      }

      promptInProgress = true;

      try {
        if (options.isDownloadActive && options.isDownloadActive()) {
          logger.warn('Subida CSS bloqueada: hay una descarga activa', { file: filePath });
          return;
        }

        logger.info('Cambio detectado en CSS descargado', { file: filePath });
        logger.info('Revise ambos CSS y sus respaldos antes de autorizar la subida', {
          downloadsFolder: downloadsDir
        });
        const confirmed = await confirmFn('\nYa revisaste ambos CSS completos y deseas subirlos? (s/n): ');

        if (!confirmed) {
          logger.info('CSS guardado localmente; no se subio a ningun servidor', { file: filePath });
          return;
        }

        if (options.isDownloadActive && options.isDownloadActive()) {
          logger.warn('Subida CSS cancelada: comenzo una descarga antes de confirmar', { file: filePath });
          return;
        }

        const results = await uploadCssToAllServers(servers, downloadsDir);
        results.forEach((result) => {
          if (result.success) {
            logger.info(`${result.server} CSS OK`, { server: result.server });
          } else {
            logger.warn(`${result.server} CSS FAILED`, {
              server: result.server,
              error: result.error && result.error.message
            });
          }
        });
      } catch (err) {
        logger.error('Error procesando cambio CSS', {
          file: filePath,
          error: err.message,
          stack: err.stack
        });
      } finally {
        promptInProgress = false;
      }
    }, 500);
  }

  watcher.on('add', handleCssChange);
  watcher.on('change', handleCssChange);
  watcher.on('error', (error) => {
    logger.error('Error en el watcher de CSS', { error: error.message, stack: error.stack });
  });

  return watcher;
}

module.exports = {
  startCssWatcher,
  isWatchedCssFile
};
