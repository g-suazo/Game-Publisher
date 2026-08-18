const Client = require('basic-ftp').Client;
const path = require('path');
const logger = require('../logger');

function buildRemoteFilePath(remoteBasePath, relativePath) {
  const normalizedBase = (remoteBasePath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  const normalizedRelative = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');

  return path.posix.join(normalizedBase, normalizedRelative);
}

/**
 * Conecta a un servidor FTP y sube un archivo.
 * @param {Object} serverConfig - Configuracion del servidor {host, user, password}
 * @param {string} localFilePath - Ruta completa del archivo local
 * @param {string} remoteFilePath - Ruta completa del archivo remoto
 * @returns {Promise<{success: boolean, message: string, server: string}>}
 */
async function uploadToFtp(serverConfig, localFilePath, remoteFilePath) {
  const client = new Client();
  const { name, host, user, password } = serverConfig;

  try {
    logger.info(`[${name}] Conectando a servidor FTP...`, {
      server: name,
      host
    });

    await client.access({
      host,
      user,
      password,
      secure: true,
      secureOptions: {
        rejectUnauthorized: false
      },
      connTimeout: 30000,
      pasvTimeout: 30000
    });

    logger.info(`[${name}] Conectado exitosamente`, { server: name });

    const remoteDir = path.posix.dirname(remoteFilePath.replace(/\\/g, '/'));
    logger.info(`[${name}] Creando directorios remotos: ${remoteDir}`, {
      server: name,
      dir: remoteDir
    });

    await client.ensureDir(remoteDir);

    logger.info(`[${name}] Subiendo archivo: ${path.basename(localFilePath)}`, {
      server: name,
      file: path.basename(localFilePath),
      remotePath: remoteFilePath
    });

    await client.uploadFrom(localFilePath, remoteFilePath);

    logger.info(`[${name}] Archivo subido exitosamente`, {
      server: name,
      file: path.basename(localFilePath),
      remotePath: remoteFilePath
    });

    return {
      success: true,
      message: `${name} OK`,
      server: name
    };
  } catch (err) {
    const errMsg = `Error al subir a ${name}: ${err.message}`;
    logger.error(errMsg, {
      server: name,
      error: err.message,
      stack: err.stack
    });

    return {
      success: false,
      message: `${name} FAILED: ${err.message}`,
      server: name,
      error: err
    };
  } finally {
    try {
      await client.close();
      logger.info(`[${name}] Conexion cerrada`, { server: name });
    } catch (err) {
      logger.warn(`[${name}] Error al cerrar conexion`, {
        server: name,
        error: err.message
      });
    }
  }
}

/**
 * Pide una aprobacion antes del primer FTP y sube secuencialmente.
 * Si un servidor falla, no continua con los siguientes.
 * @param {Array<Object>} servers - Configuraciones de servidores
 * @param {string} localFilePath - Ruta completa del archivo local
 * @param {string} relativePath - Ruta relativa remota (ej: bgaming/archivo.jpg)
 * @param {Function} confirmFn - Debe retornar Promise<boolean>
 * @returns {Promise<Object>} - Resultados de cada servidor
 */
async function uploadToAllFtps(servers, localFilePath, relativePath, confirmFn) {
  const results = {
    all_success: true,
    ftp1_success: false,
    ftp2_success: false,
    details: []
  };

  if (!servers.length) {
    results.all_success = false;
    results.details.push({
      success: false,
      message: 'No hay servidores FTP configurados',
      server: 'N/A'
    });
    return results;
  }

  logger.info('Aguardando confirmacion para iniciar carga FTP...', { file: relativePath });
  const confirmed = await confirmFn();

  if (!confirmed) {
    results.all_success = false;
    servers.forEach((server) => {
      results.details.push({
        success: false,
        message: `${server.name} cancelado por confirmacion del usuario`,
        server: server.name
      });
    });
    logger.warn('Carga FTP cancelada por el usuario', { file: relativePath });
    return results;
  }

  for (let index = 0; index < servers.length; index++) {
    const server = servers[index];
    const remoteFilePath = buildRemoteFilePath(server.remotePath, relativePath);
    const result = await uploadToFtp(server, localFilePath, remoteFilePath);

    if (index === 0) {
      results.ftp1_success = result.success;
    } else if (index === 1) {
      results.ftp2_success = result.success;
    }

    results.details.push(result);

    if (!result.success) {
      results.all_success = false;
      logger.warn(`${server.name} fallo; no se continuara con los servidores restantes`, {
        file: relativePath,
        server: server.name
      });
      break;
    }
  }

  return results;
}

module.exports = {
  uploadToFtp,
  uploadToAllFtps,
  buildRemoteFilePath
};
