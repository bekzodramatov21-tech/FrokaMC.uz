const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { readJSON, writeJSON } = require('../storage');
const { requireAuth, requireAdmin } = require('../middleware/auth');

// POST /api/reports - Authenticated player submits a report
router.post('/', requireAuth, (req, res) => {
  try {
    const { player, reason } = req.body;
    if (!player || !player.trim()) {
      return res.status(400).json({ success: false, message: 'Qoidabuzar o\'yinchi nikini kiriting!' });
    }
    if (!reason || !reason.trim() || reason.trim().length < 4) {
      return res.status(400).json({ success: false, message: 'Shikoyat sababini batafsilroq yozing (kamida 4 ta belgi)!' });
    }

    const reports = readJSON('reports.json', []);
    const reporter = req.user.nickname || req.user.username || 'O\'yinchi';

    const newReport = {
      id: 'rep_' + crypto.randomUUID().slice(0, 8),
      player: player.trim(),
      reporter,
      reason: reason.trim(),
      status: 'pending',
      time: 'Hozirgina',
      createdAt: new Date().toISOString()
    };

    reports.unshift(newReport);
    writeJSON('reports.json', reports);

    res.json({
      success: true,
      message: `${newReport.player} bo'yicha shikoyatingiz Moderatorlarga yuborildi!`,
      report: newReport
    });
  } catch (err) {
    console.error('Submit report error:', err);
    res.status(500).json({ success: false, message: 'Shikoyat yuborishda xatolik yuz berdi' });
  }
});

// GET /api/reports - Admin/Moderator list reports
router.get('/', requireAdmin, (req, res) => {
  const reports = readJSON('reports.json', []);
  res.json({ success: true, reports });
});

module.exports = router;
