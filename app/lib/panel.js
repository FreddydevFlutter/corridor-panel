'use strict';
// CORRIDOR : le panel web (administrateur et revendeurs).
//
// Tourne sous le compte « corridor-web », sans aucun droit sur le VPS : il
// sert l'interface (public/) en HTTPS et transmet chaque demande à l'agent
// par /run/corridor/panel.sock, avec le jeton de session (cookie HttpOnly,
// Secure, SameSite=Strict) que l'agent a signé et revérifie à chaque fois.

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { CHEMINS, SIMULATION, journal, lireJson, ErreurCorridor } = require('./commun');
const { demander } = require('./client');

const COOKIE = 'corridor_session';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
const ENTETES = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
// Actions qui reçoivent un gros fichier (sauvegarde, import).
const GROS = new Set(['sauvegarde.importer', 'import.nova', 'import.nova.apercu', 'revendeurs.recevoir', 'revendeurs.recevoir.apercu']);

// Fichiers de l'interface, gardés en mémoire.
const fichiers = new Map();
// Empreinte de l'interface, rendue avec chaque réponse de l'API : une page
// restée ouverte pendant une mise à jour le voit et propose de recharger.
let versionInterface = '';
function chargerFichiers() {
  const empreinte = crypto.createHash('sha256');
  for (const nom of fs.readdirSync(CHEMINS.public).sort()) {
    const ext = path.extname(nom);
    if (!TYPES[ext]) continue;
    const contenu = fs.readFileSync(path.join(CHEMINS.public, nom));
    empreinte.update(contenu);
    fichiers.set(`/${nom}`, { contenu, type: TYPES[ext] });
  }
  // Après une mise à jour, le navigateur reprend app.js et style.css.
  const v = empreinte.digest('hex').slice(0, 10);
  versionInterface = v;
  for (const page of ['/index.html', '/suivi.html']) {
    const f = fichiers.get(page);
    if (f) f.contenu = Buffer.from(f.contenu.toString('utf8').replace(/__V__/g, v));
  }
}

function lireCookie(req) {
  const c = req.headers.cookie || '';
  for (const morceau of c.split(';')) {
    const [k, ...v] = morceau.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

function cookie(jeton, securise) {
  const attributs = ['Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${jeton ? 12 * 3600 : 0}`];
  if (securise) attributs.push('Secure');
  return `${COOKIE}=${jeton ? encodeURIComponent(jeton) : ''}; ${attributs.join('; ')}`;
}

function envoyer(res, code, corps, entetes = {}) {
  const texte = typeof corps === 'string' || Buffer.isBuffer(corps) ? corps : JSON.stringify(corps);
  res.writeHead(code, {
    ...ENTETES,
    'Content-Type': typeof corps === 'object' && !Buffer.isBuffer(corps) ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Corridor-Version': versionInterface,
    ...entetes,
  });
  res.end(texte);
}

function lireCorps(req, max) {
  return new Promise((resoudre, rejeter) => {
    let taille = 0;
    const morceaux = [];
    req.on('data', (d) => {
      taille += d.length;
      if (taille > max) {
        rejeter(new ErreurCorridor('Demande trop grosse.', 413));
        req.destroy();
        return;
      }
      morceaux.push(d);
    });
    req.on('end', () => resoudre(Buffer.concat(morceaux).toString('utf8')));
    req.on('error', rejeter);
  });
}

// Limite simple par adresse : 240 demandes par minute.
const compteurs = new Map();
function tropDeDemandes(ip) {
  const minute = Math.floor(Date.now() / 60000);
  const c = compteurs.get(ip);
  if (!c || c.minute !== minute) {
    compteurs.set(ip, { minute, n: 1 });
    if (compteurs.size > 5000) compteurs.clear();
    return false;
  }
  c.n += 1;
  return c.n > 240;
}

async function api(req, res, action, securise) {
  const ip = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  if (req.method !== 'POST') return envoyer(res, 405, { erreur: 'Méthode non permise.' });
  // Une page d'un autre site ne peut pas envoyer cet en-tête sans
  // autorisation (CORS) : protection contre les requêtes forgées.
  if (req.headers['x-corridor'] !== '1') return envoyer(res, 403, { erreur: 'Demande refusée.' });
  if (tropDeDemandes(ip)) return envoyer(res, 429, { erreur: 'Trop de demandes, patientez une minute.' });
  if (!/^[a-zA-Z.]{2,40}$/.test(action)) return envoyer(res, 404, { erreur: 'Action inconnue.' });
  try {
    const corps = await lireCorps(req, GROS.has(action) ? 40 * 1024 * 1024 : 256 * 1024);
    let params = {};
    if (corps) {
      try {
        params = JSON.parse(corps);
      } catch {
        return envoyer(res, 400, { erreur: 'JSON invalide.' });
      }
    }
    if (action === 'deconnexion') {
      return envoyer(res, 200, { ok: true }, { 'Set-Cookie': cookie(null, securise) });
    }
    const jeton = lireCookie(req);
    const r = await demander(CHEMINS.socketPanel, { action, params, jeton, ip }, GROS.has(action) ? 180000 : 60000);
    const entetes = {};
    // Nouveau jeton (connexion, mot de passe changé) : il passe en cookie, il
    // n'est jamais rendu au JavaScript de la page.
    if (r && r.jeton) {
      entetes['Set-Cookie'] = cookie(r.jeton, securise);
      delete r.jeton;
    }
    return envoyer(res, 200, r, entetes);
  } catch (e) {
    const code = e.code && Number.isInteger(e.code) ? e.code : 500;
    const entetes = code === 401 ? { 'Set-Cookie': cookie(null, securise) } : {};
    if (code >= 500) journal.alerte(`api ${action} :`, e.message);
    return envoyer(res, code, { erreur: e.message }, entetes);
  }
}

function statique(req, res) {
  const url = req.url.split('?')[0];
  // Page de suivi d'un client : /c/<jeton> (sa consommation, sans connexion).
  if (/^\/c\/[A-Za-z0-9_-]{16,64}$/.test(url)) {
    const s = fichiers.get('/suivi.html');
    return envoyer(res, 200, s.contenu, { 'Content-Type': s.type, 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' });
  }
  const f = fichiers.get(url === '/' ? '/index.html' : url) || (url.startsWith('/api/') ? null : fichiers.get('/index.html'));
  if (!f) return envoyer(res, 404, 'Introuvable.');
  return envoyer(res, 200, f.contenu, {
    'Content-Type': f.type,
    // Le service worker et les pages : toujours revérifiés.
    'Cache-Control': f.type.startsWith('text/html') || url === '/sw.js' ? 'no-cache' : 'public, max-age=300',
  });
}

function demarrer() {
  chargerFichiers();
  const conf = lireJson(path.join(CHEMINS.conf, 'panel.json'), {});
  const port = Number(process.env.CORRIDOR_PANEL_PORT) || conf.port || 2087;
  const sansTls = SIMULATION || process.env.CORRIDOR_PANEL_HTTP === '1';
  const traiter = (req, res) => {
    const url = req.url || '/';
    if (url.startsWith('/api/')) return api(req, res, url.slice(5).split('?')[0], !sansTls);
    if (req.method !== 'GET' && req.method !== 'HEAD') return envoyer(res, 405, 'Méthode non permise.');
    return statique(req, res);
  };
  let serveur;
  if (sansTls) {
    serveur = http.createServer(traiter);
  } else {
    const crt = path.join(CHEMINS.tls, 'corridor.crt');
    const cle = path.join(CHEMINS.tls, 'corridor.key');
    const lire = () => ({ cert: fs.readFileSync(crt), key: fs.readFileSync(cle) });
    serveur = https.createServer({ ...lire(), minVersion: 'TLSv1.2' }, traiter);
    // Certificat renouvelé (Let's Encrypt) : repris sans redémarrer.
    let vu = fs.statSync(crt).mtimeMs;
    setInterval(() => {
      try {
        const m = fs.statSync(crt).mtimeMs;
        if (m !== vu) {
          serveur.setSecureContext(lire());
          vu = m;
          journal.info('panel : nouveau certificat chargé.');
        }
      } catch (e) {
        journal.alerte('panel : certificat illisible :', e.message);
      }
    }, 60000).unref();
  }
  serveur.headersTimeout = 20000;
  serveur.requestTimeout = 200000;
  serveur.on('clientError', (e, s) => s.destroy());
  serveur.listen(port, process.env.CORRIDOR_PANEL_ECOUTE || '0.0.0.0', () => {
    journal.info(`corridor-panel : ${sansTls ? 'http' : 'https'}://0.0.0.0:${port}`);
  });
  serveur.on('error', (e) => {
    journal.erreur('panel :', e.message);
    process.exit(1);
  });
}

module.exports = { demarrer };
