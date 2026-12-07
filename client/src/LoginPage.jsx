import { useState } from 'react';
import { cleanPhone, isPhoneOk, nextId } from './shared.js';

// Log in page. New customers can make an account here too.
// For now it checks the sample accounts in data.js (later: the backend).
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

  // look for an account with this email and password
  function logIn() {
    for (let i = 0; i < props.users.length; i++) {
      const user = props.users[i];
      if (user.email === email.toLowerCase() && user.password === password) {
        props.onLogin(user);
        return;
      }
    }
    setError('Wrong email or password');
  }

  // make a new customer account, then log in with it
  function register() {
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
    for (let i = 0; i < props.users.length; i++) {
      if (props.users[i].email === email.toLowerCase()) {
        setError('That email is already registered');
        return;
      }
    }

    const newUser = {
      id: nextId(props.users),
      name: name,
      email: email.toLowerCase(),
      phone: phone,
      password: password,
      role: 'customer',
    };
    const list = props.users.slice();
    list.push(newUser);
    props.setUsers(list);
    props.onLogin(newUser);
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

      {/* test accounts, so you can try every view (remove when the backend is connected) */}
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
