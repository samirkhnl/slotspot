import { useEffect, useState } from 'react';
import { api } from './api.js';
import { findName } from './shared.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Owner view: stats, all bookings, and adding or removing cuts and barbers
function OwnerView(props) {
  const [error, setError] = useState('');

  // each form shows its own message right above its button, so the owner can see it
  const [serviceError, setServiceError] = useState('');
  const [barberError, setBarberError] = useState('');

  // form for a new cut
  const [serviceName, setServiceName] = useState('');
  const [duration, setDuration] = useState('');
  const [price, setPrice] = useState('');

  // form for a new barber
  const [barberName, setBarberName] = useState('');
  const [days, setDays] = useState([]);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');
  const [barberEmail, setBarberEmail] = useState('');
  const [barberPassword, setBarberPassword] = useState('');

  // stats and all bookings come from the backend (only the owner can see them)
  const [stats, setStats] = useState(null);
  const [allBookings, setAllBookings] = useState([]);

  async function loadBookings() {
    try {
      setStats(await api('/stats'));
      setAllBookings(await api('/bookings')); // already earliest first
    } catch (err) {
      setError(err.message);
    }
  }

  // load them once when the page opens
  useEffect(() => {
    loadBookings();
  }, []);

  async function addService(e) {
    e.preventDefault(); // stop the page from reloading
    setServiceError('');
    if (serviceName === '' || Number(duration) <= 0 || Number(price) <= 0) {
      setServiceError('Please fill in the cut name, minutes and price');
      return;
    }
    try {
      // the backend gives back the new cut with its id
      const saved = await api('/services', 'POST', { name: serviceName, description: '', duration: Number(duration), price: Number(price) });
      const list = props.services.slice();
      list.push(saved);
      props.setServices(list);
    } catch (err) {
      setServiceError(err.message);
      return;
    }
    setServiceName('');
    setDuration('');
    setPrice('');
  }

  async function addBarber(e) {
    e.preventDefault();
    setBarberError('');
    if (barberName === '' || days.length === 0 || start >= end) {
      setBarberError('Please fill in the barber name, pick working days, and make sure they start before they end');
      return;
    }
    if (barberEmail === '' || barberPassword.length < 6) {
      setBarberError('Please give the barber an email and a password (6 or more characters) to log in with');
      return;
    }
    try {
      const saved = await api('/barbers', 'POST', { name: barberName, days: days, start: start, end: end, email: barberEmail, password: barberPassword });
      const list = props.barbers.slice();
      list.push(saved);
      props.setBarbers(list);
    } catch (err) {
      setBarberError(err.message);
      return;
    }
    setBarberName('');
    setDays([]);
    setBarberEmail('');
    setBarberPassword('');
  }

  // remove one item (cut or barber) from a list
  function removeFrom(list, id) {
    const newList = [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].id !== id) newList.push(list[i]);
    }
    return newList;
  }

  // remove a cut on the backend, then from the list on the page
  async function removeService(id) {
    setServiceError('');
    try {
      await api('/services/' + id, 'DELETE');
      props.setServices(removeFrom(props.services, id));
    } catch (err) {
      setServiceError(err.message);
    }
  }

  async function removeBarber(id) {
    setBarberError('');
    try {
      await api('/barbers/' + id, 'DELETE');
      props.setBarbers(removeFrom(props.barbers, id));
    } catch (err) {
      setBarberError(err.message);
    }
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
      {error !== '' && <p className="error">{error}</p>}

      {/* ---------- numbers (shown once they are loaded) ---------- */}
      {stats !== null && (
        <div>
          <div className="stats">
            <div className="card">
              <p>Bookings</p>
              <h3>{stats.booked}</h3>
            </div>
            <div className="card">
              <p>Cancelled</p>
              <h3>{stats.cancelled}</h3>
            </div>
            <div className="card">
              <p>Money earned</p>
              <h3>${stats.money}</h3>
            </div>
          </div>

          <div className="two-cols">
            <div className="card left">
              <h3>Bookings per barber</h3>
              {Object.keys(stats.perBarber).map((name) => (
                <p key={name}>
                  {name}: {stats.perBarber[name]}
                </p>
              ))}
            </div>
            <div className="card left">
              <h3>Where customers came from</h3>
              {Object.keys(stats.perSource).map((source) => (
                <p key={source}>
                  {source}: {stats.perSource[source]}
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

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

      {/* ---------- cuts and barbers ---------- */}
      <div className="two-cols">
        <div className="card left">
          <h3>Cuts</h3>
          {props.services.map((service) => (
            <p key={service.id}>
              {service.name} - ${service.price} ({service.duration} min){' '}
              <button className="link-btn" onClick={() => removeService(service.id)}>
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
            {serviceError !== '' && <p className="error">{serviceError}</p>}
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
              <button className="link-btn" onClick={() => removeBarber(barber.id)}>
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

            <label>Login email</label>
            <input type="email" value={barberEmail} onChange={(e) => setBarberEmail(e.target.value)} />
            <label>Login password</label>
            <input type="password" value={barberPassword} onChange={(e) => setBarberPassword(e.target.value)} />

            {barberError !== '' && <p className="error">{barberError}</p>}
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
