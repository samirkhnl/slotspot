// Backend tests for SlotSpot. Run with: npm test (inside server/)
// Starts the server on port 4100 with its own copy of the sample data,
// so the real db.json is never touched.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const URL = 'http://localhost:4100/api';
const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'slotspot-test-'));
let server;

// a Tuesday far in the future, so the tests keep working.
// Mike works Mon-Sat 09:00-18:00, Jay works Tue-Sat 11:00-19:00
const DAY = '2030-01-15';
const SUNDAY = '2030-01-13';

// logged-in tokens
let owner, mike, jay, alex;

// send a request to the server, gives back { status, body }
async function call(method, route, body, token) {
  const options = { method: method, headers: { 'Content-Type': 'application/json' } };
  if (token) options.headers['Authorization'] = 'Bearer ' + token;
  if (body) options.body = JSON.stringify(body);
  const res = await fetch(URL + route, options);
  return { status: res.status, body: await res.json() };
}

async function login(email, password) {
  const res = await call('POST', '/login', { email: email, password: password });
  return res.body.token;
}

// make a booking with Mike for a Haircut (30 min) at this time
function book(time, token, date) {
  const booking = { name: 'Test', phone: '705-555-0101', barberId: 1, serviceId: 1, date: date || DAY, time: time };
  return call('POST', '/bookings', booking, token);
}

before(async () => {
  server = spawn('node', [path.join(__dirname, 'server.js')], {
    env: { ...process.env, PORT: '4100', DB_FILE: path.join(TEST_DIR, 'db.json') },
  });
  // wait until the server answers
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(URL + '/health');
      break;
    } catch (err) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  owner = await login('owner@slotspot.ca', 'password123');
  mike = await login('mike@slotspot.ca', 'password123');
  jay = await login('jay@slotspot.ca', 'password123');
  alex = await login('alex@example.com', 'password123');
});

after(() => {
  server.kill();
  fs.rmSync(TEST_DIR, { recursive: true });
});

// ---------- logging in ----------

test('test accounts can log in', () => {
  assert.ok(owner);
  assert.ok(mike);
  assert.ok(jay);
  assert.ok(alex);
});

test('wrong password is refused', async () => {
  const res = await call('POST', '/login', { email: 'alex@example.com', password: 'nope123' });
  assert.strictEqual(res.status, 401);
});

test('login never sends the password back', async () => {
  const res = await call('POST', '/login', { email: 'alex@example.com', password: 'password123' });
  assert.strictEqual(res.body.user.password, undefined);
});

test('register a new customer, then the same email again is refused', async () => {
  const user = { name: 'Sam', email: 'sam@example.com', phone: '705-555-0199', password: 'secret1' };
  const first = await call('POST', '/register', user);
  assert.strictEqual(first.status, 201);
  assert.strictEqual(first.body.role, 'customer');

  const second = await call('POST', '/register', user);
  assert.strictEqual(second.status, 409);
});

test('register with a short password is refused', async () => {
  const res = await call('POST', '/register', { name: 'Kim', email: 'kim@example.com', phone: '705-555-0198', password: '123' });
  assert.strictEqual(res.status, 400);
});

// ---------- booking ----------

test('a normal booking works', async () => {
  const res = await book('09:00');
  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.body.end, '09:30');
  assert.strictEqual(res.body.status, 'booked');
  assert.strictEqual(res.body.source, 'direct');
});

test('no double booking at the same time', async () => {
  const res = await book('09:00');
  assert.strictEqual(res.status, 400);
});

test('no double booking that overlaps (09:15 is inside 09:00-09:30)', async () => {
  const res = await book('09:15');
  assert.strictEqual(res.status, 400);
});

test('a booking right after the last one ends is fine', async () => {
  const res = await book('09:30');
  assert.strictEqual(res.status, 201);
});

test('a booked time is not in the open times', async () => {
  const res = await call('GET', '/slots?barberId=1&serviceId=1&date=' + DAY);
  assert.strictEqual(res.status, 200);
  assert.ok(!res.body.includes('09:00'));
  assert.ok(!res.body.includes('09:30'));
  assert.ok(res.body.includes('10:00'));
});

test('a cancelled booking frees its time again', async () => {
  const made = await book('12:00', alex);
  await call('PATCH', '/bookings/' + made.body.id + '/cancel', null, alex);
  const again = await book('12:00');
  assert.strictEqual(again.status, 201);
});

test('booking outside the barber hours is refused', async () => {
  const early = await book('08:00');
  assert.strictEqual(early.status, 400);
  // 17:45 + 30 min ends after 18:00
  const late = await book('17:45');
  assert.strictEqual(late.status, 400);
});

test('booking on the barber day off is refused', async () => {
  const res = await book('10:00', null, SUNDAY);
  assert.strictEqual(res.status, 400);
});

test('booking in the past is refused', async () => {
  const res = await book('10:00', null, '2020-01-07');
  assert.strictEqual(res.status, 400);
});

test('a date that does not exist is refused', async () => {
  const res = await book('10:00', null, '2030-02-31');
  assert.strictEqual(res.status, 400);
});

test('missing name or phone is refused', async () => {
  const res = await call('POST', '/bookings', { barberId: 1, serviceId: 1, date: DAY, time: '15:00' });
  assert.strictEqual(res.status, 400);
});

test('the source from the link is saved', async () => {
  const booking = { name: 'Insta', phone: '705-555-0101', barberId: 1, serviceId: 1, date: DAY, time: '15:00', source: 'instagram' };
  const res = await call('POST', '/bookings', booking);
  assert.strictEqual(res.body.source, 'instagram');
});

// ---------- who can see, cancel and move bookings ----------

test('you must be logged in to see bookings', async () => {
  const res = await call('GET', '/bookings');
  assert.strictEqual(res.status, 401);
});

test('a customer only sees their own bookings', async () => {
  await book('16:00', alex);
  const res = await call('GET', '/bookings', null, alex);
  for (const b of res.body) {
    assert.strictEqual(b.name, 'Test');
    assert.ok(b.userId === 4);
  }
});

test('a barber only sees their own bookings', async () => {
  const res = await call('GET', '/bookings', null, jay);
  assert.strictEqual(res.body.length, 0);
});

test('cancel without logging in is refused', async () => {
  const made = await book('10:00', alex);
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel');
  assert.strictEqual(res.status, 401);
});

test('a customer cannot cancel someone else booking', async () => {
  const made = await book('10:30');
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel', null, alex);
  assert.strictEqual(res.status, 403);
});

test('a barber cannot cancel another barber booking', async () => {
  const made = await book('11:00');
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel', null, jay);
  assert.strictEqual(res.status, 403);
});

test('the barber on the booking can cancel it', async () => {
  const made = await book('11:30');
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel', null, mike);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.status, 'cancelled');
});

test('the owner can cancel any booking', async () => {
  const made = await book('13:00', alex);
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel', null, owner);
  assert.strictEqual(res.status, 200);
});

test('a customer can move their own booking', async () => {
  const made = await book('13:30', alex);
  const res = await call('PATCH', '/bookings/' + made.body.id + '/reschedule', { date: DAY, time: '14:00' }, alex);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.body.time, '14:00');
  assert.strictEqual(res.body.end, '14:30');
});

test('moving onto a booked time is refused', async () => {
  const made = await book('14:30', alex);
  const res = await call('PATCH', '/bookings/' + made.body.id + '/reschedule', { date: DAY, time: '09:00' }, alex);
  assert.strictEqual(res.status, 400);
});

test('moving into the past is refused', async () => {
  const made = await book('15:30', alex);
  const res = await call('PATCH', '/bookings/' + made.body.id + '/reschedule', { date: '2020-01-07', time: '10:00' }, alex);
  assert.strictEqual(res.status, 400);
});

// ---------- owner only ----------

test('only the owner can add a cut', async () => {
  const cut = { name: 'Line Up', duration: 15, price: 10 };
  const asCustomer = await call('POST', '/services', cut, alex);
  assert.strictEqual(asCustomer.status, 403);
  const asOwner = await call('POST', '/services', cut, owner);
  assert.strictEqual(asOwner.status, 201);
});

test('only the owner can see stats', async () => {
  const asBarber = await call('GET', '/stats', null, mike);
  assert.strictEqual(asBarber.status, 403);
  const asOwner = await call('GET', '/stats', null, owner);
  assert.strictEqual(asOwner.status, 200);
  assert.ok(asOwner.body.perSource.instagram >= 1);
});

test('a barber with upcoming bookings cannot be removed', async () => {
  const res = await call('DELETE', '/barbers/1', null, owner);
  assert.strictEqual(res.status, 400);
});

test('a cut with upcoming bookings cannot be removed', async () => {
  const res = await call('DELETE', '/services/1', null, owner);
  assert.strictEqual(res.status, 400);
});

test('adding a barber also makes their login', async () => {
  const barber = { name: 'Dev', days: [1, 2], start: '09:00', end: '17:00', email: 'dev@slotspot.ca', password: 'devpass1' };
  const res = await call('POST', '/barbers', barber, owner);
  assert.strictEqual(res.status, 201);

  const token = await login('dev@slotspot.ca', 'devpass1');
  assert.ok(token);
  const me = await call('GET', '/me', null, token);
  assert.strictEqual(me.body.role, 'barber');
  assert.strictEqual(me.body.barberId, res.body.id);
});

test('adding a barber with an email already used is refused', async () => {
  const barber = { name: 'Dev2', days: [1], start: '09:00', end: '17:00', email: 'mike@slotspot.ca', password: 'devpass1' };
  const res = await call('POST', '/barbers', barber, owner);
  assert.strictEqual(res.status, 409);
});

test('removing a barber also removes their login', async () => {
  // Jay has no bookings
  const res = await call('DELETE', '/barbers/2', null, owner);
  assert.strictEqual(res.status, 200);
  const token = await login('jay@slotspot.ca', 'password123');
  assert.strictEqual(token, undefined);
});

// ---------- ids are never reused ----------

test('a removed cut\'s id is not given to the next new cut', async () => {
  const first = await call('POST', '/services', { name: 'Temp', duration: 15, price: 5 }, owner);
  await call('DELETE', '/services/' + first.body.id, null, owner);
  const second = await call('POST', '/services', { name: 'Temp 2', duration: 15, price: 5 }, owner);
  assert.ok(second.body.id > first.body.id);
});

test('a removed barber\'s login does not turn into a new customer', async () => {
  const barber = { name: 'Lee', days: [1], start: '09:00', end: '17:00', email: 'lee@slotspot.ca', password: 'leepass1' };
  const added = await call('POST', '/barbers', barber, owner);
  const leeToken = await login('lee@slotspot.ca', 'leepass1');
  const leeBefore = await call('GET', '/me', null, leeToken);
  assert.strictEqual(leeBefore.status, 200);

  await call('DELETE', '/barbers/' + added.body.id, null, owner);
  const newUser = await call('POST', '/register', { name: 'Nina', email: 'nina@example.com', phone: '705-555-0177', password: 'ninapass' });
  assert.ok(newUser.body.id > leeBefore.body.id);

  // Lee's old token must not work anymore, and must not be Nina
  const leeAfter = await call('GET', '/me', null, leeToken);
  assert.strictEqual(leeAfter.status, 401);
});

// ---------- phone numbers ----------

test('a booking with a phone number that is not 10 digits is refused', async () => {
  const booking = { name: 'Test', phone: '1', barberId: 1, serviceId: 1, date: DAY, time: '16:30' };
  const res = await call('POST', '/bookings', booking);
  assert.strictEqual(res.status, 400);
});

test('an account with a phone number that is not 10 digits is refused', async () => {
  const res = await call('POST', '/register', { name: 'Bo', email: 'bo@example.com', phone: '1', password: 'bopass1' });
  assert.strictEqual(res.status, 400);
});

// ---------- guests manage their booking with a code ----------

test('a guest booking gets a code, a logged-in booking does not', async () => {
  const guest = await book('17:00');
  assert.ok(guest.body.code);
  const loggedIn = await book('17:00', alex, '2030-01-16');
  assert.strictEqual(loggedIn.body.code, undefined);
});

test('codes are never shown in booking lists', async () => {
  const res = await call('GET', '/bookings', null, owner);
  for (const b of res.body) {
    assert.strictEqual(b.code, undefined);
  }
});

test('a guest finds, moves and cancels their booking with phone and code', async () => {
  const made = await book('09:00', null, '2030-01-17');
  const code = made.body.code;

  const wrong = await call('POST', '/bookings/find', { phone: '705-555-0101', code: 'AAAAAA' });
  assert.strictEqual(wrong.status, 404);
  const found = await call('POST', '/bookings/find', { phone: '7055550101', code: code });
  assert.strictEqual(found.status, 200);
  assert.strictEqual(found.body[0].id, made.body.id);

  const moved = await call('PATCH', '/bookings/' + made.body.id + '/reschedule', { date: '2030-01-17', time: '10:00', code: code });
  assert.strictEqual(moved.status, 200);
  assert.strictEqual(moved.body.time, '10:00');

  const cancelled = await call('PATCH', '/bookings/' + made.body.id + '/cancel', { code: code });
  assert.strictEqual(cancelled.status, 200);
});

test('a wrong code cannot cancel a guest booking', async () => {
  const made = await book('11:00', null, '2030-01-17');
  const res = await call('PATCH', '/bookings/' + made.body.id + '/cancel', { code: 'AAAAAA' });
  assert.strictEqual(res.status, 401);
});

test('one guest\'s code cannot cancel another booking', async () => {
  const mine = await book('12:00', null, '2030-01-17');
  const other = await book('13:00', null, '2030-01-17');
  const res = await call('PATCH', '/bookings/' + other.body.id + '/cancel', { code: mine.body.code });
  assert.strictEqual(res.status, 401);
});
