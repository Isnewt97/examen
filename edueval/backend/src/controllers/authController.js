/**
 * Contrôleur d'authentification
 * Gestion inscription, connexion, refresh token, déconnexion
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { User, RefreshToken } = require('../models');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

/**
 * Génère un access token JWT (courte durée)
 */
function generateAccessToken(userId, role) {
  return jwt.sign(
    { userId, role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
}

/**
 * Génère un refresh token opaque (longue durée)
 */
function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

/**
 * POST /api/auth/register
 * Inscription d'un nouvel utilisateur
 */
exports.register = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password, role, institution } = req.body;

    // Vérifier si l'email existe déjà
    const existing = await User.findOne({ where: { email: email.toLowerCase() } });
    if (existing) {
      throw new AppError('Cet email est déjà utilisé', 409);
    }

    // Créer l'utilisateur (le hook beforeCreate hashera le mot de passe)
    const user = await User.create({
      first_name: firstName,
      last_name: lastName,
      email: email.toLowerCase(),
      password_hash: password,  // Hashé par le hook
      role: ['professor', 'student'].includes(role) ? role : 'student',
      institution,
    });

    // Générer les tokens
    const accessToken = generateAccessToken(user.id, user.role);
    const refreshTokenValue = generateRefreshToken();

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 jours

    await RefreshToken.create({
      user_id: user.id,
      token: refreshTokenValue,
      expires_at: expiresAt,
      device_info: req.headers['user-agent']?.substring(0, 200),
    });

    logger.info(`Nouvel utilisateur inscrit: ${user.email} (${user.role})`);

    res.status(201).json({
      message: 'Inscription réussie',
      accessToken,
      refreshToken: refreshTokenValue,
      user: user.toPublicJSON(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/login
 * Connexion d'un utilisateur existant
 */
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // Chercher l'utilisateur
    const user = await User.findOne({ where: { email: email.toLowerCase() } });
    if (!user) {
      throw new AppError('Email ou mot de passe incorrect', 401);
    }

    // Vérifier si compte bloqué
    if (user.locked_until && user.locked_until > new Date()) {
      const remainingMs = user.locked_until - new Date();
      const remainingMin = Math.ceil(remainingMs / 60000);
      throw new AppError(`Compte temporairement bloqué. Réessayez dans ${remainingMin} minute(s).`, 423);
    }

    // Vérifier le mot de passe
    const isValid = await user.validatePassword(password);
    if (!isValid) {
      // Incrémenter les tentatives échouées
      const attempts = (user.failed_login_attempts || 0) + 1;
      const updates = { failed_login_attempts: attempts };

      // Bloquer après 5 tentatives (30 minutes)
      if (attempts >= 5) {
        const lockUntil = new Date();
        lockUntil.setMinutes(lockUntil.getMinutes() + 30);
        updates.locked_until = lockUntil;
        logger.warn(`Compte bloqué: ${user.email} après ${attempts} tentatives`);
      }

      await user.update(updates);
      throw new AppError('Email ou mot de passe incorrect', 401);
    }

    // Connexion réussie → reset les tentatives
    await user.update({
      failed_login_attempts: 0,
      locked_until: null,
      last_login_at: new Date(),
    });

    // Générer les tokens
    const accessToken = generateAccessToken(user.id, user.role);
    const refreshTokenValue = generateRefreshToken();

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Révoquer les anciens refresh tokens de cet appareil (optionnel)
    await RefreshToken.create({
      user_id: user.id,
      token: refreshTokenValue,
      expires_at: expiresAt,
      device_info: req.headers['user-agent']?.substring(0, 200),
    });

    logger.info(`Connexion: ${user.email}`);

    res.json({
      message: 'Connexion réussie',
      accessToken,
      refreshToken: refreshTokenValue,
      user: user.toPublicJSON(),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/refresh
 * Renouvellement de l'access token via refresh token
 */
exports.refresh = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      throw new AppError('Refresh token requis', 400);
    }

    // Chercher le refresh token
    const tokenDoc = await RefreshToken.findOne({
      where: { token: refreshToken, is_revoked: false },
      include: [{ model: User, as: 'User' }],  // Note: belongsTo sans alias
    });

    if (!tokenDoc) {
      throw new AppError('Refresh token invalide ou révoqué', 401);
    }

    // Vérifier expiration
    if (tokenDoc.expires_at < new Date()) {
      await tokenDoc.update({ is_revoked: true });
      throw new AppError('Refresh token expiré, reconnectez-vous', 401);
    }

    const user = await User.findByPk(tokenDoc.user_id);
    if (!user || !user.is_active) {
      throw new AppError('Utilisateur inactif', 401);
    }

    // Rotation du refresh token (sécurité)
    await tokenDoc.update({ is_revoked: true });

    const newAccessToken = generateAccessToken(user.id, user.role);
    const newRefreshToken = generateRefreshToken();

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await RefreshToken.create({
      user_id: user.id,
      token: newRefreshToken,
      expires_at: expiresAt,
      device_info: req.headers['user-agent']?.substring(0, 200),
    });

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/logout
 * Déconnexion (révocation du refresh token)
 */
exports.logout = async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (refreshToken) {
      await RefreshToken.update(
        { is_revoked: true },
        { where: { token: refreshToken } }
      );
    }

    res.json({ message: 'Déconnexion réussie' });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/auth/me
 * Profil de l'utilisateur connecté
 */
exports.getMe = async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.userId);
    if (!user) throw new AppError('Utilisateur non trouvé', 404);

    res.json({ user: user.toPublicJSON() });
  } catch (error) {
    next(error);
  }
};
