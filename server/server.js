// SlotSpot backend
const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 4000;
const DB_FILE = path.join(__dirname, 'db.json');

// The "database" is just a JSON file. Read it, change it, write it back.
function readDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

const app = express();
app.use(express.json()); // lets us read JSON sent from the website

// Health check - open http://localhost:4000/api/health to see if the server is running
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

// List all services (haircut, fade, ...)
app.get('/api/services', (req, res) => {
  res.json(readDb().services);
});

// List all barbers
app.get('/api/barbers', (req, res) => {
  res.json(readDb().barbers);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
