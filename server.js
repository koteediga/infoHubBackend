// server/server.js
require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

/**
 * Quote endpoint - uses a simple array fallback and tries external API
 * GET /api/quote
 */
const localQuotes = [
  { q: "Do the best you can until you know better.", a: "Maya Angelou" },
  { q: "Act or accept.", a: "Anonymous" },
  { q: "Small steps every day.", a: "You" },
  { q: "The secret of getting ahead is getting started.", a: "Mark Twain" }
];

app.get('/api/quote', async (req, res) => {
  try {
    // try external provider first (fallback to localQuotes)
    const resp = await axios.get('https://api.quotable.io/random').catch(()=>null);
    if (resp && resp.status === 200 && resp.data) {
      return res.json({ quote: resp.data.content, author: resp.data.author });
    }
    // fallback
    const pick = localQuotes[Math.floor(Math.random() * localQuotes.length)];
    res.json({ quote: pick.q, author: pick.a });
  } catch (err) {
    console.error('quote error', err?.message || err);
    res.status(500).json({ error: 'Could not fetch quote.' });
  }
});

/**
 * Weather endpoint - using OpenWeatherMap (recommended) OR wttr.in fallback
 * GET /api/weather?city=Hyderabad
 */
app.get('/api/weather', async (req, res) => {
  try {
    const city = (req.query.city || 'New York').trim();
    if (!city) return res.status(400).json({ error: 'city is required' });

    // Prefer OpenWeatherMap if API key provided, else use wttr.in
    if (process.env.OPENWEATHER_KEY) {
      const key = process.env.OPENWEATHER_KEY;
      const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&units=metric&appid=${key}`;
      const resp = await axios.get(url);
      const d = resp.data;
      return res.json({
        city: d.name,
        country: d.sys?.country || null,
        temp_C: d.main?.temp,
        temp_F: d.main?.temp ? (d.main.temp * 9/5 + 32).toFixed(2) : null,
        humidity: d.main?.humidity,
        weatherDesc: d.weather?.[0]?.description || '',
        raw: d
      });
    } else {
      // wttr.in fallback (no key)
      const url = `https://wttr.in/${encodeURIComponent(city)}?format=j1`;
      const resp = await axios.get(url);
      const data = resp.data;
      const current = data.current_condition?.[0];
      const nearest_area = data.nearest_area?.[0];
      if (!current) return res.status(500).json({ error: 'unexpected weather data' });
      return res.json({
        city: nearest_area?.areaName?.[0]?.value || city,
        region: nearest_area?.region?.[0]?.value || null,
        country: nearest_area?.country?.[0]?.value || null,
        temp_C: current.temp_C,
        temp_F: current.temp_F,
        humidity: current.humidity,
        weatherDesc: current.weatherDesc?.[0]?.value || '',
        feelsLikeC: current.FeelsLikeC
      });
    }
  } catch (err) {
    console.error('weather error', err?.response?.data || err?.message || err);
    res.status(500).json({ error: 'Could not fetch weather data.' });
  }
});

/**
 * Currency conversion endpoint - uses exchangerate.host (free, no API key)
 * GET /api/currency?amount=100&from=INR&to=USD
 * We'll compute INR -> USD and INR -> EUR for convenience when from=INR
 */
app.get('/api/currency', async (req, res) => {
  try {
    const amount = Number(req.query.amount ?? 1);
    const from = (req.query.from || 'INR').toUpperCase();
    const to = (req.query.to || '').toUpperCase();

    if (Number.isNaN(amount) || amount < 0) return res.status(400).json({ error: 'Invalid amount' });

    // if specific target provided, convert that; else compute USD & EUR
    const targets = to ? [to] : ['USD', 'EUR'];

    // exchangerate.host supports convert endpoint per pair, but supports multiple via latest endpoint
    // we'll call convert for each target (simple and reliable)
    const results = {};
    for (const t of targets) {
      const url = `https://api.exchangerate.host/convert?from=${from}&to=${t}&amount=${amount}`;
      const resp = await axios.get(url);
      if (!(resp && resp.data && typeof resp.data.result !== 'undefined')) {
        results[t] = null;
      } else {
        results[t] = {
          converted: resp.data.result,
          rate: resp.data.info?.rate ?? null
        };
      }
    }

    res.json({
      from,
      amount,
      results
    });
  } catch (err) {
    console.error('currency error', err?.response?.data || err?.message || err);
    res.status(500).json({ error: 'Could not fetch currency data.' });
  }
});

/* Health check */
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

/* Start server */
app.listen(PORT, () => console.log(`InfoHub backend running on port ${PORT}`));
