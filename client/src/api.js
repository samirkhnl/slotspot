// talks to the backend (server/server.js)

const API_URL = 'http://localhost:4000/api';

// sends a request to the backend and gives back the answer
// path: like '/services'
// method: 'GET', 'POST', 'PUT', 'PATCH' or 'DELETE'
// body: the data to send (only for POST, PUT and PATCH)
export async function api(path, method = 'GET', body = null) {
  const options = { method: method, headers: {} };

  // if someone is logged in, send their token so the backend knows who it is
  const token = localStorage.getItem('token');
  if (token !== null) {
    options.headers['Authorization'] = 'Bearer ' + token;
  }

  if (body !== null) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const res = await fetch(API_URL + path, options);
  const data = await res.json();

  // the backend sends { error: '...' } when something is wrong
  if (!res.ok) {
    throw new Error(data.error);
  }
  return data;
}
