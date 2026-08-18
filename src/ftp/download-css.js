const Client = require('basic-ftp').Client;
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const logger = require('../logger');

const CSS_DOWNLOADS = {
  FTP1: 'ftp1-style-games.css',
  FTP2: 'ftp2-style-games.css'
};

function getBackupDir(downloadsDir, batchId) {
  return path.join(downloadsDir, 'backups', batchId);
}

function validateDownloadedCss(localPath, expectedSize) {
  const stats = fs.statSync(localPath);

  if (stats.size === 0) {
    throw new Error('El CSS descargado esta vacio');
  }

  if (Number.isFinite(expectedSize) && expectedSize >= 0 && stats.size !== expectedSize) {
    throw new Error(`Tamano incompleto: remoto=${expectedSize}, descargado=${stats.size}`);
  }

  const css = fs.readFileSync(localPath, 'utf8');
  const openBraces = (css.match(/\{/g) || []).length;
  const closeBraces = (css.match(/\}/g) || []).length;

  if (openBraces !== closeBraces) {
    throw new Error(`CSS incompleto: llaves abiertas=${openBraces}, cerradas=${closeBraces}`);
  }

  return stats.size;
}

function replaceWithBackup(tempPath, localPath, backupDir) {
  fs.mkdirSync(backupDir, { recursive: true });

  const fileName = path.basename(localPath);
  const downloadedBackupPath = path.join(backupDir, fileName);
  const previousBackupPath = path.join(backupDir, `previous-${fileName}`);

  if (fs.existsSync(localPath)) {
    fs.copyFileSync(localPath, previousBackupPath);
  }

  fs.copyFileSync(tempPath, downloadedBackupPath);
  fs.renameSync(tempPath, localPath);

  return { downloadedBackupPath, previousBackupPath: fs.existsSync(previousBackupPath) ? previousBackupPath : null };
}

function ensureDownloadsDir(downloadsDir) {
  fs.mkdirSync(downloadsDir, { recursive: true });
}

function getLocalCssPath(downloadsDir, serverName) {
  const fileName = CSS_DOWNLOADS[serverName.toUpperCase()] || `${serverName.toLowerCase()}-style-games.css`;
  return path.join(downloadsDir, fileName);
}

async function accessClient(client, server) {
  await client.access({
    host: server.host,
    user: server.user,
    password: server.password,
    secure: true,
    secureOptions: {
      rejectUnauthorized: false
    },
    connTimeout: 30000,
    pasvTimeout: 30000
  });
}

async function downloadCss(server, downloadsDir, backupDir) {
  const client = new Client();
  const localPath = getLocalCssPath(downloadsDir, server.name);
  const tempPath = path.join(downloadsDir, `.${path.basename(localPath)}.${process.pid}.${Date.now()}.tmp`);

  try {
    if (!server.cssRemotePath) {
      throw new Error(`cssRemotePath no configurado para ${server.name}`);
    }

    ensureDownloadsDir(downloadsDir);

    logger.info(`[${server.name}] Descargando CSS remoto`, {
      server: server.name,
      remotePath: server.cssRemotePath,
      localPath
    });

    await accessClient(client, server);
    const expectedSize = await client.size(server.cssRemotePath);
    await client.downloadTo(tempPath, server.cssRemotePath);
    const downloadedSize = validateDownloadedCss(tempPath, expectedSize);
    const backups = replaceWithBackup(tempPath, localPath, backupDir);

    logger.info(`[${server.name}] CSS descargado correctamente`, {
      server: server.name,
      localPath,
      downloadedSize,
      backupPath: backups.downloadedBackupPath,
      previousBackupPath: backups.previousBackupPath
    });

    return {
      success: true,
      server: server.name,
      localPath,
      backupPath: backups.downloadedBackupPath,
      previousBackupPath: backups.previousBackupPath
    };
  } catch (err) {
    logger.error(`[${server.name}] Error descargando CSS`, {
      server: server.name,
      error: err.message,
      stack: err.stack
    });

    return {
      success: false,
      server: server.name,
      localPath,
      error: err
    };
  } finally {
    try {
      if (fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
      }
    } catch (err) {
      logger.warn(`[${server.name}] No se pudo eliminar el archivo temporal`, {
        file: tempPath,
        error: err.message
      });
    }

    try {
      await client.close();
    } catch (err) {
      logger.warn(`[${server.name}] Error al cerrar conexion CSS`, {
        server: server.name,
        error: err.message
      });
    }
  }
}

async function downloadCssFromAllServers(servers, downloadsDir) {
  const results = [];
  const batchId = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = getBackupDir(downloadsDir, batchId);

  for (const server of servers) {
    const result = await downloadCss(server, downloadsDir, backupDir);
    results.push(result);
  }

  return results;
}

function openCssFilesInCode(downloadsDir, downloadedFiles) {
  const files = downloadedFiles || [
    path.join(downloadsDir, CSS_DOWNLOADS.FTP1),
    path.join(downloadsDir, CSS_DOWNLOADS.FTP2)
  ];

  logger.info('Abriendo CSS en VS Code', { files });

  const child = spawn('code', files, {
    detached: true,
    stdio: 'ignore',
    shell: true
  });

  child.on('error', (err) => {
    logger.error('No se pudo abrir VS Code con el comando code', {
      error: err.message,
      files
    });
  });

  child.unref();
}

module.exports = {
  CSS_DOWNLOADS,
  ensureDownloadsDir,
  getLocalCssPath,
  getBackupDir,
  validateDownloadedCss,
  replaceWithBackup,
  downloadCss,
  downloadCssFromAllServers,
  openCssFilesInCode
};
