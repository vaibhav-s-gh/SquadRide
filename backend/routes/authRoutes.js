const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');

const router = express.Router();

const hashPassword = (password) =>
  crypto.createHash('sha256').update(password).digest('hex');

// POST /api/auth/register — Student signup + optional emergency contact
router.post('/register', async (req, res) => {
  const {
    full_name,
    email,
    phone,
    password,
    college_name,
    contact_name,
    contact_phone,
    relationship,
  } = req.body;

  if (!full_name || !email || !password) {
    return res.status(400).json({ error: 'full_name, email, and password are required' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const is_verified =
      normalizedEmail.endsWith('.edu') ||
      normalizedEmail.endsWith('.edu.in') ||
      normalizedEmail.endsWith('.ac.in');

    const userRes = await pool.query(
      `INSERT INTO users (full_name, email, phone, password_hash, college_name, is_verified)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING user_id, full_name, email, phone, college_name, is_verified, created_at`,
      [full_name, normalizedEmail, phone || null, hashPassword(password), college_name || null, is_verified]
    );

    const user = userRes.rows[0];

    if (contact_name && contact_phone) {
      await pool.query(
        `INSERT INTO trusted_contacts (user_id, contact_name, contact_phone, relationship)
         VALUES ($1, $2, $3, $4)`,
        [user.user_id, contact_name, contact_phone, relationship || 'Emergency Contact']
      );
    }

    res.status(201).json({ user });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// POST /api/auth/login — Student login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await pool.query(
      `SELECT user_id, full_name, email, phone, college_name, is_verified, password_hash
       FROM users
       WHERE LOWER(email) = LOWER($1)`,
      [email.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = result.rows[0];
    const isValid =
      user.password_hash === hashPassword(password) || user.password_hash === password;

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    delete user.password_hash;

    const contacts = await pool.query(
      'SELECT * FROM trusted_contacts WHERE user_id = $1 ORDER BY contact_id ASC',
      [user.user_id]
    );

    res.json({ user, trusted_contacts: contacts.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/contacts — Add a trusted contact for Safe-Walk Relay
router.post('/contacts', async (req, res) => {
  const { user_id, contact_name, contact_phone, contact_email, relationship } = req.body;

  if (!user_id || !contact_name || !contact_phone) {
    return res.status(400).json({ error: 'user_id, contact_name, and contact_phone are required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO trusted_contacts (user_id, contact_name, contact_phone, contact_email, relationship)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user_id, contact_name, contact_phone, contact_email || null, relationship || 'Emergency Contact']
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;