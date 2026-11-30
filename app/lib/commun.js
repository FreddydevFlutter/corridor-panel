'use strict';
// CORRIDOR : chemins, journal, exécution des commandes et petits outils
// partagés par l'agent, le panel, le proxy et le menu.
//
// CORRIDOR_SIMULATION=1 : tout se passe dans un dossier temporaire et aucune
// commande du système n'est lancée (essais sur un PC, Windows compris).

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync, spawn } = require('child_process');

const VERSION = '2.0.0';
const SIMULATION = process.env.CORRIDOR_SIMULATION === '1';
const RACINE = SIMULATION
  ? (process.env.CORRIDOR_RACINE || path.join(os.tmpdir(), 'corridor-simulation'))
  : '';

function sous(p) {
  return RACINE ? path.join(RACINE, p) : p;
}

const CHEMINS = {
  conf: sous('/etc/corridor'),
  tls: sous('/etc/corridor/tls'),
  donnees: sous('/var/lib/corridor'),
  base: sous('/var/lib/corridor/base.json'),
  sauvegardes: sous('/var/lib/corridor/sauvegardes'),
  acme: sous('/var/lib/corridor/acme'),
  bannieres: sous('/var/lib/corridor/bannieres'),
  banniere: sous('/etc/corridor/banniere.html'),
  secretAgent: sous('/etc/corridor/agent.secret'),
  opt: sous('/opt/corridor'),
  xray: sous('/opt/corridor/bin/xray'),
  xrayConf: sous('/etc/corridor/xray.json'),
  zivpn: sous('/opt/corridor/bin/zivpn'),
  zivpnDossier: sous('/etc/corridor/zivpn'),
  udpCustom: sous('/opt/corridor/bin/udp-custom'),
  udpCustomDossier: sous('/etc/corridor/udp-custom'),
  haproxy: sous('/etc/haproxy/haproxy.cfg'),
  sshd: sous('/etc/ssh/sshd_config'),
  sshdInclus: sous('/etc/ssh/sshd_config.d/corridor.conf'),
  pamSshd: sous('/etc/pam.d/sshd'),
  // Sous Windows (simulation), un tube nommé remplace le socket Unix.
  socketAgent: SIMULATION && process.platform === 'win32'
    ? '\\\\.\\pipe\\corridor-agent-simulation'
    : sous('/run/corridor/agent.sock'),
  socketPanel: SIMULATION && process.platform === 'win32'
    ? '\\\\.\\pipe\\corridor-panel-simulation'
    : sous('/run/corridor/panel.sock'),
  public: path.join(__dirname, '..', 'public'),
};

// Ports internes (127.0.0.1 seulement) : jamais ouverts sur Internet.
const PORTS_INTERNES = {
  proxy: 2080, // proxy des payloads, derrière HAProxy
  dechiffre: 2443, // HAProxy : TLS déchiffré du port 443
  xrayApi: 10085,
  vless: 10001,
  vmess: 10002,
  trojan: 10003,
  zivpn: 5667,
  udpCustom: 36712,
};

const GROUPE = 'corridor'; // groupe principal des comptes clients (tunnel seulement)
const COMPTES_SERVICE = {
  web: 'corridor-web',
  proxy: 'corridor-proxy',
  xray: 'corridor-xray',
  udpgw: 'corridor-udpgw',
};

// Heure du VPS (comme journalctl), pas UTC.
function horodatage() {
  const d = new Date();
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}:${z(d.getSeconds())}`;
}

const journal = {
  info: (...m) => console.log(horodatage(), ...m),
  alerte: (...m) => console.warn(horodatage(), 'ATTENTION', ...m),
  erreur: (...m) => console.error(horodatage(), 'ERREUR', ...m),
};

// Commande système, sans shell (aucune interprétation des arguments).
// Rend { code, sortie, erreur } ; en simulation, rien n'est lancé.
function executer(commande, args = [], options = {}) {
  if (SIMULATION) {
    if (process.env.CORRIDOR_TRACE === '1') journal.info('[simulation]', commande, args.join(' '));
    return { code: 0, sortie: options.sortieSimulee || '', erreur: '' };
  }
  const r = spawnSync(commande, args, {
    input: options.entree,
    encoding: 'utf8',
    timeout: options.delai || 60000,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, LC_ALL: 'C', DEBIAN_FRONTEND: 'noninteractive' },
  });
  const res = {
    code: r.status === null ? -1 : r.status,
    sortie: r.stdout || '',
    erreur: (r.stderr || '') + (r.error ? String(r.error.message) : ''),
  };
  if (res.code !== 0 && !options.silencieux) {
    journal.alerte(`${commande} ${args.join(' ')} : code ${res.code} ${res.erreur.trim().slice(0, 300)}`);
  }
  return res;
}

// Pour les commandes longues (certbot, téléchargements) : ne bloque pas l'agent.
function executerAsync(commande, args = [], options = {}) {
  if (SIMULATION) return Promise.resolve({ code: 0, sortie: options.sortieSimulee || '', erreur: '' });
  return new Promise((resoudre) => {
    let sortie = '';
    let erreur = '';
    let fini = false;
    const p = spawn(commande, args, { env: { ...process.env, LC_ALL: 'C' } });
    const minuterie = setTimeout(() => {
      if (!fini) p.kill('SIGKILL');
    }, options.delai || 180000);
    p.stdout.on('data', (d) => { sortie += d; });
    p.stderr.on('data', (d) => { erreur += d; });
    p.on('error', (e) => { erreur += e.message; });
    p.on('close', (code) => {
      fini = true;
      clearTimeout(minuterie);
      resoudre({ code: code === null ? -1 : code, sortie, erreur });
    });
    if (options.entree) p.stdin.end(options.entree);
    else p.stdin.end();
  });
}

function assurerDossier(dossier, mode = 0o755) {
  fs.mkdirSync(dossier, { recursive: true, mode });
}

// Écriture sans risque : fichier temporaire, synchronisé, puis renommé.
// Une coupure au milieu laisse l'ancien fichier intact.
function ecrireAtomique(fichier, contenu, mode = 0o644) {
  assurerDossier(path.dirname(fichier));
  const tmp = `${fichier}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, 'w', mode);
  try {
    fs.writeSync(fd, contenu);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (!SIMULATION) fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, fichier);
}

// Écrit seulement si le contenu change ; rend true s'il a changé.
function ecrireSiChange(fichier, contenu, mode = 0o644) {
  try {
    if (fs.readFileSync(fichier, 'utf8') === contenu) return false;
  } catch { /* absent : on l'écrit */ }
  ecrireAtomique(fichier, contenu, mode);
  return true;
}

function lireTexte(fichier, defaut = '') {
  try {
    return fs.readFileSync(fichier, 'utf8');
  } catch {
    return defaut;
  }
}

function lireJson(fichier, defaut = null) {
  try {
    return JSON.parse(fs.readFileSync(fichier, 'utf8'));
  } catch {
    return defaut;
  }
}

// Mot de passe aléatoire lisible (sans 0/O ni 1/l/I).
function motDePasseAleatoire(longueur = 8) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const octets = crypto.randomBytes(longueur);
  let r = '';
  for (let i = 0; i < longueur; i++) r += alphabet[octets[i] % alphabet.length];
  return r;
}

// Empreinte des mots de passe des administrateurs et des revendeurs (scrypt).
function empreinte(motDePasse) {
  const sel = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(motDePasse), sel, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${sel.toString('base64')}$${h.toString('base64')}`;
}

function verifierEmpreinte(motDePasse, valeur) {
  try {
    const [algo, N, r, p, sel, h] = String(valeur).split('$');
    if (algo !== 'scrypt') return false;
    const attendu = Buffer.from(h, 'base64');
    const calcule = crypto.scryptSync(String(motDePasse), Buffer.from(sel, 'base64'), attendu.length, {
      N: Number(N), r: Number(r), p: Number(p),
    });
    return crypto.timingSafeEqual(attendu, calcule);
  } catch {
    return false;
  }
}

const UNITES = ['o', 'Ko', 'Mo', 'Go', 'To'];
function formatOctets(octets) {
  let v = Number(octets) || 0;
  let i = 0;
  while (v >= 1024 && i < UNITES.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 && i > 0 ? v.toFixed(2) : v < 100 && i > 0 ? v.toFixed(1) : Math.round(v)} ${UNITES[i]}`;
}

const GO = 1024 ** 3;
const JOUR = 86400000;
const HEURE = 3600000;

// Date lisible en français, à l'heure du VPS (dd/mm/yyyy hh:mm).
function dateFr(ms) {
  if (!ms) return 'jamais';
  const d = new Date(ms);
  const z = (n) => String(n).padStart(2, '0');
  return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
}

function resteLisible(ms, maintenant = Date.now()) {
  if (!ms) return 'illimité';
  const d = ms - maintenant;
  if (d <= 0) return 'expiré';
  const j = Math.floor(d / JOUR);
  const h = Math.floor((d % JOUR) / HEURE);
  if (j > 0) return `${j} j ${h} h`;
  const m = Math.floor((d % HEURE) / 60000);
  return `${h} h ${m} min`;
}

class ErreurCorridor extends Error {
  constructor(message, code = 400) {
    super(message);
    this.code = code;
  }
}

module.exports = {
  VERSION,
  SIMULATION,
  RACINE,
  CHEMINS,
  PORTS_INTERNES,
  GROUPE,
  COMPTES_SERVICE,
  journal,
  executer,
  executerAsync,
  assurerDossier,
  ecrireAtomique,
  ecrireSiChange,
  lireTexte,
  lireJson,
  motDePasseAleatoire,
  empreinte,
  verifierEmpreinte,
  formatOctets,
  dateFr,
  resteLisible,
  ErreurCorridor,
  GO,
  JOUR,
  HEURE,
};
