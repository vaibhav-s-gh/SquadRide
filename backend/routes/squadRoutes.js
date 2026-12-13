const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// GET /api/squads — list OPEN squads (used by squadAPI.listOpen)
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(
  `SELECT s.*,
          u.full_name AS creator_name,
          COUNT(sm.user_id)::int AS member_count,
          COUNT(sm.user_id)::int AS current_members
   FROM squads s
   LEFT JOIN users u ON s.creator_id = u.user_id
   LEFT JOIN squad_members sm ON s.squad_id = sm.squad_id
   WHERE s.status = 'OPEN'
   GROUP BY s.squad_id, u.full_name
   ORDER BY s.departure_time ASC`
);
    res.json(rows);
  } catch (err) {
    console.error('List open squads error:', err.message);
    res.status(500).json({ error: 'Failed to load open squads' });
  }
});

// POST /api/squads/match — join an OPEN squad within ±10 mins for the same sector, or create a new one
router.post('/match', async (req, res) => {
  const { user_id, origin, destination_sector, departure_time, max_capacity } = req.body;

  if (!user_id || !origin || !destination_sector) {
    return res.status(400).json({
      error: 'user_id, origin, and destination_sector are required',
    });
  }

  const targetDeparture = departure_time || new Date().toISOString();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Look for an existing OPEN squad matching sector and ±10 minute window
    const matchRes = await client.query(
      `SELECT squad_id, max_capacity
       FROM squads
       WHERE status = 'OPEN'
         AND LOWER(destination_sector) = LOWER($1)
         AND departure_time BETWEEN ($2::timestamp - INTERVAL '10 minutes')
                                AND ($2::timestamp + INTERVAL '10 minutes')
       ORDER BY departure_time ASC
       LIMIT 1
       FOR UPDATE`,
      [destination_sector.trim(), targetDeparture]
    );

    let squadId;
    let matched = false;

    if (matchRes.rows.length > 0) {
      // Join the matched squad
      squadId = matchRes.rows[0].squad_id;
      const capacity = matchRes.rows[0].max_capacity;
      matched = true;

      await client.query(
        `INSERT INTO squad_members (squad_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (squad_id, user_id) DO NOTHING`,
        [squadId, user_id]
      );

      const countRes = await client.query(
        'SELECT COUNT(*)::int AS count FROM squad_members WHERE squad_id = $1',
        [squadId]
      );

      if (countRes.rows[0].count >= capacity) {
        await client.query("UPDATE squads SET status = 'FULL' WHERE squad_id = $1", [squadId]);
      }
    } else {
      // No match found: create a new squad and add user as first member
      const createRes = await client.query(
        `INSERT INTO squads (creator_id, origin, destination_sector, departure_time, max_capacity)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING squad_id`,
        [user_id, origin.trim(), destination_sector.trim(), targetDeparture, max_capacity || 4]
      );

      squadId = createRes.rows[0].squad_id;
      await client.query(
        'INSERT INTO squad_members (squad_id, user_id) VALUES ($1, $2)',
        [squadId, user_id]
      );
    }

    const squadRes = await client.query('SELECT * FROM squads WHERE squad_id = $1', [squadId]);
    const membersRes = await client.query(
      `SELECT sm.user_id, u.full_name, u.phone, u.profile_image, sm.joined_at, sm.arrived_safely
       FROM squad_members sm
       JOIN users u ON sm.user_id = u.user_id
       WHERE sm.squad_id = $1
       ORDER BY sm.joined_at ASC`,
      [squadId]
    );

    await client.query('COMMIT');
    res.status(matched ? 200 : 201).json({
      matched,
      squad: squadRes.rows[0],
      squad_id: squadId,
      members: membersRes.rows,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Match squad error:', err.message);
    res.status(500).json({ error: 'Failed to match or create squad' });
  } finally {
    client.release();
  }
});

// GET /api/squads/:squadId — squad info, members, and chat messages (used by squadAPI.getDetails)
router.get('/:squadId', async (req, res) => {
  const { squadId } = req.params;

  try {
    const squadRes = await pool.query('SELECT * FROM squads WHERE squad_id = $1', [squadId]);
    if (squadRes.rows.length === 0) {
      return res.status(404).json({ error: 'Squad not found' });
    }

    const [membersRes, messagesRes] = await Promise.all([
      pool.query(
        `SELECT sm.user_id, u.full_name, u.phone, u.profile_image, sm.joined_at, sm.arrived_safely
         FROM squad_members sm
         JOIN users u ON sm.user_id = u.user_id
         WHERE sm.squad_id = $1
         ORDER BY sm.joined_at ASC`,
        [squadId]
      ),
      pool.query(
        `SELECT m.message_id, m.squad_id, m.sender_id, u.full_name AS sender_name, m.message, m.sent_at
         FROM squad_messages m
         JOIN users u ON m.sender_id = u.user_id
         WHERE m.squad_id = $1
         ORDER BY m.sent_at ASC`,
        [squadId]
      ),
    ]);

    res.json({
      ...squadRes.rows[0],
      members: membersRes.rows,
      messages: messagesRes.rows,
    });
  } catch (err) {
    console.error('Squad details error:', err.message);
    res.status(500).json({ error: 'Failed to load squad details' });
  }
});

// POST /api/squads/:squadId/messages — send chat message (used by squadAPI.sendMessage)
router.post('/:squadId/messages', async (req, res) => {
  const { squadId } = req.params;
  const sender_id = req.body.sender_id || req.body.user_id;
  const { message } = req.body;

  if (!sender_id || !message || !message.trim()) {
    return res.status(400).json({ error: 'sender_id and message are required' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO squad_messages (squad_id, sender_id, message)
       VALUES ($1, $2, $3)
       RETURNING message_id, squad_id, sender_id, message, sent_at`,
      [squadId, sender_id, message.trim()]
    );

    const userRes = await pool.query('SELECT full_name FROM users WHERE user_id = $1', [sender_id]);
    res.status(201).json({
      ...rows[0],
      sender_name: userRes.rows[0]?.full_name || 'Student',
    });
  } catch (err) {
    console.error('Send message error:', err.message);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// PATCH /api/squads/:squadId/arrive — confirm arrival (used by squadAPI.confirmArrival)
router.patch('/:squadId/arrive', async (req, res) => {
  const { squadId } = req.params;
  const { user_id } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const updateRes = await client.query(
      `UPDATE squad_members
       SET arrived_safely = TRUE
       WHERE squad_id = $1 AND user_id = $2
       RETURNING *`,
      [squadId, user_id]
    );

    if (updateRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'User is not a member of this squad' });
    }

    const pendingRes = await client.query(
      'SELECT COUNT(*)::int AS remaining FROM squad_members WHERE squad_id = $1 AND arrived_safely = FALSE',
      [squadId]
    );

    const squadCompleted = pendingRes.rows[0].remaining === 0;
    if (squadCompleted) {
      await client.query("UPDATE squads SET status = 'COMPLETED' WHERE squad_id = $1", [squadId]);
    }

    await client.query('COMMIT');
    res.json({ member: updateRes.rows[0], squad_completed: squadCompleted });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Confirm arrival error:', err.message);
    res.status(500).json({ error: 'Failed to confirm arrival' });
  } finally {
    client.release();
  }
});

module.exports = router;