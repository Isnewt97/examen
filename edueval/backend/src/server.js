/**
 * EduEval - Serveur principal
 * Point d'entrée de l'application backend
 */

require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initSocket } = require('./services/socketService');
const { connectDB } = require('./config/database');
const { connectRedis } = require('./config/redis');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Connexion base de données
    await connectDB();
    logger.info('✅ PostgreSQL connecté');

    // Connexion Redis
    await connectRedis();
    logger.info('✅ Redis connecté');

    // Création du serveur HTTP
    const server = http.createServer(app);

    // Initialisation WebSocket
    initSocket(server);
    logger.info('✅ WebSocket initialisé');

    // Démarrage du serveur
    server.listen(PORT, () => {
      logger.info(`🚀 Serveur EduEval démarré sur le port ${PORT}`);
      logger.info(`📚 Environnement: ${process.env.NODE_ENV}`);
      logger.info(`🔗 API: http://localhost:${PORT}/api`);
    });

    // Gestion gracieuse de l'arrêt
    const gracefulShutdown = (signal) => {
      logger.info(`${signal} reçu. Arrêt gracieux...`);
      server.close(() => {
        logger.info('Serveur HTTP fermé');
        process.exit(0);
      });
      // Force quit après 10s
      setTimeout(() => process.exit(1), 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Gestion des erreurs non catchées
    process.on('uncaughtException', (err) => {
      logger.error('Uncaught Exception:', err);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
      process.exit(1);
    });

  } catch (error) {
    logger.error('❌ Erreur démarrage serveur:', error);
    process.exit(1);
  }
}

startServer();
