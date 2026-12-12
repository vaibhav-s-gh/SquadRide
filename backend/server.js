const express = require('express');
const cors = require('cors');
require('dotenv').config();

const pool = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const squadRoutes = require('./routes/squadRoutes');
const safetyRoutes = require('./routes/safetyRoutes');

const app = express();

app.use(cors());
app.use(express.json());

// Health & database connectivity check
app.get('/api/health', async (req, res) => {
  try {
    const dbCheck = await pool.query('SELECT NOW()');
    res.json({ status: 'OK', db_time: dbCheck.rows[0].now });
  } catch (err) {
    res.status(500).json({ status: 'DB_ERROR', error: err.message });
  }
});

// Mount feature routes
app.use('/api/auth', authRoutes);
app.use('/api/squads', squadRoutes);
app.use('/api/safety', safetyRoutes);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`SquadRide backend running on http://localhost:${PORT}`);
});