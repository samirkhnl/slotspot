import { useState } from 'react';
import Calendar from './Calendar.jsx';
import { findItem, findName, getOpenTimes, niceDate, sortByTime, todayDate, toMinutes, toTime, weekdayOf } from './shared.js';

// My bookings: a customer sees their bookings and can change the time or cancel
function MyBookings(props) {
  // the booking we are moving to a new time (null = not moving any)
  const [moving, setMoving] = useState(null);
  const [moveDate, setMoveDate] = useState('');

  // only this customer's bookings, earliest first
  const mine = [];
  const all = sortByTime(props.bookings);
  for (let i = 0; i < all.length; i++) {
    if (all[i].userId === props.user.id) mine.push(all[i]);
  }

  // change one booking in the list (status, date, time ...)
  function updateBooking(id, changes) {
    const list = [];
    for (let i = 0; i < props.bookings.length; i++) {
      if (props.bookings[i].id === id) list.push({ ...props.bookings[i], ...changes });
      else list.push(props.bookings[i]);
    }
    props.setBookings(list);
  }

  function cancel(id) {
    updateBooking(id, { status: 'cancelled' });
  }

  // open the "change time" box for one booking
  function startMove(booking) {
    setMoving(booking);
    setMoveDate(booking.date);
  }

  // open times for the booking we are moving
  let moveTimes = [];
  let movingBarber = null;
  let movingService = null;
  if (moving !== null) {
    movingBarber = findItem(props.barbers, moving.barberId);
    movingService = findItem(props.services, moving.serviceId);
    if (movingBarber !== null && movingService !== null && moveDate !== '') {
      moveTimes = getOpenTimes(movingBarber, movingService, moveDate, props.bookings, moving.id);
    }
  }

  // days this barber doesn't work are greyed out
  function isClosed(day) {
    if (movingBarber === null) return true;
    return !movingBarber.days.includes(weekdayOf(day));
  }

  function moveTo(time) {
    updateBooking(moving.id, { date: moveDate, time: time, end: toTime(toMinutes(time) + movingService.duration) });
    setMoving(null);
  }

  return (
    <div>
      <h2 className="title">My bookings</h2>

      {mine.length === 0 && <p className="hello">You have no bookings yet.</p>}

      <div className="list">
        {mine.map((booking) => (
          <div className="card list-row" key={booking.id}>
            <div>
              <h3>
                {findName(props.services, booking.serviceId)} with {findName(props.barbers, booking.barberId)}
              </h3>
              <p>
                {niceDate(booking.date)} at {booking.time} - {booking.end}
              </p>
              {booking.status === 'cancelled' && <p className="red">Cancelled</p>}
            </div>

            {/* only bookings from today on can be changed */}
            {booking.status === 'booked' && booking.date >= todayDate() && (
              <div className="row-buttons">
                <button className="btn btn-white" onClick={() => startMove(booking)}>
                  Change time
                </button>
                <button className="btn btn-red" onClick={() => cancel(booking.id)}>
                  Cancel
                </button>
              </div>
            )}

            {/* pick a new day and time for this booking */}
            {moving !== null && moving.id === booking.id && (
              <div className="move-box day-time">
                <div>
                  <Calendar picked={moveDate} onPick={setMoveDate} isClosed={isClosed} canChangeMonth={true} />
                </div>
                <div>
                  <p className="times-title">{niceDate(moveDate)}</p>
                  {moveTimes.length === 0 && <p className="small">No open times on this day.</p>}
                  <div className="times">
                    {moveTimes.map((t) => (
                      <button key={t} className="time-btn" onClick={() => moveTo(t)}>
                        {t}
                      </button>
                    ))}
                  </div>
                  <button className="link-btn" onClick={() => setMoving(null)}>
                    Close
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default MyBookings;
