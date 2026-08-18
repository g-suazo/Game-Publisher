function showUploadSummary({ logger, results }) {
  logger.info('', {});
  logger.info('RESUMEN DE CARGA', {});
  logger.info('---------------------------------------------------', {});
  results.details.forEach(detail => {
    logger.info(`  ${detail.message}`, { server: detail.server });
  });
  logger.info('---------------------------------------------------', {});
}

module.exports = {
  showUploadSummary
};
