const express = require('express');
const statsController = require('../controller/statsController');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get(
  '/admin',
  authenticate,
  requireRole('admin'),
  statsController.getAdminStats
);

router.get(
  '/pm-ba',
  authenticate,
  requireRole('pm_ba'),
  statsController.getPmBaStats
);

router.get(
  '/business-owner',
  authenticate,
  requireRole('business_owner'),
  statsController.getBusinessOwnerStats
);

router.get(
  '/business-user',
  authenticate,
  requireRole('business_user'),
  statsController.getBusinessUserStats
);

module.exports = router;
