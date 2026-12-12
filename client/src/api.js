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

  // the answer should be JSON, but if the server crashed it can be an HTML error page
  let data = null;
  try {
    data = await res.json();
  } catch (err) {
    data = null;
  }

  // the backend sends { error: '...' } when something is wrong
  if (!res.ok) {
    if (data !== null && data.error) throw new Error(data.error);
    throw new Error('Something went wrong on the server (error ' + res.status + '). Please try again.');
  }
  if (data === null) {
    throw new Error('The server sent back something unexpected. Please try again.');
  }
  return data;
}
