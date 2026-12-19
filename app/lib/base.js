'use strict';
// CORRIDOR : la base (un seul fichier JSON, root seulement, 600).
//
// Comptes clients, revendeurs, administrateurs, réglages et journal. Seul
// l'agent l'écrit (le panel et le menu passent par lui) : pas d'écritures
// concurrentes. Chaque écriture est atomique et l'ancienne version reste en
// .bak (reprise automatique si le fichier principal est illisible).

const fs = require('fs');
const crypto = require('crypto');
const { CHEMINS, ecrireAtomique, lireJson, journal } = require('./commun');

// Sites refusés par défaut aux tunnels (V2Ray) : métadonnées des hébergeurs,
// plateformes et pools de cryptomonnaie (abus fréquents, VPS suspendus).
const SITES_BLOQUES = [
  'binance.com', 'binance.org', 'binance.us', 'binance.me', 'bnbchain.org', 'coinbase.com',
  'kraken.com', 'bybit.com', 'okx.com', 'okex.com', 'kucoin.com', 'htx.com', 'huobi.com',
  'gate.io', 'gate.com', 'bitget.com', 'mexc.com', 'crypto.com', 'bitfinex.com',
  'bitstamp.net', 'gemini.com', 'bitmart.com', 'bingx.com', 'poloniex.com', 'lbank.com',
  'whitebit.com', 'bitpanda.com', 'paxful.com', 'noones.com', 'localbitcoins.com',
  'hodlhodl.com', 'remitano.com', 'yellowcard.io', 'luno.com', 'quidax.com', 'roqqu.com',
  'bitmex.com', 'deribit.com', 'blockchain.com', 'blockchain.info', 'metamask.io',
  'trustwallet.com', 'exodus.com', 'phantom.app', 'tonkeeper.com', 'ton.org', 'tronlink.org',
  'walletconnect.com', 'walletconnect.org', 'infura.io', 'uniswap.org', 'pancakeswap.finance',
  '1inch.io', 'opensea.io', 'etherscan.io', 'bscscan.com', 'tronscan.org', 'solscan.io',
  'coinmarketcap.com', 'coingecko.com', 'nanopool.org', '2miners.com', 'f2pool.com',
  'ethermine.org', 'flexpool.io', 'hiveon.net', 'hiveon.com', 'minexmr.com', 'supportxmr.com',
  'hashvault.pro', 'moneroocean.stream', 'c3pool.com', 'xmrpool.eu', 'herominers.com',
  'unmineable.com', 'nicehash.com', 'viabtc.com', 'antpool.com', 'poolin.com', 'braiins.com',
  'slushpool.com', 'miningpoolhub.com', 'kryptex.com', 'kryptex.network', 'woolypooly.com',
  'k1pool.com', 'zergpool.com', 'prohashing.com', 'emcd.io', 'luxor.tech', 'coinhive.com',
  'coin-hive.com', 'authedmine.com', 'crypto-loot.com', 'cryptoloot.pro', 'webminepool.com',
  'jsecoin.com', 'coinimp.com', 'minero.cc', 'freebitco.in', 'cointiply.com',
];

// Payload WebSocket complète, avec User-Agent (le pare-feu d'AWS refuse une
// requête sans lui).
const PAYLOAD_CDN = 'GET / HTTP/1.1[crlf]Host: [cdn][crlf]User-Agent: [ua][crlf]Upgrade: websocket[crlf]Connection: Upgrade[crlf]Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==[crlf]Sec-WebSocket-Version: 13[crlf][crlf]';

function reglagesParDefaut() {
  return {
    marque: {
      nom: 'CORRIDOR',
      contact: '',
      message: 'Merci de votre confiance !',
    },
    // Nom donné aux clients (à la place de l'IP) ; vide : l'IP du VPS.
    domaine: '',
    ip: '',
    email: '',
    // Host par défaut : l'adresse d'un CDN devant le VPS (CloudFront,
    // Cloudflare…). La fiche donne aussi la payload et les liens V2Ray qui
    // passent par lui. Dans la payload, [cdn] devient cette adresse ; [crlf],
    // [host], [ua]… restent pour l'application du client. connexion : adresse
    // où l'application se connecte, et sni : nom annoncé en TLS (vides : hote,
    // qui reste l'en-tête Host).
    // type : cdn (SSH par payload et V2Ray) ou relais (relais WebSocket,
    // V2Ray seulement, en TLS sur 443).
    cdn: { hote: '', connexion: '', sni: '', payload: PAYLOAD_CDN, type: 'cdn' },
    // Autres hosts, au choix pour chaque compte (et chaque revendeur) :
    // { hote, nom, connexion, sni, payload, type } ; un champ vide prend
    // celui du host par défaut. Seules les actions hosts.* les changent.
    hosts: [],
    ports: {
      ssh: 22,
      http: [80], // payload, WebSocket, SSH direct (HAProxy)
      tls: [443], // SSL/TLS, même chose une fois déchiffré
      panel: 2087,
      udpgw: 7300,
    },
    // Réponse du proxy à une payload : 101 (WebSocket) ou 200.
    reponse: { code: '101', texte: '' },
    modules: { v2ray: true, udpgw: true, udpCustom: false, zivpn: false },
    v2ray: { vless: '/vless', vmess: '/vmess', trojan: '/trojan' },
    banniere: {
      // aucune | statique | dynamique (état du compte à chaque connexion)
      mode: 'dynamique',
      texte: '<font color="#22d3ee"><b>CORRIDOR</b></font><br>Bienvenue sur notre serveur.',
    },
    antiTorrent: true,
    // Robots qui essaient des mots de passe sur le SSH : bloqués sur le port
    // SSH direct après « essais » échecs en « minutes », pendant « dureeMinutes »
    // (doublé à chaque récidive, 24 h au plus).
    antiRobots: { actif: true, essais: 10, minutes: 10, dureeMinutes: 60, exceptions: [] },
    sitesBloques: SITES_BLOQUES.slice(),
    tests: { heuresMax: 72, supprimerALaFin: true },
    // Alertes sur le téléphone du client (page de suivi, notifications web).
    alertes: { actif: true, palierMo: 500, quota80: true, finAvantHeures: 24 },
    expires: { supprimerApresJours: 0 }, // 0 : jamais
    redemarrage: { heure: '' }, // "04:30" : redémarrage du VPS chaque jour
    // Fuseau des jours de l'historique de data (les heures suivent le navigateur).
    fuseau: 'Africa/Douala',
    // Robot Telegram de l'administrateur (jeton de BotFather, discussions liées).
    telegram: { jeton: '', code: '', discussions: [] },
    langue: 'fr',
  };
}

// Complète un objet par les valeurs par défaut (les tableaux sont gardés tels quels).
function completer(defaut, valeur) {
  if (Array.isArray(defaut)) return Array.isArray(valeur) ? valeur : defaut;
  if (defaut && typeof defaut === 'object') {
    const r = {};
    const v = valeur && typeof valeur === 'object' && !Array.isArray(valeur) ? valeur : {};
    for (const k of Object.keys(defaut)) r[k] = completer(defaut[k], v[k]);
    for (const k of Object.keys(v)) if (!(k in r)) r[k] = v[k];
    return r;
  }
  return valeur === undefined || valeur === null ? defaut : valeur;
}

function baseVide() {
  return {
    format: 1,
    reglages: reglagesParDefaut(),
    admins: [],
    revendeurs: [],
    comptes: [],
    journal: [],
    prochainId: 1,
  };
}

const MAX_JOURNAL = 3000;

// Jeton du lien de suivi d'un compte (/c/<jeton>) : 128 bits, impossible à deviner.
function nouveauLien() {
  return crypto.randomBytes(16).toString('base64url');
}

class Base {
  constructor(fichier = CHEMINS.base) {
    this.fichier = fichier;
    this.d = this.charger();
    this.sale = false;
    this.minuterie = null;
    this.indexer();
  }

  charger() {
    let d = lireJson(this.fichier);
    if (!d && fs.existsSync(this.fichier)) {
      d = lireJson(`${this.fichier}.bak`);
      if (d) journal.alerte('base.json illisible : la copie .bak est reprise.');
    }
    return this.normaliser(d || baseVide());
  }

  normaliser(d) {
    const v = baseVide();
    v.reglages = completer(reglagesParDefaut(), d.reglages);
    for (const k of ['admins', 'revendeurs', 'comptes', 'journal']) {
      v[k] = Array.isArray(d[k]) ? d[k] : [];
    }
    v.prochainId = Number(d.prochainId) || 1;
    for (const c of v.comptes) {
      c.protocoles = Array.isArray(c.protocoles) ? c.protocoles : ['ssh', 'v2ray'];
      c.utilise = Number(c.utilise) || 0;
      // Appareils : 0 = illimité ; absent ou illisible : 1.
      c.appareils = Number.isInteger(Number(c.appareils)) && c.appareils !== null && c.appareils !== '' && Number(c.appareils) >= 0 ? Number(c.appareils) : 1;
      if (!c.uuid) c.uuid = crypto.randomUUID();
      if (!c.lien) c.lien = nouveauLien();
      // Host du compte (vide : le host par défaut du serveur).
      c.host = typeof c.host === 'string' ? c.host : '';
    }
    for (const r of v.revendeurs) {
      r.protocoles = Array.isArray(r.protocoles) ? r.protocoles : ['ssh', 'v2ray'];
      r.consommeSupprimes = Number(r.consommeSupprimes) || 0;
      r.ver = Number(r.ver) || 1;
      // Sous-revendeurs : le revendeur qui l'a créé (null : l'administrateur).
      r.parent = Number(r.parent) || null;
      r.creerRevendeurs = r.creerRevendeurs !== false;
      // Host de ses nouveaux comptes (vide : celui du serveur), et s'il peut
      // en choisir un autre (un host du serveur ou le sien).
      r.host = typeof r.host === 'string' ? r.host : '';
      r.hostLibre = r.hostLibre !== false;
    }
    v.reglages.hosts = (Array.isArray(v.reglages.hosts) ? v.reglages.hosts : []).filter((h) => h && typeof h.hote === 'string' && h.hote);
    for (const a of v.admins) a.ver = Number(a.ver) || 1;
    return v;
  }

  indexer() {
    this.parNom = new Map(this.d.comptes.map((c) => [c.nom, c]));
  }

  // Remplace tout (restauration d'une sauvegarde).
  remplacer(donnees) {
    this.d = this.normaliser(donnees);
    this.indexer();
    this.sauverMaintenant();
  }

  marquer() {
    this.sale = true;
    if (!this.minuterie) this.minuterie = setTimeout(() => this.sauverMaintenant(), 1500);
  }

  sauverMaintenant() {
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = null;
    this.sale = false;
    try {
      if (fs.existsSync(this.fichier)) fs.copyFileSync(this.fichier, `${this.fichier}.bak`);
    } catch (e) {
      journal.alerte('copie .bak impossible :', e.message);
    }
    ecrireAtomique(this.fichier, `${JSON.stringify(this.d, null, 1)}\n`, 0o600);
  }

  nouvelId() {
    const id = this.d.prochainId;
    this.d.prochainId += 1;
    return id;
  }

  get reglages() {
    return this.d.reglages;
  }

  compte(nom) {
    return this.parNom.get(nom) || null;
  }

  compteParLien(lien) {
    if (!lien) return null;
    return this.d.comptes.find((c) => c.lien === lien) || null;
  }

  ajouterCompte(c) {
    this.d.comptes.push(c);
    this.parNom.set(c.nom, c);
    this.marquer();
  }

  retirerCompte(nom) {
    this.d.comptes = this.d.comptes.filter((c) => c.nom !== nom);
    this.parNom.delete(nom);
    this.marquer();
  }

  revendeur(id) {
    return this.d.revendeurs.find((r) => r.id === Number(id)) || null;
  }

  revendeurParNom(nom) {
    return this.d.revendeurs.find((r) => r.nom === nom) || null;
  }

  admin(id) {
    return this.d.admins.find((a) => a.id === Number(id)) || null;
  }

  adminParNom(nom) {
    return this.d.admins.find((a) => a.nom === nom) || null;
  }

  sousRevendeursDe(revendeurId) {
    return this.d.revendeurs.filter((r) => r.parent === Number(revendeurId));
  }

  comptesDe(revendeurId) {
    return this.d.comptes.filter((c) => c.revendeur === revendeurId);
  }

  noter(qui, action, detail, revendeur = null) {
    this.d.journal.push({ t: Date.now(), qui, action, detail, rev: revendeur });
    if (this.d.journal.length > MAX_JOURNAL) {
      this.d.journal.splice(0, this.d.journal.length - MAX_JOURNAL);
    }
    this.marquer();
  }
}

module.exports = { Base, reglagesParDefaut, completer, nouveauLien, SITES_BLOQUES, PAYLOAD_CDN };
