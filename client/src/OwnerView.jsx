import { useState } from 'react';
import { findItem, findName, nextId, sortByTime } from './shared.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Owner view: stats, all bookings, and adding or removing cuts and barbers
function OwnerView(props) {
  const [error, setError] = useState('');

  // form for a new cut
  const [serviceName, setServiceName] = useState('');
  const [duration, setDuration] = useState('');
  const [price, setPrice] = useState('');

  // form for a new barber
  const [barberName, setBarberName] = useState('');
  const [days, setDays] = useState([]);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');

  // ---------- stats (same rules as the backend's /api/stats) ----------
  let booked = 0;
  let cancelled = 0;
  let money = 0;
  const perBarber = {}; // like { Mike: 2, Jay: 1 }
  const perSource = {}; // like { instagram: 2, direct: 1 }
  for (let i = 0; i < props.bookings.length; i++) {
    const booking = props.bookings[i];
    if (booking.status === 'cancelled') {
      cancelled++;
      continue;
    }
    booked++;

    const service = findItem(props.services, booking.serviceId);
    if (service !== null) money += service.price;

    const name = findName(props.barbers, booking.barberId);
    if (!perBarber[name]) perBarber[name] = 0;
    perBarber[name]++;

    if (!perSource[booking.source]) perSource[booking.source] = 0;
    perSource[booking.source]++;
  }

  const allBookings = sortByTime(props.bookings);

  function addService(e) {
    e.preventDefault(); // stop the page from reloading
    setError('');
    if (serviceName === '' || Number(duration) <= 0 || Number(price) <= 0) {
      setError('Please fill in the cut name, minutes and price');
      return;
    }
    const list = props.services.slice();
    list.push({ id: nextId(list), name: serviceName, description: '', duration: Number(duration), price: Number(price) });
    props.setServices(list);
    setServiceName('');
    setDuration('');
    setPrice('');
  }

  function addBarber(e) {
    e.preventDefault();
    setError('');
    if (barberName === '' || days.length === 0 || start >= end) {
      setError('Please fill in the barber name, pick working days, and make sure they start before they end');
      return;
    }
    const list = props.barbers.slice();
    list.push({ id: nextId(list), name: barberName, days: days, start: start, end: end });
    props.setBarbers(list);
    setBarberName('');
    setDays([]);
  }

  // remove one item (cut or barber) from a list
  function removeFrom(list, id) {
    const newList = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id !== id) newList.push(list[i]);
    }
    return newList;
  }

  // tick or untick a working day for the new barber
  function toggleDay(day) {
    const newDays = [];
    let found = false;
    for (let i = 0; i < days.length; i++) {
      if (days[i] === day) found = true;
      else newDays.push(days[i]);
    }
    if (!found) newDays.push(day);
    newDays.sort();
    setDays(newDays);
  }

  return (
    <div>
      <h2 className="title">Dashboard</h2>

      {/* ---------- numbers ---------- */}
      <div className="stats">
          <div className="card">
            <p>Bookings</p>
            <h3>{booked}</h3>
          </div>
          <div className="card">
            <p>Cancelled</p>
            <h3>{cancelled}</h3>
          </div>
          <div className="card">
            <p>Money earned</p>
            <h3>${money}</h3>
          </div>
      </div>

      <div className="two-cols">
          <div className="card left">
            <h3>Bookings per barber</h3>
            {Object.keys(perBarber).map((name) => (
              <p key={name}>
                {name}: {perBarber[name]}
              </p>
            ))}
          </div>
          <div className="card left">
            <h3>Where customers came from</h3>
            {Object.keys(perSource).map((source) => (
              <p key={source}>
                {source}: {perSource[source]}
              </p>
            ))}
          </div>
      </div>

      {/* ---------- all bookings ---------- */}
      <h3 className="sub-title">All bookings</h3>
      {allBookings.length === 0 && <p>No bookings yet.</p>}
      {allBookings.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Day</th>
              <th>Time</th>
              <th>Customer</th>
              <th>Barber</th>
              <th>Cut</th>
              <th>From</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {allBookings.map((booking) => (
              <tr key={booking.id}>
                <td>{booking.date}</td>
                <td>{booking.time}</td>
                <td>
                  {booking.name} ({booking.phone})
                </td>
                <td>{findName(props.barbers, booking.barberId)}</td>
                <td>{findName(props.services, booking.serviceId)}</td>
                <td>{booking.source}</td>
                <td>{booking.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {error !== '' && <p className="error">{error}</p>}

      {/* ---------- cuts and barbers ---------- */}
      <div className="two-cols">
        <div className="card left">
          <h3>Cuts</h3>
          {props.services.map((service) => (
            <p key={service.id}>
              {service.name} - ${service.price} ({service.duration} min){' '}
              <button className="link-btn" onClick={() => props.setServices(removeFrom(props.services, service.id))}>
                Remove
              </button>
            </p>
          ))}

          <form className="form" onSubmit={addService}>
            <label>Name</label>
            <input value={serviceName} onChange={(e) => setServiceName(e.target.value)} />
            <label>Minutes</label>
            <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} />
            <label>Price ($)</label>
            <input type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            <button className="btn btn-red" type="submit">
              Add cut
            </button>
          </form>
        </div>

        <div className="card left">
          <h3>Barbers</h3>
          {props.barbers.map((barber) => (
            <p key={barber.id}>
              {barber.name} ({barber.start} to {barber.end}){' '}
              <button className="link-btn" onClick={() => props.setBarbers(removeFrom(props.barbers, barber.id))}>
                Remove
              </button>
            </p>
          ))}

          <form className="form" onSubmit={addBarber}>
            <label>Name</label>
            <input value={barberName} onChange={(e) => setBarberName(e.target.value)} />

            <label>Working days</label>
            <div className="days">
              {DAY_NAMES.map((dayName, day) => (
                <label key={dayName} className="day-box">
                  <input type="checkbox" checked={days.includes(day)} onChange={() => toggleDay(day)} />
                  {dayName}
                </label>
              ))}
            </div>

            <label>Starts</label>
            <input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <label>Ends</label>
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />

            <button className="btn btn-red" type="submit">
              Add barber
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default OwnerView;
