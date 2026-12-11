import { useEffect, useState } from 'react';
import Calendar from './Calendar.jsx';
import { api } from './api.js';
import { findItem, findName, loadOpenTimes, niceDate, todayDate, weekdayOf } from './shared.js';

// My bookings: a customer sees their bookings and can change the time or cancel
function MyBookings(props) {
  // the booking we are moving to a new time (null = not moving any)
  const [moving, setMoving] = useState(null);
  const [moveDate, setMoveDate] = useState('');

  // this customer's bookings, earliest first
  // (the backend only sends back the bookings this user made)
  const [mine, setMine] = useState([]);
  const [error, setError] = useState('');

  async function loadBookings() {
    try {
      setMine(await api('/bookings'));
    } catch (err) {
      setError(err.message);
    }
  }

  // load them once when the page opens
  useEffect(() => {
    loadBookings();
  }, []);

  async function cancel(id) {
    setError('');
    try {
      await api('/bookings/' + id + '/cancel', 'PATCH');
      loadBookings();
    } catch (err) {
      setError(err.message);
    }
  }

  // open the "change time" box for one booking
  function startMove(booking) {
    setMoving(booking);
    setMoveDate(booking.date);
  }

  let movingBarber = null;
  if (moving !== null) movingBarber = findItem(props.barbers, moving.barberId);

  // open times for the booking we are moving (from the backend)
  const [moveTimes, setMoveTimes] = useState([]);

  useEffect(() => {
    async function getTimes() {
      setMoveTimes([]);
      if (moving === null || moveDate === '') return;
      try {
        setMoveTimes(await loadOpenTimes(moving.barberId, moving.serviceId, moveDate, moving.id));
      } catch (err) {
        setError(err.message);
      }
    }
    getTimes();
  }, [moving, moveDate]);

  // days this barber doesn't work are greyed out
  function isClosed(day) {
    if (movingBarber === null) return true;
    return !movingBarber.days.includes(weekdayOf(day));
  }

  async function moveTo(time) {
    setError('');
    try {
      await api('/bookings/' + moving.id + '/reschedule', 'PATCH', { date: moveDate, time: time });
      setMoving(null);
      loadBookings();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h2 className="title">My bookings</h2>

      {error !== '' && <p className="error">{error}</p>}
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
