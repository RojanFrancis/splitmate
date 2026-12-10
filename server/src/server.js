require('dotenv').config();
const mongoose = require('mongoose');
const { createApp } = require('./app');

const PORT = process.env.PORT || 5050;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/splitmate';

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');
  createApp().listen(PORT, () => console.log(`SplitMate API listening on http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
