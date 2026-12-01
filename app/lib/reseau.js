'use strict';
// CORRIDOR : pare-feu des tunnels (iptables), redirections UDP et ufw.
//
// 1. Filtre (chaîne CORRIDOR, en tête de OUTPUT) : les connexions ouvertes
//    par les comptes clients (groupe corridor) ne joignent ni les services du
//    VPS (127.0.0.1 : base de données, panneaux, API de Xray) ni les réseaux
//    privés, sauf l'UDP des appels (udpgw) ; pas de courriel sortant (25, 465,
//    587) ; BitTorrent refusé si l'anti-torrent est actif. Internet reste
//    ouvert. root et les autres comptes ne sont pas concernés.
// 2. Redirections UDP (chaîne CORRIDOR_UDP de la table nat) vers ZiVPN et
//    UDP Custom.
// 3. ufw, s'il est actif : les ports publics de CORRIDOR sont ouverts.
//
// Tout est réécrit par l'agent à chaque démarrage et à chaque changement des
// réglages : rien à sauvegarder à part.

const fs = require('fs');
const { executer, GROUPE, PORTS_INTERNES, SIMULATION, journal } = require('./commun');

const PRIVES4 = ['127.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16'];
const PRIVES6 = ['::1/128', 'fc00::/7', 'fe80::/10'];
const TORRENT = ['BitTorrent protocol', 'info_hash=', 'peer_id=', 'd1:ad2:id20:', 'find_node', 'get_peers', 'announce_peer', 'announce.php?passkey='];

// Plages UDP publiques.
const PLAGE_ZIVPN = [6000, 19999];
// Ports UDP jamais redirigés vers UDP Custom (DNS, DHCP, heure, ZiVPN…).
const UDP_EXCLUS = [53, 67, 68, 123, 5300, PORTS_INTERNES.zivpn];

// Découpe [debut, fin] en retirant des ports ou des plages.
function decouper(debut, fin, retraits) {
  let segments = [[debut, fin]];
  for (const [a, b] of retraits) {
    const r = [];
    for (const [s, e] of segments) {
      if (b < s || a > e) { r.push([s, e]); continue; }
      if (a > s) r.push([s, a - 1]);
      if (b < e) r.push([b + 1, e]);
    }
    segments = r;
  }
  return segments;
}

function plagesUdp(modules) {
  const r = [];
  if (modules.zivpn) r.push({ plage: PLAGE_ZIVPN, vers: PORTS_INTERNES.zivpn });
  if (modules.udpCustom) {
    const retraits = UDP_EXCLUS.map((p) => [p, p]);
    if (modules.zivpn) retraits.push(PLAGE_ZIVPN);
    for (const s of decouper(1, 65535, retraits)) r.push({ plage: s, vers: PORTS_INTERNES.udpCustom });
  }
  return r;
}

function interfaceParDefaut() {
  const r = executer('ip', ['-4', 'route', 'show', 'default'], { silencieux: true });
  const m = /dev (\S+)/.exec(r.sortie);
  return m ? m[1] : null;
}

// Masque hexadécimal des n premiers processeurs, au format de rps_cpus
// (groupes de 32 bits séparés par des virgules).
function masqueCpu(n) {
  const hex = ((1n << BigInt(n)) - 1n).toString(16);
  const groupes = [];
  for (let i = hex.length; i > 0; i -= 8) groupes.unshift(hex.slice(Math.max(0, i - 8), i));
  return groupes.join(',');
}

function lire(f) {
  try {
    return fs.readFileSync(f, 'utf8').trim();
  } catch {
    return null;
  }
}

function ecrireSiDifferent(f, valeur, compare = (a, b) => a === b) {
  const avant = lire(f);
  if (avant === null || compare(avant, String(valeur))) return;
  try {
    fs.writeFileSync(f, String(valeur));
  } catch (e) {
    journal.alerte(`réseau : ${f} :`, e.message);
  }
}

// Carte réseau d'un VPS : souvent une seule file. Tout le travail réseau
// tombait alors sur un seul processeur (mesuré sur un VPS à 6 processeurs :
// 45 Mbit/s reçus et 10 % de pertes, puis 116 Mbit/s sans perte une fois
// réparti). RPS/RFS répartit les paquets reçus sur tous les processeurs.
// La file « fq » va avec BBR : default_qdisc ne change pas une carte déjà
// montée au démarrage, qui garde fq_codel.
function optimiserCarte(iface) {
  if (!iface || !/^[\w.-]+$/.test(iface)) return;
  const dossier = `/sys/class/net/${iface}/queues`;
  let files = [];
  try {
    files = fs.readdirSync(dossier);
  } catch {
    return;
  }
  const rx = files.filter((f) => f.startsWith('rx-'));
  const tx = files.filter((f) => f.startsWith('tx-'));
  const n = require('os').cpus().length;
  if (n > 1 && rx.length) {
    const masque = masqueCpu(Math.min(n, 1024));
    // Comparer sans les zéros de tête : le noyau peut écrire « 00,0000003f ».
    const memeMasque = (a, b) => a.replace(/[,]/g, '').replace(/^0+/, '') === b.replace(/[,]/g, '').replace(/^0+/, '');
    ecrireSiDifferent('/proc/sys/net/core/rps_sock_flow_entries', 32768, (a) => Number(a) >= 32768);
    for (const q of rx) {
      ecrireSiDifferent(`${dossier}/${q}/rps_cpus`, masque, memeMasque);
      ecrireSiDifferent(`${dossier}/${q}/rps_flow_cnt`, Math.floor(32768 / rx.length));
    }
  }
  // Une seule file d'envoi : la racine est une vraie file, on la remplace par
  // fq si BBR est actif (plusieurs files : « mq », on n'y touche pas).
  if (tx.length === 1 && lire('/proc/sys/net/ipv4/tcp_congestion_control') === 'bbr') {
    const q = executer('tc', ['qdisc', 'show', 'dev', iface], { silencieux: true });
    if (q.code === 0 && !/^qdisc fq\s/m.test(q.sortie)) {
      const r = executer('tc', ['qdisc', 'replace', 'dev', iface, 'root', 'fq'], { silencieux: true });
      if (r.code === 0) journal.info(`réseau : file fq sur ${iface} (avec BBR)`);
    }
  }
}

function restaurer(outil, texte) {
  const r = executer(`${outil}-restore`, ['--noflush', '-w', '5'], { entree: texte, silencieux: true });
  if (r.code !== 0) {
    // Anciennes versions sans -w.
    const r2 = executer(`${outil}-restore`, ['--noflush'], { entree: texte, silencieux: true });
    if (r2.code !== 0) journal.erreur(`${outil}-restore :`, r2.erreur.trim());
    return r2.code === 0;
  }
  return true;
}

// Le saut vers une chaîne, une seule fois, en tête.
function saut(outil, table, chaineMere, args) {
  const c = executer(outil, ['-w', '-t', table, '-C', chaineMere, ...args], { silencieux: true });
  if (c.code !== 0) executer(outil, ['-w', '-t', table, '-I', chaineMere, '1', ...args]);
}

function retirerSaut(outil, table, chaineMere, args) {
  for (let i = 0; i < 10; i++) {
    if (executer(outil, ['-w', '-t', table, '-D', chaineMere, ...args], { silencieux: true }).code !== 0) break;
  }
}

// Serveurs DNS du VPS (resolv.conf) : sshd y demande l'adresse des noms que
// les clients ouvrent par le tunnel (« www.gstatic.com »). Sur Ubuntu c'est
// 127.0.0.53 (systemd-resolved) : sans cette exception, aucun nom ne se
// résolvait par le SSH (vu le 30/11/2026 : « Internet ne répond pas par ce
// serveur » dans l'application, alors que les connexions par IP passaient).
function serveursDns(v6) {
  const ips = new Set(v6 ? [] : ['127.0.0.53']);
  try {
    for (const l of fs.readFileSync('/etc/resolv.conf', 'utf8').split('\n')) {
      const m = /^\s*nameserver\s+(\S+)/.exec(l);
      if (!m) continue;
      const ip = m[1].split('%')[0];
      if (v6 ? ip.includes(':') : /^\d+\.\d+\.\d+\.\d+$/.test(ip)) ips.add(ip);
    }
  } catch { /* pas de resolv.conf : 127.0.0.53 seulement */ }
  return [...ips];
}

function reglesFiltre(reglages, v6) {
  const l = ['*filter', ':CORRIDOR - [0:0]'];
  // Réponses des connexions déjà permises (celles d'udpgw, qui tourne dans le
  // groupe corridor, vers sshd sur 127.0.0.1) : une connexion nouvelle vers
  // le VPS reste refusée plus bas.
  l.push('-A CORRIDOR -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN');
  // Le DNS du VPS, et seulement le port 53 (un nom qui pointe vers le VPS
  // reste refusé à la connexion qui suit).
  for (const ip of serveursDns(v6)) {
    const masque = v6 ? '128' : '32';
    l.push(`-A CORRIDOR -d ${ip}/${masque} -p udp --dport 53 -j RETURN`);
    l.push(`-A CORRIDOR -d ${ip}/${masque} -p tcp --dport 53 -j RETURN`);
  }
  if (!v6) l.push(`-A CORRIDOR -d 127.0.0.1/32 -p tcp --dport ${reglages.ports.udpgw} -j RETURN`);
  l.push('-A CORRIDOR -p tcp -m multiport --dports 25,465,587 -j REJECT');
  for (const reseau of v6 ? PRIVES6 : PRIVES4) l.push(`-A CORRIDOR -d ${reseau} -j REJECT`);
  if (reglages.antiTorrent) {
    for (const s of TORRENT) l.push(`-A CORRIDOR -m string --algo bm --to 1500 --string "${s}" -j DROP`);
  }
  l.push('COMMIT', '');
  return l.join('\n');
}

const SAUT_FILTRE = ['-m', 'owner', '--gid-owner', GROUPE, '-j', 'CORRIDOR'];
const SAUT_UDP = ['-j', 'CORRIDOR_UDP'];

function appliquer(reglages) {
  if (SIMULATION) return;
  if (restaurer('iptables', reglesFiltre(reglages, false))) saut('iptables', 'filter', 'OUTPUT', SAUT_FILTRE);
  if (restaurer('ip6tables', reglesFiltre(reglages, true))) saut('ip6tables', 'filter', 'OUTPUT', SAUT_FILTRE);

  const iface = interfaceParDefaut();
  try {
    optimiserCarte(iface);
  } catch (e) {
    journal.alerte('réseau : réglage de la carte :', e.message);
  }
  const plages = plagesUdp(reglages.modules);
  const l = ['*nat', ':CORRIDOR_UDP - [0:0]'];
  if (iface) {
    for (const p of plages) {
      l.push(`-A CORRIDOR_UDP -i ${iface} -p udp --dport ${p.plage[0]}:${p.plage[1]} -j DNAT --to-destination :${p.vers}`);
    }
  } else if (plages.length) {
    journal.alerte('Interface réseau par défaut introuvable : pas de redirection UDP.');
  }
  l.push('COMMIT', '');
  if (restaurer('iptables', l.join('\n'))) saut('iptables', 'nat', 'PREROUTING', SAUT_UDP);
  ouvrirUfw(reglages);
}

function ouvrirUfw(reglages) {
  const s = executer('ufw', ['status'], { silencieux: true });
  if (s.code !== 0 || !/Status: active/.test(s.sortie)) return;
  const ouvrir = [
    ...reglages.ports.http.map((p) => `${p}/tcp`),
    ...reglages.ports.tls.map((p) => `${p}/tcp`),
    `${reglages.ports.panel}/tcp`,
    `${reglages.ports.ssh}/tcp`,
  ];
  // Après la redirection, ufw voit le port interne.
  if (reglages.modules.zivpn) ouvrir.push(`${PORTS_INTERNES.zivpn}/udp`);
  if (reglages.modules.udpCustom) ouvrir.push(`${PORTS_INTERNES.udpCustom}/udp`);
  for (const r of ouvrir) {
    if (!new RegExp(`^${r.replace('/', '\\/')}\\s+ALLOW`, 'm').test(s.sortie)) {
      executer('ufw', ['allow', r], { silencieux: true });
    }
  }
}

function retirer() {
  if (SIMULATION) return;
  for (const outil of ['iptables', 'ip6tables']) {
    retirerSaut(outil, 'filter', 'OUTPUT', SAUT_FILTRE);
    executer(outil, ['-w', '-F', 'CORRIDOR'], { silencieux: true });
    executer(outil, ['-w', '-X', 'CORRIDOR'], { silencieux: true });
  }
  retirerSaut('iptables', 'nat', 'PREROUTING', SAUT_UDP);
  executer('iptables', ['-w', '-t', 'nat', '-F', 'CORRIDOR_UDP'], { silencieux: true });
  executer('iptables', ['-w', '-t', 'nat', '-X', 'CORRIDOR_UDP'], { silencieux: true });
}

module.exports = { appliquer, retirer, plagesUdp, decouper, PLAGE_ZIVPN, reglesFiltre };
