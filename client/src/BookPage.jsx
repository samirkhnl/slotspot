import { useEffect, useState } from 'react';
import Calendar from './Calendar.jsx';
import { api } from './api.js';
import { cleanPhone, findItem, isPhoneOk, loadOpenTimes, niceDate, weekdayOf } from './shared.js';

// Booking page in 4 steps: cut, barber, day and time, your details
function BookPage(props) {
  const [serviceId, setServiceId] = useState(0); // 0 = not picked yet
  const [barberId, setBarberId] = useState(0);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');

  // if you are logged in, your name and phone are filled in for you
  let startName = '';
  let startPhone = '';
  if (props.user !== null) {
    startName = props.user.name;
    // some accounts have no phone saved (like the test accounts)
    if (props.user.phone) startPhone = props.user.phone;
  }
  const [name, setName] = useState(startName);
  const [phone, setPhone] = useState(startPhone);

  const [error, setError] = useState('');

  // the booking that was just made (null = not booked yet)
  const [done, setDone] = useState(null);

  const service = findItem(props.services, serviceId);
  const barber = findItem(props.barbers, barberId);

  // open times for the picked cut, barber and day (from the backend)
  const [times, setTimes] = useState([]);

  // load the open times again every time the cut, barber or day changes
  useEffect(() => {
    async function getTimes() {
      setTimes([]);
      if (serviceId === 0 || barberId === 0 || date === '') return;
      try {
        setTimes(await loadOpenTimes(barberId, serviceId, date, 0));
      } catch (err) {
        setError(err.message);
      }
    }
    getTimes();
  }, [serviceId, barberId, date]);

  // on the calendar, the days the barber doesn't work are greyed out
  function isClosed(day) {
    if (barber === null) return false;
    return !barber.days.includes(weekdayOf(day));
  }

  function pickBarber(id) {
    setBarberId(id);
    setDate(''); // the old day might be this barber's day off
    setTime('');
  }

  function pickDate(day) {
    setDate(day);
    setTime('');
  }

  async function book() {
    setError('');
    if (service === null || barber === null || date === '' || time === '') {
      setError('Please pick a cut, a barber, a day and a time.');
      return;
    }
    if (name === '' || phone === '') {
      setError('Please type your name and phone number.');
      return;
    }
    if (!isPhoneOk(phone)) {
      setError('Phone number must have 10 numbers, like 705-555-0101.');
      return;
    }

    // where the customer came from, for a link like localhost:5173/?source=instagram
    let source = new URLSearchParams(window.location.search).get('source');
    if (source === null) source = 'direct';

    const newBooking = {
      name: name,
      phone: phone,
      barberId: barberId,
      serviceId: serviceId,
      date: date,
      time: time,
      source: source,
    };

    // send it to the backend. It checks the time is still free (someone else may have just taken it).
    try {
      const saved = await api('/bookings', 'POST', newBooking);
      setDone(saved); // show the "you're booked" card
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err.message);
    }
  }

  // start again from step 1
  function bookAnother() {
    setDone(null);
    setServiceId(0);
    setBarberId(0);
    setDate('');
    setTime('');
  }

  // ---------- after booking: show a confirmation card ----------
  if (done !== null) {
    const doneService = findItem(props.services, done.serviceId);
    const doneBarber = findItem(props.barbers, done.barberId);
    return (
      <div className="card booked-card">
        <img src="/images/icons/calendar-check.svg" alt="" className="icon" />
        <h2 className="title">You're booked!</h2>
        <p className="small">See you soon, {done.name}.</p>

        {/* the booking details, one per row */}
        <div className="booked-details">
          <p>
            <span>Cut</span>
            <b>{doneService.name}</b>
          </p>
          <p>
            <span>Barber</span>
            <b>{doneBarber.name}</b>
          </p>
          <p>
            <span>Day</span>
            <b>{niceDate(done.date)}</b>
          </p>
          <p>
            <span>Time</span>
            <b>
              {done.time} - {done.end}
            </b>
          </p>
          <p>
            <span>Price</span>
            <b>${doneService.price}</b>
          </p>
        </div>

        {/* guests get a booking code, logged-in customers see it under My bookings */}
        {done.code ? (
          <div className="message">
            <p>
              Your booking code: <b>{done.code}</b>
            </p>
            <p className="small">
              Keep it. To change or cancel, go to My bookings and enter your phone number and this code.
            </p>
          </div>
        ) : (
          <p className="small">Need to change it? Go to My bookings.</p>
        )}
        <button className="btn btn-red" onClick={bookAnother}>
          Book another
        </button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="title">Book a cut</h2>

      {/* ---------- 1. cut ---------- */}
      <h3 className="step-title">1. Pick a cut</h3>
      <div className="choices">
        {props.services.map((s) => (
          <button key={s.id} className={s.id === serviceId ? 'choice picked' : 'choice'} onClick={() => setServiceId(s.id)}>
            <b>{s.name}</b>
            <span>
              {s.duration} min · ${s.price}
            </span>
          </button>
        ))}
      </div>

      {/* ---------- 2. barber ---------- */}
      <h3 className="step-title">2. Pick a barber</h3>
      <div className="choices">
        {props.barbers.map((b) => (
          <button key={b.id} className={b.id === barberId ? 'choice picked' : 'choice'} onClick={() => pickBarber(b.id)}>
            <b>{b.name}</b>
            <span>
              {b.start} to {b.end}
            </span>
          </button>
        ))}
      </div>

      {/* ---------- 3. day and time: calendar on the left, times on the right ---------- */}
      <h3 className="step-title">3. Pick a day and time</h3>
      <div className="day-time">
        <div className="card">
          <Calendar picked={date} onPick={pickDate} isClosed={isClosed} canChangeMonth={true} />
        </div>

        <div>
          {date === '' && <p className="small">Pick a day on the calendar.</p>}
          {date !== '' && (service === null || barber === null) && <p className="small">Pick a cut and a barber first.</p>}
          {date !== '' && service !== null && barber !== null && (
            <div>
              <p className="times-title">{niceDate(date)}</p>
              {times.length === 0 && <p className="small">No open times on this day.</p>}
              {/* one button for each open time, the picked one turns red */}
              <div className="times">
                {times.map((t) => (
                  <button key={t} className={t === time ? 'time-btn picked' : 'time-btn'} onClick={() => setTime(t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ---------- 4. your details ---------- */}
      <h3 className="step-title">4. Your details</h3>
      <div className="form">
        <label>Your name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} />

        <label>Phone</label>
        <input type="tel" placeholder="705-555-0101" maxLength={12} value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} />

        {/* what you picked, before you press Book */}
        {service !== null && barber !== null && date !== '' && time !== '' && (
          <p className="message">
            {service.name} with {barber.name}, {niceDate(date)} at {time} · ${service.price}
          </p>
        )}

        {error !== '' && <p className="error">{error}</p>}

        <button className="btn btn-red" onClick={book}>
          Book
        </button>
      </div>
    </div>
  );
}

export default BookPage;
