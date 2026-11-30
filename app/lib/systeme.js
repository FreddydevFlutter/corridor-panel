'use strict';
// CORRIDOR : comptes Linux des clients, connexions SSH et mesures du VPS.
//
// Les comptes clients ont pour groupe principal « corridor » : sans dossier,
// sans shell, tunnel seulement (bloc Match Group de sshd_config). Rien ici ne
// touche root ni un compte qui n'est pas de ce groupe.

const fs = require('fs');
const os = require('os');
const { executer, SIMULATION, GROUPE, JOUR, journal, ErreurCorridor } = require('./commun');

// --- Simulation (PC de développement) -----------------------------------------

const simu = {
  utilisateurs: new Map(), // nom -> { uid, verrouille, expireJour }
  prochainUid: 2001,
  pid: 50000,
  sessions: new Map(), // nom -> [{ pid, debut, io }]
};

function simulerSessions(noms) {
  // Quelques connexions qui vont et viennent, pour voir le panel vivre.
  for (const nom of noms) {
    const u = simu.utilisateurs.get(nom);
    if (!u || u.verrouille) {
      simu.sessions.delete(nom);
      continue;
    }
    let liste = simu.sessions.get(nom) || [];
    if (Math.random() < 0.15) liste.push({ pid: simu.pid++, debut: Date.now(), io: 0 });
    if (liste.length && Math.random() < 0.1) liste.shift();
    liste = liste.slice(-3);
    for (const s of liste) s.io += Math.floor(Math.random() * 6e6);
    simu.sessions.set(nom, liste);
  }
}

// --- Comptes ------------------------------------------------------------------

function lirePasswd() {
  if (SIMULATION) {
    return [...simu.utilisateurs.entries()].map(([nom, u]) => ({ nom, uid: u.uid, gid: 1999 }));
  }
  return fs.readFileSync('/etc/passwd', 'utf8').split('\n').filter(Boolean).map((l) => {
    const c = l.split(':');
    return { nom: c[0], uid: Number(c[2]), gid: Number(c[3]) };
  });
}

function gidGroupe() {
  if (SIMULATION) return 1999;
  for (const l of fs.readFileSync('/etc/group', 'utf8').split('\n')) {
    const c = l.split(':');
    if (c[0] === GROUPE) return Number(c[2]);
  }
  return null;
}

// Comptes Linux du groupe corridor : Map nom -> uid.
function utilisateursCorridor() {
  const gid = gidGroupe();
  const r = new Map();
  if (gid === null) return r;
  for (const u of lirePasswd()) if (u.gid === gid) r.set(u.nom, u.uid);
  return r;
}

function existeSurLeSysteme(nom) {
  return lirePasswd().some((u) => u.nom === nom);
}

function estCompteCorridor(nom) {
  return utilisateursCorridor().has(nom);
}

// État de /etc/shadow des comptes corridor : verrouillé (« ! ») et
// expiration (jours depuis 1970, null : jamais).
function ombre(noms) {
  const r = new Map();
  if (SIMULATION) {
    for (const [nom, u] of simu.utilisateurs) r.set(nom, { verrouille: u.verrouille, expireJour: u.expireJour });
    return r;
  }
  const garder = new Set(noms);
  for (const l of fs.readFileSync('/etc/shadow', 'utf8').split('\n')) {
    const c = l.split(':');
    if (!garder.has(c[0])) continue;
    r.set(c[0], {
      verrouille: (c[1] || '').startsWith('!'),
      expireJour: c[7] === '' || c[7] === undefined ? null : Number(c[7]),
    });
  }
  return r;
}

function dateJour(jour) {
  return new Date(jour * JOUR).toISOString().slice(0, 10);
}

// Jour d'expiration écrit dans /etc/shadow : le lendemain (UTC) de la vraie
// fin. C'est un filet si l'agent s'arrête : c'est lui qui coupe à la minute.
function jourSecurite(expireMs) {
  if (!expireMs) return null;
  return Math.floor(expireMs / JOUR) + 1;
}

// options.motDePasseApres : chpasswd sera lancé plus tard, pour plusieurs
// comptes d'un coup (import).
function creerUtilisateur(nom, motDePasse, expireMs, options = {}) {
  const jour = jourSecurite(expireMs);
  if (SIMULATION) {
    simu.utilisateurs.set(nom, { uid: simu.prochainUid++, verrouille: false, expireJour: jour });
    return;
  }
  const args = ['-M', '-N', '-g', GROUPE, '-s', '/usr/sbin/nologin', '-c', 'CORRIDOR'];
  if (jour !== null) args.push('-e', dateJour(jour));
  args.push(nom);
  const r = executer('useradd', args);
  if (r.code !== 0) throw new ErreurCorridor(`useradd a refusé « ${nom} » : ${r.erreur.trim()}`, 500);
  if (!options.motDePasseApres) changerMotsDePasse([{ nom, motDePasse }]);
}

// chpasswd en une fois pour plusieurs comptes.
function changerMotsDePasse(liste) {
  if (!liste.length || SIMULATION) return;
  const entree = liste.map((x) => `${x.nom}:${x.motDePasse}`).join('\n') + '\n';
  const r = executer('chpasswd', [], { entree });
  if (r.code !== 0) throw new ErreurCorridor(`chpasswd a échoué : ${r.erreur.trim()}`, 500);
}

// Verrou (mot de passe refusé, compte expiré) ou déverrouillage, avec le
// jour d'expiration de sécurité.
function appliquerVerrou(nom, verrouille, expireMs) {
  const jour = verrouille ? 1 : jourSecurite(expireMs);
  if (SIMULATION) {
    const u = simu.utilisateurs.get(nom);
    if (u) Object.assign(u, { verrouille, expireJour: jour });
    return;
  }
  const args = [verrouille ? '-L' : '-U', '-e', jour === null ? '' : dateJour(jour), nom];
  executer('usermod', args, { silencieux: true });
}

function supprimerUtilisateur(nom, uid) {
  if (SIMULATION) {
    simu.utilisateurs.delete(nom);
    simu.sessions.delete(nom);
    return;
  }
  if (!estCompteCorridor(nom)) return; // jamais un autre compte du VPS
  if (uid) tuerProcessusDe(uid);
  const r = executer('userdel', [nom]);
  if (r.code !== 0 && existeSurLeSysteme(nom)) {
    tuerProcessusDe(uid);
    executer('userdel', ['-f', nom]);
  }
}

// --- Processus et connexions --------------------------------------------------

let ticksParSeconde = 100;
let demarrageMs = Date.now() - os.uptime() * 1000;

function lireStat(pid) {
  const t = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  const fin = t.lastIndexOf(')');
  const comm = t.slice(t.indexOf('(') + 1, fin);
  const champs = t.slice(fin + 2).split(' ');
  // Champ 22 de stat (starttime) = index 19 après « ) ».
  return { comm, debutTicks: Number(champs[19]) };
}

function lireIo(pid) {
  try {
    const t = fs.readFileSync(`/proc/${pid}/io`, 'utf8');
    const r = /rchar: (\d+)/.exec(t);
    const w = /wchar: (\d+)/.exec(t);
    return (r ? Number(r[1]) : 0) + (w ? Number(w[1]) : 0);
  } catch {
    return null;
  }
}

// Un tour de /proc : les connexions SSH (processus « sshd » ou
// « sshd-session » qui appartiennent au client) de chaque compte corridor.
// Rend Map nom -> [{ pid, debut (ms), io (octets lus + écrits) }].
function connexions(uidVersNom) {
  const r = new Map();
  if (SIMULATION) {
    simulerSessions([...uidVersNom.values()]);
    for (const [nom, liste] of simu.sessions) if (liste.length) r.set(nom, liste.map((s) => ({ ...s })));
    return r;
  }
  let pids;
  try {
    pids = fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n));
  } catch {
    return r;
  }
  for (const pid of pids) {
    let uid;
    try {
      uid = fs.statSync(`/proc/${pid}`).uid;
    } catch {
      continue;
    }
    const nom = uidVersNom.get(uid);
    if (!nom) continue;
    let stat;
    try {
      stat = lireStat(pid);
    } catch {
      continue;
    }
    if (stat.comm !== 'sshd' && stat.comm !== 'sshd-session') continue;
    const io = lireIo(pid);
    const liste = r.get(nom) || [];
    liste.push({ pid: Number(pid), debut: demarrageMs + (stat.debutTicks / ticksParSeconde) * 1000, io: io || 0 });
    r.set(nom, liste);
  }
  return r;
}

function tuer(pid) {
  if (SIMULATION) {
    for (const [nom, liste] of simu.sessions) simu.sessions.set(nom, liste.filter((s) => s.pid !== pid));
    return;
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch { /* déjà parti */ }
}

function tuerProcessusDe(uid) {
  if (SIMULATION) {
    for (const [nom, u] of simu.utilisateurs) if (u.uid === uid) simu.sessions.delete(nom);
    return;
  }
  if (!uid || uid < 1000) return; // jamais root ni un compte système
  for (const pid of fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n))) {
    try {
      if (fs.statSync(`/proc/${pid}`).uid === uid) process.kill(Number(pid), 'SIGKILL');
    } catch { /* parti entre-temps */ }
  }
}

// --- Mesures du VPS -----------------------------------------------------------

let cpuAvant = null;
let reseauAvant = null;

function interfaceParDefaut() {
  if (SIMULATION) return 'eth0';
  try {
    for (const l of fs.readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)) {
      const c = l.trim().split(/\s+/);
      if (c[1] === '00000000' && c[0]) return c[0];
    }
  } catch { /* rien */ }
  return null;
}

function compteursReseau(iface) {
  if (SIMULATION) {
    const t = Date.now() / 1000;
    return { rx: Math.floor(t * 4e6), tx: Math.floor(t * 3.2e6) };
  }
  try {
    for (const l of fs.readFileSync('/proc/net/dev', 'utf8').split('\n')) {
      const [nom, reste] = l.split(':');
      if (!reste || nom.trim() !== iface) continue;
      const c = reste.trim().split(/\s+/).map(Number);
      return { rx: c[0], tx: c[8] };
    }
  } catch { /* rien */ }
  return null;
}

// Une mesure : processeur (%), mémoire, disque, charge, débit réseau.
function mesurer() {
  const maintenant = Date.now();
  const cpus = os.cpus();
  const total = cpus.reduce((s, c) => s + Object.values(c.times).reduce((a, b) => a + b, 0), 0);
  const repos = cpus.reduce((s, c) => s + c.times.idle + (c.times.iowait || 0), 0);
  let cpu = 0;
  if (cpuAvant) {
    const dt = total - cpuAvant.total;
    cpu = dt > 0 ? Math.round((1 - (repos - cpuAvant.repos) / dt) * 100) : 0;
  }
  cpuAvant = { total, repos };
  if (SIMULATION) cpu = 12 + Math.round(Math.random() * 25);

  let memTotal = os.totalmem();
  let memLibre = os.freemem();
  try {
    const m = fs.readFileSync('/proc/meminfo', 'utf8');
    const dispo = /MemAvailable:\s+(\d+)/.exec(m);
    if (dispo) memLibre = Number(dispo[1]) * 1024;
  } catch { /* os.freemem suffit */ }

  let disque = null;
  try {
    const s = fs.statfsSync(SIMULATION ? os.tmpdir() : '/');
    disque = { total: s.blocks * s.bsize, libre: s.bavail * s.bsize };
  } catch { /* Node trop ancien */ }

  const iface = interfaceParDefaut();
  const net = iface ? compteursReseau(iface) : null;
  let debit = { rx: 0, tx: 0 };
  if (net && reseauAvant) {
    const dt = (maintenant - reseauAvant.t) / 1000;
    if (dt > 0) {
      debit = {
        rx: Math.max(0, Math.round((net.rx - reseauAvant.rx) / dt)),
        tx: Math.max(0, Math.round((net.tx - reseauAvant.tx) / dt)),
      };
    }
  }
  if (net) reseauAvant = { ...net, t: maintenant };

  return {
    t: maintenant,
    cpu: Math.max(0, Math.min(100, cpu)),
    coeurs: cpus.length,
    charge: os.loadavg().map((x) => Math.round(x * 100) / 100),
    memoire: { total: memTotal, utilise: memTotal - memLibre },
    disque,
    reseau: { iface, ...debit, totalRx: net ? net.rx : null, totalTx: net ? net.tx : null },
    enMarche: Math.floor(os.uptime()),
  };
}

function nomSysteme() {
  if (SIMULATION) return 'Ubuntu 24.04 LTS (simulation)';
  try {
    const m = /PRETTY_NAME="([^"]+)"/.exec(fs.readFileSync('/etc/os-release', 'utf8'));
    if (m) return m[1];
  } catch { /* rien */ }
  return `${os.type()} ${os.release()}`;
}

// IPv4 de sortie du VPS (sans appel extérieur).
function ipLocale() {
  if (SIMULATION) return '203.0.113.10';
  const r = executer('ip', ['-4', 'route', 'get', '1.1.1.1'], { silencieux: true });
  const m = /src (\d+\.\d+\.\d+\.\d+)/.exec(r.sortie);
  if (m) return m[1];
  for (const liste of Object.values(os.networkInterfaces())) {
    for (const a of liste || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  }
  return '';
}

// État de plusieurs services systemd en un seul appel.
function etatServices(noms) {
  const r = {};
  if (SIMULATION) {
    for (const n of noms) r[n] = 'active';
    return r;
  }
  const s = executer('systemctl', ['is-active', ...noms], { silencieux: true }).sortie.trim().split('\n');
  noms.forEach((n, i) => { r[n] = (s[i] || 'inconnu').trim(); });
  return r;
}

function systemctl(action, ...services) {
  const r = executer('systemctl', [action, ...services], { silencieux: action === 'is-active' });
  if (r.code !== 0 && action !== 'is-active' && action !== 'stop' && action !== 'disable') {
    journal.alerte(`systemctl ${action} ${services.join(' ')} a échoué`);
  }
  return r.code === 0;
}

module.exports = {
  utilisateursCorridor,
  existeSurLeSysteme,
  estCompteCorridor,
  ombre,
  creerUtilisateur,
  changerMotsDePasse,
  appliquerVerrou,
  supprimerUtilisateur,
  jourSecurite,
  connexions,
  tuer,
  tuerProcessusDe,
  mesurer,
  nomSysteme,
  ipLocale,
  etatServices,
  systemctl,
};
