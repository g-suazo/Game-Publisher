const Client = require('basic-ftp').Client;
const fs = require('fs');
const path = require('path');
const logger = require('../logger');
const { getLocalCssPath, validateDownloadedCss } = require('./download-css');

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

async function uploadCss(server, downloadsDir) {
  const client = new Client();
  const localPath = getLocalCssPath(downloadsDir, server.name);
  const remoteDir = path.posix.dirname(server.cssRemotePath || '/');
  const remoteName = path.posix.basename(server.cssRemotePath || 'style-games.css');
  const remoteTempPath = path.posix.join(remoteDir, `.${remoteName}.${process.pid}.${Date.now()}.uploading`);
  let tempUploaded = false;

  try {
    if (!server.cssRemotePath) {
      throw new Error(`cssRemotePath no configurado para ${server.name}`);
    }

    if (!fs.existsSync(localPath)) {
      throw new Error(`Archivo local no encontrado: ${localPath}`);
    }

    const localSize = validateDownloadedCss(localPath);

    logger.info(`[${server.name}] Subiendo CSS editado`, {
      server: server.name,
      localPath,
      remotePath: server.cssRemotePath,
      localSize
    });

    await accessClient(client, server);
    await client.uploadFrom(localPath, remoteTempPath);
    tempUploaded = true;

    const uploadedSize = await client.size(remoteTempPath);
    if (uploadedSize !== localSize) {
      throw new Error(`Subida incompleta: local=${localSize}, remoto temporal=${uploadedSize}`);
    }

    await client.rename(remoteTempPath, server.cssRemotePath);
    tempUploaded = false;

    logger.info(`[${server.name}] CSS subido correctamente`, {
      server: server.name,
      remotePath: server.cssRemotePath
    });

    return {
      success: true,
      server: server.name,
      localPath
    };
  } catch (err) {
    if (tempUploaded) {
      try {
        await client.remove(remoteTempPath, true);
      } catch (cleanupError) {
        logger.warn(`[${server.name}] No se pudo eliminar la subida temporal`, {
          remotePath: remoteTempPath,
          error: cleanupError.message
        });
      }
    }

    logger.error(`[${server.name}] Error subiendo CSS`, {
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
      await client.close();
    } catch (err) {
      logger.warn(`[${server.name}] Error al cerrar conexion CSS`, {
        server: server.name,
        error: err.message
      });
    }
  }
}

async function uploadCssToAllServers(servers, downloadsDir) {
  const results = [];

  for (const server of servers) {
    const result = await uploadCss(server, downloadsDir);
    results.push(result);
  }

  return results;
}

module.exports = {
  uploadCss,
  uploadCssToAllServers
};
