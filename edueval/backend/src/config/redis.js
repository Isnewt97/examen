/**
 * Configuration Redis
 */
const Redis = require('ioredis');
const logger = require('../utils/logger');

let client;

async function connectRedis() {
  client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    retryStrategy: (times) => Math.min(times * 100, 3000),
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    lazyConnect: false,
  });

  client.on('connect', () => logger.debug('Redis: connexion établie'));
  client.on('error', (err) => logger.error('Redis error:', err.message));
  client.on('reconnecting', () => logger.warn('Redis: reconnexion...'));

  await client.ping();
  return client;
}

function getRedis() {
  if (!client) throw new Error('Redis non initialisé');
  return client;
}

module.exports = { connectRedis, getRedis };
