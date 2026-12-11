// small helpers that every page uses
import { api } from './api.js';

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

// Open times for one barber, cut and day, from the backend.
// skipId: a booking to ignore (the one being moved to a new time), 0 = none
export async function loadOpenTimes(barberId, serviceId, date, skipId) {
  let path = '/slots?barberId=' + barberId + '&serviceId=' + serviceId + '&date=' + date;
  if (skipId !== 0) path = path + '&skipId=' + skipId;
  const all = await api(path);

  // today: leave out times that already passed
  const times = [];
  for (let i = 0; i < all.length; i++) {
    if (date === todayDate() && all[i] <= timeNow()) continue;
    times.push(all[i]);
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
