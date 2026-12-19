'use strict';
// CORRIDOR : règles des comptes et des revendeurs (validation, état, limites).
//
// Tout passe par ici, que la demande vienne du panel, du menu ou d'une
// commande : les mêmes règles partout.

const { ErreurCorridor, GO, JOUR, HEURE, formatOctets, dateFr } = require('./commun');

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

// Appareils d'un compte : 1 à 10 000, ou 0 pour illimité.
function appareils(v) {
  return entier(v, 0, 10000, 'Appareils (0 : illimité)');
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

// --- Hosts ---------------------------------------------------------------------

const RE_DOMAINE = /^([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z]{2,63}$/;
const RE_IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

// Une adresse collée telle quelle (« https://d123.cloudfront.net/ ») devient
// le seul nom : sans http://, chemin, port ni point final.
function nettoyerAdresse(v) {
  return String(v || '').trim().toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

// Nom d'un host (en-tête Host, SNI) : un nom de domaine, ou vide.
function adresseHost(v, libelle = 'Host') {
  const h = nettoyerAdresse(v);
  if (h && (h.length > 253 || !RE_DOMAINE.test(h))) erreur(`${libelle} invalide : « ${h} » (exemple : d1234abcd.cloudfront.net).`);
  return h;
}

// Adresse où l'application se connecte : un nom de domaine ou une IPv4, ou vide.
function adresseConnexion(v, libelle = 'Adresse de connexion') {
  const h = nettoyerAdresse(v);
  if (h && !RE_IPV4.test(h) && (h.length > 253 || !RE_DOMAINE.test(h))) erreur(`${libelle} invalide : « ${h} » (un nom de domaine ou une IP).`);
  return h;
}

// Un host, validé. Le host par défaut (le CDN) peut avoir une adresse vide
// (aucun CDN) ; les autres ont une adresse et un nom facultatif.
function host(x, { defaut = false } = {}) {
  const v = x && typeof x === 'object' ? x : {};
  const h = {
    hote: adresseHost(v.hote, defaut ? 'Adresse CDN' : 'Host'),
    connexion: adresseConnexion(v.connexion),
    sni: adresseHost(v.sni, 'SNI'),
    // La payload tient sur une ligne : les sauts de ligne s'écrivent [crlf].
    payload: String(v.payload || '').replace(/[\r\n]+/g, '').trim().slice(0, 4000),
    // cdn : SSH par payload et V2Ray (CloudFront…) ; relais : un relais
    // WebSocket (Cloud Run…), V2Ray seulement, en TLS sur 443.
    type: v.type === 'relais' ? 'relais' : 'cdn',
  };
  if (!defaut) {
    if (!h.hote) erreur('Donnez l\'adresse du host (exemple : d1234abcd.cloudfront.net).');
    h.nom = texteCourt(v.nom, 40);
  }
  return h;
}

// --- État d'un compte ---------------------------------------------------------

// actif | expire | quota | bloque | revendeur
function etatCompte(c, base, maintenant = Date.now()) {
  if (c.bloque) return 'bloque';
  if (c.revendeur) {
    const r = base.revendeur(c.revendeur);
    if (!r) return 'revendeur';
    // Revendeur passé sur un autre serveur : la fin de son compte revendeur ici
    // ne coupe pas ses clients (leurs forfaits vont jusqu'au bout) ; un blocage, si.
    const e = etatRevendeur(r, maintenant, base);
    if (e === 'bloque' || (e !== 'actif' && !deplacement(r, base))) return 'revendeur';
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

function etatPropre(r, maintenant) {
  if (r.bloque) return 'bloque';
  if (r.expire && r.expire <= maintenant) return 'expire';
  return 'actif';
}

// Les revendeurs au-dessus d'un sous-revendeur, du plus proche au plus haut.
function parentsDe(r, base) {
  const liste = [];
  const vus = new Set([r.id]);
  let p = r.parent ? base.revendeur(r.parent) : null;
  while (p && !vus.has(p.id)) {
    liste.push(p);
    vus.add(p.id);
    p = p.parent ? base.revendeur(p.parent) : null;
  }
  return liste;
}

// Revendeur passé sur un autre serveur (lui ou un revendeur au-dessus de lui) :
// { vers, le } ou null. Ses comptes d'ici continuent jusqu'à leur fin, mais il
// crée les nouveaux sur l'autre serveur.
function deplacement(r, base = null) {
  if (r.deplace) return r.deplace;
  if (base) for (const p of parentsDe(r, base)) if (p.deplace) return p.deplace;
  return null;
}

// action : 'creer' (comptes, tests, sous-revendeurs) ou 'prolonger'.
function verifierPasDeplace(r, base, action = 'creer') {
  const d = deplacement(r, base);
  if (!d) return;
  const ou = `Vous êtes passé sur le nouveau serveur${d.vers ? ` (${d.vers})` : ''}`;
  if (action === 'prolonger') {
    erreur(`${ou} : les comptes d'ici ne se prolongent plus. Ils continuent jusqu'à leur fin ; renouvelez le client sur le nouveau serveur.`);
  }
  erreur(`${ou} : créez-y vos nouveaux comptes. Ceux d'ici continuent jusqu'à leur fin.`);
}

// Avec la base, un sous-revendeur s'arrête aussi quand un revendeur au-dessus
// de lui est bloqué ou a expiré.
function etatRevendeur(r, maintenant = Date.now(), base = null) {
  const propre = etatPropre(r, maintenant);
  if (propre !== 'actif' || !base || !r.parent) return propre;
  for (const p of parentsDe(r, base)) {
    const e = etatPropre(p, maintenant);
    if (e !== 'actif') return e;
  }
  return 'actif';
}

// À qui s'adresser : l'administrateur, ou le revendeur qui l'a créé.
function fournisseur(r) {
  return r.parent ? 'votre revendeur' : 'l\'administrateur';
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
  // Ce qui est confié aux sous-revendeurs est pris sur les limites du parent.
  const sous = base.sousRevendeursDe ? base.sousRevendeursDe(r.id) : [];
  let sousComptes = 0;
  let sousAppareils = 0;
  let sousQuota = 0;
  for (const x of sous) {
    sousComptes += x.limiteComptes || 0;
    sousAppareils += x.limiteAppareils || 0;
    sousQuota += x.quotaOctets || 0;
  }
  return {
    comptes: comptes.length,
    sousRevendeurs: sous.length,
    comptesEngages: comptes.length + sousComptes,
    appareilsEngages: appareils + sousAppareils,
    actifs,
    expires,
    appareils,
    enLigne,
    quotaAlloue,
    // Ce qui est engagé : quotas des comptes existants + data déjà consommée
    // par les comptes supprimés (supprimer un compte ne rend pas sa data).
    quotaEngage: quotaAlloue + (r.consommeSupprimes || 0) + sousQuota,
    utilise: utilise + (r.consommeSupprimes || 0),
  };
}

// Vérifie qu'un revendeur peut créer (ou agrandir) un compte.
//   ancien : le compte avant modification (null pour une création)
//   nouveau : { appareils, quotaOctets, protocoles, jours, test }
function verifierRevendeur(r, base, nouveau, ancien = null) {
  verifierActif(r, base);
  const s = statsRevendeur(r, base);
  if (!ancien && s.comptesEngages >= r.limiteComptes) {
    erreur(`Limite atteinte : ${r.limiteComptes} compte(s) au plus${s.sousRevendeurs ? ', sous-revendeurs compris' : ''}. Supprimez un compte ou contactez ${fournisseur(r)}.`);
  }
  for (const p of nouveau.protocoles || []) {
    if (!r.protocoles.includes(p)) erreur(`Protocole non autorisé pour vous : ${NOMS_PROTOCOLES[p] || p}.`);
  }
  if (r.limiteAppareils) {
    if (!nouveau.appareils) erreur('Vos appareils sont limités : donnez un nombre d\'appareils au compte (pas illimité).');
    const total = s.appareilsEngages - (ancien ? ancien.appareils : 0) + nouveau.appareils;
    if (total > r.limiteAppareils) {
      const reste = Math.max(0, r.limiteAppareils - s.appareilsEngages + (ancien ? ancien.appareils : 0));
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

function verifierActif(r, base) {
  const etat = etatRevendeur(r, Date.now(), base);
  const propre = etatPropre(r, Date.now());
  if (propre === 'bloque') erreur(`Votre compte revendeur est bloqué : contactez ${fournisseur(r)}.`);
  if (propre === 'expire') erreur(`Votre compte revendeur a expiré : contactez ${fournisseur(r)}.`);
  if (etat !== 'actif') erreur('Le revendeur qui vous a créé est bloqué ou a expiré : contactez-le.');
}

// Fin d'un compte fixée par un revendeur (date précise ou « dans N jours ») :
// pas plus loin que sa durée maximale par compte.
function verifierFinCompte(r, fin, maintenant = Date.now()) {
  if (r.dureeMaxJours && fin > maintenant + r.dureeMaxJours * JOUR + 60000) {
    erreur(`Durée : ${r.dureeMaxJours} jour(s) au plus par compte, soit une fin au plus tard le ${dateFr(maintenant + r.dureeMaxJours * JOUR)}.`);
  }
}

// Un revendeur qui crée (ou modifie) un sous-revendeur lui confie une part de
// ses propres limites : jamais plus que ce qui lui reste, jamais un protocole,
// une durée ou une date de fin au-delà des siennes.
//   nouveau : { limiteComptes, limiteAppareils, quotaOctets, protocoles, tests,
//               dureeMaxJours, expire, creerRevendeurs }
//   ancien : le sous-revendeur avant modification (null pour une création)
function verifierSousRevendeur(parent, base, nouveau, ancien = null) {
  verifierActif(parent, base);
  const s = statsRevendeur(parent, base);
  const comptes = s.comptesEngages - (ancien ? ancien.limiteComptes : 0) + nouveau.limiteComptes;
  if (comptes > parent.limiteComptes) {
    const reste = Math.max(0, parent.limiteComptes - s.comptesEngages + (ancien ? ancien.limiteComptes : 0));
    erreur(`Comptes : il vous en reste ${reste} à confier (limite ${parent.limiteComptes}, vos comptes et vos sous-revendeurs compris).`);
  }
  if (parent.limiteAppareils) {
    if (!nouveau.limiteAppareils) erreur('Vos appareils sont limités : donnez une limite d\'appareils au sous-revendeur.');
    const avant = ancien ? ancien.limiteAppareils || 0 : 0;
    const total = s.appareilsEngages - avant + nouveau.limiteAppareils;
    if (total > parent.limiteAppareils) {
      erreur(`Appareils : il vous en reste ${Math.max(0, parent.limiteAppareils - s.appareilsEngages + avant)} à confier.`);
    }
  }
  if (parent.quotaOctets) {
    if (!nouveau.quotaOctets) erreur('Votre data est limitée : donnez une quantité de data précise au sous-revendeur (pas illimitée).');
    const avant = ancien ? ancien.quotaOctets || 0 : 0;
    const engage = s.quotaEngage - avant + nouveau.quotaOctets;
    if (engage > parent.quotaOctets) {
      erreur(`Data insuffisante : il vous reste ${formatOctets(Math.max(0, parent.quotaOctets - s.quotaEngage + avant))} à confier.`);
    }
  }
  for (const p of nouveau.protocoles || []) {
    if (!parent.protocoles.includes(p)) erreur(`Protocole non autorisé pour vous : ${NOMS_PROTOCOLES[p] || p}.`);
  }
  if (nouveau.tests && !parent.tests) erreur('Les comptes de test ne sont pas autorisés pour vous : vous ne pouvez pas les permettre.');
  if (nouveau.creerRevendeurs && !parent.creerRevendeurs) erreur('Vous ne pouvez pas permettre de créer des revendeurs.');
  if (parent.dureeMaxJours && (!nouveau.dureeMaxJours || nouveau.dureeMaxJours > parent.dureeMaxJours)) {
    erreur(`Durée maximale d'un compte : ${parent.dureeMaxJours} jour(s) au plus, comme pour vous.`);
  }
  if (parent.expire && (!nouveau.expire || nouveau.expire > parent.expire)) {
    erreur(`Fin du sous-revendeur : au plus tard le ${dateFr(parent.expire)}, la fin de votre propre compte.`);
  }
  // Un revendeur dont le host est imposé l'impose aussi à ses sous-revendeurs.
  if (!parent.hostLibre) {
    if ((nouveau.host || '') !== (parent.host || '')) erreur(`Host : vos comptes restent sur ${parent.host || 'le host par défaut'}, ceux de vos sous-revendeurs aussi.`);
    if (nouveau.hostLibre) erreur('Vous ne pouvez pas choisir le host de vos comptes : vous ne pouvez pas le permettre.');
  }
  // Ses limites ne descendent pas sous ce qu'il a déjà réparti.
  if (ancien) {
    const a = statsRevendeur(ancien, base);
    if (nouveau.limiteComptes < a.comptesEngages) erreur(`Comptes : ${a.comptesEngages} déjà utilisés par ce revendeur, la limite ne peut pas descendre plus bas.`);
    const illimites = nouveau.limiteAppareils ? base.comptesDe(ancien.id).filter((c) => !c.appareils).length : 0;
    if (illimites) erreur(`Appareils : ${illimites} compte(s) de ce revendeur ont des appareils illimités ; donnez-leur une limite avant de limiter le revendeur.`);
    if (nouveau.limiteAppareils && nouveau.limiteAppareils < a.appareilsEngages) erreur(`Appareils : ${a.appareilsEngages} déjà répartis par ce revendeur, la limite ne peut pas descendre plus bas.`);
    if (nouveau.quotaOctets && nouveau.quotaOctets < a.quotaEngage) erreur(`Data : ${formatOctets(a.quotaEngage)} déjà répartis par ce revendeur, la limite ne peut pas descendre plus bas.`);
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
  appareils,
  quota,
  protocoles,
  texteCourt,
  adresseHost,
  adresseConnexion,
  host,
  etatCompte,
  etatRevendeur,
  statsRevendeur,
  verifierRevendeur,
  verifierSousRevendeur,
  verifierFinCompte,
  parentsDe,
  deplacement,
  verifierPasDeplace,
  peutGerer,
  finDepuis,
  erreur,
};
