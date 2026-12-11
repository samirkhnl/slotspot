import { useEffect, useState } from 'react';
import { todayDate, toMinutes, weekdayOf } from './shared.js';
import { sampleBookings } from './data.js';
import { api } from './api.js';
import Calendar from './Calendar.jsx';
import LoginPage from './LoginPage.jsx';
import BookPage from './BookPage.jsx';
import MyBookings from './MyBookings.jsx';
import BarberView from './BarberView.jsx';
import OwnerView from './OwnerView.jsx';

// day numbers from the backend (0 = Sunday) turned into short names
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// the time at the shop (the shop is in Ontario, so it uses Eastern time)
function getShopTime() {
  return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Toronto' }));
}


function App() {
  // which page we are on: home, book, login, mybookings, barber or owner
  const [page, setPage] = useState('home');

  // who is logged in (null = nobody)
  const [user, setUser] = useState(null);

  // services and barbers come from the backend (loaded below)
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [loadError, setLoadError] = useState('');

  // bookings still use the sample data from data.js for now
  const [bookings, setBookings] = useState(sampleBookings);

  // current time, updated every 30 seconds
  const [now, setNow] = useState(getShopTime());

  // which barber the carousel is showing (0 = first barber)
  const [barberIndex, setBarberIndex] = useState(0);

  // the day the user clicked on the home page calendar (starts as today)
  const [pickedDate, setPickedDate] = useState(todayDate());

  // load services and barbers from the backend once, when the app starts
  useEffect(() => {
    async function loadData() {
      try {
        setServices(await api('/services'));
        setBarbers(await api('/barbers'));
      } catch (err) {
        setLoadError('Could not reach the server. Is it running?');
      }
    }
    loadData();

    // if a token was saved, ask the backend who it belongs to (stays logged in after a refresh)
    async function loadUser() {
      if (localStorage.getItem('token') === null) return;
      try {
        setUser(await api('/me'));
      } catch (err) {
        localStorage.removeItem('token'); // the token is old (the server was restarted)
      }
    }
    loadUser();
  }, []);

  useEffect(() => {
    const timer =setInterval(() => setNow(getShopTime()), 30000);
    return () => clearInterval(timer); // stop the timer if the app closes
  }, []);

  // go back to the top of the screen when the page changes
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);

  // after logging in, go to the right page for that person
  function handleLogin(newUser) {
    setUser(newUser);
    if (newUser.role === 'owner') setPage('owner');
    else if (newUser.role === 'barber') setPage('barber');
    else setPage('mybookings');
  }

  function logOut() {
    localStorage.removeItem('token');
    setUser(null);
    setPage('home');
  }

  // "customer", "barber" or "owner" ("" if nobody is logged in)
  let role = '';
  if (user !== null) role = user.role;

  // shop hours for each day (0 = Sunday ... 6 = Saturday)
  // the shop opens when the first barber starts and closes when the last one leaves
  const hours = [];
  for (let day = 0; day < 7; day++) {
    let open = '';
    let close = '';
    for (let i = 0; i < barbers.length; i++) {
      const barber = barbers[i];
      if (barber.days.includes(day)) {
        if (open === '' || barber.start < open) open = barber.start;
        if (close === '' || barber.end > close) close = barber.end;
      }
    }
    hours.push({ day: day, open: open, close: close });
  }

  // is the shop open right now?
  const today = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let openNow = false;
  if (hours[today].open !== '') {
    if (nowMinutes >= toMinutes(hours[today].open) && nowMinutes < toMinutes(hours[today].close)) {
      openNow = true;
    }
  }

  // true if the shop is closed that day (no barber works then)
  function shopClosed(date) {
    return hours[weekdayOf(date)].open === '';
  }

  // info for the day that was clicked
  const pickedText = new Date(pickedDate + 'T00:00:00').toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  const pickedHours = hours[weekdayOf(pickedDate)];

  // shortest and longest cut, for the "good to know" part
  let shortest = 0;
  let longest = 0;
  for (let i = 0; i < services.length; i++) {
    if (shortest === 0 || services[i].duration < shortest) shortest = services[i].duration;
    if (services[i].duration > longest) longest = services[i].duration;
  }

  // date and time to show, like "Monday, December 7" and "2:45 a.m."
  const dateText = now.toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric' });
  const timeText = now.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' });

  // time zone name, like "Eastern Standard Time" (it changes to Daylight in summer)
  const zoneParts = new Date().toLocaleDateString('en-US', { timeZone: 'America/Toronto', timeZoneName: 'long' });
  const zoneText = zoneParts.split(', ')[1];

  // turn [1, 2, 3] into "Mon, Tue, Wed"
  function dayList(days) {
    const names = [];
    for (let i = 0; i < days.length; i++) {
      names.push(DAY_NAMES[days[i]]);
    }
    return names.join(', ');
  }

  // picks an icon for each cut by looking at its name
  function serviceIcon(name) {
    if (name.includes('Kids')) return '/images/icons/mood-kid.svg';
    if (name.includes('+')) return '/images/icons/brush.svg';
    if (name.includes('Fade')) return '/images/icons/razor-electric.svg';
    if (name.includes('Beard')) return '/images/icons/razor.svg';
    return '/images/icons/scissors.svg';
  }

  // carousel: go to the next barber, after the last one go back to the first
  function nextBarber() {
    if (barberIndex === barbers.length - 1) setBarberIndex(0);
    else setBarberIndex(barberIndex + 1);
  }

  // carousel: go to the previous barber, before the first one go to the last
  function prevBarber() {
    if (barberIndex === 0) setBarberIndex(barbers.length - 1);
    else setBarberIndex(barberIndex - 1);
  }

  // the barber the carousel is showing right now
  const shownBarber = barbers[barberIndex];

  // the link for the page we are on gets the "active" style
  function navClass(name) {
    if (page === name) return 'nav-link active';
    return 'nav-link';
  }

  return (
    <div>
      {/* ==================== NAV BAR ==================== */}
      <header className="navbar">
        <div className="container navbar-inside">
          <img src="/images/logo.png" alt="SlotSpot" className="logo" onClick={() => setPage('home')} />

          {/* the links change depending on who is logged in */}
          <nav>
            <button className={navClass('home')} onClick={() => setPage('home')}>
              Home
            </button>
            {(role === '' || role === 'customer') && (
              <button className={navClass('book')} onClick={() => setPage('book')}>
                Book
              </button>
            )}
            {role === 'customer' && (
              <button className={navClass('mybookings')} onClick={() => setPage('mybookings')}>
                My bookings
              </button>
            )}
            {role === 'barber' && (
              <button className={navClass('barber')} onClick={() => setPage('barber')}>
                My schedule
              </button>
            )}
            {role === 'owner' && (
              <button className={navClass('owner')} onClick={() => setPage('owner')}>
                Dashboard
              </button>
            )}
            {user === null && (
              <button className="btn btn-outline" onClick={() => setPage('login')}>
                Log in
              </button>
            )}
            {user !== null && (
              <button className="btn btn-outline" onClick={logOut}>
                Log out
              </button>
            )}
          </nav>
        </div>
        {/* barber pole bar that fills up as you scroll down the page */}
        <div className="scroll-bar"></div>
      </header>

      {/* shows up only if services and barbers could not be loaded */}
      {loadError !== '' && (
        <div className="container">
          <p className="error">{loadError}</p>
        </div>
      )}

      {/* ==================== HOME PAGE ==================== */}
      {page === 'home' && (
        <main>
          {/* ---------- 1. top part: the shop wall ---------- */}
          <section className="wall">
            {/* scalloped edge of a shop awning (picture repeated across) */}
            <div className="valance"></div>

            <div className="container hero">
              {/* left side: sign, headline, button */}
              <div className="hero-text">
                {/* the picture is the empty sign, the words are written on top */}
                <div className="shop-sign">
                  <img src="/images/sign.svg" alt="" />
                  {openNow && (
                    <div className="sign-words">
                      <span className="sign-small">Come in, we're</span>
                      <span className="sign-big">OPEN</span>
                    </div>
                  )}
                  {!openNow && (
                    <div className="sign-words">
                      <span className="sign-small">Sorry, we're</span>
                      <span className="sign-big">CLOSED</span>
                    </div>
                  )}
                </div>

                <h1 className="underline">
                  Skip the <span className="red">wait.</span>
                </h1>
                <p className="hero-sub">Pick your barber, grab an open spot, done.</p>

                {/* button with a hand written note and arrow next to it */}
                <div className="cta">
                  <button className="btn btn-red" onClick={() => setPage('book')}>
                    Book a cut
                  </button>
                  <img src="/images/arrow.svg" alt="" className="arrow" />
                  <span className="hand-note">No calls!</span>
                </div>
              </div>

              {/* right side: the whiteboard with the hours */}
              <div className="board-wrap">
                <div className="whiteboard">
                  {/* date and time on one line */}
                  <div className="board-row">
                    <div>
                      <p className="clock-date">{dateText}</p>
                      <p className="small">{zoneText}</p>
                    </div>
                    <p className="clock-time">{timeText}</p>
                  </div>

                  {/* today's hours */}
                  <div className="board-row today-row">
                    <h2>Today's shop hours</h2>
                    {hours[today].open === '' && <p className="today-hours">Closed</p>}
                    {hours[today].open !== '' && (
                      <p className="today-hours">
                        {hours[today].open} - {hours[today].close}
                      </p>
                    )}
                  </div>

                  {/* calendar for this month (same one as the booking page) */}
                  <Calendar picked={pickedDate} onPick={setPickedDate} isClosed={shopClosed} canChangeMonth={false} />

                  {/* what the colours mean */}
                  <p className="legend">Red circle = today · Yellow = picked · Grey = closed</p>

                  {/* hours for the day you clicked */}
                  <div className="cal-info">
                    <b>{pickedText}</b>
                    {pickedHours.open === '' && <span>Closed</span>}
                    {pickedHours.open !== '' && (
                      <span>
                        Open {pickedHours.open} - {pickedHours.close}
                      </span>
                    )}
                  </div>
                </div>

                {/* marker tray picture under the whiteboard */}
                <img src="/images/marker-tray.svg" alt="" className="tray" />
              </div>
            </div>
          </section>

          {/* ---------- 2. how it works ---------- */}
          <section className="section-white">
            <div className="container">
              <div className="section-head reveal">
                <h2 className="title">How it works</h2>
              </div>

              <div className="steps reveal">
                <div className="card">
                  <img src="/images/icons/scissors.svg" alt="" className="icon" />
                  <h3>1. Pick your cut</h3>
                  <p>Haircut, fade, beard trim and more.</p>
                </div>
                <img src="/images/arrow.svg" alt="" className="step-arrow" />
                <div className="card">
                  <img src="/images/icons/armchair-2.svg" alt="" className="icon" />
                  <h3>2. Pick your barber</h3>
                  <p>See who is in and when.</p>
                </div>
                <img src="/images/arrow.svg" alt="" className="step-arrow" />
                <div className="card">
                  <img src="/images/icons/calendar-check.svg" alt="" className="icon" />
                  <h3>3. Grab a spot</h3>
                  <p>Choose an open time. You're in.</p>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- 3. our cuts (price cards) ---------- */}
          <section className="section-yellow">
            <div className="container">
              <div className="section-head reveal">
                <h2 className="title">Our cuts</h2>
              </div>

              {/* one card for each cut: icon, name, time and price */}
              <div className="prices reveal">
                {services.map((service) => (
                  <div className="card price-card" key={service.id}>
                    <img src={serviceIcon(service.name)} alt="" className="icon" />
                    <h3>{service.name}</h3>
                    <p>{service.description}</p>
                    {/* time on the left, price on the right */}
                    <div className="price-bottom">
                      <span className="time-tag">{service.duration} min</span>
                      <span className="price">${service.price}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ---------- 4. barbers (carousel) ---------- */}
          <section className="section-pink">
            <div className="container">
              <div className="section-head reveal">
                <h2 className="title">Meet the barbers</h2>
              </div>

              {/* carousel: one barber at a time with arrows on the sides */}
              {shownBarber && (
                <div className="carousel reveal">
                  <button className="arrow-btn" onClick={prevBarber} aria-label="previous barber">
                    <img src="/images/icons/chevron-left.svg" alt="" />
                  </button>

                  <div className="card barber-slide">
                    {/* picture of the barber, the file is named after them (mike.svg) */}
                    {/* every other barber gets a different background colour */}
                    <img
                      src={'/images/barbers/' + shownBarber.name.toLowerCase() + '.svg'}
                      alt={shownBarber.name}
                      className={barberIndex % 2 === 0 ? 'photo red-bg' : 'photo blue-bg'}
                      onError={(e) => (e.target.src = '/images/barbers/default.svg')} // new barber with no picture yet
                    />

                    <div className="barber-info">
                      <h3>{shownBarber.name}</h3>
                      <p>
                        {shownBarber.start} to {shownBarber.end}
                      </p>

                      <p>{dayList(shownBarber.days)}</p>

                      <button className="btn btn-red" onClick={() => setPage('book')}>
                        Book with {shownBarber.name}
                      </button>
                    </div>
                  </div>

                  <button className="arrow-btn" onClick={nextBarber} aria-label="next barber">
                    <img src="/images/icons/chevron-right.svg" alt="" />
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* ---------- 5. good to know ---------- */}
          <section className="section-white">
            <div className="container">
              <div className="section-head reveal">
                <h2 className="title">Good to know</h2>
              </div>

              <div className="info reveal">
                <div className="card red-bg">
                  <img src="/images/icons/device-mobile.svg" alt="" className="icon" />
                  <h3>No account needed</h3>
                  <p>Just your name and phone number. With an account you see all your bookings.</p>
                </div>
                <div className="card blue-bg">
                  <img src="/images/icons/calendar-repeat.svg" alt="" className="icon" />
                  <h3>Change or cancel</h3>
                  <p>Plans changed? Go to My bookings to move your time or cancel it.</p>
                </div>
                <div className="card yellow-bg">
                  <img src="/images/icons/lock.svg" alt="" className="icon" />
                  <h3>Your spot is yours</h3>
                  <p>Once you book a time, nobody else can take it.</p>
                </div>
                <div className="card red-bg">
                  <img src="/images/icons/clock.svg" alt="" className="icon" />
                  <h3>
                    {shortest} to {longest} minutes
                  </h3>
                  <p>That's how long a cut takes. Each cut shows its time on the menu.</p>
                </div>
              </div>
            </div>
          </section>

          {/* ---------- 6. red strip to get people to book ---------- */}
          <section className="section-red">
            <div className="container ready reveal">
              <img src="/images/pole.svg" alt="" className="pole" />
              <div>
                <h2>Ready for a fresh cut?</h2>
                <p>Takes less than a minute. Pick a time that works for you.</p>
              </div>
              <button className="btn btn-white" onClick={() => setPage('book')}>
                Book now
              </button>
            </div>
          </section>
        </main>
      )}

      {/* ==================== OTHER PAGES (each one is its own file) ==================== */}
      {page !== 'home' && (
        <main className="plain">
          <div className="container">
            {page === 'login' && <LoginPage onLogin={handleLogin} />}
            {page === 'book' && (
              <BookPage services={services} barbers={barbers} bookings={bookings} setBookings={setBookings} user={user} />
            )}
            {page === 'mybookings' && (
              <MyBookings services={services} barbers={barbers} bookings={bookings} setBookings={setBookings} user={user} />
            )}
            {page === 'barber' && <BarberView services={services} bookings={bookings} user={user} />}
            {page === 'owner' && (
              <OwnerView
                services={services}
                setServices={setServices}
                barbers={barbers}
                setBarbers={setBarbers}
                bookings={bookings}
              />
            )}
          </div>
        </main>
      )}

      {/* ==================== FOOTER ==================== */}
      <footer className="footer">
        <img src="/images/logo.png" alt="SlotSpot" className="footer-logo" />
        <p className="small">@slotspotonline on Instagram, TikTok and X</p>
        <p className="small">SlotSpot - COSC3506 project</p>
      </footer>
    </div>
  );
}

export default App;
