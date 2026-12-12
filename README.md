# SlotSpot

SlotSpot is an online booking system for a local barbershop. Instead of calling or
walking in and waiting, customers can see open times and book a chair from their
phone, barbers can check their schedule for the day, and the owner can see every
booking and manage the shop's cuts and barbers.

COSC3506 final project by Samir Khanal, Ronit Chaudhary and Sajan Shrestha.

## Built with

- React + Vite for the website (`client/`)
- Node.js + Express for the server (`server/`)
- A JSON file (`server/db.json`) as the database

## Running it

You need Node.js 22 (or 20.19+).

```
npm run setup
npm start
```

`setup` installs the packages for the server and the website. `start` runs both:

- website: http://localhost:5173
- server: http://localhost:4000

You can also start them on their own: `node server/server.js` in one terminal and
`npm run dev` inside `client/` in another.

The data is kept in `server/db.json`. It is made from `server/db.sample.json` the first
time the server starts, so it is not in git. To start over with clean data, stop the
server, delete `server/db.json` and start it again.

## Tests

```
cd server
npm test
```

44 tests for the server: logging in, booking rules, double booking, past dates, who can
cancel or move a booking, and the owner-only actions. They start their own copy of the
server on port 4100 with a fresh copy of the sample data, so your `db.json` is not changed.

## Test accounts

All use the password `password123`.

| Email | Role |
|---|---|
| owner@slotspot.ca | Owner |
| mike@slotspot.ca | Barber (Mike) |
| jay@slotspot.ca | Barber (Jay) |
| alex@example.com | Customer |

## How it works

### Customers

- The home page shows today's shop hours, a calendar, the cuts with prices, and the barbers.
- To book: pick a cut, pick a barber, pick a day, then pick one of the open times and
  enter a name and a 10-digit phone number. No account is needed. Guests get a short
  booking code on the confirmation; in **My bookings** they enter their phone number and
  that code to change the time or cancel.
- Customers can also make an account. When logged in, the name is filled in for them and
  their bookings show up under **My bookings**, where they can change the time or cancel.

### Barbers

- A barber logs in and sees **My schedule**: their bookings for a chosen day, with the
  customer's name, phone, cut and status.

### Owner

- The owner's **Dashboard** shows the number of bookings and cancellations, money earned,
  bookings per barber, and where customers came from.
- It lists every booking.
- The owner can add or remove cuts (name, minutes, price) and barbers (name, working days,
  hours). Adding a barber also makes their login (email and password).

### Where customers came from

A link can end in `?source=instagram`, `?source=facebook`, `?source=tiktok` or `?source=x`.
A booking made after opening that link is saved with that source, and the owner's
dashboard counts them. Bookings without one are saved as `direct`.

## Booking rules

The server checks these, not just the website:

- Times are offered every 15 minutes inside the barber's working hours, and the whole
  cut has to fit before they finish.
- The barber has to work that day of the week.
- No double booking: a time is refused if it overlaps another booking with the same barber.
  Cancelled bookings free their time again.
- No bookings in the past, and the date has to be real (no Feb 31).
- Only the customer who made a booking, the barber on it, the owner, or a guest with the
  booking's code can change or cancel it. Codes are never shown in booking lists.
- Phone numbers need 10 digits.
- Ids only go up (the last id used is saved in `db.json`), so a removed barber's login or a
  removed cut's id is never given to something new.
- A cut or barber can't be removed while there are upcoming bookings for it.
- Passwords are stored hashed (scrypt with a salt), never as plain text.

## API

| Method | Route | Who | What |
|---|---|---|---|
| GET | `/api/health` | anyone | check the server is running |
| GET | `/api/services` | anyone | list cuts |
| POST | `/api/services` | owner | add a cut |
| PUT | `/api/services/:id` | owner | edit a cut |
| DELETE | `/api/services/:id` | owner | remove a cut |
| GET | `/api/barbers` | anyone | list barbers |
| POST | `/api/barbers` | owner | add a barber and their login |
| PUT | `/api/barbers/:id` | owner | edit a barber |
| DELETE | `/api/barbers/:id` | owner | remove a barber |
| GET | `/api/slots?barberId=&serviceId=&date=` | anyone | open times for a day |
| POST | `/api/bookings` | anyone | make a booking (guests get a booking code back) |
| POST | `/api/bookings/find` | anyone | guest finds their booking with phone + code |
| GET | `/api/bookings` | logged in | owner sees all, barber their own, customer their own |
| PATCH | `/api/bookings/:id/reschedule` | customer, barber, owner, guest with code | move a booking |
| PATCH | `/api/bookings/:id/cancel` | customer, barber, owner, guest with code | cancel a booking |
| POST | `/api/register` | anyone | make a customer account |
| POST | `/api/login` | anyone | log in, returns a token |
| GET | `/api/me` | logged in | who is logged in |
| GET | `/api/stats` | owner | dashboard numbers |

Logged-in requests send the token as `Authorization: Bearer <token>`.

## Folders

```
client/
  src/
    App.jsx         home page, top bar, switching between pages
    BookPage.jsx    booking steps
    LoginPage.jsx   log in and make an account
    MyBookings.jsx  customer's bookings (change time, cancel)
    BarberView.jsx  barber's schedule
    OwnerView.jsx   owner dashboard, cuts and barbers
    Calendar.jsx    month calendar used for picking a day
    api.js          talks to the server
    shared.js       small helpers (dates, phone numbers)
server/
  server.js         all the routes and booking rules
  db.sample.json    starting data
start.js            starts the server and the website together
```

## Known limits

- Logins are kept in the server's memory, so restarting the server logs everyone out.
- The JSON file is fine for one small shop but is not a real database.
- The shop's time zone is fixed to Toronto time.
