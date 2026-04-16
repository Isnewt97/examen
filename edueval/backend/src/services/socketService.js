/**
 * Service WebSocket — Socket.io
 * Gestion du temps réel pour le suivi des examens
 */

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const logger = require('../utils/logger');

let io;

/**
 * Initialise le serveur Socket.io
 */
function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000,
    // Adapter Redis pour la scalabilité horizontale (si plusieurs instances)
    // adapter: createAdapter(redisClient, redisClient.duplicate()),
  });

  // ─── Middleware d'authentification ────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace('Bearer ', '');

    if (!token) {
      return next(new Error('Token d\'authentification requis'));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (err) {
      next(new Error('Token invalide'));
    }
  });

  // ─── Gestion des connexions ───────────────────────────────
  io.on('connection', (socket) => {
    const { userId, role } = socket.user;
    logger.debug(`WebSocket connecté: ${userId} (${role})`);

    // ── Professeur : rejoindre la room de surveillance d'un examen
    socket.on('professor:watch_exam', ({ examId }) => {
      if (role !== 'professor' && role !== 'admin') {
        socket.emit('error', { message: 'Accès non autorisé' });
        return;
      }
      socket.join(`exam:${examId}`);
      logger.debug(`Prof ${userId} surveille l'examen ${examId}`);
      socket.emit('professor:watching', { examId });
    });

    socket.on('professor:leave_exam', ({ examId }) => {
      socket.leave(`exam:${examId}`);
    });

    // ── Étudiant : rejoindre la room d'un examen
    socket.on('student:join_exam', ({ examId, submissionId }) => {
      socket.join(`student:${submissionId}`);
      logger.debug(`Étudiant ${userId} dans l'examen ${examId}`);
    });

    // ── Heartbeat pour maintenir la connexion
    socket.on('ping', () => {
      socket.emit('pong', { timestamp: Date.now() });
    });

    socket.on('disconnect', (reason) => {
      logger.debug(`WebSocket déconnecté: ${userId} (${reason})`);
    });

    socket.on('error', (err) => {
      logger.error(`WebSocket erreur: ${userId}`, err);
    });
  });

  logger.info('🔌 Socket.io initialisé');
  return io;
}

/**
 * Récupère l'instance io
 */
function getIO() {
  if (!io) {
    throw new Error('Socket.io non initialisé');
  }
  return io;
}

/**
 * Envoyer un avertissement de temps à un étudiant
 */
function sendTimeWarning(submissionId, remainingSeconds) {
  if (!io) return;
  io.to(`student:${submissionId}`).emit('exam:time_warning', {
    remainingSeconds,
    message: `Il vous reste ${Math.floor(remainingSeconds / 60)} minute(s)`,
  });
}

/**
 * Forcer la soumission d'un étudiant (temps écoulé)
 */
function forceSubmit(submissionId, reason = 'time_expired') {
  if (!io) return;
  io.to(`student:${submissionId}`).emit('exam:force_submit', {
    reason,
    message: reason === 'time_expired'
      ? 'Temps écoulé. Votre copie a été soumise automatiquement.'
      : 'Votre copie a été soumise par l\'administrateur.',
  });
}

module.exports = { initSocket, getIO, sendTimeWarning, forceSubmit };
