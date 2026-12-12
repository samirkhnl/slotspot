// SlotSpot backend
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 4000;
// the tests set DB_FILE so they use their own copy and never touch the real data
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'db.json');
const SAMPLE_FILE = path.join(__dirname, 'db.sample.json');

// db.json is not in git (it changes every time someone books).
// The first time the server starts, make it from the clean starting data in db.sample.json.
if (!fs.existsSync(DB_FILE)) {
  fs.copyFileSync(SAMPLE_FILE, DB_FILE);
  console.log('Made db.json from db.sample.json');
}

// The "database" is just a JSON file. Read it, change it, write it back.
function readDb() {
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Gives the next id for a list ('users', 'barbers', 'services' or 'bookings').
// The counters in db.lastIds only go up, so a removed item's id is never given out again.
// (If the biggest id was reused, an old login or old bookings would point at the new item.)
function nextId(db, listName) {
  if (!db.lastIds) db.lastIds = {};
  if (db.lastIds[listName] === undefined) {
    // first time: start from the biggest id already in the list
    let biggest = 0;
    for (const item of db[listName]) {
      if (item.id > biggest) biggest = item.id;
    }
    db.lastIds[listName] = biggest;
  }
  db.lastIds[listName]++;
  return db.lastIds[listName];
}

// Phone numbers need 10 digits, like 705-555-0101 (dashes are fine)
function isPhone(value) {
  const digits = String(value || '').replaceAll('-', '');
  return /^\d{10}$/.test(digits);
}

// "09:30" style times
function isTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '');
}

// "2026-12-08" style dates, and the day must really exist (no Feb 31)
function isDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const d = new Date(value + 'T00:00:00');
  // JavaScript turns Feb 31 into Mar 3, so check the day didn't change
  const back = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  return back === value;
}

// Today's date and the time right now at the shop (Toronto time zone)
function todayDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
}

function nowTime() {
  return new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit' });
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

// Is the logged-in user the owner?
function isOwner(req, db) {
  const user = getUser(req, db);
  return user && user.role === 'owner';
}

// Can this user cancel or move this booking?
// The owner can change any booking, a barber only their own, a customer only the ones they made.
// A guest (not logged in) can change their booking with the booking code they got when booking.
function canChange(user, booking, code) {
  if (booking.code && code && String(code).toUpperCase() === booking.code) return true;
  if (user === null) return false;
  if (user.role === 'owner') return true;
  if (user.role === 'barber' && booking.barberId === user.barberId) return true;
  if (user.role === 'customer' && booking.userId === user.id) return true;
  return false;
}

// How many bookings from today on are still booked for this barber or cut?
// field is 'barberId' or 'serviceId'
function upcomingCount(db, field, id) {
  let count = 0;
  for (const b of db.bookings) {
    if (b[field] === id && b.status === 'booked' && b.date >= todayDate()) {
      count++;
    }
  }
  return count;
}

// Checks the boxes for a cut. Returns a message saying what's wrong, or '' if it's fine.
// Used when adding and when editing a cut.
function checkService(name, duration, price) {
  if (!name) return 'Name is required';
  if (!(Number(duration) > 0)) return 'Duration must be more than 0 minutes';
  if (!(Number(price) >= 0)) return 'Price must be 0 or more';
  return '';
}

// Checks the boxes for a barber. Returns a message saying what's wrong, or '' if it's fine.
// Used when adding and when editing a barber.
function checkBarber(name, days, start, end) {
  if (!name) return 'Name is required';
  if (!Array.isArray(days)) return 'Days must be a list of numbers from 0 (Sunday) to 6 (Saturday)';
  for (const d of days) {
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      return 'Days must be a list of numbers from 0 (Sunday) to 6 (Saturday)';
    }
  }
  if (!isTime(start) || !isTime(end)) return 'Times must look like 09:00';
  if (end <= start) return 'End time must be after start time';
  return '';
}

// Checks if a barber can do a service at this date and time.
// Returns a message saying what's wrong, or '' if the time is fine.
// skipId: a booking to ignore (used when moving that same booking to a new time)
function checkTime(db, barber, service, date, time, skipId) {
  const start = toMinutes(time);
  const end = start + service.duration;

  // can't book a time that has already passed
  if (date < todayDate()) {
    return 'That day has already passed';
  }
  if (date === todayDate() && start <= toMinutes(nowTime())) {
    return 'That time has already passed';
  }

  // the barber works that day, and the whole appointment fits in their hours
  const day = new Date(`${date}T00:00:00`).getDay(); // 0 = Sunday
  if (!barber.days.includes(day)) {
    return `${barber.name} doesn't work that day`;
  }
  if (start < toMinutes(barber.start) || end > toMinutes(barber.end)) {
    return `${barber.name} works ${barber.start} to ${barber.end}`;
  }

  // no double-booking. Two bookings clash if one starts before the other ends.
  // Cancelled bookings don't count.
  for (const b of db.bookings) {
    if (b.id === skipId) continue;
    if (b.status === 'cancelled') continue;
    if (b.barberId !== barber.id || b.date !== date) continue;
    if (start < toMinutes(b.end) && toMinutes(b.time) < end) {
      return 'That time is already booked, please pick another one';
    }
  }

  return '';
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
  const problem = checkService(name, duration, price);
  if (problem) return res.status(400).json({ error: problem });

  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can add services' });
  const service = { id: nextId(db, 'services'), name, description, duration: Number(duration), price: Number(price) };
  db.services.push(service);
  writeDb(db);
  res.status(201).json(service);
});

// Edit a service
// body: same as adding one
app.put('/api/services/:id', (req, res) => {
  const { name, description = '', duration, price } = req.body || {};
  const problem = checkService(name, duration, price);
  if (problem) return res.status(400).json({ error: problem });

  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can edit services' });
  const service = db.services.find((s) => s.id === Number(req.params.id));
  if (!service) return res.status(404).json({ error: 'Service not found' });

  service.name = name;
  service.description = description;
  service.duration = Number(duration);
  service.price = Number(price);
  writeDb(db);
  res.json(service);
});

// Remove a service (owner only)
app.delete('/api/services/:id', (req, res) => {
  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can remove services' });

  // don't remove a cut that people are still booked for
  const count = upcomingCount(db, 'serviceId', Number(req.params.id));
  if (count > 0) {
    return res.status(400).json({ error: 'This cut has ' + count + ' upcoming booking(s). Cancel them first.' });
  }

  const newList = [];
  for (const s of db.services) {
    if (s.id !== Number(req.params.id)) newList.push(s);
  }
  if (newList.length === db.services.length) {
    return res.status(404).json({ error: 'Service not found' });
  }

  db.services = newList;
  writeDb(db);
  res.json({ ok: true });
});

// List all barbers
app.get('/api/barbers', (req, res) => {
  res.json(readDb().barbers);
});

// Add a new barber, and a login for them
// body: { "name": "Sam", "days": [1, 2, 3], "start": "10:00", "end": "16:00", "email": "sam@slotspot.ca", "password": "secret123" }
app.post('/api/barbers', (req, res) => {
  const { name, days, start, end, email, password } = req.body || {};
  const problem = checkBarber(name, days, start, end);
  if (problem) return res.status(400).json({ error: problem });

  if (!email || !String(email).includes('@')) return res.status(400).json({ error: 'Please enter a real email for the barber' });
  if (!password || String(password).length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can add barbers' });
  const cleanEmail = String(email).toLowerCase();
  if (db.users.find((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'That email is already registered' });
  }

  const barber = { id: nextId(db, 'barbers'), name, days, start, end };
  db.barbers.push(barber);

  // the barber logs in with this email and password to see their schedule
  const user = { id: nextId(db, 'users'), name, email: cleanEmail, phone: '', password: hashPassword(String(password)), role: 'barber', barberId: barber.id };
  db.users.push(user);

  writeDb(db);
  res.status(201).json(barber);
});

// Edit a barber (name, working days and hours)
// body: same as adding one
app.put('/api/barbers/:id', (req, res) => {
  const { name, days, start, end } = req.body || {};
  const problem = checkBarber(name, days, start, end);
  if (problem) return res.status(400).json({ error: problem });

  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can edit barbers' });
  const barber = db.barbers.find((b) => b.id === Number(req.params.id));
  if (!barber) return res.status(404).json({ error: 'Barber not found' });

  barber.name = name;
  barber.days = days;
  barber.start = start;
  barber.end = end;
  writeDb(db);
  res.json(barber);
});

// Remove a barber (owner only)
app.delete('/api/barbers/:id', (req, res) => {
  const db = readDb();
  if (!isOwner(req, db)) return res.status(403).json({ error: 'Only the owner can remove barbers' });

  // don't remove a barber who still has customers booked
  const count = upcomingCount(db, 'barberId', Number(req.params.id));
  if (count > 0) {
    return res.status(400).json({ error: 'This barber has ' + count + ' upcoming booking(s). Cancel them first.' });
  }

  const newList = [];
  for (const b of db.barbers) {
    if (b.id !== Number(req.params.id)) newList.push(b);
  }
  if (newList.length === db.barbers.length) {
    return res.status(404).json({ error: 'Barber not found' });
  }

  db.barbers = newList;

  // the barber's login is removed too, so they can't log in anymore
  const users = [];
  for (const u of db.users) {
    if (u.barberId !== Number(req.params.id)) {
      users.push(u);
    } else {
      // and anyone logged in as them is logged out
      for (const [token, userId] of sessions) {
        if (userId === u.id) sessions.delete(token);
      }
    }
  }
  db.users = users;

  writeDb(db);
  res.json({ ok: true });
});

// Open time slots for a barber, service and day
// example: /api/slots?barberId=1&serviceId=2&date=2026-12-08
// add &skipId=5 when moving booking 5, so its own old time counts as free
app.get('/api/slots', (req, res) => {
  const { barberId, serviceId, date } = req.query;
  if (!barberId || !serviceId || !isDate(date)) {
    return res.status(400).json({ error: 'Please give barberId, serviceId and a real date like 2026-12-08' });
  }

  const db = readDb();
  const barber = db.barbers.find((b) => b.id === Number(barberId));
  const service = db.services.find((s) => s.id === Number(serviceId));
  if (!barber || !service) {
    return res.status(404).json({ error: 'Barber or service not found' });
  }

  const skipId = req.query.skipId ? Number(req.query.skipId) : null;

  // try every 15 minutes from start to end of the barber's day
  const slots = [];
  for (let t = toMinutes(barber.start); t + service.duration <= toMinutes(barber.end); t += 15) {
    const time = toTime(t);
    if (checkTime(db, barber, service, date, time, skipId) === '') {
      slots.push(time);
    }
  }

  res.json(slots);
});

// See bookings (must be logged in)
// owner sees all, a barber sees their own, a customer sees the ones they made
// add ?date=2026-12-08 to see one day only
app.get('/api/bookings', (req, res) => {
  const db = readDb();
  const user = getUser(req, db);
  if (!user) return res.status(401).json({ error: 'Please log in' });

  const list = [];
  for (const b of db.bookings) {
    if (user.role === 'barber' && b.barberId !== user.barberId) continue;
    if (user.role === 'customer' && b.userId !== user.id) continue;
    if (req.query.date && b.date !== req.query.date) continue;
    list.push(b);
  }

  // earliest first
  list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  res.json(withoutCodes(list));
});

// Guests find their booking with their phone number and booking code
// body: { "phone": "705-555-0199", "code": "4F9A2C" }
// (sent in the body, not the address, so the code doesn't end up in logs or history)
app.post('/api/bookings/find', (req, res) => {
  const { phone, code } = req.body || {};
  if (!phone || !code) {
    return res.status(400).json({ error: 'Please enter your phone number and booking code' });
  }

  const db = readDb();
  const list = [];
  for (const b of db.bookings) {
    const samePhone = String(b.phone).replaceAll('-', '') === String(phone).replaceAll('-', '');
    if (b.code && b.code === String(code).toUpperCase() && samePhone) {
      list.push(b);
    }
  }
  if (list.length === 0) {
    return res.status(404).json({ error: 'No booking found with that phone number and code' });
  }
  res.json(withoutCodes(list));
});

// copies of the bookings without the guest code, so codes are never shown in lists
function withoutCodes(list) {
  const result = [];
  for (const b of list) {
    const { code: _, ...rest } = b;
    result.push(rest);
  }
  return result;
}

// Book an appointment
// body: { "name": "Alex", "phone": "705-555-0101", "barberId": 1, "serviceId": 2, "date": "2026-12-08", "time": "10:00", "source": "instagram" }
// source = where the customer came from (instagram, facebook, tiktok, x). If missing it is "direct".
app.post('/api/bookings', (req, res) => {
  const { name, phone, barberId, serviceId, date, time } = req.body || {};
  const db = readDb();

  // Check 1: everything is filled in
  if (!name || !phone || !barberId || !serviceId || !date || !time) {
    return res.status(400).json({ error: 'Please fill in name, phone, barber, service, date and time' });
  }
  if (!isPhone(phone)) {
    return res.status(400).json({ error: 'Phone number needs 10 digits, like 705-555-0101' });
  }
  if (!isDate(date) || !isTime(time)) {
    return res.status(400).json({ error: 'Please give a real date like 2026-12-08 and a time like 10:00' });
  }
  const barber = db.barbers.find((b) => b.id === Number(barberId));
  const service = db.services.find((s) => s.id === Number(serviceId));
  if (!barber || !service) {
    return res.status(404).json({ error: 'Barber or service not found' });
  }

  // Check 2 and 3: working hours and no double-booking
  const problem = checkTime(db, barber, service, date, time, null);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  // where did the customer come from?
  let source = 'direct';
  const platforms = ['instagram', 'facebook', 'tiktok', 'x'];
  if (req.body.source && platforms.includes(String(req.body.source).toLowerCase())) {
    source = String(req.body.source).toLowerCase();
  }

  // All good, save it
  // if the customer is logged in, remember who made the booking
  const user = getUser(req, db);
  const booking = {
    id: nextId(db, 'bookings'),
    userId: user ? user.id : null,
    name,
    phone,
    barberId: barber.id,
    serviceId: service.id,
    date,
    time,
    end: toTime(toMinutes(time) + service.duration),
    status: 'booked',
    source: source,
  };

  // guests have no account, so they get a short code to change or cancel the booking later
  if (user === null) {
    booking.code = crypto.randomBytes(3).toString('hex').toUpperCase(); // like "4F9A2C"
  }

  db.bookings.push(booking);
  writeDb(db);
  res.status(201).json(booking); // the code is only sent back this one time
});

// Register a new customer
// body: { "name": "Sam", "email": "sam@example.com", "phone": "705-555-0199", "password": "secret123" }
app.post('/api/register', (req, res) => {
  const { name, email, phone, password } = req.body || {};
  if (!name || !email || !phone || !password) {
    return res.status(400).json({ error: 'Please fill in name, email, phone and password' });
  }
  if (!isPhone(phone)) {
    return res.status(400).json({ error: 'Phone number needs 10 digits, like 705-555-0101' });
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
  const user = { id: nextId(db, 'users'), name, email: cleanEmail, phone, password: hashPassword(String(password)), role: 'customer' };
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
  const perSource = {};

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
    const name = barber ? barber.name : 'Removed';
    if (!perBarber[name]) perBarber[name] = 0;
    perBarber[name]++;

    // count bookings from each platform
    const source = booking.source || 'direct';
    if (!perSource[source]) perSource[source] = 0;
    perSource[source]++;
  }

  res.json({
    total: db.bookings.length,
    booked: booked,
    cancelled: cancelled,
    money: money,
    perBarber: perBarber,
    perSource: perSource,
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

  // must be your booking: logged in as the right person, or a guest with the booking code
  const user = getUser(req, db);
  const code = (req.body || {}).code;
  if (!canChange(user, booking, code)) {
    if (user === null) return res.status(401).json({ error: 'Please log in, or use your booking code' });
    return res.status(403).json({ error: 'You can only cancel your own bookings' });
  }

  if (booking.status === 'cancelled') {
    return res.status(400).json({ error: 'This booking is already cancelled' });
  }

  booking.status = 'cancelled';
  writeDb(db);
  res.json(booking);
});

// Move a booking to a new date and time
// body: { "date": "2026-12-09", "time": "14:00" }
app.patch('/api/bookings/:id/reschedule', (req, res) => {
  const { date, time } = req.body || {};
  if (!isDate(date) || !isTime(time)) {
    return res.status(400).json({ error: 'Please give a real date like 2026-12-08 and a time like 10:00' });
  }

  const db = readDb();
  const booking = db.bookings.find((b) => b.id === Number(req.params.id));
  if (!booking) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  // must be your booking: logged in as the right person, or a guest with the booking code
  const user = getUser(req, db);
  const code = (req.body || {}).code;
  if (!canChange(user, booking, code)) {
    if (user === null) return res.status(401).json({ error: 'Please log in, or use your booking code' });
    return res.status(403).json({ error: 'You can only move your own bookings' });
  }

  if (booking.status === 'cancelled') {
    return res.status(400).json({ error: 'This booking is cancelled' });
  }

  const barber = db.barbers.find((b) => b.id === booking.barberId);
  const service = db.services.find((s) => s.id === booking.serviceId);
  if (!barber || !service) {
    return res.status(400).json({ error: 'That barber or service was removed, please make a new booking' });
  }

  // same checks as a new booking, but ignore this booking's own old time
  const problem = checkTime(db, barber, service, date, time, booking.id);
  if (problem) {
    return res.status(400).json({ error: problem });
  }

  booking.date = date;
  booking.time = time;
  booking.end = toTime(toMinutes(time) + service.duration);
  writeDb(db);
  res.json(booking);
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
