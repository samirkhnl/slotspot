import { useEffect, useState } from 'react';
import { api } from './api.js';
import { findName, todayDate } from './shared.js';

// Barber view: a barber sees their own bookings for one day
function BarberView(props) {
  const [date, setDate] = useState(todayDate());

  // this barber's bookings on the picked day, earliest first
  // (the backend only sends back this barber's own bookings)
  const [list, setList] = useState([]);
  const [error, setError] = useState('');

  // load them again every time the day changes
  useEffect(() => {
    async function loadBookings() {
      setError('');
      try {
        setList(await api('/bookings?date=' + date));
      } catch (err) {
        setError(err.message);
      }
    }
    loadBookings();
  }, [date]);

  // count the ones that are not cancelled
  let count = 0;
  for (let i = 0; i < list.length; i++) {
    if (list[i].status === 'booked') count++;
  }

  return (
    <div>
      <h2 className="title">My schedule</h2>
      <p className="hello">
        Hi {props.user.name}! Bookings on this day: {count}
      </p>

      <div className="form">
        <label>Day</label>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </div>

      {error !== '' && <p className="error">{error}</p>}
      {list.length === 0 && <p className="hello">No bookings on this day.</p>}

      {list.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Customer</th>
              <th>Phone</th>
              <th>Cut</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.map((booking) => (
              <tr key={booking.id}>
                <td>
                  {booking.time} - {booking.end}
                </td>
                <td>{booking.name}</td>
                <td>{booking.phone}</td>
                <td>{findName(props.services, booking.serviceId)}</td>
                <td>{booking.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default BarberView;
