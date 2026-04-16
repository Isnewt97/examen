/**
 * Routes d'authentification
 */
const express = require('express');
const { body } = require('express-validator');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

router.post('/register', [
  body('firstName').trim().isLength({ min: 2, max: 100 }).withMessage('Prénom requis (2-100 caractères)'),
  body('lastName').trim().isLength({ min: 2, max: 100 }).withMessage('Nom requis'),
  body('email').isEmail().normalizeEmail().withMessage('Email invalide'),
  body('password').isLength({ min: 8 }).withMessage('Mot de passe: 8 caractères minimum')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/).withMessage('Le mot de passe doit contenir majuscule, minuscule et chiffre'),
  body('role').optional().isIn(['professor', 'student']),
], validate, authController.register);

router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
], validate, authController.login);

router.post('/refresh', [
  body('refreshToken').notEmpty().withMessage('Refresh token requis'),
], validate, authController.refresh);

router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.getMe);

module.exports = router;
