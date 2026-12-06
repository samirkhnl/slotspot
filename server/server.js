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

// Next id = biggest id in the list + 1
function nextId(list) {
  return list.length ? Math.max(...list.map((item) => item.id)) + 1 : 1;
}

// "09:30" style times
function isTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '');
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

// Add a new service
// body: { "name": "Line Up", "description": "...", "duration": 15, "price": 10 }
app.post('/api/services', (req, res) => {
  const { name, description = '', duration, price } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (!(Number(duration) > 0)) return res.status(400).json({ error: 'Duration must be more than 0 minutes' });
  if (!(Number(price) >= 0)) return res.status(400).json({ error: 'Price must be 0 or more' });

  const db = readDb();
  const service = { id: nextId(db.services), name, description, duration: Number(duration), price: Number(price) };
  db.services.push(service);
  writeDb(db);
  res.status(201).json(service);
});

// List all barbers
app.get('/api/barbers', (req, res) => {
  res.json(readDb().barbers);
});

// Add a new barber
// body: { "name": "Sam", "days": [1, 2, 3], "start": "10:00", "end": "16:00" }
app.post('/api/barbers', (req, res) => {
  const { name, days, start, end } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (!Array.isArray(days) || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
    return res.status(400).json({ error: 'Days must be a list of numbers from 0 (Sunday) to 6 (Saturday)' });
  }
  if (!isTime(start) || !isTime(end)) return res.status(400).json({ error: 'Times must look like 09:00' });
  if (end <= start) return res.status(400).json({ error: 'End time must be after start time' });

  const db = readDb();
  const barber = { id: nextId(db.barbers), name, days, start, end };
  db.barbers.push(barber);
  writeDb(db);
  res.status(201).json(barber);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
