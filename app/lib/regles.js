'use strict';
// CORRIDOR : règles des comptes et des revendeurs (validation, état, limites).
//
// Tout passe par ici, que la demande vienne du panel, du menu ou d'une
// commande : les mêmes règles partout.

const { ErreurCorridor, GO, JOUR, HEURE, formatOctets } = require('./commun');

const PROTOCOLES = ['ssh', 'v2ray', 'udp', 'zivpn'];
const NOMS_PROTOCOLES = {
  ssh: 'SSH (direct, payload, WebSocket, SSL)',
  v2ray: 'V2Ray (VLESS, VMESS, Trojan)',
  udp: 'UDP Custom',
  zivpn: 'ZiVPN',
};

// Noms qu'un compte client ne peut jamais prendre.
const RESERVES = new Set([
  'root', 'admin', 'administrateur', 'corridor', 'daemon', 'bin', 'sys', 'sync', 'games', 'man',
  'lp', 'mail', 'news', 'uucp', 'proxy', 'www-data', 'backup', 'list', 'irc', 'gnats', 'nobody',
  'sshd', 'ubuntu', 'debian', 'haproxy', 'nginx', 'mysql', 'postgres', 'messagebus', 'syslog',
  'systemd-network', 'systemd-resolve', 'systemd-timesync', 'tss', 'uuidd', 'tcpdump', 'landscape',
  'pollinate', 'fwupd-refresh', 'usbmux', 'lxd', '_apt', 'dnsmasq', 'polkitd',
]);

function erreur(message) {
  throw new ErreurCorridor(message, 400);
}

// Les majuscules sont gardées : un nom SSH les distingue (« Amin » n'est pas
// « amin »), et les comptes importés en ont souvent.
function nomCompte(nom) {
  const n = String(nom || '').trim();
  if (!/^[A-Za-z][A-Za-z0-9_-]{2,31}$/.test(n)) {
    erreur('Nom : 3 à 32 caractères, lettres, chiffres, - ou _, et une lettre au début.');
  }
  // Noms Linux : « Corridor » n'est pas « corridor » (le groupe), il est permis.
  if (RESERVES.has(n) || n.startsWith('corridor-') || n.startsWith('systemd')) {
    erreur(`« ${n} » est réservé, choisissez un autre nom.`);
  }
  return n;
}

function motDePasse(mdp) {
  const m = String(mdp || '');
  if (!/^[\x21-\x7e]{3,64}$/.test(m) || /[:@\\"]/.test(m)) {
    erreur('Mot de passe : 3 à 64 caractères, sans espace, sans : @ \\ ni ".');
  }
  return m;
}

function entier(v, min, max, libelle) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) erreur(`${libelle} : un nombre entier de ${min} à ${max}.`);
  return n;
}

// Quota en Go (vide, 0 ou null : illimité) -> octets ou null.
function quota(v) {
  if (v === '' || v === null || v === undefined || Number(v) === 0) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0.05 || n > 1e6) erreur('Data : de 0,05 à 1 000 000 Go, ou vide pour illimité.');
  return Math.round(n * GO);
}

function protocoles(liste, defaut = ['ssh', 'v2ray']) {
  if (liste === undefined || liste === null) return defaut.slice();
  const l = [].concat(liste).map(String).filter((p) => PROTOCOLES.includes(p));
  if (!l.length) erreur('Choisissez au moins un protocole.');
  return [...new Set(l)];
}

function texteCourt(v, max = 200) {
  return String(v || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
}

// --- État d'un compte ---------------------------------------------------------

// actif | expire | quota | bloque | revendeur
function etatCompte(c, base, maintenant = Date.now()) {
  if (c.bloque) return 'bloque';
  if (c.revendeur) {
    const r = base.revendeur(c.revendeur);
    if (!r || etatRevendeur(r, maintenant) !== 'actif') return 'revendeur';
  }
  if (c.expire && c.expire <= maintenant) return 'expire';
  if (c.quotaOctets && c.utilise >= c.quotaOctets) return 'quota';
  return 'actif';
}

const LIBELLES_ETAT = {
  actif: 'Actif',
  expire: 'Expiré',
  quota: 'Data épuisée',
  bloque: 'Bloqué',
  revendeur: 'Revendeur bloqué',
};

function etatRevendeur(r, maintenant = Date.now()) {
  if (r.bloque) return 'bloque';
  if (r.expire && r.expire <= maintenant) return 'expire';
  return 'actif';
}

// --- Limites des revendeurs ---------------------------------------------------

function statsRevendeur(r, base, enLigneParNom = new Map()) {
  const comptes = base.comptesDe(r.id);
  let appareils = 0;
  let quotaAlloue = 0;
  let utilise = 0;
  let enLigne = 0;
  let actifs = 0;
  let expires = 0;
  for (const c of comptes) {
    appareils += c.appareils;
    if (c.quotaOctets) quotaAlloue += c.quotaOctets;
    utilise += c.utilise;
    enLigne += enLigneParNom.get(c.nom) || 0;
    const e = etatCompte(c, base);
    if (e === 'actif') actifs += 1;
    if (e === 'expire') expires += 1;
  }
  return {
    comptes: comptes.length,
    actifs,
    expires,
    appareils,
    enLigne,
    quotaAlloue,
    // Ce qui est engagé : quotas des comptes existants + data déjà consommée
    // par les comptes supprimés (supprimer un compte ne rend pas sa data).
    quotaEngage: quotaAlloue + (r.consommeSupprimes || 0),
    utilise: utilise + (r.consommeSupprimes || 0),
  };
}

// Vérifie qu'un revendeur peut créer (ou agrandir) un compte.
//   ancien : le compte avant modification (null pour une création)
//   nouveau : { appareils, quotaOctets, protocoles, jours, test }
function verifierRevendeur(r, base, nouveau, ancien = null) {
  const etat = etatRevendeur(r);
  if (etat === 'bloque') erreur('Votre compte revendeur est bloqué : contactez l\'administrateur.');
  if (etat === 'expire') erreur('Votre compte revendeur a expiré : contactez l\'administrateur.');
  const s = statsRevendeur(r, base);
  if (!ancien && s.comptes >= r.limiteComptes) {
    erreur(`Limite atteinte : ${r.limiteComptes} compte(s) au plus. Supprimez un compte ou contactez l'administrateur.`);
  }
  for (const p of nouveau.protocoles || []) {
    if (!r.protocoles.includes(p)) erreur(`Protocole non autorisé pour vous : ${NOMS_PROTOCOLES[p] || p}.`);
  }
  if (r.limiteAppareils) {
    const total = s.appareils - (ancien ? ancien.appareils : 0) + nouveau.appareils;
    if (total > r.limiteAppareils) {
      const reste = Math.max(0, r.limiteAppareils - s.appareils + (ancien ? ancien.appareils : 0));
      erreur(`Appareils : il vous en reste ${reste} à répartir (limite ${r.limiteAppareils} pour tous vos comptes).`);
    }
  }
  if (nouveau.jours && r.dureeMaxJours && nouveau.jours > r.dureeMaxJours) {
    erreur(`Durée : ${r.dureeMaxJours} jour(s) au plus par compte.`);
  }
  if (nouveau.test && !r.tests) erreur('Les comptes de test ne sont pas autorisés pour vous.');
  if (r.quotaOctets) {
    if (!nouveau.quotaOctets) {
      erreur('Votre data est limitée : donnez une quantité de data précise au compte (pas illimitée).');
    }
    const engage = s.quotaEngage - (ancien && ancien.quotaOctets ? ancien.quotaOctets : 0) + nouveau.quotaOctets;
    if (engage > r.quotaOctets) {
      const reste = Math.max(0, r.quotaOctets - s.quotaEngage + (ancien && ancien.quotaOctets ? ancien.quotaOctets : 0));
      erreur(`Data insuffisante : il vous reste ${formatOctets(reste)} à répartir.`);
    }
  }
}

// Un revendeur ne voit et ne touche que ses comptes.
function peutGerer(acteur, compte) {
  if (acteur.role === 'admin' || acteur.role === 'root') return true; // root : menu du terminal
  return acteur.role === 'revendeur' && compte.revendeur === acteur.id;
}

function finDepuis(depart, jours, heures) {
  return depart + (jours || 0) * JOUR + (heures || 0) * HEURE;
}

module.exports = {
  PROTOCOLES,
  NOMS_PROTOCOLES,
  LIBELLES_ETAT,
  nomCompte,
  motDePasse,
  entier,
  quota,
  protocoles,
  texteCourt,
  etatCompte,
  etatRevendeur,
  statsRevendeur,
  verifierRevendeur,
  peutGerer,
  finDepuis,
  erreur,
};
