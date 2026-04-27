const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config();

// In-memory mock data store for local development
const mockStore = require('./src/services/mockStore');
const mqttService = require('./src/services/mqttService');
const apiRoutes = require('./src/routes/api');

const app = express();
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Static Frontend Dashboard
app.use(express.static(path.join(__dirname, 'public')));

// Rate Limiter
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api', limiter);

// API Routes
app.use('/api', apiRoutes);

// SPA fallback — serve index.html for all non-API routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`\n🔒 LOTO Backend Server running on http://localhost:${PORT}`);
  console.log(`📡 Connecting MQTT broker...`);
  mqttService.connect();
});
