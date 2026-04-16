/**
 * Middleware d'authentification JWT
 */

const jwt = require('jsonwebtoken');
const { AppError } = require('../utils/errors');

/**
 * Vérifie le JWT et attache req.user
 */
exports.authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Token d\'authentification requis', 401));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Token expiré', 401));
    }
    return next(new AppError('Token invalide', 401));
  }
};

/**
 * Vérifie que l'utilisateur a le bon rôle
 * Usage: authorize('professor'), authorize('admin', 'professor')
 */
exports.authorize = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Non authentifié', 401));
  }

  if (!roles.includes(req.user.role)) {
    return next(new AppError(
      `Accès refusé. Rôle requis: ${roles.join(' ou ')}`, 403
    ));
  }

  next();
};
