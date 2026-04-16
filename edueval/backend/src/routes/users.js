/**
 * Routes utilisateurs
 */
const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { User } = require('../models');
const { AppError } = require('../utils/errors');

router.use(authenticate);

// Profil
router.get('/profile', async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.userId);
    if (!user) throw new AppError('Utilisateur non trouvé', 404);
    res.json({ user: user.toPublicJSON() });
  } catch (err) { next(err); }
});

// Mise à jour profil
router.patch('/profile', async (req, res, next) => {
  try {
    const user = await User.findByPk(req.user.userId);
    const { firstName, lastName, institution } = req.body;
    await user.update({
      first_name: firstName ?? user.first_name,
      last_name: lastName ?? user.last_name,
      institution: institution ?? user.institution,
    });
    res.json({ user: user.toPublicJSON() });
  } catch (err) { next(err); }
});

// Changement de mot de passe
router.patch('/password', async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findByPk(req.user.userId);
    const valid = await user.validatePassword(currentPassword);
    if (!valid) throw new AppError('Mot de passe actuel incorrect', 400);
    await user.update({ password_hash: newPassword });
    res.json({ message: 'Mot de passe mis à jour' });
  } catch (err) { next(err); }
});

module.exports = router;
