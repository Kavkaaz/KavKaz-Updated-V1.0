import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3000);
const CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET;
const CALLBACK_URL = process.env.DISCORD_REDIRECT_URI || `http://localhost:${PORT}/auth/discord/callback`;
const SESSION_SECRET = process.env.SESSION_SECRET;
const ADMIN_IDS = new Set((process.env.ADMIN_DISCORD_IDS || '').split(',').map(x => x.trim()).filter(Boolean));

if (!CLIENT_ID || !CLIENT_SECRET || !SESSION_SECRET) {
  console.error('Bitte DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET und SESSION_SECRET in .env setzen.');
  process.exit(1);
}

app.set('trust proxy', 1);
app.use(session({
  name: 'kavkaz.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.json({limit:'8kb'}));
app.use(express.static(path.join(__dirname, 'public')));

// Lightweight live chat and role assignments. These are in-memory on Render Free;
// add a persistent database before relying on long-term history.
const chatMessages = [];
const memberRoles = new Map();
const BAD_WORDS = ['hurensohn','wichser','missgeburt','fotze','bastard','arschloch','fick dich','idiot'];
function cleanMessage(value) {
  let text = String(value || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
  for (const word of BAD_WORDS) { const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); text = text.replace(re, m => '*'.repeat(Math.min(m.length, 12))); }
  return text;
}
function signedIn(req, res, next) { if (!req.session.discordUser) return res.status(401).json({error:'Bitte zuerst mit Discord anmelden.'}); next(); }
app.get('/api/chat', (_req,res) => res.json(chatMessages.slice(-60)));
app.post('/api/chat', signedIn, (req,res) => { const message=cleanMessage(req.body?.message); if (!message) return res.status(400).json({error:'Nachricht fehlt.'}); const user=req.session.discordUser; const entry={id:crypto.randomUUID(), username:user.username, role:memberRoles.get(user.id)||'Mitglied', message, at:Date.now()}; chatMessages.push(entry); if(chatMessages.length>200) chatMessages.shift(); res.status(201).json(entry); });
app.get('/api/roles', (_req,res) => res.json([...memberRoles.entries()].map(([id,role])=>({id,role}))));
app.post('/api/admin/role', signedIn, (req,res) => { const user=req.session.discordUser; if(!ADMIN_IDS.has(user.id)) return res.status(403).json({error:'Keine Adminrechte.'}); const id=String(req.body?.discordId||'').trim(); const role=String(req.body?.role||'').trim().slice(0,40); if(!/^\d{17,20}$/.test(id)||!role) return res.status(400).json({error:'Discord-ID oder Rolle ungültig.'}); memberRoles.set(id,role); res.json({ok:true}); });
app.get('/health', (_req, res) => res.status(200).send('ok'));

app.get('/auth/discord', (req, res) => {
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: CALLBACK_URL, response_type: 'code',
    scope: 'identify', state
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    if (!req.query.code || !req.query.state || req.query.state !== req.session.oauthState) {
      return res.status(400).send('Discord-Anmeldung fehlgeschlagen: ungültiger OAuth-State.');
    }
    delete req.session.oauthState;
    const tokenResponse = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code', code: String(req.query.code),
        redirect_uri: CALLBACK_URL
      })
    });
    // Read response bodies as text first: Discord/proxy error pages can be HTML,
    // and response.json() would hide the useful HTTP status behind a SyntaxError.
    async function readDiscordJson(response, step) {
      const contentType = response.headers.get('content-type') || 'unknown';
      const body = await response.text();
      let data;
      try {
        data = JSON.parse(body);
      } catch {
        console.error(`[Discord OAuth] ${step}: non-JSON response`, {
          status: response.status,
          contentType,
          url: response.url,
          preview: body.slice(0, 240).replace(/[\r\n\t]+/g, ' ')
        });
        throw new Error(`Discord ${step} returned non-JSON (HTTP ${response.status}, ${contentType}).`);
      }
      if (!response.ok) {
        console.error(`[Discord OAuth] ${step}: HTTP error`, { status: response.status, data });
      }
      return data;
    }

    const token = await readDiscordJson(tokenResponse, 'token exchange');
    if (!tokenResponse.ok || !token.access_token) {
      console.error('[Discord OAuth] Token exchange rejected:', { status: tokenResponse.status, error: token.error, description: token.error_description });
      return res.status(401).send('Discord-Token konnte nicht bestätigt werden. Bitte OAuth2-Einstellungen prüfen.');
    }
    const userResponse = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${token.access_token}` }
    });
    const user = await readDiscordJson(userResponse, 'user profile');
    if (!userResponse.ok || !user.id) return res.status(401).send('Discord-Profil konnte nicht geladen werden.');
    req.session.discordUser = { id: user.id, username: user.global_name || user.username };
    res.redirect('/#home');
  } catch (error) {
    console.error('[Discord OAuth] Callback failed:', error?.message || error);
    res.status(500).send('Interner Fehler bei der Discord-Anmeldung. Bitte Render-Logs prüfen.');
  }
});

app.get('/api/me', (req, res) => {
  const user = req.session.discordUser;
  if (!user) return res.status(401).json({ authenticated: false });
  res.json({ authenticated: true, username: user.username, isAdmin: ADMIN_IDS.has(user.id) });
});

app.post('/auth/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, '0.0.0.0', () => console.log(`KavKaz Website läuft auf Port ${PORT}`));
