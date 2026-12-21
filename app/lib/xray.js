'use strict';
// CORRIDOR : V2Ray (Xray officiel, version et empreinte fixées par install.sh).
//
// VLESS, VMESS et Trojan par WebSocket, sur les mêmes ports que le SSH : le
// proxy envoie les chemins /vless, /vmess et /trojan à Xray (127.0.0.1), le
// reste au SSH. Un UUID par compte ; seuls les comptes actifs sont dans la
// configuration. Les ajouts et retraits passent par l'API de Xray (les autres
// clients ne sont pas coupés) ; si l'API refuse, Xray est relancé.

const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  CHEMINS, PORTS_INTERNES, SIMULATION, executer, ecrireAtomique, lireJson, journal,
} = require('./commun');

const PRIVES = [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12',
  '192.0.0.0/24', '192.168.0.0/16', '198.18.0.0/15', '224.0.0.0/4', '240.0.0.0/4',
  '::1/128', 'fc00::/7', 'fe80::/10',
];

const ENTREES = [
  { tag: 'vless', protocole: 'vless', port: PORTS_INTERNES.vless },
  { tag: 'vmess', protocole: 'vmess', port: PORTS_INTERNES.vmess },
  { tag: 'trojan', protocole: 'trojan', port: PORTS_INTERNES.trojan },
];

// Xray compare les « email » sans les majuscules : « Manuella » et « manuella »
// (deux comptes SSH distincts) seraient le même utilisateur, et Xray refuserait
// de démarrer. Un nom qui a des majuscules porte donc leurs positions après
// « ~ » (« Manuella~0 », « HASSAN~0.1.2.3.4.5 ») : unique, et ne dépend que du
// nom (« ~ » n'est jamais dans un nom de compte).
function emailXray(nom) {
  const positions = [];
  for (let i = 0; i < nom.length; i += 1) if (nom[i] !== nom[i].toLowerCase()) positions.push(i);
  return positions.length ? `${nom}~${positions.join('.')}` : nom;
}

function nomDepuisEmail(email) {
  return email.replace(/~[\d.]+$/, '');
}

function client(protocole, c) {
  const email = emailXray(c.nom);
  if (protocole === 'trojan') return { password: c.uuid, email, level: 0 };
  if (protocole === 'vmess') return { id: c.uuid, email, level: 0, alterId: 0 };
  return { id: c.uuid, email, level: 0 };
}

function entree(e, chemin, comptes) {
  const settings = { clients: comptes.map((c) => client(e.protocole, c)) };
  if (e.protocole === 'vless') settings.decryption = 'none';
  return {
    tag: e.tag,
    listen: '127.0.0.1',
    port: e.port,
    protocol: e.protocole,
    settings,
    // Les connexions arrivent toutes du proxy local : l'adresse du client est
    // dans X-Forwarded-For (CDN, relais). Xray (25.7 et après) ne la lit que
    // si l'en-tête est nommé ici ; il la donne alors à statsonlineiplist.
    streamSettings: {
      network: 'ws',
      security: 'none',
      wsSettings: { path: chemin },
      sockopt: { trustedXForwardedFor: ['X-Forwarded-For'] },
    },
    sniffing: { enabled: true, destOverride: ['http', 'tls', 'quic'], routeOnly: true },
  };
}

// modeApi : « listen » (api.listen, Xray récent) ou « dokodemo » (ancienne
// forme). install.sh essaie la première, puis la seconde.
function configuration(comptes, reglages, modeApi = 'listen') {
  const regles = [
    { type: 'field', domain: ['full:metadata.google.internal', 'full:metadata', 'domain:metadata.google.internal'], outboundTag: 'bloque' },
    { type: 'field', ip: PRIVES, outboundTag: 'bloque' },
    { type: 'field', port: '25,465,587', outboundTag: 'bloque' }, // pas de spam depuis le VPS
  ];
  const sites = (reglages.sitesBloques || []).filter((s) => /^[a-z0-9.-]+$/i.test(s));
  if (sites.length) regles.push({ type: 'field', domain: sites.map((s) => `domain:${s}`), outboundTag: 'bloque' });
  if (reglages.antiTorrent) regles.push({ type: 'field', protocol: ['bittorrent'], outboundTag: 'bloque' });

  const config = {
    log: { loglevel: 'warning', access: 'none', dnsLog: false },
    stats: {},
    policy: {
      levels: { 0: { handshake: 4, connIdle: 300, uplinkOnly: 2, downlinkOnly: 5, statsUserUplink: true, statsUserDownlink: true, statsUserOnline: true } },
      system: { statsInboundUplink: false, statsInboundDownlink: false },
    },
    dns: { servers: ['localhost'], queryStrategy: 'UseIPv4' },
    inbounds: ENTREES.map((e) => entree(e, reglages.v2ray[e.tag], comptes)),
    outbounds: [
      { tag: 'direct', protocol: 'freedom', settings: { domainStrategy: 'UseIPv4' } },
      { tag: 'bloque', protocol: 'blackhole', settings: {} },
    ],
    routing: { domainStrategy: 'IPIfNonMatch', rules: regles },
  };
  if (modeApi === 'dokodemo') {
    config.api = { tag: 'api', services: ['HandlerService', 'StatsService'] };
    config.inbounds.unshift({
      tag: 'api', listen: '127.0.0.1', port: PORTS_INTERNES.xrayApi, protocol: 'dokodemo-door', settings: { address: '127.0.0.1' },
    });
    config.routing.rules.unshift({ type: 'field', inboundTag: ['api'], outboundTag: 'api' });
  } else {
    config.api = { tag: 'api', listen: `127.0.0.1:${PORTS_INTERNES.xrayApi}`, services: ['HandlerService', 'StatsService'] };
  }
  return config;
}

const SERVEUR_API = `--server=127.0.0.1:${PORTS_INTERNES.xrayApi}`;

function modeApi() {
  const m = lireJson(path.join(CHEMINS.conf, 'xray-api.json'), {});
  return m.mode === 'dokodemo' ? 'dokodemo' : 'listen';
}

// État de Xray connu par l'agent : noms des comptes en place.
let enPlace = null;

// Met Xray à jour avec les comptes actifs (protocole v2ray). Rend « rien »,
// « api » (sans coupure) ou « relance ».
function synchroniser(comptes, reglages, actif) {
  const texte = `${JSON.stringify(configuration(comptes, reglages, modeApi()), null, 1)}\n`;
  let ancien = '';
  try {
    ancien = fs.readFileSync(CHEMINS.xrayConf, 'utf8');
  } catch { /* première fois */ }
  if (!actif) {
    enPlace = null;
    return 'rien';
  }
  const voulus = new Map(comptes.map((c) => [c.nom, c]));
  if (ancien === texte) {
    // Xray tourne déjà avec cette configuration (systemd la lui donne).
    enPlace = new Set(voulus.keys());
    return 'rien';
  }
  ecrireAtomique(CHEMINS.xrayConf, texte, 0o640);
  if (!SIMULATION) executer('chgrp', ['corridor-xray', CHEMINS.xrayConf], { silencieux: true });

  // Si seule la liste des comptes change (et que Xray tourne avec la
  // configuration d'avant), l'API suffit.
  const memeBase = enPlace && ancien && memeSansClients(ancien, texte);
  if (memeBase) {
    const retires = [...enPlace].filter((n) => !voulus.has(n));
    const ajoutes = comptes.filter((c) => !enPlace.has(c.nom));
    if (appliquerParApi(retires, ajoutes)) {
      enPlace = new Set(voulus.keys());
      return 'api';
    }
  }
  executer('systemctl', ['restart', 'corridor-xray']);
  enPlace = new Set(voulus.keys());
  return 'relance';
}

function memeSansClients(a, b) {
  try {
    const sans = (t) => {
      const j = JSON.parse(t);
      for (const i of j.inbounds) if (i.settings && i.settings.clients) i.settings.clients = [];
      return JSON.stringify(j);
    };
    return sans(a) === sans(b);
  } catch {
    return false;
  }
}

// « xray api adu/rmu » rendent 0 même quand rien n'est fait (essayé le
// 29/11/2026 avec Xray 26.10.21) : on compte ce qu'ils disent avoir fait.
function nombreFait(sortie, verbe) {
  const m = new RegExp(`${verbe} (\\d+) user`).exec(sortie);
  return m ? Number(m[1]) : -1;
}

function appliquerParApi(retires, ajoutes) {
  if (SIMULATION) return true;
  if (!fs.existsSync(CHEMINS.xray)) return false;
  for (const e of ENTREES) {
    if (!retires.length) break;
    const r = executer(CHEMINS.xray, ['api', 'rmu', SERVEUR_API, `-tag=${e.tag}`, ...retires.map(emailXray)], { silencieux: true });
    if (r.code !== 0 || nombreFait(r.sortie, 'Removed') !== retires.length) return false;
  }
  if (ajoutes.length) {
    const tmp = path.join(os.tmpdir(), `corridor-xray-${process.pid}.json`);
    // adu veut l'entrée complète (adresse et port compris), sinon il n'ajoute rien.
    const contenu = {
      inbounds: ENTREES.map((e) => ({
        tag: e.tag,
        listen: '127.0.0.1',
        port: e.port,
        protocol: e.protocole,
        settings: { clients: ajoutes.map((c) => client(e.protocole, c)), ...(e.protocole === 'vless' ? { decryption: 'none' } : {}) },
      })),
    };
    ecrireAtomique(tmp, JSON.stringify(contenu), 0o600);
    const r = executer(CHEMINS.xray, ['api', 'adu', SERVEUR_API, tmp], { silencieux: true });
    try { fs.unlinkSync(tmp); } catch { /* rien */ }
    if (r.code !== 0 || nombreFait(r.sortie, 'Added') !== ajoutes.length * ENTREES.length) return false;
  }
  return true;
}

// Consommation depuis la dernière lecture (remise à zéro à chaque lecture) :
// Map nom -> octets (montant + descendant).
function consommation() {
  const r = new Map();
  if (SIMULATION || !fs.existsSync(CHEMINS.xray)) return r;
  const s = executer(CHEMINS.xray, ['api', 'statsquery', SERVEUR_API, '-pattern', 'user>>>', '-reset'], { silencieux: true, delai: 10000 });
  if (s.code !== 0) return r;
  try {
    const j = JSON.parse(s.sortie || '{}');
    for (const st of j.stat || []) {
      const m = /^user>>>(.+)>>>traffic>>>(uplink|downlink)$/.exec(st.name || '');
      if (!m) continue;
      const nom = nomDepuisEmail(m[1]);
      r.set(nom, (r.get(nom) || 0) + (Number(st.value) || 0));
    }
  } catch (e) {
    journal.alerte('statistiques Xray illisibles :', e.message);
  }
  return r;
}

// Adresses IP en ligne de chaque compte : Map nom -> nombre d'adresses
// différentes. Xray garde une adresse tant qu'une de ses connexions est
// ouverte, et ignore 127.0.0.1 : seules comptent les connexions arrivées avec
// X-Forwarded-For (CDN, relais). Rend null si Xray ne sait pas répondre
// (ancienne version) : l'appelant garde alors son ancien calcul.
function ipsEnLigne() {
  if (SIMULATION || !fs.existsSync(CHEMINS.xray)) return null;
  const s = executer(CHEMINS.xray, ['api', 'statsonlineiplist', SERVEUR_API, '-all'], { silencieux: true, delai: 10000 });
  if (s.code !== 0) return null;
  const parNom = new Map();
  try {
    const j = JSON.parse(s.sortie || '{}');
    for (const u of j.users || []) {
      if (!u || typeof u.email !== 'string') continue;
      const nom = nomDepuisEmail(u.email);
      if (!parNom.has(nom)) parNom.set(nom, new Set());
      for (const x of u.ips || []) if (x && x.ip) parNom.get(nom).add(x.ip);
    }
  } catch (e) {
    journal.alerte('adresses en ligne de Xray illisibles :', e.message);
    return null;
  }
  const r = new Map();
  for (const [nom, ips] of parNom) if (ips.size) r.set(nom, ips.size);
  return r;
}

// Liens à donner au client (TLS sur le premier port SSL, et en clair sur le
// premier port HTTP). Par un CDN : options.cdn (ports 443 et 80, et pas de
// VLESS sans TLS, que les applications récentes refusent).
// options.connexion : adresse où l'application se connecte, et options.sni :
// nom annoncé en TLS (les deux, par défaut : hote, qui reste l'en-tête Host).
// options.relais : un relais WebSocket (Cloud Run…), TLS sur 443 seulement.
// Chaque lien porte mux=8 (clé « mux » du JSON en VMess) : l'application
// CORRIDOR (1.42.0 et après) active alors le Mux de Xray (voir MUX). v2rayNG,
// NekoBox et husi ignorent ce paramètre ; Hiddify aussi sans « muxtype », et
// son mode Xray y lit la même concurrence.
function parametres(hote, reglages, options = {}) {
  const cdn = !!options.cdn;
  const relais = cdn && !!options.relais;
  return {
    cdn,
    relais,
    adresse: options.connexion || hote,
    sni: options.sni || hote,
    portTls: cdn ? 443 : reglages.ports.tls[0],
    portHttp: cdn ? 80 : reglages.ports.http[0],
    etiquette: cdn ? (relais ? 'RELAIS ' : 'CDN ') : '',
    // Par un relais, le début de la connexion part avec la demande WebSocket
    // (early data, ?ed=2048) : un aller-retour de moins à chaque connexion.
    // Le proxy et Xray ignorent ce paramètre pour reconnaître le chemin.
    chemin: (tag) => (relais ? `${reglages.v2ray[tag]}?ed=2048` : reglages.v2ray[tag]),
  };
}

// Chaque lien existe en deux versions : url (mux=8, chemin avec ?ed=2048 par
// un relais) et urlSansMux (ni mux ni early data), pour les applications qui
// refusent ces paramètres (NPV Tunnel…) : même compte, même chemin côté
// serveur.
function liens(c, hote, reglages, options = {}) {
  const p = parametres(hote, reglages, options);
  const {
    cdn, relais, adresse, sni, portTls, portHttp, etiquette,
  } = p;
  const nom = (suffixe) => encodeURIComponent(`${reglages.marque.nom} ${c.nom} ${etiquette}${suffixe}`);
  const variantes = [];
  if (portTls) variantes.push({ port: portTls, tls: true });
  if (portHttp) variantes.push({ port: portHttp, tls: false });
  const faire = (avecMux) => {
    const chemin = avecMux ? p.chemin : (tag) => reglages.v2ray[tag];
    const suffixeMux = avecMux ? '' : ' SANS MUX';
    const r = [];
    for (const v of variantes) {
      if (cdn && !v.tls) continue;
      const q = new URLSearchParams({ encryption: 'none', security: v.tls ? 'tls' : 'none', type: 'ws', host: hote, path: chemin('vless') });
      if (v.tls) q.set('sni', sni);
      if (avecMux) q.set('mux', String(MUX.concurrency));
      r.push({ type: 'VLESS', tls: v.tls, port: v.port, cdn, url: `vless://${c.uuid}@${adresse}:${v.port}?${q}#${nom(`VLESS ${v.port}${suffixeMux}`)}` });
    }
    for (const v of variantes) {
      if (relais && !v.tls) continue;
      const vmess = {
        v: '2', ps: `${reglages.marque.nom} ${c.nom} ${etiquette}VMESS ${v.port}${suffixeMux}`, add: adresse, port: String(v.port), id: c.uuid, aid: '0',
        scy: 'auto', net: 'ws', type: 'none', host: hote, path: chemin('vmess'), tls: v.tls ? 'tls' : '', sni: v.tls ? sni : '',
      };
      if (avecMux) vmess.mux = String(MUX.concurrency);
      r.push({ type: 'VMESS', tls: v.tls, port: v.port, cdn, url: `vmess://${Buffer.from(JSON.stringify(vmess)).toString('base64')}` });
    }
    if (portTls) {
      const q = new URLSearchParams({
        security: 'tls', type: 'ws', host: hote, path: chemin('trojan'), sni,
      });
      if (avecMux) q.set('mux', String(MUX.concurrency));
      r.push({ type: 'TROJAN', tls: true, port: portTls, cdn, url: `trojan://${c.uuid}@${adresse}:${portTls}?${q}#${nom(`TROJAN ${portTls}${suffixeMux}`)}` });
    }
    return r;
  };
  const sansMux = faire(false);
  return faire(true).map((l, i) => ({ ...l, urlSansMux: sansMux[i].url }));
}

// Mux de Xray : plusieurs connexions de l'application passent dans un même
// WebSocket. Les pages s'ouvrent plus vite (pas de nouvelle poignée de main
// par connexion, ce qui compte par un relais ou un CDN lointain), et un relais
// limité en connexions simultanées tient bien plus de clients. UDP/443 (QUIC)
// refusé : les applications repassent en TCP, plus efficace dans un tunnel.
// Côté serveur, Xray accepte le Mux sans réglage.
const MUX = { enabled: true, concurrency: 8, xudpConcurrency: 16, xudpProxyUDP443: 'reject' };

// Configuration complète d'un client Xray, avec le Mux (les liens vless://
// n'ont pas de champ standard pour lui) : dans v2rayNG, « Importer une config
// personnalisée depuis le presse-papiers ». Même chemin, mêmes adresse, SNI
// et Host que le lien VLESS TLS. Rend une chaîne JSON, ou '' sans port TLS :
// Xray refuse le VLESS sans TLS vers une adresse publique.
function configMux(c, hote, reglages, options = {}) {
  const {
    adresse, sni, portTls, etiquette, chemin,
  } = parametres(hote, reglages, options);
  if (!portTls) return '';
  const flux = {
    network: 'ws',
    security: 'tls',
    // « host » pour les Xray récents, l'en-tête pour les anciens.
    wsSettings: { path: chemin('vless'), host: hote, headers: { Host: hote } },
    tlsSettings: { serverName: sni, allowInsecure: false },
  };
  const port = portTls;
  const config = {
    remarks: `${reglages.marque.nom} ${c.nom} ${etiquette}VLESS MUX`,
    log: { loglevel: 'warning' },
    // Ports locaux par défaut de v2rayNG (10808 en SOCKS, 10809 en HTTP).
    inbounds: [
      {
        tag: 'socks',
        listen: '127.0.0.1',
        port: 10808,
        protocol: 'socks',
        settings: { auth: 'noauth', udp: true },
        sniffing: { enabled: true, destOverride: ['http', 'tls'] },
      },
      { tag: 'http', listen: '127.0.0.1', port: 10809, protocol: 'http', settings: {} },
    ],
    outbounds: [
      {
        tag: 'proxy',
        protocol: 'vless',
        settings: { vnext: [{ address: adresse, port, users: [{ id: c.uuid, encryption: 'none', level: 0 }] }] },
        streamSettings: flux,
        mux: MUX,
      },
      { tag: 'direct', protocol: 'freedom', settings: {} },
      { tag: 'bloque', protocol: 'blackhole', settings: {} },
    ],
  };
  return JSON.stringify(config, null, 2);
}

module.exports = {
  configuration, synchroniser, consommation, ipsEnLigne, liens, configMux, MUX, ENTREES, emailXray, nomDepuisEmail,
};
