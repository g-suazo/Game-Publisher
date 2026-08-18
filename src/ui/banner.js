function showBanner({
  logger,
  watchFolder,
  downloadsFolder,
  servers
}) {
  logger.info('====================================================');
  logger.info('GAME PUBLISHER - FTP SYNC');
  logger.info('====================================================');
  logger.info('');
  logger.info(`Watch Images : ${watchFolder}`);
  logger.info(`Watch CSS    : ${downloadsFolder}`);
  logger.info('');
  logger.info('Servers:');
  servers.forEach((server) => {
    logger.info(`- ${server.name}`);
  });
  logger.info('');
  logger.info('Estado: Observando...');
  logger.info('Presione Ctrl+C para salir');
  logger.info('----------------------------------------------------');
}

module.exports = {
  showBanner
};
