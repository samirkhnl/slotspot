// small helpers that every page uses

// today's date at the shop, like "2026-12-07"
export function todayDate() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
}

// the time right now at the shop, like "14:05"
export function timeNow() {
  return new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Toronto', hour: '2-digit', minute: '2-digit' });
}

// "09:30" -> 570 minutes, so times can be compared and added
export function toMinutes(time) {
  const parts = time.split(':');
  return Number(parts[0]) * 60 + Number(parts[1]);
}

// 570 -> "09:30"
export function toTime(minutes) {
  let hours = String(Math.floor(minutes / 60));
  let mins = String(minutes % 60);
  if (hours.length === 1) hours = '0' + hours;
  if (mins.length === 1) mins = '0' + mins;
  return hours + ':' + mins;
}

// "2026-12-08" -> 2 (0 = Sunday ... 6 = Saturday)
export function weekdayOf(date) {
  return new Date(date + 'T00:00:00').getDay();
}

// "2026-12-08" -> "Tue, Dec 8"
export function niceDate(date) {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
}

// find a service, barber or booking by its id (null if not found)
export function findItem(list, id) {
  for (let i = 0; i < list.length; i++) {
    if (list[i].id === id) return list[i];
  }
  return null;
}

// find the name of a service or barber by its id
export function findName(list, id) {
  const item = findItem(list, id);
  if (item === null) return 'Removed';
  return item.name;
}

// the next free id: biggest id + 1
export function nextId(list) {
  let biggest = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i].id > biggest) biggest = list[i].id;
  }
  return biggest + 1;
}

// earliest booking first
export function sortByTime(bookings) {
  const list = bookings.slice(); // copy, so the original list is not changed
  list.sort((a, b) => (a.date + a.time < b.date + b.time ? -1 : 1));
  return list;
}

// Open times for one barber, cut and day. Same rules as the backend:
// every 15 minutes, inside the barber's hours, not already booked.
// skipId: a booking to ignore (the one being moved to a new time)
export function getOpenTimes(barber, service, date, bookings, skipId) {
  const times = [];
  if (!barber.days.includes(weekdayOf(date))) return times; // barber is off that day

  for (let start = toMinutes(barber.start); start + service.duration <= toMinutes(barber.end); start += 15) {
    const end = start + service.duration;

    // today: skip times that already passed
    if (date === todayDate() && toTime(start) <= timeNow()) continue;

    // is the barber busy at this time?
    let busy = false;
    for (let i = 0; i < bookings.length; i++) {
      const b = bookings[i];
      if (b.id === skipId || b.status === 'cancelled') continue;
      if (b.barberId !== barber.id || b.date !== date) continue;
      if (start < toMinutes(b.end) && toMinutes(b.time) < end) busy = true;
    }

    if (!busy) times.push(toTime(start));
  }
  return times;
}

// keep only numbers and dashes, so letters can't be typed in a phone box
export function cleanPhone(text) {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    if ('0123456789-'.includes(text[i])) result = result + text[i];
  }
  return result;
}

// true if the phone has exactly 10 numbers, like 705-555-0101
export function isPhoneOk(phone) {
  return phone.replaceAll('-', '').length === 10;
}
