// SlotSpot backend
const express = require('express');

const PORT = process.env.PORT || 4000;

const app = express();
app.use(express.json()); // lets us read JSON sent from the website

// Health check - open http://localhost:4000/api/health to see if the server is running
app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
