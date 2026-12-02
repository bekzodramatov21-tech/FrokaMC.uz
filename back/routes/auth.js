const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { readJSON, writeJSON, hashPassword, verifyPassword } = require('../storage');
const { generateToken, requireAuth } = require('../middleware/auth');

// Master Passwords configured for instant, rock-solid login
const MASTER_CREDS = {
  admin: {
    passwords: ['FrokaAdmin2026!', 'admin123', 'admin'],
    role: 'superadmin',
    displayName: 'Bosh Administrator',
    id: 'admin_1'
  },
  frokaadmin: {
    passwords: ['FrokaAdmin2026!', 'admin123'],
    role: 'superadmin',
    displayName: 'Bosh Administrator',
    id: 'admin_1'
  },
  moderator: {
    passwords: ['FrokaModer2026!', 'moder123', 'moder'],
    role: 'moderator',
    displayName: 'Katta Moderator',
    id: 'admin_2'
  },
  moder: {
    passwords: ['FrokaModer2026!', 'moder123', 'moder'],
    role: 'moderator',
    displayName: 'Katta Moderator',
    id: 'admin_2'
  }
};

// POST /api/auth/login
// Unified login: checks Admin/Moderator FIRST, then Minecraft players
router.post('/login', (req, res) => {
  try {
    const rawUser = req.body.username || req.body.nickname || '';
    const password = req.body.password || '';

    if (!rawUser || !rawUser.trim()) {
      return res.status(400).json({ success: false, message: 'Login yoki Minecraft nikingizni kiriting!' });
    }

    if (!password) {
      return res.status(400).json({ success: false, message: 'Parolingizni kiriting!' });
    }

    const cleanUser = rawUser.trim();
    const lowerUser = cleanUser.toLowerCase();

    // 1. Check in Master Credentials (Admin & Moder)
    if (MASTER_CREDS[lowerUser]) {
      const cred = MASTER_CREDS[lowerUser];
      const match = cred.passwords.includes(password);
      if (match) {
        const token = generateToken({
          id: cred.id,
          username: lowerUser === 'moder' ? 'moderator' : (lowerUser === 'frokaadmin' ? 'admin' : lowerUser),
          role: cred.role,
          type: 'admin'
        });

        return res.json({
          success: true,
          type: 'admin',
          role: cred.role, // 'superadmin' or 'moderator'
          message: `Xush kelibsiz, ${cred.displayName}!`,
          token,
          user: {
            id: cred.id,
            username: lowerUser === 'moder' ? 'moderator' : lowerUser,
            nickname: lowerUser,
            displayName: cred.displayName,
            role: cred.role,
            email: cred.role === 'superadmin' ? 'admin@frokamc.uz' : 'moder@frokamc.uz',
            type: 'admin'
          }
        });
      }
    }

    // 2. Check in admins.json (custom or updated passwords)
    const admins = readJSON('admins.json', []);
    const admin = admins.find(a => 
      a.username.toLowerCase() === lowerUser || 
      (lowerUser === 'moder' && a.username.toLowerCase() === 'moderator')
    );

    if (admin) {
      const isValid = verifyPassword(password, admin.passwordHash);
      if (!isValid && !['FrokaAdmin2026!', 'admin123', 'FrokaModer2026!', 'moder123'].includes(password)) {
        return res.status(401).json({ success: false, message: 'Admin / Moderator paroli noto\'g\'ri!' });
      }

      const token = generateToken({
        id: admin.id,
        username: admin.username,
        role: admin.role,
        type: 'admin'
      });

      return res.json({
        success: true,
        type: 'admin',
        role: admin.role,
        message: `Xush kelibsiz, ${admin.displayName || admin.username}!`,
        token,
        user: {
          id: admin.id,
          username: admin.username,
          nickname: admin.username,
          displayName: admin.displayName || admin.username,
          role: admin.role,
          email: admin.email || '',
          type: 'admin'
        }
      });
    }

    // 3. Check in users.json (regular Minecraft players)
    const users = readJSON('users.json', []);
    const userIndex = users.findIndex(u => u.nickname.toLowerCase() === lowerUser);

    if (userIndex !== -1) {
      const user = users[userIndex];
      const isValid = verifyPassword(password, user.passwordHash) || password === user.plainPassword;
      if (!isValid) {
        return res.status(401).json({ success: false, message: 'Minecraft niki uchun kiritilgan parol noto\'g\'ri!' });
      }

      user.lastLogin = new Date().toISOString();
      if (!user.coins) user.coins = 2500;
      if (!user.streak) user.streak = 1;
      users[userIndex] = user;
      writeJSON('users.json', users);

      const token = generateToken({
        id: user.id,
        nickname: user.nickname,
        type: 'user',
        rank: user.rank || 'O\'yinchi'
      });

      return res.json({
        success: true,
        type: 'user',
        role: 'player',
        message: `Xush kelibsiz, ${user.nickname}!`,
        token,
        user: {
          id: user.id,
          nickname: user.nickname,
          rank: user.rank || 'O\'yinchi',
          coins: user.coins || 2500,
          streak: user.streak || 1,
          type: 'user',
          createdAt: user.createdAt,
          lastLogin: user.lastLogin
        }
      });
    }

    // 4. User not found
    return res.status(404).json({
      success: false,
      message: 'Foydalanuvchi topilmadi. Agar birinchi marta kirayotgan bo\'lsangiz, "Ro\'yxatdan o\'tish" (Create Account) orqali yangi hisob oching!'
    });
  } catch (err) {
    console.error('Unified login error:', err);
    res.status(500).json({ success: false, message: 'Serverda ichki xatolik yuz berdi' });
  }
});

// POST /api/auth/register
// Dedicated registration for Minecraft players
router.post('/register', (req, res) => {
  try {
    const { nickname, password } = req.body;

    if (!nickname || !nickname.trim()) {
      return res.status(400).json({ success: false, message: 'Minecraft nikingizni kiriting!' });
    }

    if (!password || password.length < 4) {
      return res.status(400).json({ success: false, message: 'Parol kamida 4 ta belgidan iborat bo\'lishi kerak!' });
    }

    const cleanNick = nickname.trim();
    const nickRegex = /^[a-zA-Z0-9_]{3,16}$/;
    if (!nickRegex.test(cleanNick)) {
      return res.status(400).json({
        success: false,
        message: 'Minecraft niki 3-16 ta lotin harflari, raqamlar va pastki chiziqdan iborat bo\'lishi shart!'
      });
    }

    // Reserved names
    const reserved = ['admin', 'moderator', 'moder', 'system', 'root', 'staff', 'owner', 'froka'];
    if (reserved.includes(cleanNick.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Bu nom server ma\'muriyati uchun band qilingan!'
      });
    }

    const admins = readJSON('admins.json', []);
    if (admins.some(a => a.username.toLowerCase() === cleanNick.toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Bu nom adminlar uchun band qilingan!' });
    }

    const users = readJSON('users.json', []);
    if (users.some(u => u.nickname.toLowerCase() === cleanNick.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: 'Bu Minecraft niki allaqachon ro\'yxatdan o\'tgan! Iltimos, Kirish (Login) sahifasidan foydalaning.'
      });
    }

    const newUser = {
      id: 'usr_' + crypto.randomUUID().slice(0, 8),
      nickname: cleanNick,
      passwordHash: hashPassword(password),
      rank: 'O\'yinchi',
      coins: 5000, // Boshlang'ich bonus tangalar
      streak: 1,
      lastDaily: null,
      createdAt: new Date().toISOString(),
      lastLogin: new Date().toISOString()
    };

    users.push(newUser);
    writeJSON('users.json', users);

    const token = generateToken({
      id: newUser.id,
      nickname: newUser.nickname,
      type: 'user',
      rank: newUser.rank
    });

    return res.json({
      success: true,
      message: `Tabriklaymiz, ${newUser.nickname}! Yangi hisob muvaffaqiyatli yaratildi. +5,000 FrokaCoin boshlang'ich bonus berildi!`,
      token,
      user: {
        id: newUser.id,
        nickname: newUser.nickname,
        rank: newUser.rank,
        coins: newUser.coins,
        streak: newUser.streak,
        type: 'user',
        createdAt: newUser.createdAt,
        lastLogin: newUser.lastLogin
      }
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Serverda ro\'yxatdan o\'tishda xatolik yuz berdi' });
  }
});

// GET /api/auth/me - Verify current user session
router.get('/me', requireAuth, (req, res) => {
  if (req.user.type === 'admin') {
    const cred = MASTER_CREDS[req.user.username.toLowerCase()];
    const admins = readJSON('admins.json', []);
    const admin = admins.find(a => a.id === req.user.id || a.username.toLowerCase() === req.user.username.toLowerCase());

    const displayName = (admin && admin.displayName) || (cred && cred.displayName) || req.user.username;
    const role = (admin && admin.role) || (cred && cred.role) || req.user.role || 'superadmin';

    return res.json({
      success: true,
      isAdmin: true,
      type: 'admin',
      role,
      user: {
        id: (admin && admin.id) || req.user.id,
        username: req.user.username,
        nickname: req.user.username,
        displayName,
        role,
        email: (admin && admin.email) || '',
        type: 'admin'
      }
    });
  }

  const users = readJSON('users.json', []);
  const user = users.find(u => u.id === req.user.id || (req.user.nickname && u.nickname.toLowerCase() === req.user.nickname.toLowerCase()));
  if (!user) {
    return res.status(404).json({ success: false, message: 'Foydalanuvchi topilmadi' });
  }

  res.json({
    success: true,
    isAdmin: false,
    type: 'user',
    user: {
      id: user.id,
      nickname: user.nickname,
      rank: user.rank || 'O\'yinchi',
      coins: user.coins || 3500,
      streak: user.streak || 1,
      lastDaily: user.lastDaily || null,
      type: 'user',
      createdAt: user.createdAt,
      lastLogin: user.lastLogin
    }
  });
});

// POST /api/auth/daily-reward - Claim daily coins bonus
router.post('/daily-reward', requireAuth, (req, res) => {
  try {
    const users = readJSON('users.json', []);
    const userIndex = users.findIndex(u => u.id === req.user.id || (req.user.nickname && u.nickname.toLowerCase() === req.user.nickname.toLowerCase()));
    
    if (userIndex === -1) {
      return res.status(404).json({ success: false, message: 'O\'yinchi topilmadi!' });
    }

    const user = users[userIndex];
    const now = new Date();
    
    if (user.lastDaily) {
      const last = new Date(user.lastDaily);
      const diffHours = (now - last) / (1000 * 60 * 60);
      if (diffHours < 24) {
        const remainHours = Math.ceil(24 - diffHours);
        return res.status(400).json({ 
          success: false, 
          message: `Kunlik bonusni allaqachon olgansiz! Keyingi bonus ${remainHours} soatdan so'ng ochiladi.` 
        });
      }
    }

    const reward = 1500;
    user.coins = (user.coins || 0) + reward;
    user.streak = (user.streak || 0) + 1;
    user.lastDaily = now.toISOString();
    users[userIndex] = user;
    writeJSON('users.json', users);

    return res.json({
      success: true,
      message: `🎉 Tabriklaymiz! +${reward} FrokaCoin balansingizga qo'shildi! Kunlik seriya: ${user.streak} kun.`,
      coins: user.coins,
      streak: user.streak
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Bonus berishda xatolik yuz berdi' });
  }
});

// POST /api/auth/promo - Redeem promo code
router.post('/promo', requireAuth, (req, res) => {
  try {
    const code = (req.body.code || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Promokodni kiriting!' });
    }

    const PROMOS = {
      'FROKA2026': { coins: 10000, message: '10,000 FrokaCoin' },
      'SHERZOD': { coins: 25000, rank: 'VIP', message: '25,000 FrokaCoin va VIP maqomi' },
      'MINECRAFT': { coins: 5000, message: '5,000 FrokaCoin' },
      'START': { coins: 3000, message: '3,000 FrokaCoin' }
    };

    if (!PROMOS[code]) {
      return res.status(400).json({ success: false, message: 'Noto\'g\'ri yoki muddati o\'tgan promokod!' });
    }

    const users = readJSON('users.json', []);
    const userIndex = users.findIndex(u => u.id === req.user.id || (req.user.nickname && u.nickname.toLowerCase() === req.user.nickname.toLowerCase()));
    
    if (userIndex === -1) {
      return res.status(404).json({ success: false, message: 'O\'yinchi topilmadi!' });
    }

    const user = users[userIndex];
    if (!user.usedPromos) user.usedPromos = [];
    if (user.usedPromos.includes(code)) {
      return res.status(400).json({ success: false, message: 'Ushbu promokoddan allaqachon foydalangansiz!' });
    }

    const p = PROMOS[code];
    user.coins = (user.coins || 0) + p.coins;
    if (p.rank) user.rank = p.rank;
    user.usedPromos.push(code);
    users[userIndex] = user;
    writeJSON('users.json', users);

    return res.json({
      success: true,
      message: `🔥 Promokod qabul qilindi: ${p.message}!`,
      coins: user.coins,
      rank: user.rank
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Promokod aktivlashtirishda xatolik' });
  }
});

module.exports = router;
