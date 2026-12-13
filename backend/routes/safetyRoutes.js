const express = require('express');
const pool = require('../config/db');

const router = express.Router();

// POST /api/safety/start — start a timed Safe-Walk check-in using Postgres LOCALTIMESTAMP
router.post('/start', async (req, res) => {
  const { user_id, squad_id, start_location, destination, duration_minutes, eta_minutes } = req.body;

  if (!user_id) {
    return res.status(400).json({ error: 'user_id is required' });
  }

  const minutes = Math.max(1, Number(duration_minutes || eta_minutes || 10));
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Close any lingering ACTIVE or OVERDUE check-ins for this user so old alerts never resurface
    await client.query(
      `UPDATE safe_walk_checkins
       SET status = 'SAFE', completed_at = LOCALTIMESTAMP
       WHERE user_id = $1 AND status IN ('ACTIVE', 'OVERDUE')`,
      [user_id]
    );

    // Compute expected_arrival directly inside PostgreSQL (zero timezone drift)
    const { rows } = await client.query(
      `INSERT INTO safe_walk_checkins (user_id, squad_id, start_location, destination, expected_arrival, status)
       VALUES ($1, $2, $3, $4, LOCALTIMESTAMP + ($5 * INTERVAL '1 minute'), 'ACTIVE')
       RETURNING *,
         GREATEST(0, EXTRACT(EPOCH FROM (expected_arrival - LOCALTIMESTAMP))::int) AS seconds_remaining`,
      [user_id, squad_id || null, start_location || null, destination || null, minutes]
    );

    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Start safe-walk error:', err.message);
    res.status(500).json({ error: 'Failed to start Safe-Walk check-in' });
  } finally {
    client.release();
  }
});

// PATCH /api/safety/:checkinId/safe — resolve this check-in (and clear any older open ones for this user)
router.patch('/:checkinId/safe', async (req, res) => {
  const { checkinId } = req.params;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `UPDATE safe_walk_checkins
       SET status = 'SAFE', completed_at = LOCALTIMESTAMP
       WHERE checkin_id = $1
       RETURNING *`,
      [checkinId]
    );

    if (rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Safe-Walk check-in not found' });
    }

    // Clear any leftover overdue/active rows for the same student so the alert stays dismissed
    await client.query(
      `UPDATE safe_walk_checkins
       SET status = 'SAFE', completed_at = LOCALTIMESTAMP
       WHERE user_id = $1 AND status IN ('ACTIVE', 'OVERDUE')`,
      [rows[0].user_id]
    );

    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Mark safe error:', err.message);
    res.status(500).json({ error: 'Failed to mark check-in safe' });
  } finally {
    client.release();
  }
});

// GET /api/safety/status/:userId — update expired timers & return active check-in, contacts, and recent history
router.get('/status/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    await pool.query(
      `UPDATE safe_walk_checkins
       SET status = 'OVERDUE'
       WHERE user_id = $1
         AND status = 'ACTIVE'
         AND expected_arrival <= LOCALTIMESTAMP`,
      [userId]
    );

    const [checkinsRes, contactsRes] = await Promise.all([
      pool.query(
        `SELECT *,
           GREATEST(0, EXTRACT(EPOCH FROM (expected_arrival - LOCALTIMESTAMP))::int) AS seconds_remaining
         FROM safe_walk_checkins
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT 10`,
        [userId]
      ),
      pool.query(
        `SELECT * FROM trusted_contacts
         WHERE user_id = $1
         ORDER BY created_at ASC`,
        [userId]
      ),
    ]);

    const activeCheckin =
      checkinsRes.rows.find((c) => c.status === 'ACTIVE' || c.status === 'OVERDUE') || null;

    res.json({
      checkin: activeCheckin,
      active_checkin: activeCheckin,
      alert_contacts: contactsRes.rows,
      trusted_contacts: contactsRes.rows,
      history: checkinsRes.rows.filter((c) => c.status === 'SAFE').slice(0, 5),
    });
  } catch (err) {
    console.error('Get safety status error:', err.message);
    res.status(500).json({ error: 'Failed to load safety status' });
  }
});

// POST /api/safety/contacts — add an emergency trusted contact
router.post('/contacts', async (req, res) => {
  const { user_id, contact_name, contact_phone, contact_email, relationship } = req.body;
  if (!user_id || !contact_name || !contact_phone) {
    return res.status(400).json({ error: 'user_id, contact_name, and contact_phone are required' });
  }

  try {
    const { rows } = await pool.query(
      `INSERT INTO trusted_contacts (user_id, contact_name, contact_phone, contact_email, relationship)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        user_id,
        contact_name.trim(),
        contact_phone.trim(),
        contact_email || null,
        relationship?.trim() || 'Trusted Contact',
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Add contact error:', err.message);
    res.status(500).json({ error: 'Failed to save trusted contact' });
  }
});

// DELETE /api/safety/contacts/:contactId — remove an emergency trusted contact
router.delete('/contacts/:contactId', async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM trusted_contacts WHERE contact_id = $1 RETURNING contact_id',
      [req.params.contactId]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Contact not found' });
    }
    res.json({ deleted: true, contact_id: result.rows[0].contact_id });
  } catch (err) {
    console.error('Delete contact error:', err.message);
    res.status(500).json({ error: 'Failed to delete trusted contact' });
  }
});

module.exports = router;