const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// POST /api/safety/start — Start a Safe-Walk Relay countdown timer
router.post('/start', async (req, res) => {
  const {
    user_id,
    squad_id = null,
    start_location,
    destination,
    duration_minutes = 10,
  } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO safe_walk_checkins (user_id, squad_id, start_location, destination, expected_arrival)
       VALUES ($1, $2, $3, $4, NOW() + ($5 * INTERVAL '1 minute'))
       RETURNING *`,
      [user_id, squad_id, start_location || null, destination || null, Number(duration_minutes)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/safety/:checkinId/safe — One-tap "Reached Safely" confirmation
router.patch('/:checkinId/safe', async (req, res) => {
  const { checkinId } = req.params;

  try {
    const result = await pool.query(
      `UPDATE safe_walk_checkins
       SET status = 'SAFE', completed_at = NOW()
       WHERE checkin_id = $1
       RETURNING *`,
      [checkinId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Check-in session not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/safety/status/:userId — Check active timer & auto-trigger OVERDUE alert
router.get('/status/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    // Escalate any expired ACTIVE check-ins to OVERDUE
    await pool.query(
      `UPDATE safe_walk_checkins
       SET status = 'OVERDUE'
       WHERE user_id = $1
         AND status = 'ACTIVE'
         AND expected_arrival < NOW()`,
      [userId]
    );

    const activeRes = await pool.query(
      `SELECT * FROM safe_walk_checkins
       WHERE user_id = $1 AND status IN ('ACTIVE', 'OVERDUE')
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId]
    );

    if (activeRes.rows.length === 0) {
      return res.json({ checkin: null, alert_contacts: [] });
    }

    const checkin = activeRes.rows[0];
    let alert_contacts = [];

    if (checkin.status === 'OVERDUE') {
      const contactsRes = await pool.query(
        'SELECT * FROM trusted_contacts WHERE user_id = $1',
        [userId]
      );
      alert_contacts = contactsRes.rows;
    }

    res.json({ checkin, alert_contacts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;