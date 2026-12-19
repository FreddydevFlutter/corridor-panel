#!/bin/bash
# CORRIDOR 2.0 : installation (ou mise à jour) sur un VPS Ubuntu 20.04+ ou
# Debian 11+, x86_64 ou arm64. À lancer en root depuis ce dossier :
#
#   bash install.sh                                   tout, avec les réglages par défaut
#   bash install.sh --domaine vpn.mondomaine.com      nom donné aux clients
#   bash install.sh --domaine … --email … --certificat   et certificat Let's Encrypt
#   bash install.sh --port-panel 2087 --admin monnom  port du panel, nom de l'admin
#   bash install.sh --zivpn --udp-custom              modules UDP (programmes non libres)
#
# Se relance sans risque : c'est aussi la mise à jour (comptes, revendeurs et
# réglages restent). Ne touche ni au mot de passe root, ni à la connexion root,
# ni aux tâches planifiées existantes. Téléchargements : paquets du système,
# Node.js et Xray (versions fixées, empreintes vérifiées), badvpn (commit
# vérifié) ; ZiVPN et UDP Custom seulement sur demande, empreintes vérifiées.
set -euo pipefail

CORRIDOR_VERSION=2.0.0
DOSSIER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OPT=/opt/corridor
CONF=/etc/corridor
DONNEES=/var/lib/corridor

# Node.js 24 LTS officiel (nodejs.org, SHASUMS256.txt).
NODE_VERSION=24.22.3
NODE_SHA_X64=4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb
NODE_SHA_ARM64=6e51a2ada00f0011cc266f65d98922b403d7ad88f809ca2aa615a5fe1ce6e86c
# Xray officiel (XTLS), fichiers .dgst de la version.
XRAY_VERSION=26.10.21
XRAY_SHA_X64=0eec3ed4163c273d8c8bf821f7d219e257921cf584aa3fb970715e458e631978
XRAY_SHA_ARM64=d1304946c486d98e6b886e9b931eaaaebb23835b30e217638037b7f2721d4e9c
# badvpn 1.999.130 (https://github.com/ambrop72/badvpn), vérifié par git.
BADVPN_COMMIT=752c6b492bc6866e8af8313a6e348d5e0370fe1f
# Modules UDP (programmes fermés, x86_64 seulement) : les mêmes fichiers que
# ceux de NOVA XTUNNEL, empreintes relevées le 29/11/2026.
ZIVPN_URL=https://github.com/zahidbd2/udp-zivpn/releases/download/udp-zivpn_1.4.9/udp-zivpn-linux-amd64
ZIVPN_SHA=df6658c195882ff2f6cefb44050e8cb2c238ceb2b6e3fbefb931698f4f0519cb
UDPC_URL=https://github.com/NOSTRA-DevOps/nova-xtunnel/raw/main/udp/udp-custom-linux-amd64
UDPC_SHA=2a1b5584c7947feb5a02e847e09795751024f63ce7137a353c2b9c2a4282d636

DOMAINE=""
EMAIL=""
PORT_PANEL=""
ADMIN=""
CERTIFICAT=0
MODULES=()
MODULE_SEUL=""

R='\033[1;31m' V='\033[1;32m' J='\033[1;33m' C='\033[1;36m' B='\033[1m' N='\033[0m'
refus() { echo -e "${R}corridor : $1${N}" >&2; exit 1; }
etape() { echo -e "\n${C}==> $1${N}"; }
note() { echo -e "${J}$1${N}"; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domaine) DOMAINE="${2:-}"; shift 2 ;;
    --email) EMAIL="${2:-}"; shift 2 ;;
    --port-panel) PORT_PANEL="${2:-}"; shift 2 ;;
    --admin) ADMIN="${2:-}"; shift 2 ;;
    --certificat) CERTIFICAT=1; shift ;;
    --zivpn) MODULES+=(zivpn); shift ;;
    --udp-custom) MODULES+=(udp-custom); shift ;;
    --module) MODULE_SEUL="${2:-}"; shift 2 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) refus "option inconnue : $1 (bash install.sh --help)" ;;
  esac
done

[[ $EUID -eq 0 ]] || refus "à lancer en root : sudo bash install.sh"
[[ -z "$ADMIN" || "$ADMIN" =~ ^[a-z0-9][a-z0-9_.-]{2,31}$ ]] || refus "--admin : 3 à 32 caractères (minuscules, chiffres, . - _)."
[[ -z "$PORT_PANEL" || "$PORT_PANEL" =~ ^[0-9]{2,5}$ ]] || refus "--port-panel : un numéro de port."
[[ -r /etc/os-release ]] || refus "système inconnu (Ubuntu ou Debian seulement)."
# shellcheck disable=SC1091
. /etc/os-release
case "${ID:-}" in
  ubuntu) [[ "${VERSION_ID%%.*}" -ge 20 ]] || refus "Ubuntu $VERSION_ID trop ancien : 20.04 ou plus." ;;
  debian) [[ "${VERSION_ID%%.*}" -ge 11 ]] || refus "Debian $VERSION_ID trop ancien : 11 ou plus." ;;
  *) [[ "${ID_LIKE:-}" == *debian* ]] || refus "$PRETTY_NAME : Ubuntu ou Debian seulement." ;;
esac
case "$(uname -m)" in
  x86_64) ARCH=x64 ;;
  aarch64|arm64) ARCH=arm64 ;;
  *) refus "processeur $(uname -m) : x86_64 ou arm64 seulement." ;;
esac
command -v systemctl >/dev/null || refus "systemd est nécessaire."

telecharger() { # url fichier empreinte
  curl -fL --retry 3 --connect-timeout 20 -o "$2" "$1" || refus "téléchargement impossible : $1"
  echo "$3  $2" | sha256sum -c - >/dev/null 2>&1 ||
    refus "l'empreinte de $(basename "$1") n'est pas la bonne : rien n'est installé avec ce fichier."
}

# --- Modules UDP (aussi appelé par le panel : install.sh --module …) ----------
installer_module() {
  local m="$1" tmp
  [[ "$ARCH" == x64 ]] || refus "$m : seulement les VPS x86_64 (celui-ci : $(uname -m))."
  install -d -m 755 "$OPT/bin"
  tmp="$(mktemp -d)"
  case "$m" in
    zivpn)
      telecharger "$ZIVPN_URL" "$tmp/zivpn" "$ZIVPN_SHA"
      install -m 755 "$tmp/zivpn" "$OPT/bin/zivpn"
      install -d -m 700 "$CONF/zivpn"
      if [[ ! -s "$CONF/zivpn/zivpn.key" ]]; then
        openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
          -subj "/O=CORRIDOR/CN=zivpn" -keyout "$CONF/zivpn/zivpn.key" -out "$CONF/zivpn/zivpn.crt" 2>/dev/null
        chmod 600 "$CONF/zivpn/zivpn.key"
      fi
      cat >/etc/systemd/system/corridor-zivpn.service <<EOF
[Unit]
Description=CORRIDOR : ZiVPN (UDP)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=$OPT/bin/zivpn server -c $CONF/zivpn/config.json
WorkingDirectory=$CONF/zivpn
User=root
CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW
NoNewPrivileges=yes
ProtectHome=yes
PrivateTmp=yes
# Pas d'accès aux services du VPS ni aux réseaux privés (sauf le DNS local).
IPAddressDeny=localhost link-local multicast 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 fc00::/7
IPAddressAllow=127.0.0.53
LimitNOFILE=1048576
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
      ;;
    udp-custom)
      telecharger "$UDPC_URL" "$tmp/udp-custom" "$UDPC_SHA"
      install -m 755 "$tmp/udp-custom" "$OPT/bin/udp-custom"
      install -d -m 755 "$CONF/udp-custom"
      cat >/etc/systemd/system/corridor-udp-custom.service <<EOF
[Unit]
Description=CORRIDOR : UDP Custom
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=$OPT/bin/udp-custom server -exclude 53,5300
WorkingDirectory=$CONF/udp-custom
User=root
NoNewPrivileges=yes
ProtectHome=yes
PrivateTmp=yes
IPAddressDeny=localhost link-local multicast 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10 fc00::/7
IPAddressAllow=127.0.0.53
LimitNOFILE=1048576
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
      ;;
    *) refus "module inconnu : $m (zivpn ou udp-custom)" ;;
  esac
  rm -rf "$tmp"
  systemctl daemon-reload
  echo "Module $m installé."
}

if [[ -n "$MODULE_SEUL" ]]; then
  installer_module "$MODULE_SEUL"
  exit 0
fi

for f in app/corridor.js app/lib/agent.js app/public/index.html; do
  [[ -f "$DOSSIER/$f" ]] || refus "$f manque à côté de install.sh (copier tout le dossier corridor)."
done

# --- Ports publics : on n'écrase pas un autre programme -----------------------
etape "Vérification des ports"
port_pris() { # port -> nom du programme, vide si libre ou à CORRIDOR
  local p="$1" ligne nom pid
  ligne="$(ss -Hltnp "sport = :$p" 2>/dev/null | head -1 || true)"
  [[ -z "$ligne" ]] && return 0
  if [[ "$ligne" == *haproxy* ]] && grep -q "^# CORRIDOR" /etc/haproxy/haproxy.cfg 2>/dev/null; then return 0; fi
  # Un service de CORRIDOR (le panel s'affiche « MainThread » sous Node 24).
  pid="$(echo "$ligne" | grep -o 'pid=[0-9]*' | head -1 | cut -d= -f2 || true)"
  if [[ -n "$pid" ]] && grep -q 'corridor-' "/proc/$pid/cgroup" 2>/dev/null; then return 0; fi
  nom="$(echo "$ligne" | grep -o 'users:(("[^"]*"' | cut -d'"' -f2 || true)"
  echo "${nom:-inconnu}"
}
PORT_PANEL_VOULU="${PORT_PANEL:-$(sed -n 's/.*"panel": *\([0-9]*\).*/\1/p' "$DONNEES/base.json" 2>/dev/null | head -1 || true)}"
PORT_PANEL_VOULU="${PORT_PANEL_VOULU:-2087}"
for p in 80 443 "$PORT_PANEL_VOULU"; do
  prog="$(port_pris "$p")"
  if [[ -n "$prog" ]]; then
    ss -ltnp "sport = :$p" >&2 || true
    refus "le port $p est déjà utilisé par « $prog » (ci-dessus). CORRIDOR a besoin de 80 et 443 : arrêtez d'abord l'autre script (par exemple : systemctl disable --now $prog), puis relancez."
  fi
done
echo "Ports 80, 443 et $PORT_PANEL_VOULU libres."

# --- Paquets --------------------------------------------------------------
etape "Paquets du système"
export DEBIAN_FRONTEND=noninteractive
# Reste de vieux scripts (DarkSSH) : une source Ubuntu 14.04 non signée.
if [[ -f /etc/apt/sources.list.d/trusty_sources.list ]]; then
  mv /etc/apt/sources.list.d/trusty_sources.list /etc/apt/sources.list.d/trusty_sources.list.desactive-par-corridor
fi
apt-get update -y
apt-get install -y openssh-server haproxy curl ca-certificates openssl xz-utils unzip \
  iptables iproute2 procps cmake build-essential git certbot cron

etape "Comptes et dossiers"
groupadd -f corridor
for u in corridor-web corridor-proxy corridor-xray corridor-udpgw; do
  id "$u" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$u"
done
install -d -m 755 "$OPT" "$OPT/bin" "$CONF"
install -d -m 750 -o root -g corridor-web "$CONF/tls"
# 711 : le proxy traverse jusqu'à acme/ (Let's Encrypt) sans rien lister ;
# base.json et les sauvegardes restent à root (600 et 700).
install -d -m 711 "$DONNEES"
install -d -m 700 "$DONNEES/sauvegardes"
install -d -m 755 "$DONNEES/acme" "$DONNEES/acme/.well-known" "$DONNEES/acme/.well-known/acme-challenge" "$DONNEES/bannieres"

etape "Node.js $NODE_VERSION"
if [[ "$("$OPT/bin/node" --version 2>/dev/null)" != "v$NODE_VERSION" ]]; then
  TMP="$(mktemp -d)"
  SHA="$NODE_SHA_X64"; [[ "$ARCH" == arm64 ]] && SHA="$NODE_SHA_ARM64"
  telecharger "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-$ARCH.tar.xz" "$TMP/node.tar.xz" "$SHA"
  tar -xJf "$TMP/node.tar.xz" -C "$TMP" "node-v$NODE_VERSION-linux-$ARCH/bin/node"
  install -m 755 "$TMP/node-v$NODE_VERSION-linux-$ARCH/bin/node" "$OPT/bin/node"
  rm -rf "$TMP"
fi
"$OPT/bin/node" --version

etape "Xray $XRAY_VERSION (VLESS, VMESS, Trojan)"
if [[ "$(cat "$CONF/xray.version" 2>/dev/null)" != "$XRAY_VERSION" || ! -x "$OPT/bin/xray" ]]; then
  TMP="$(mktemp -d)"
  if [[ "$ARCH" == arm64 ]]; then
    telecharger "https://github.com/XTLS/Xray-core/releases/download/v$XRAY_VERSION/Xray-linux-arm64-v8a.zip" "$TMP/xray.zip" "$XRAY_SHA_ARM64"
  else
    telecharger "https://github.com/XTLS/Xray-core/releases/download/v$XRAY_VERSION/Xray-linux-64.zip" "$TMP/xray.zip" "$XRAY_SHA_X64"
  fi
  unzip -q -o "$TMP/xray.zip" xray -d "$TMP"
  install -m 755 "$TMP/xray" "$OPT/bin/xray"
  echo "$XRAY_VERSION" >"$CONF/xray.version"
  rm -rf "$TMP"
fi
# Forme de l'API de Xray (statistiques, ajout de comptes sans coupure).
TMP="$(mktemp -d)"
cat >"$TMP/a.json" <<'EOF'
{"api":{"tag":"api","listen":"127.0.0.1:10085","services":["HandlerService","StatsService"]},"stats":{},"inbounds":[],"outbounds":[{"protocol":"freedom"}]}
EOF
if "$OPT/bin/xray" run -test -config "$TMP/a.json" >/dev/null 2>&1; then
  echo '{"mode":"listen"}' >"$CONF/xray-api.json"
else
  echo '{"mode":"dokodemo"}' >"$CONF/xray-api.json"
fi
rm -rf "$TMP"

etape "UDPGW : badvpn-udpgw ($BADVPN_COMMIT)"
if [[ "$(cat "$CONF/badvpn.commit" 2>/dev/null)" != "$BADVPN_COMMIT" || ! -x /usr/local/bin/badvpn-udpgw ]]; then
  SRC="$(mktemp -d)"
  git clone --quiet https://github.com/ambrop72/badvpn.git "$SRC/badvpn"
  git -C "$SRC/badvpn" checkout --quiet "$BADVPN_COMMIT"
  [[ "$(git -C "$SRC/badvpn" rev-parse HEAD)" == "$BADVPN_COMMIT" ]] || refus "badvpn : ce n'est pas le commit attendu."
  # badvpn déclare cmake_minimum_required(VERSION 2.8), que CMake 4 refuse
  # (systèmes récents) ; les anciens CMake ignorent cette variable.
  cmake -S "$SRC/badvpn" -B "$SRC/build" -DBUILD_NOTHING_BY_DEFAULT=1 -DBUILD_UDPGW=1 \
    -DCMAKE_POLICY_VERSION_MINIMUM=3.5 --no-warn-unused-cli -Wno-deprecated >/dev/null
  make -C "$SRC/build" -j"$(nproc)" >/dev/null
  install -m 755 "$SRC/build/udpgw/badvpn-udpgw" /usr/local/bin/badvpn-udpgw
  echo "$BADVPN_COMMIT" >"$CONF/badvpn.commit"
  rm -rf "$SRC"
fi

for m in "${MODULES[@]}"; do
  etape "Module $m"
  installer_module "$m"
done

etape "Fichiers de CORRIDOR $CORRIDOR_VERSION"
rm -rf "$OPT/app.nouveau"
cp -r "$DOSSIER/app" "$OPT/app.nouveau"
rm -rf "$OPT/app"
mv "$OPT/app.nouveau" "$OPT/app"
chmod -R u=rwX,go=rX "$OPT/app"
install -m 755 "$DOSSIER/install.sh" "$OPT/install.sh"
for f in README.md LISEZMOI.md; do if [[ -f "$DOSSIER/$f" ]]; then install -m 644 "$DOSSIER/$f" "$OPT/$f"; fi; done
cat >/usr/local/bin/corridor <<EOF
#!/bin/sh
exec $OPT/bin/node $OPT/app/corridor.js "\$@"
EOF
chmod 755 /usr/local/bin/corridor
# Raccourci « menu », comme avec les anciens scripts (si le nom est libre).
if [[ ! -e /usr/local/bin/menu || "$(readlink /usr/local/bin/menu)" == /usr/local/bin/corridor ]]; then
  ln -sfn /usr/local/bin/corridor /usr/local/bin/menu
else
  note "/usr/local/bin/menu appartient à un autre script : utilisez « corridor »."
fi
echo "$CORRIDOR_VERSION" >"$CONF/version"

etape "Certificat de secours (avant Let's Encrypt)"
if [[ ! -s "$CONF/tls/corridor.crt" || ! -s "$CONF/tls/corridor.key" ]]; then
  CN="${DOMAINE:-corridor}"
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
    -subj "/O=CORRIDOR/CN=$CN" -keyout "$CONF/tls/corridor.key" -out "$CONF/tls/corridor.crt" 2>/dev/null
fi
cat "$CONF/tls/corridor.crt" "$CONF/tls/corridor.key" >"$CONF/tls/corridor.pem"
chown root:corridor-web "$CONF/tls/corridor.key" "$CONF/tls/corridor.crt"
chmod 640 "$CONF/tls/corridor.key"
chmod 644 "$CONF/tls/corridor.crt"
chmod 600 "$CONF/tls/corridor.pem"
# Renouvellement Let's Encrypt : certbot rappelle CORRIDOR, qui recopie le
# certificat et recharge HAProxy (aucune coupure).
install -d /etc/letsencrypt/renewal-hooks/deploy
cat >/etc/letsencrypt/renewal-hooks/deploy/corridor.sh <<'EOF'
#!/bin/sh
/usr/local/bin/corridor certificat-installer >/dev/null 2>&1 || true
EOF
chmod 755 /etc/letsencrypt/renewal-hooks/deploy/corridor.sh

etape "Réglages du noyau (connexions nombreuses, BBR)"
modprobe tcp_bbr 2>/dev/null || true
{
  echo "# CORRIDOR : beaucoup de connexions, réseau mobile"
  echo "fs.file-max = 2097152"
  echo "net.core.somaxconn = 8192"
  echo "net.ipv4.tcp_max_syn_backlog = 8192"
  echo "net.ipv4.ip_local_port_range = 10240 65000"
  echo "net.ipv4.tcp_fin_timeout = 20"
  echo "net.ipv4.tcp_keepalive_time = 300"
  echo "net.ipv4.tcp_keepalive_intvl = 30"
  echo "net.ipv4.tcp_keepalive_probes = 5"
  echo "net.core.rmem_max = 16777216"
  echo "net.core.wmem_max = 16777216"
  # Carte à une seule file : les paquets sont répartis sur les processeurs
  # (RPS/RFS, posé par l'agent) ; plus de travail par tour et une file
  # d'attente plus longue pour ne pas en jeter.
  echo "net.core.netdev_max_backlog = 16384"
  echo "net.core.netdev_budget = 600"
  echo "net.core.netdev_budget_usecs = 8000"
  echo "net.core.rps_sock_flow_entries = 32768"
  if grep -qw bbr /proc/sys/net/ipv4/tcp_available_congestion_control 2>/dev/null; then
    echo "net.core.default_qdisc = fq"
    echo "net.ipv4.tcp_congestion_control = bbr"
  fi
} >/etc/sysctl.d/90-corridor.conf
sysctl --system >/dev/null 2>&1 || note "sysctl : certains réglages refusés (VPS conteneur ?), sans gravité."

etape "Services"
{
  echo "# CORRIDOR : lu au premier démarrage de l'agent (premier administrateur)"
  [[ -n "$ADMIN" ]] && echo "CORRIDOR_ADMIN_NOM=$ADMIN"
  true
} >"$CONF/agent.env"
chmod 600 "$CONF/agent.env"

cat >/etc/systemd/system/corridor-agent.service <<EOF
[Unit]
Description=CORRIDOR : agent (comptes, limites, configuration)
After=network-online.target ssh.service
Wants=network-online.target

[Service]
EnvironmentFile=-$CONF/agent.env
ExecStart=$OPT/bin/node $OPT/app/corridor.js agent
User=root
RuntimeDirectory=corridor
RuntimeDirectoryMode=0750
RuntimeDirectoryPreserve=yes
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat >/etc/systemd/system/corridor-panel.service <<EOF
[Unit]
Description=CORRIDOR : panel web (administrateur et revendeurs)
After=corridor-agent.service
Wants=corridor-agent.service

[Service]
ExecStart=$OPT/bin/node $OPT/app/corridor.js panel
User=corridor-web
Group=corridor-web
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
ReadWritePaths=-/run/corridor
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

cat >/etc/systemd/system/corridor-proxy.service <<EOF
[Unit]
Description=CORRIDOR : proxy des payloads (WebSocket, SSL) vers le SSH et V2Ray
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=$OPT/bin/node $OPT/app/corridor.js proxy
User=corridor-proxy
Group=corridor-proxy
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
LimitNOFILE=1048576
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

cat >/etc/systemd/system/corridor-xray.service <<EOF
[Unit]
Description=CORRIDOR : V2Ray (Xray : VLESS, VMESS, Trojan)
After=network-online.target
Wants=network-online.target

[Service]
ExecStart=$OPT/bin/xray run -config $CONF/xray.json
User=corridor-xray
Group=corridor-xray
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
LimitNOFILE=1048576
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

# Groupe corridor : le pare-feu des tunnels s'applique aussi à l'UDP des appels.
cat >/etc/systemd/system/corridor-udpgw.service <<EOF
[Unit]
Description=CORRIDOR : UDPGW (appels et jeux par le SSH, badvpn-udpgw)
After=network-online.target

[Service]
ExecStart=/usr/local/bin/badvpn-udpgw --listen-addr 127.0.0.1:7300 --max-clients 4000 --max-connections-for-client 64 --loglevel 1
User=corridor-udpgw
Group=corridor
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
LimitNOFILE=1048576
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
# HAProxy du paquet : sa configuration d'origine est gardée une fois.
if [[ -f /etc/haproxy/haproxy.cfg && ! -f /etc/haproxy/haproxy.cfg.avant-corridor ]] && ! grep -q "^# CORRIDOR" /etc/haproxy/haproxy.cfg; then
  cp -a /etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg.avant-corridor
fi
systemctl enable haproxy >/dev/null 2>&1 || true
systemctl enable corridor-agent corridor-proxy corridor-panel >/dev/null
systemctl stop corridor-agent 2>/dev/null || true
rm -f /run/corridor/agent.sock /run/corridor/panel.sock
systemctl start corridor-agent
# L'agent répond : pas seulement son socket présent.
AGENT_OK=0
for _ in $(seq 1 40); do
  if corridor panel-adresse >/dev/null 2>&1; then AGENT_OK=1; break; fi
  sleep 1
done
[[ "$AGENT_OK" == 1 ]] || { journalctl -u corridor-agent -n 30 --no-pager; refus "l'agent ne répond pas (journal ci-dessus)."; }

if [[ -n "$PORT_PANEL" ]]; then corridor regler panel "$PORT_PANEL"; fi
if [[ -n "$EMAIL" ]]; then corridor regler email "$EMAIL"; fi
if [[ -n "$DOMAINE" ]]; then
  corridor regler domaine "$DOMAINE" || note "Domaine non réglé (voir ci-dessus) : menu « corridor », option 16."
fi
for m in "${MODULES[@]}"; do
  corridor regler "$m" oui
done
corridor appliquer || note "Configuration écrite avec des erreurs (ci-dessus)."
systemctl restart corridor-proxy corridor-panel

if [[ "$CERTIFICAT" == 1 && -n "$DOMAINE" ]]; then
  etape "Certificat Let's Encrypt pour $DOMAINE"
  corridor certificat || note "Certificat non obtenu : vérifiez que $DOMAINE pointe vers ce VPS, puis « corridor certificat »."
fi

etape "État"
sleep 2
for s in corridor-agent corridor-panel corridor-proxy haproxy corridor-xray corridor-udpgw; do
  printf '  %-18s %s\n' "$s" "$(systemctl is-active "$s" 2>/dev/null || true)"
done
for s in corridor-zivpn corridor-udp-custom; do
  if [[ -f "/etc/systemd/system/$s.service" ]]; then printf '  %-18s %s\n' "$s" "$(systemctl is-active "$s" 2>/dev/null || true)"; fi
done

ADRESSE="$(corridor panel-adresse 2>/dev/null || true)"
echo
echo -e "${V}${B}CORRIDOR $CORRIDOR_VERSION est installé.${N}"
echo -e "  Panel web    : ${B}${ADRESSE}${N}"
if [[ -f "$CONF/premier-admin.txt" ]]; then
  echo -e "  Admin        : ${B}$(sed -n 1p "$CONF/premier-admin.txt")${N}"
  echo -e "  Mot de passe : ${B}$(sed -n 2p "$CONF/premier-admin.txt")${N}  ${J}(notez-le : il n'est montré qu'une fois)${N}"
  rm -f "$CONF/premier-admin.txt"
else
  echo "  Admin        : inchangé (nouveau mot de passe : corridor admin-motdepasse)"
fi
echo "  Menu         : corridor   (ou : menu)"
if grep -q "O = CORRIDOR\|O=CORRIDOR" <(openssl x509 -in "$CONF/tls/corridor.crt" -noout -issuer 2>/dev/null); then
  note "  Certificat auto-signé : le navigateur avertit (normal). Avec un nom de domaine : corridor certificat"
fi
if sshd -T 2>/dev/null | grep -qi '^permitrootlogin yes'; then
  note "  Conseil : root se connecte par mot de passe ; un mot de passe long et unique (ou une clé SSH) protège le VPS."
fi
