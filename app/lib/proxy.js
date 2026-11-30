'use strict';
// CORRIDOR : le proxy des payloads (127.0.0.1:2080, derrière HAProxy).
//
// Ce que HTTP Injector, HTTP Custom et les autres appellent « proxy »,
// « SSH WebSocket » ou « SSL payload » : la connexion arrive avec une requête
// HTTP quelconque (la payload, parfois en plusieurs morceaux). Le proxy
// répond 101 (ou 200, ou 200 pour un CONNECT), jette tout ce qui précède la
// bannière « SSH- » du client, puis relie au SSH du VPS.
//
//   - chemins V2Ray (/vless, /vmess, /trojan) : la requête part telle quelle
//     chez Xray, qui répond lui-même au WebSocket ;
//   - /.well-known/acme-challenge/ : fichiers de Let's Encrypt (certificat
//     obtenu sans arrêter le service) ;
//   - « SSH-… » dès le début : relié directement.
//
// Jamais de connexion vers l'hôte demandé par la payload (Host, X-Real-Host,
// CONNECT…) : seulement le SSH local ou Xray. Aucun journal des connexions.

const net = require('net');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cluster = require('cluster');
const crypto = require('crypto');
const { CHEMINS, PORTS_INTERNES, journal } = require('./commun');

const FICHIER_CONF = path.join(CHEMINS.conf, 'proxy.json');
const MAX_DEBUT = 64 * 1024; // en-têtes de la payload : 64 Ko au plus
const ATTENTE_DEBUT = 10000; // lus en 10 s
const ATTENTE_SSH = 20000; // bannière SSH du client attendue 20 s après la réponse
const INACTIF = 2 * 3600 * 1000;
const ACME_PREFIXE = '/.well-known/acme-challenge/';
const METHODES = /^(GET|POST|PUT|HEAD|OPTIONS|PATCH|DELETE|CONNECT|TRACE|PROPFIND|MOVE|ACL|POLL|HTTP)\b/i;

let conf = null;
let confMtime = 0;

function lireConf() {
  try {
    const st = fs.statSync(FICHIER_CONF);
    if (st.mtimeMs === confMtime && conf) return conf;
    const j = JSON.parse(fs.readFileSync(FICHIER_CONF, 'utf8'));
    confMtime = st.mtimeMs;
    conf = j;
  } catch {
    if (!conf) {
      conf = {
        ssh: 22,
        reponse: { code: '101', texte: '' },
        v2ray: { '/vless': PORTS_INTERNES.vless, '/vmess': PORTS_INTERNES.vmess, '/trojan': PORTS_INTERNES.trojan },
      };
    }
  }
  return conf;
}

function texteSur(t, defaut) {
  const s = String(t || '').replace(/[\r\n\x00-\x1f]/g, '').slice(0, 120).trim();
  return s || defaut;
}

// Clé WebSocket de la payload (« Sec-WebSocket-Key: … »), ou null.
const CLE_WS = /\r\nSec-WebSocket-Key:[ \t]*([A-Za-z0-9+/=]{16,64})[ \t]*\r\n/i;

function reponse(c, connect, cleWs = null) {
  if (connect || c.reponse.code === '200') {
    return Buffer.from(`HTTP/1.1 200 ${texteSur(connect ? '' : c.reponse.texte, 'Connection established')}\r\n\r\n`);
  }
  // Une vraie réponse WebSocket quand la payload en est une : les CDN
  // (CloudFront, Cloudflare) ne laissent passer le tunnel qu'avec elle.
  const accepte = cleWs
    ? `Sec-WebSocket-Accept: ${crypto.createHash('sha1').update(`${cleWs}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')}\r\n`
    : '';
  return Buffer.from(`HTTP/1.1 101 ${texteSur(c.reponse.texte, 'Switching Protocols')}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n${accepte}\r\n`);
}

function fermer(...sockets) {
  for (const s of sockets) if (s && !s.destroyed) s.destroy();
}

function regler(s) {
  s.setNoDelay(true);
  s.setKeepAlive(true, 30000);
  s.setTimeout(INACTIF, () => s.destroy());
}

// Relie le client à une destination locale, en envoyant d'abord « debut ».
function relier(client, port, debut) {
  const cible = net.connect({ host: '127.0.0.1', port });
  regler(cible);
  cible.on('error', () => fermer(client, cible));
  client.on('error', () => fermer(client, cible));
  client.on('close', () => fermer(cible));
  cible.on('close', () => fermer(client));
  cible.on('connect', () => {
    if (debut && debut.length) cible.write(debut);
    client.pipe(cible);
    cible.pipe(client);
    client.resume();
  });
}

// Après la réponse : le SSH est joint tout de suite (sa bannière part au
// client), et tout ce que le client envoie avant sa bannière « SSH- » est
// jeté (morceaux suivants d'une payload découpée) : sshd refuserait la
// connexion sinon.
function attendreSsh(client, c, reste) {
  const cible = net.connect({ host: '127.0.0.1', port: c.ssh });
  regler(cible);
  const fin = () => fermer(client, cible);
  cible.on('error', fin);
  client.on('error', fin);
  client.on('close', () => fermer(cible));
  cible.on('close', () => fermer(client));
  cible.on('connect', () => cible.pipe(client));
  let tampon = reste;
  let relie = false;
  const minuterie = setTimeout(() => { if (!relie) fin(); }, ATTENTE_SSH);
  const essayer = () => {
    const i = tampon.indexOf('SSH-');
    if (i < 0) {
      // Garde les 3 derniers octets : « SSH- » peut être coupé en deux.
      if (tampon.length > MAX_DEBUT) tampon = tampon.subarray(tampon.length - 3);
      return;
    }
    relie = true;
    clearTimeout(minuterie);
    client.removeListener('data', surDonnees);
    cible.write(tampon.subarray(i)); // gardé en mémoire jusqu'à la connexion
    client.pipe(cible);
  };
  const surDonnees = (d) => {
    tampon = Buffer.concat([tampon, d]);
    essayer();
  };
  client.on('data', surDonnees);
  essayer();
}

function servirAcme(client, chemin) {
  const jeton = chemin.slice(ACME_PREFIXE.length).split('?')[0];
  let contenu = null;
  if (/^[A-Za-z0-9_-]{16,128}$/.test(jeton)) {
    try {
      contenu = fs.readFileSync(path.join(CHEMINS.acme, '.well-known', 'acme-challenge', jeton)).subarray(0, 4096);
    } catch { /* absent */ }
  }
  if (!contenu) {
    client.end('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    return;
  }
  client.end(Buffer.concat([
    Buffer.from(`HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nContent-Length: ${contenu.length}\r\nConnection: close\r\n\r\n`),
    contenu,
  ]));
}

function traiterDebut(client, tampon, delaiDepasse) {
  const c = lireConf();
  if (tampon.subarray(0, 4).toString('latin1') === 'SSH-') {
    client.pause();
    relier(client, c.ssh, tampon);
    return true;
  }
  const finEntetes = tampon.indexOf('\r\n\r\n');
  const posSsh = tampon.indexOf('SSH-');
  if (finEntetes < 0 && posSsh < 0 && !delaiDepasse) return false; // attendre la suite

  const premiere = tampon.subarray(0, Math.min(tampon.indexOf('\r\n') >= 0 ? tampon.indexOf('\r\n') : tampon.length, 2048)).toString('latin1');
  const morceaux = premiere.split(' ');
  const methode = (morceaux[0] || '').toUpperCase();
  const chemin = (morceaux[1] || '').split('?')[0];

  if (methode === 'GET' && chemin.startsWith(ACME_PREFIXE)) {
    servirAcme(client, morceaux[1]);
    return true;
  }
  const portV2ray = c.v2ray && c.v2ray[chemin];
  if (portV2ray && finEntetes >= 0) {
    client.pause();
    relier(client, portV2ray, tampon);
    return true;
  }
  if (!METHODES.test(premiere) && posSsh < 0) {
    fermer(client); // ni HTTP ni SSH : rien à faire ici
    return true;
  }
  client.pause();
  const entetes = tampon.subarray(0, finEntetes >= 0 ? finEntetes + 4 : Math.max(0, posSsh)).toString('latin1');
  const cle = CLE_WS.exec(entetes);
  client.write(reponse(c, methode === 'CONNECT', cle ? cle[1] : null));
  const reste = finEntetes >= 0 && (posSsh < 0 || posSsh > finEntetes)
    ? tampon.subarray(finEntetes + 4)
    : tampon.subarray(Math.max(0, posSsh));
  client.resume();
  attendreSsh(client, c, reste);
  return true;
}

function surConnexion(client) {
  regler(client);
  let tampon = Buffer.alloc(0);
  let fini = false;
  const minuterie = setTimeout(() => {
    if (fini) return;
    fini = true;
    client.removeListener('data', surDonnees);
    if (!tampon.length) fermer(client);
    else traiterDebut(client, tampon, true);
  }, ATTENTE_DEBUT);
  const surDonnees = (d) => {
    if (fini) return;
    tampon = Buffer.concat([tampon, d]);
    const trop = tampon.length >= MAX_DEBUT;
    if (traiterDebut(client, tampon, trop)) {
      fini = true;
      clearTimeout(minuterie);
      client.removeListener('data', surDonnees);
    }
  };
  client.on('data', surDonnees);
  client.on('error', () => fermer(client));
  client.on('close', () => { fini = true; clearTimeout(minuterie); });
}

function ecouter(port, hote) {
  const serveur = net.createServer({ pauseOnConnect: false }, surConnexion);
  serveur.maxConnections = 30000;
  serveur.on('error', (e) => {
    journal.erreur('proxy :', e.message);
    process.exit(1);
  });
  serveur.listen(port, hote);
  return serveur;
}

function demarrer() {
  const port = Number(process.env.CORRIDOR_PROXY_PORT) || PORTS_INTERNES.proxy;
  const hote = process.env.CORRIDOR_PROXY_ECOUTE || '127.0.0.1';
  const processus = Math.max(1, Math.min(Number(process.env.CORRIDOR_PROXY_PROCESSUS) || os.cpus().length, 8));
  if (cluster.isPrimary && processus > 1) {
    for (let i = 0; i < processus; i++) cluster.fork();
    cluster.on('exit', (w, code) => {
      journal.alerte(`proxy : processus ${w.process.pid} arrêté (code ${code}), relancé.`);
      setTimeout(() => cluster.fork(), 1000);
    });
    journal.info(`corridor-proxy : ${hote}:${port}, ${processus} processus`);
    return;
  }
  lireConf();
  setInterval(lireConf, 10000).unref();
  ecouter(port, hote);
  if (!cluster.isWorker) journal.info(`corridor-proxy : ${hote}:${port}`);
}

module.exports = { demarrer, traiterDebut, reponse, ecouter };
