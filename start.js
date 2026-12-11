// Starts the backend and the website together with "npm start".
// Works on Windows, Mac and Linux (the old "&" in package.json only worked on Mac and Linux).
const { spawn } = require('child_process');
const path = require('path');

// backend on http://localhost:4000
spawn('node', ['server.js'], { cwd: path.join(__dirname, 'server'), stdio: 'inherit' });

// website on http://localhost:5173 (shell: true so Windows can find npm)
spawn('npm', ['run', 'dev'], { cwd: path.join(__dirname, 'client'), stdio: 'inherit', shell: true });
