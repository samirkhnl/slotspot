// SlotSpot backend
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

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

// "09:30" -> 570 (minutes since midnight), makes time maths easy
function toMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// 570 -> "09:30"
function toTime(minutes) {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

// Passwords are stored as "salt:hash", never as plain text
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const attempt = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(attempt, Buffer.from(hash, 'hex'));
}

// Logged-in users: token -> user id. Kept in memory, so restarting the server logs everyone out.
const sessions = new Map();

// Find the logged-in user from the "Authorization: Bearer <token>" header (or null)
function getUser(req, db) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const user = db.users.find((u) => u.id === sessions.get(token));
  return user || null;
}

const app = express();
app.use(cors()); // lets the React website (on another port) call this server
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

// Book an appointment
// body: { "name": "Alex", "phone": "705-555-0101", "barberId": 1, "serviceId": 2, "date": "2026-12-08", "time": "10:00" }
app.post('/api/bookings', (req, res) => {
  const { name, phone, barberId, serviceId, date, time } = req.body || {};
  const db = readDb();

  // Check 1: everything is filled in
  if (!name || !phone || !barberId || !serviceId || !date || !time) {
    return res.status(400).json({ error: 'Please fill in name, phone, barber, service, date and time' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isTime(time)) {
    return res.status(400).json({ error: 'Date must look like 2026-12-08 and time like 10:00' });
  }
  const barber = db.barbers.find((b) => b.id === Number(barberId));
  const service = db.services.find((s) => s.id === Number(serviceId));
  if (!barber || !service) {
    return res.status(404).json({ error: 'Barber or service not found' });
  }

  const start = toMinutes(time);
  const end = start + service.duration;

  // Check 2: the barber works that day, and the whole appointment fits in their hours
  const day = new Date(`${date}T00:00:00`).getDay(); // 0 = Sunday
  if (!barber.days.includes(day)) {
    return res.status(400).json({ error: `${barber.name} doesn't work that day` });
  }
  if (start < toMinutes(barber.start) || end > toMinutes(barber.end)) {
    return res.status(400).json({ error: `${barber.name} works ${barber.start} to ${barber.end}` });
  }

  // Check 3: no double-booking. Two bookings clash if one starts before the other ends.
  // Cancelled bookings don't count.
  const clash = db.bookings.find(
    (b) =>
      b.status !== 'cancelled' &&
      b.barberId === barber.id &&
      b.date === date &&
      start < toMinutes(b.end) &&
      toMinutes(b.time) < end
  );
  if (clash) {
    return res.status(409).json({ error: 'That time is already booked, please pick another one' });
  }

  // All good, save it
  const booking = {
    id: nextId(db.bookings),
    name,
    phone,
    barberId: barber.id,
    serviceId: service.id,
    date,
    time,
    end: toTime(end),
    status: 'booked',
  };
  db.bookings.push(booking);
  writeDb(db);
  res.status(201).json(booking);
});

// Register a new customer
// body: { "name": "Sam", "email": "sam@example.com", "phone": "705-555-0199", "password": "secret123" }
app.post('/api/register', (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !phone || !password) {
    return res.status(400).json({ error: 'Please fill in name, email, phone and password' });
  }
  if (!String(email).includes('@')) {
    return res.status(400).json({ error: 'Please enter a real email' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const db = readDb();
  const cleanEmail = String(email).toLowerCase();
  if (db.users.find((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'That email is already registered' });
  }

  // new accounts are always customers
  const user = { id: nextId(db.users), name, email: cleanEmail, phone, password: hashPassword(String(password)), role: 'customer' };
  db.users.push(user);
  writeDb(db);

  const { password: _, ...safeUser } = user;
  res.status(201).json(safeUser);
});

// Log in
// body: { "email": "mike@slotspot.ca", "password": "password123" }
// Gives back a token. Send it on later requests as the header  Authorization: Bearer <token>
app.post('/api/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const user = readDb().users.find((u) => u.email === String(email).toLowerCase());
  if (!user || !checkPassword(password, user.password)) {
    return res.status(401).json({ error: 'Wrong email or password' });
  }

  const token = crypto.randomBytes(24).toString('hex');
  sessions.set(token, user.id);
  const { password: _, ...safeUser } = user; // never send the password back
  res.json({ token, user: safeUser });
});

// Who am I? Checks the token and returns the logged-in user
app.get('/api/me', (req, res) => {
  const user = getUser(req, readDb());
  if (!user) return res.status(401).json({ error: 'Please log in' });

  const { password: _, ...safeUser } = user;
  res.json(safeUser);
});

// Booking stats for the owner
app.get('/api/stats', (req, res) => {
  // only the owner can see this
  const db = readDb();
  const user = getUser(req, db);
  if (!user || user.role !== 'owner') {
    return res.status(403).json({ error: 'Only the owner can see stats' });
  }

  let booked = 0;
  let cancelled = 0;
  let money = 0;
  const perBarber = {};

  for (const booking of db.bookings) {
    if (booking.status === 'cancelled') {
      cancelled++;
      continue;
    }
    booked++;

    // add up the price of the service
    const service = db.services.find((s) => s.id === booking.serviceId);
    if (service) money += service.price;

    // count bookings for each barber
    const barber = db.barbers.find((b) => b.id === booking.barberId);
    const name = barber ? barber.name : 'Unknown';
    if (!perBarber[name]) perBarber[name] = 0;
    perBarber[name]++;
  }

  res.json({
    total: db.bookings.length,
    booked: booked,
    cancelled: cancelled,
    money: money,
    perBarber: perBarber,
  });
});

// Cancel a booking
// We keep it in the file but mark it cancelled, so the time is free again
app.patch('/api/bookings/:id/cancel', (req, res) => {
  const db = readDb();
  const booking = db.bookings.find((b) => b.id === Number(req.params.id));

  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }
  if (booking.status === 'cancelled') {
    return res.status(400).json({ error: 'This booking is already cancelled' });
  }

  booking.status = 'cancelled';
  writeDb(db);
  res.json(booking);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
