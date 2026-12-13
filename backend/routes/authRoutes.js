const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'squadride_dev_secret';

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const {
    full_name,
    email,
    phone,
    password,
    college_name,
    profile_image,
    contact_name,   // <-- 1. Add these two fields
    contact_phone,
  } = req.body;

  if (!full_name || !email || !password) {
    return res.status(400).json({ error: 'full_name, email, and password are required' });
  }

  try {
    const existing = await pool.query('SELECT user_id FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, profile_image, college_name)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING user_id, full_name, email, phone, profile_image, college_name, is_verified, created_at`,
      [full_name, email, phone || null, password_hash, profile_image || null, college_name || null]
    );

    const user = rows[0];

    // <-- 2. Add this block right after `const user = rows[0];`
    if (contact_name && contact_phone) {
      await pool.query(
        `INSERT INTO trusted_contacts (user_id, contact_name, contact_phone, relationship)
         VALUES ($1, $2, $3, 'Trusted Contact')`,
        [user.user_id, contact_name.trim(), contact_phone.trim()]
      );
    }

    const token = jwt.sign({ user_id: user.user_id, email: user.email }, JWT_SECRET, {
      expiresIn: '7d',
    });

    res.status(201).json({ user, token });
  } catch (err) {
    console.error('Register error:', err.message);
    res.status(500).json({ error: 'Failed to register user' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    const { rows } = await pool.query(
      `SELECT user_id, full_name, email, phone, password_hash, profile_image, college_name, is_verified
       FROM users
       WHERE email = $1`,
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = rows[0];
    const isBcryptHash = user.password_hash.startsWith('$2');
    const isMatch = isBcryptHash
    ? await bcrypt.compare(password, user.password_hash)
  : password === user.password_hash;
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ user_id: user.user_id, email: user.email }, JWT_SECRET, {
      expiresIn: '7d',
    });

    delete user.password_hash;
    res.json({ user, token });
  } catch (err) {
    console.error('Login error:', err.message);
    res.status(500).json({ error: 'Login failed' });
  }
});

// GET /api/auth/users/:userId
router.get('/users/:userId', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT user_id, full_name, email, phone, profile_image, college_name, is_verified, created_at
       FROM users
       WHERE user_id = $1`,
      [req.params.userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error('Fetch user error:', err.message);
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

module.exports = router;