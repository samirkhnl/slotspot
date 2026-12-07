// Sample data so the website works on its own, without the backend.
// It is the same data as server/db.json. Later we will load it from the backend instead.
// Changes (new bookings, new barbers ...) are lost when the page is refreshed.

export const sampleServices = [
  { id: 1, name: 'Haircut', description: 'Classic cut and style', duration: 30, price: 25 },
  { id: 2, name: 'Skin Fade', description: 'Fade down to the skin', duration: 45, price: 35 },
  { id: 3, name: 'Beard Trim', description: 'Shape up and line up', duration: 15, price: 15 },
  { id: 4, name: 'Haircut + Beard', description: 'Full cut and beard trim', duration: 60, price: 40 },
  { id: 5, name: 'Kids Cut', description: 'Under 12', duration: 30, price: 18 },
];

// days: 0 = Sunday ... 6 = Saturday
export const sampleBarbers = [
  { id: 1, name: 'Mike', days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' },
  { id: 2, name: 'Jay', days: [2, 3, 4, 5, 6], start: '11:00', end: '19:00' },
];

// test accounts (all use the password "password123")
// the real backend keeps passwords scrambled, this is only for trying the pages
export const sampleUsers = [
  { id: 1, name: 'Owner', email: 'owner@slotspot.ca', phone: '', password: 'password123', role: 'owner' },
  { id: 2, name: 'Mike', email: 'mike@slotspot.ca', phone: '', password: 'password123', role: 'barber', barberId: 1 },
  { id: 3, name: 'Jay', email: 'jay@slotspot.ca', phone: '', password: 'password123', role: 'barber', barberId: 2 },
  { id: 4, name: 'Alex', email: 'alex@example.com', phone: '705-555-0101', password: 'password123', role: 'customer' },
];

// a few bookings so the pages are not empty
export const sampleBookings = [
  { id: 1, userId: 4, name: 'Alex', phone: '705-555-0101', barberId: 1, serviceId: 1, date: '2026-12-08', time: '10:00', end: '10:30', status: 'booked', source: 'instagram' },
  { id: 2, userId: null, name: 'Sam', phone: '705-555-0144', barberId: 2, serviceId: 2, date: '2026-12-09', time: '13:00', end: '13:45', status: 'booked', source: 'tiktok' },
  { id: 3, userId: null, name: 'Riya', phone: '705-555-0177', barberId: 1, serviceId: 3, date: '2026-12-09', time: '09:30', end: '09:45', status: 'cancelled', source: 'direct' },
];
