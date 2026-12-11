import { useState } from 'react';
import { cleanPhone, isPhoneOk } from './shared.js';
import { api } from './api.js';

// Log in page. New customers can make an account here too.
// The backend checks the email and password.
function LoginPage(props) {
  // false = log in form, true = make an account form
  const [registering, setRegistering] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // true = show the password as letters, false = show dots
  const [showPassword, setShowPassword] = useState(false);

  // ask the backend to log in. It gives back a token and the user.
  async function logIn() {
    try {
      const data = await api('/login', 'POST', { email: email, password: password });
      localStorage.setItem('token', data.token); // remember who is logged in
      props.onLogin(data.user);
    } catch (err) {
      setError(err.message);
    }
  }

  // make a new customer account on the backend, then log in with it
  async function register() {
    if (name === '' || phone === '' || email === '' || password === '') {
      setError('Please fill in name, phone, email and password');
      return;
    }
    if (!isPhoneOk(phone)) {
      setError('Phone number must have 10 numbers, like 705-555-0101');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    try {
      await api('/register', 'POST', { name: name, phone: phone, email: email, password: password });
    } catch (err) {
      setError(err.message); // like "That email is already registered"
      return;
    }
    await logIn();
  }

  function handleSubmit(e) {
    e.preventDefault(); // stop the page from reloading
    setError('');
    if (registering) register();
    else logIn();
  }

  return (
    <div>
      <h2 className="title">{registering ? 'Make an account' : 'Log in'}</h2>

      <form className="form" onSubmit={handleSubmit}>
        {/* name and phone are only needed for a new account */}
        {registering && (
          <div>
            <label>Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} />

            <label>Phone</label>
            <input type="tel" placeholder="705-555-0101" maxLength={12} value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} />
          </div>
        )}

        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />

        <label>Password</label>
        {/* password box with an eye button on the right */}
        <div className="password-box">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button" // so it doesn't submit the form
            className="eye-btn"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            <img src={showPassword ? '/images/icons/eye-off.svg' : '/images/icons/eye.svg'} alt="" />
          </button>
        </div>

        {error !== '' && <p className="error">{error}</p>}

        <button className="btn btn-red" type="submit">
          {registering ? 'Make account' : 'Log in'}
        </button>
      </form>

      {/* test accounts from server/db.json, so you can try every view */}
      {!registering && (
        <p className="small">
          Test accounts (password: password123): owner@slotspot.ca, mike@slotspot.ca, jay@slotspot.ca, alex@example.com
        </p>
      )}

      {/* switch between the two forms */}
      <button className="link-btn" onClick={() => setRegistering(!registering)}>
        {registering ? 'I already have an account' : 'New here? Make an account'}
      </button>
    </div>
  );
}

export default LoginPage;
