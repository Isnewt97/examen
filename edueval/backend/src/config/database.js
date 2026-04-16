/**
 * Configuration Sequelize / PostgreSQL
 */

const { Sequelize } = require('sequelize');
const logger = require('../utils/logger');

const sequelize = new Sequelize({
  dialect: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || 'edueval',
  username: process.env.DB_USER || 'edueval_user',
  password: process.env.DB_PASSWORD,
  logging: process.env.NODE_ENV === 'development'
    ? (sql) => logger.debug(sql)
    : false,
  pool: {
    max: 20,          // Max connexions simultanées
    min: 5,           // Min connexions maintenues
    acquire: 30000,   // Timeout acquisition (ms)
    idle: 10000,      // Timeout inactivité (ms)
  },
  dialectOptions: {
    ssl: process.env.DB_SSL === 'true' ? {
      require: true,
      rejectUnauthorized: false,
    } : false,
    statement_timeout: 30000,       // 30s max par requête
    idle_in_transaction_session_timeout: 60000,
  },
  define: {
    timestamps: true,
    underscored: true,      // snake_case en DB
    paranoid: false,        // Soft delete désactivé par défaut
  },
});

/**
 * Connexion à la base de données avec retry
 */
async function connectDB(retries = 5, delay = 5000) {
  for (let i = 0; i < retries; i++) {
    try {
      await sequelize.authenticate();
      logger.info('📦 Connexion PostgreSQL établie');

      // Synchronisation en dev (ne pas utiliser en prod - utiliser migrations)
      if (process.env.NODE_ENV === 'development' && process.env.DB_SYNC === 'true') {
        await sequelize.sync({ alter: true });
        logger.info('📦 Modèles synchronisés');
      }

      return sequelize;
    } catch (error) {
      logger.warn(`❌ Tentative DB ${i + 1}/${retries} échouée: ${error.message}`);
      if (i < retries - 1) {
        await new Promise(res => setTimeout(res, delay));
      } else {
        throw new Error(`Impossible de connecter à PostgreSQL après ${retries} tentatives`);
      }
    }
  }
}

module.exports = { sequelize, connectDB };
