/**
 * Middleware de validation express-validator
 */
const { validationResult } = require('express-validator');
const { AppError } = require('./errorHandler');

exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map(e => `${e.path}: ${e.msg}`);
    return next(new AppError('Données invalides', 400, messages));
  }
  next();
};
