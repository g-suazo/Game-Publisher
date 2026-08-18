const chokidar = require('chokidar');
const path = require('path');
const logger = require('../logger');

const EXCLUDED_FILE_NAMES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);
const EXCLUDED_EXTENSIONS = new Set(['.tmp', '.crdownload']);

function extractBrand(filePath, watchFolder) {
  try {
    const parentFolder = path.dirname(filePath);
    const watchFolderResolved = path.resolve(watchFolder);

    if (path.resolve(parentFolder) === watchFolderResolved) {
      return 'unknown';
    }

    return path.basename(parentFolder) || 'unknown';
  } catch (err) {
    logger.warn('Error extrayendo brand', { error: err.message, file: filePath });
    return 'unknown';
  }
}

function shouldIgnoreFile(filePath) {
  const fileName = path.basename(filePath).toLowerCase();
  const extension = path.extname(fileName);

  return EXCLUDED_FILE_NAMES.has(fileName) || EXCLUDED_EXTENSIONS.has(extension);
}

function getRelativePath(filePath, watchFolder) {
  const relative = path.relative(watchFolder, filePath);
  return relative.replace(/\\/g, '/');
}

function startImageWatcher(watchFolder, onNewFile) {
  const watcher = chokidar.watch(watchFolder, {
    ignored: (filePath) => {
      const normalized = filePath.replace(/\\/g, '/');
      return normalized.includes('/node_modules/') || shouldIgnoreFile(filePath);
    },
    persistent: true,
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: 2000,
      pollInterval: 100
    }
  });

  watcher.on('add', async (filePath) => {
    if (shouldIgnoreFile(filePath)) {
      logger.info('Archivo ignorado por regla de exclusion', { file: filePath });
      return;
    }

    const brand = extractBrand(filePath, watchFolder);
    const relativePath = getRelativePath(filePath, watchFolder);
    const fileName = path.basename(filePath);

    logger.info('===================================================', {});
    logger.info('Nuevo archivo detectado', { file: filePath });
    logger.info(`Brand: ${brand}`, { brand });
    logger.info(`Archivo: ${fileName}`, { filename: fileName });

    await onNewFile({
      filePath,
      brand,
      relativePath,
      fileName
    });

    logger.info('===================================================', {});
  });

  watcher.on('error', (error) => {
    logger.error('Error en el watcher de imagenes', { error: error.message, stack: error.stack });
  });

  return watcher;
}

module.exports = {
  startImageWatcher,
  extractBrand,
  getRelativePath,
  shouldIgnoreFile
};
