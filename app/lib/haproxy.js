'use strict';
// CORRIDOR : HAProxy sur les ports publics (80 et 443 par défaut, d'autres
// possibles dans les réglages).
//
//   SSH direct (« SSH-… »)          -> sshd
//   payload / WebSocket / V2Ray     -> proxy de CORRIDOR (127.0.0.1:2080)
//   TLS (n'importe quel SNI)         -> déchiffré, puis même aiguillage
//
// Le proxy ne relie qu'au SSH local ou à Xray : jamais un proxy ouvert vers
// Internet ou vers les services du VPS.

const { CHEMINS, PORTS_INTERNES, executer, ecrireAtomique, lireTexte, SIMULATION, journal } = require('./commun');
const path = require('path');
const os = require('os');
const fs = require('fs');

const PEM = `${CHEMINS.tls}/corridor.pem`;

function configuration(reglages) {
  const http = reglages.ports.http.map((p) => `    bind :${p}`).join('\n');
  const tls = reglages.ports.tls.map((p) => `    bind :${p}`).join('\n');
  const ssh = reglages.ports.ssh;
  const aiguillage = `    tcp-request inspect-delay 5s
    acl est_ssh req.payload(0,4) -m bin 5353482d
    tcp-request content accept if est_ssh
    tcp-request content accept if { req.len gt 0 }
    use_backend corridor_ssh if est_ssh
    default_backend corridor_proxy`;
  return `# CORRIDOR : écrit par l'agent (corridor), ne pas modifier à la main.
global
    log /dev/log local0 warning
    chroot /var/lib/haproxy
    stats socket /run/haproxy/admin.sock mode 600 level admin
    user haproxy
    group haproxy
    daemon
    maxconn 50000
    ssl-default-bind-options ssl-min-ver TLSv1.2

defaults
    log global
    mode tcp
    option dontlognull
    timeout connect 5s
    timeout client 2h
    timeout server 2h
    timeout client-fin 30s
    timeout server-fin 30s

# Ports HTTP : payload, WebSocket, V2Ray en clair, SSH direct.
frontend corridor_http
${http}
${aiguillage}

# Ports SSL/TLS : TLS déchiffré (tout SNI), ou payload et SSH en clair.
frontend corridor_tls
${tls}
    tcp-request inspect-delay 5s
    acl est_ssh req.payload(0,4) -m bin 5353482d
    acl est_tls req.ssl_hello_type 1
    tcp-request content accept if est_ssh
    tcp-request content accept if est_tls
    tcp-request content accept if { req.len gt 0 }
    use_backend corridor_ssh if est_ssh
    use_backend corridor_dechiffrer if est_tls
    default_backend corridor_proxy

frontend corridor_dechiffre
    bind 127.0.0.1:${PORTS_INTERNES.dechiffre} ssl crt ${PEM} alpn http/1.1
${aiguillage}

backend corridor_ssh
    server ssh 127.0.0.1:${ssh}

backend corridor_proxy
    server proxy 127.0.0.1:${PORTS_INTERNES.proxy}

backend corridor_dechiffrer
    server dechiffre 127.0.0.1:${PORTS_INTERNES.dechiffre}
`;
}

// Écrit la configuration si elle change, la vérifie (haproxy -c), puis
// recharge HAProxy sans couper les connexions en cours. L'ancienne reste si
// la nouvelle est refusée.
function appliquer(reglages) {
  const texte = configuration(reglages);
  if (lireTexte(CHEMINS.haproxy) === texte) return { change: false };
  if (SIMULATION) {
    ecrireAtomique(CHEMINS.haproxy, texte);
    return { change: true };
  }
  const tmp = path.join(os.tmpdir(), `corridor-haproxy-${process.pid}.cfg`);
  ecrireAtomique(tmp, texte);
  const v = executer('haproxy', ['-c', '-f', tmp], { silencieux: true });
  if (v.code !== 0) {
    fs.unlinkSync(tmp);
    journal.erreur('HAProxy refuse la nouvelle configuration :', v.erreur || v.sortie);
    throw new Error(`HAProxy refuse la configuration : ${(v.erreur || v.sortie).trim().slice(-400)}`);
  }
  fs.unlinkSync(tmp);
  ecrireAtomique(CHEMINS.haproxy, texte);
  executer('systemctl', ['reload-or-restart', 'haproxy']);
  return { change: true };
}

module.exports = { configuration, appliquer, PEM };
