const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// GET /api/squads — List all OPEN squads with member counts
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT s.*, COUNT(sm.user_id)::int AS member_count
      FROM squads s
      LEFT JOIN squad_members sm ON s.squad_id = sm.squad_id
      WHERE s.status = 'OPEN'
      GROUP BY s.squad_id
      ORDER BY s.departure_time ASC
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/squads/match — Find compatible squad within +/- 10 mins or create a new one
router.post('/match', async (req, res) => {
  const {
    user_id,
    origin,
    destination_sector,
    departure_time,
    max_capacity = 4,
  } = req.body;

  if (!user_id || !origin || !destination_sector) {
    return res.status(400).json({ error: 'user_id, origin, and destination_sector are required' });
  }

  const targetTime = departure_time || new Date().toISOString();

  try {
    const matchRes = await pool.query(
      `SELECT s.*, COUNT(sm.user_id)::int AS member_count
       FROM squads s
       LEFT JOIN squad_members sm ON s.squad_id = sm.squad_id
       WHERE s.status = 'OPEN'
         AND LOWER(s.destination_sector) = LOWER($1)
         AND ABS(EXTRACT(EPOCH FROM (s.departure_time - $2::timestamp))) <= 600
       GROUP BY s.squad_id
       HAVING COUNT(sm.user_id) < s.max_capacity
       ORDER BY ABS(EXTRACT(EPOCH FROM (s.departure_time - $2::timestamp))) ASC
       LIMIT 1`,
      [destination_sector.trim(), targetTime]
    );

    let squad;
    const matched = matchRes.rows.length > 0;

    if (matched) {
      squad = matchRes.rows[0];
    } else {
      const created = await pool.query(
        `INSERT INTO squads (creator_id, origin, destination_sector, departure_time, max_capacity)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [user_id, origin.trim(), destination_sector.trim(), targetTime, max_capacity]
      );
      squad = created.rows[0];
    }

    await pool.query(
      `INSERT INTO squad_members (squad_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (squad_id, user_id) DO NOTHING`,
      [squad.squad_id, user_id]
    );

    // Update squad status to FULL if capacity is reached
    await pool.query(
      `UPDATE squads
       SET status = 'FULL'
       WHERE squad_id = $1
         AND (SELECT COUNT(*) FROM squad_members WHERE squad_id = $1) >= max_capacity`,
      [squad.squad_id]
    );

    res.json({ matched, squad });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/squads/:squadId — Get squad details, active members, and chat messages
router.get('/:squadId', async (req, res) => {
  const { squadId } = req.params;

  try {
    const squadRes = await pool.query('SELECT * FROM squads WHERE squad_id = $1', [squadId]);
    if (squadRes.rows.length === 0) {
      return res.status(404).json({ error: 'Squad not found' });
    }

    const membersRes = await pool.query(
      `SELECT u.user_id, u.full_name, u.college_name, u.is_verified, sm.arrived_safely, sm.joined_at
       FROM squad_members sm
       JOIN users u ON sm.user_id = u.user_id
       WHERE sm.squad_id = $1
       ORDER BY sm.joined_at ASC`,
      [squadId]
    );

    const messagesRes = await pool.query(
      `SELECT m.message_id, m.message, m.sent_at, u.user_id AS sender_id, u.full_name AS sender_name
       FROM squad_messages m
       JOIN users u ON m.sender_id = u.user_id
       WHERE m.squad_id = $1
       ORDER BY m.sent_at ASC`,
      [squadId]
    );

    res.json({
      squad: squadRes.rows[0],
      members: membersRes.rows,
      messages: messagesRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/squads/:squadId/messages — Post a message to squad chat
router.post('/:squadId/messages', async (req, res) => {
  const { squadId } = req.params;
  const { sender_id, message } = req.body;

  if (!sender_id || !message) {
    return res.status(400).json({ error: 'sender_id and message are required' });
  }

  try {
    const result = await pool.query(
      `WITH inserted AS (
         INSERT INTO squad_messages (squad_id, sender_id, message)
         VALUES ($1, $2, $3)
         RETURNING *
       )
       SELECT i.message_id, i.squad_id, i.sender_id, i.message, i.sent_at, u.full_name AS sender_name
       FROM inserted i
       JOIN users u ON i.sender_id = u.user_id`,
      [squadId, sender_id, message.trim()]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PATCH /api/squads/:squadId/arrive — Confirm individual member's safe arrival
router.patch('/:squadId/arrive', async (req, res) => {
  const { squadId } = req.params;
  const { user_id } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  try {
    await pool.query(
      `UPDATE squad_members
       SET arrived_safely = TRUE
       WHERE squad_id = $1 AND user_id = $2`,
      [squadId, user_id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;