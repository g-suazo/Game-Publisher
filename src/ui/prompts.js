function createPromptQueue({ logger, readlineInterface }) {
  let questionQueue = Promise.resolve();

  function askConfirmation(question) {
    const queuedQuestion = questionQueue.then(() => (
      new Promise((resolve) => {
        readlineInterface.question(question, (answer) => {
          const normalizedAnswer = answer.trim().toLowerCase();
          resolve(normalizedAnswer === 's' || normalizedAnswer === 'y');
        });
      })
    ));

    questionQueue = queuedQuestion.catch((err) => {
      logger.error('Error en cola de preguntas', {
        error: err.message,
        stack: err.stack
      });
    });

    return queuedQuestion;
  }

  return {
    askConfirmation
  };
}

module.exports = {
  createPromptQueue
};
