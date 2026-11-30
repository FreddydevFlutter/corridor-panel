'use strict';
// CORRIDOR : notifications web (Web Push) vers le téléphone d'un client.
//
// Le client ouvre une fois son lien de suivi et accepte les alertes : son
// navigateur donne une adresse d'envoi (chez Google, Mozilla, Apple ou
// Microsoft) et deux clés. L'agent chiffre chaque message pour ce navigateur
// seulement (RFC 8291, aes128gcm) et signe sa demande avec la clé du VPS
// (VAPID, RFC 8292). Sans bibliothèque : le module crypto de Node suffit.
//
// Les adresses d'envoi viennent de pages publiques : seules celles des
// services de notification connus sont acceptées (jamais une adresse du VPS
// ou d'un autre serveur).

const crypto = require('crypto');
const https = require('https');
const path = require('path');
const { CHEMINS, lireJson, ecrireAtomique, journal, SIMULATION } = require('./commun');

const FICHIER_CLES = path.join(CHEMINS.conf, 'vapid.json');
const SERVICES = [
  /^fcm\.googleapis\.com$/,
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^web\.push\.apple\.com$/,
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

const b64 = (b) => Buffer.from(b).toString('base64url');
const deB64 = (s) => Buffer.from(String(s), 'base64url');

// Clés VAPID du VPS (créées une fois). publique : 65 octets, en base64url.
let cles = null;
function clesVapid() {
  if (cles) return cles;
  const lu = lireJson(FICHIER_CLES);
  if (lu && lu.prive && lu.publique) {
    cles = { prive: crypto.createPrivateKey(lu.prive), publique: lu.publique };
    return cles;
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const publique = b64(Buffer.concat([Buffer.from([4]), deB64(jwk.x), deB64(jwk.y)]));
  ecrireAtomique(FICHIER_CLES, JSON.stringify({ prive: privateKey.export({ format: 'pem', type: 'pkcs8' }), publique }), 0o600);
  cles = { prive: privateKey, publique };
  return cles;
}

// Une adresse d'envoi acceptable (https, service de notification connu).
function adresseValide(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && SERVICES.some((r) => r.test(u.hostname)) && endpoint.length < 1000;
  } catch {
    return false;
  }
}

function abonnementValide(a) {
  if (!a || typeof a !== 'object' || !adresseValide(a.endpoint)) return false;
  const k = a.keys || {};
  try {
    return deB64(k.p256dh).length === 65 && deB64(k.p256dh)[0] === 4 && deB64(k.auth).length === 16;
  } catch {
    return false;
  }
}

// Chiffrement RFC 8291 (un seul enregistrement aes128gcm).
function chiffrer(texte, p256dh, auth) {
  const uaPublique = deB64(p256dh);
  const secretAuth = deB64(auth);
  const ephemere = crypto.createECDH('prime256v1');
  const asPublique = ephemere.generateKeys();
  const partage = ephemere.computeSecret(uaPublique);
  const hmac = (cle, donnees) => crypto.createHmac('sha256', cle).update(donnees).digest();
  const prkCle = hmac(secretAuth, partage);
  const infoCle = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublique, asPublique]);
  const ikm = hmac(prkCle, Buffer.concat([infoCle, Buffer.from([1])]));
  const sel = crypto.randomBytes(16);
  const prk = hmac(sel, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);
  const clair = Buffer.concat([Buffer.from(texte, 'utf8'), Buffer.from([2])]); // 2 : dernier enregistrement
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const chiffre = Buffer.concat([c.update(clair), c.final(), c.getAuthTag()]);
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(4096);
  return Buffer.concat([sel, taille, Buffer.from([asPublique.length]), asPublique, chiffre]);
}

// Jeton VAPID (JWT ES256) pour le service de l'adresse d'envoi.
function jetonVapid(endpoint, sujet) {
  const u = new URL(endpoint);
  const entete = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corps = b64(JSON.stringify({ aud: `${u.protocol}//${u.host}`, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sujet }));
  const signature = crypto.sign('sha256', Buffer.from(`${entete}.${corps}`), { key: clesVapid().prive, dsaEncoding: 'ieee-p1363' });
  return `${entete}.${corps}.${b64(signature)}`;
}

// Envoie un message ; rend { ok, perime } (perime : abonnement à oublier).
function envoyer(abonnement, message, sujet, options = {}) {
  return new Promise((resoudre) => {
    if (SIMULATION && !options.vraiment) {
      journal.info(`[simulation] notification « ${message.titre} » vers ${new URL(abonnement.endpoint).host}`);
      resoudre({ ok: true, perime: false });
      return;
    }
    if (!adresseValide(abonnement.endpoint)) {
      resoudre({ ok: false, perime: true });
      return;
    }
    let corps;
    try {
      corps = chiffrer(JSON.stringify(message), abonnement.keys.p256dh, abonnement.keys.auth);
    } catch (e) {
      journal.alerte('notification : chiffrement impossible :', e.message);
      resoudre({ ok: false, perime: true });
      return;
    }
    const u = new URL(abonnement.endpoint);
    const req = https.request({
      hostname: u.hostname,
      path: `${u.pathname}${u.search}`,
      method: 'POST',
      timeout: 15000,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        'Content-Length': corps.length,
        TTL: String(options.ttl || 86400),
        Urgency: options.urgence || 'normal',
        Authorization: `vapid t=${jetonVapid(abonnement.endpoint, sujet)}, k=${clesVapid().publique}`,
      },
    }, (res) => {
      res.resume();
      const code = res.statusCode;
      if (code >= 200 && code < 300) resoudre({ ok: true, perime: false });
      else {
        if (code !== 404 && code !== 410) journal.alerte(`notification refusée par ${u.hostname} : ${code}`);
        resoudre({ ok: false, perime: code === 404 || code === 410, code });
      }
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    req.on('error', (e) => {
      journal.alerte(`notification vers ${u.hostname} : ${e.message}`);
      resoudre({ ok: false, perime: false });
    });
    req.end(corps);
  });
}

module.exports = { clesVapid, abonnementValide, adresseValide, chiffrer, envoyer, jetonVapid };
