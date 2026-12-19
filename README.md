# CORRIDOR : SSH, V2Ray et UDP sur votre VPS, avec panel web

Un seul installateur pour transformer un VPS Ubuntu ou Debian en serveur de
tunnels : SSH (direct, payload, WebSocket, SSL), V2Ray (VLESS, VMESS,
Trojan), UDPGW, et en option UDP Custom et ZiVPN. Un **panel web** pour
l'administrateur et ses **revendeurs**, un **menu dans le terminal**, et pour
chaque client un **lien de suivi** avec des **alertes** sur son téléphone.

Tout est en français (le panel existe aussi en anglais). Aucune bibliothèque
npm : Node.js et Xray officiels, versions fixées et empreintes vérifiées.

## Ce que voit un client

| Protocole | Ports | Applications |
|---|---|---|
| SSH direct | 22, et 80/443 (« SSH-… » reconnu) | HTTP Injector, HTTP Custom, NetMod… |
| Payload / WebSocket (réponse 101 ou 200) | 80 (et d'autres ports au choix) | idem |
| SSL / TLS, n'importe quel SNI | 443 | idem |
| UDPGW (appels, jeux) | 127.0.0.1:7300 par le SSH | idem |
| VLESS, VMESS, Trojan (WebSocket) | 443 (TLS) et 80 | v2rayNG, HTTP Custom, NetMod… |
| UDP Custom (facultatif) | UDP 1-65535 | HTTP Custom |
| ZiVPN (facultatif) | UDP 6000-19999 | ZiVPN |

Un compte = un nom, un mot de passe, une date de fin (à la minute), un nombre
d'appareils (0 : illimité), une quantité de data (ou illimitée) et ses
protocoles. Sa **fiche** se copie ou part directement dans WhatsApp ou
Telegram, avec les liens V2Ray.

Appareils en ligne d'un compte : ses connexions SSH, plus 1 si son V2Ray a eu
du trafic depuis 2 minutes (Xray reçoit toutes les connexions du proxy local
et ne peut pas les compter une à une). La limite d'appareils coupe les
connexions SSH en trop. Un revendeur dont les appareils sont limités ne peut
pas créer de compte aux appareils illimités.

## Fonctions

- **Panel web** (HTTPS, port 2087 par défaut) : tableau de bord (processeur,
  mémoire, disque, débit, services), comptes (création, tests à l'heure,
  création en lot, export CSV), revendeurs, réglages du serveur, journal.
- **Revendeurs** : nombre de comptes, appareils et data à répartir,
  protocoles permis, durée maximale d'un compte, tests permis ou non, date
  de fin. Un revendeur bloqué ou expiré coupe ses comptes ; ils reviennent
  quand il est rétabli.
- **Sous-revendeurs** : un revendeur crée ses propres revendeurs (onglet
  **Sous-revendeurs** du panel) si l'administrateur le lui permet (« Peut
  créer des sous-revendeurs », coché par défaut). Ce qu'il leur confie
  (comptes, appareils, data) est pris sur ses limites, jamais plus que ce
  qui lui reste ; protocoles, tests, durée maximale et date de fin ne
  dépassent pas les siens. Il les modifie, prolonge, bloque ou supprime ;
  leurs comptes lui reviennent à la suppression. Un revendeur bloqué ou
  expiré arrête aussi ses sous-revendeurs et leurs comptes.
- **Date de fin d'un compte** : l'administrateur comme le revendeur la
  fixent dans **Modifier**, par une date précise ou « fin dans N jours » ;
  pour le revendeur, dans sa durée maximale par compte.
- **Lien de suivi** de chaque compte (`/c/<jeton>`) : le client voit son
  état, sa date de fin, sa data utilisée et restante, ses appareils, sans se
  connecter au panel. Ni mot de passe ni lien V2Ray sur cette page.
- **Alertes sur le téléphone du client** (notifications web) : tous les
  500 Mo consommés, à 80 % et 100 % du forfait, avant la fin du compte.
- **CDN** (CloudFront, Cloudflare…) : la fiche donne aussi la payload et les
  liens V2Ray qui passent par lui ; la payload se règle dans le panel.
- **Hosts** (Serveur > Hosts) : le CDN est le host par défaut ; on en ajoute
  d'autres (autres distributions CDN), chacun avec son nom, et au besoin sa
  propre adresse de connexion, son SNI et sa payload (vides : ceux du host
  par défaut). À la création d'un compte ou dans **Modifier**, on prend un
  host de la liste ou on tape le propre host du compte : sa payload CDN, ses
  lignes HTTP Custom et ses liens V2Ray (VLESS, VMESS, Trojan en WebSocket
  TLS) le prennent, l'en-tête Host changeant d'un compte à l'autre. Le
  panneau **Hosts** de la page Comptes montre chaque host avec ses comptes,
  filtre la liste et déplace tous les comptes d'un host vers un autre ;
  changer l'adresse d'un host y emmène ses comptes. Chaque revendeur peut
  avoir son host (celui de ses nouveaux comptes), imposé ou non (« Peut
  choisir un autre host »), et un host imposé l'est aussi à ses
  sous-revendeurs. Un host n'est repris lors d'un déplacement de revendeurs
  que s'il existe aussi sur le nouveau serveur. Un host de type **relais
  WebSocket** (un relais sur Cloud Run, par exemple) ne fait passer que le
  V2Ray : ses fiches ne donnent que les liens TLS sur 443, sans payload SSH,
  avec l'early data (`?ed=2048`, un aller-retour de moins par connexion).
  Le relais vise le VPS en `ws://` clair sur le port 80 (IP:80) ; le proxy
  envoie les chemins `/vless`, `/vmess` et `/trojan` (avec ou sans `?ed=`) à
  Xray, quel que soit le Host.
- **Import de NOVA XTUNNEL** : les comptes de `/etc/novaxtunnel/users.db`,
  avec leur data consommée, en cochant ceux à reprendre.
- **Robot Telegram** de l'administrateur : `/client`, `/test`, `/revendeur`,
  `/prolonger`, `/supprimer`, `/fiche`, `/liste`, `/host`, `/hosts`, `/quota`, sans ouvrir le
  panel. Jeton de @BotFather dans **Serveur > Telegram** ; seules les
  discussions liées par un code à 6 chiffres sont obéies ; aucun port à
  ouvrir. Les **revendeurs** s'y lient avec leur propre code (**Mon compte**)
  et n'ont que leurs droits : leurs comptes, leurs limites, pas de
  `/revendeur`. `/quota` leur dit ce qui leur reste (comptes, appareils, data
  à répartir, data consommée, date de fin) ; l'administrateur y voit tous ses
  revendeurs, ou un seul avec `/quota nom`. Le panel du revendeur montre aussi
  ce qui lui reste. L'administrateur donne son quota à un revendeur dès sa
  création (`/revendeur nom motdepasse comptes jours appareils Go`) ou plus
  tard (`/limites nom comptes appareils Go`, « - » pour ne pas changer, 0 pour
  illimité). Une fiche trop longue pour un seul message Telegram part en
  plusieurs, avec tous ses liens ; liens V2Ray, payload et lignes HTTP Custom
  se copient d'un appui. `/delier` retire la discussion qui l'envoie (elle se
  relie avec `/lier CODE`) ; `/detacher oui` (administrateur) libère le robot
  de ce serveur : jeton oublié, discussions déliées, pour le coller dans
  **Serveur > Telegram** d'un autre serveur et s'y lier avec son code.
- **Anti-robots** : une adresse qui rate trop de mots de passe SSH est
  bloquée sur le port SSH direct (jamais les clients qui passent par
  payload, SSL ou CDN).
- **Sauvegarde** chaque jour (14 gardées), téléchargement et restauration
  dans le panel.
- **Déplacer des revendeurs** vers un autre serveur (Serveur → Maintenance) :
  on coche les revendeurs (leurs sous-revendeurs suivent). Leurs comptes en
  cours restent sur l'ancien serveur jusqu'à leur fin, même si leur compte
  revendeur y expire. En revanche, ils ne peuvent plus y créer ni y prolonger
  de comptes. Un fichier les recrée sur le nouveau serveur, avec les mêmes
  noms, mots de passe et limites. Si on le coche, ce fichier emporte aussi une
  copie de leurs comptes en cours (même nom, mot de passe, fin et data
  restante) : le client marche alors sur les deux serveurs pendant la
  transition.
- Certificat **Let's Encrypt** sans arrêter le service, renouvelé tout seul.
- **Réseau** : BBR avec la file `fq`, et les paquets reçus répartis sur tous
  les processeurs (RPS/RFS) quand la carte du VPS n'a qu'une file ; l'agent
  le remet à chaque démarrage.

## Installer

Ubuntu 20.04, 22.04 ou 24.04, ou Debian 11 ou 12 ; x86_64 ou arm64 (ZiVPN et
UDP Custom : x86_64 seulement). Les ports 80, 443 et celui du panel doivent
être libres : l'installateur refuse et dit quel programme les tient.

En root sur le VPS :

```
git clone https://github.com/FreddydevFlutter/corridor-panel.git
cd corridor-panel
bash install.sh
```

Avec un nom de domaine qui pointe déjà vers le VPS (enregistrement A) et un
certificat Let's Encrypt (vous acceptez alors leurs conditions) :

```
bash install.sh --domaine vpn.mondomaine.com --email moi@exemple.com --certificat
```

Autres options : `--port-panel 2087`, `--admin monnom`, `--zivpn`,
`--udp-custom`. Compter 3 à 5 minutes (compilation de badvpn). À la fin
s'affichent l'adresse du panel, le nom et le mot de passe de l'administrateur
(montré une seule fois ; un nouveau : `corridor admin-motdepasse`).

**Mettre à jour** : `git pull` dans le dossier, puis `bash install.sh` ;
comptes, revendeurs et réglages restent.

## Utiliser

- **Panel** : `https://<domaine ou ip>:2087`.
- **Menu** : `corridor` (ou `menu`), en root.
- **Commandes** : `corridor aide`.

```
corridor creer paul motdepasse 30 2 10     # 30 jours, 2 appareils, 10 Go
corridor test 3                            # test de 3 heures
corridor prolonger paul 30
corridor fiche paul
corridor lien paul                         # lien de suivi du client
corridor host paul d5678efgh.cloudfront.net   # host du compte (defaut : celui du serveur)
corridor hosts                             # les hosts et leurs comptes
corridor liste | connectes
corridor regler domaine vpn.mondomaine.com
corridor regler cdn d1234abcd.cloudfront.net
corridor certificat
corridor importer-nova users.db bandwidth --noms Amin,Paul
corridor sauvegarder /root/corridor.json
```

## Derrière CloudFront

Origine : votre domaine (jamais l'IP), **HTTP only**, port **80**.
Comportement : **HTTP and HTTPS**, toutes les méthodes, **CachingDisabled**,
**AllViewerExceptHostHeader**. Puis dans le panel, **Serveur > Hosts >
Adresse CDN** (une autre distribution : **Ajouter un host**). Le proxy répond un vrai `101` WebSocket (avec
`Sec-WebSocket-Accept`) : CloudFront laisse passer le tunnel. Si le pare-feu
AWS (WAF) est actif, la payload doit contenir un `User-Agent`.

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `install.sh` | installe ou met à jour tout ; `--module zivpn` ou `--module udp-custom` |
| `app/corridor.js` | point d'entrée : `agent`, `panel`, `proxy`, menu et commandes |
| `app/lib/agent.js` | l'agent (root) : seul à écrire la base et à toucher au système ; sockets Unix `/run/corridor/agent.sock` et `panel.sock` |
| `app/lib/base.js` | la base `/var/lib/corridor/base.json` (600), copie `.bak`, sauvegarde du jour |
| `app/lib/regles.js` | règles des comptes et des revendeurs |
| `app/lib/systeme.js` | comptes Linux, connexions (`/proc`), mesures du VPS |
| `app/lib/proxy.js` | proxy des payloads (127.0.0.1:2080) |
| `app/lib/haproxy.js` | HAProxy sur 80/443 : SSH, payload, TLS déchiffré |
| `app/lib/ssh.js` | bloc `Match Group corridor`, session PAM légère, bannières |
| `app/lib/reseau.js` | pare-feu des tunnels, redirections UDP, ufw |
| `app/lib/robots.js` | anti-robots (journal de sshd, iptables) |
| `app/lib/xray.js` | configuration de Xray, liens, consommation, ajout sans coupure |
| `app/lib/push.js` | notifications web (RFC 8291, VAPID) |
| `app/lib/nova.js` | lecture des comptes de NOVA XTUNNEL |
| `app/lib/panel.js` | serveur HTTPS du panel (compte `corridor-web`, sans droits) |
| `app/lib/menu.js` | menu du terminal |
| `app/public/` | interface du panel et page de suivi (sans bibliothèque ni CDN) |

Services : `corridor-agent`, `corridor-panel`, `corridor-proxy`, `haproxy`,
`corridor-xray`, `corridor-udpgw`, et sur demande `corridor-zivpn`,
`corridor-udp-custom`.

## Sécurité

- Le panel tourne sans aucun droit sur le VPS ; chaque demande passe par
  l'agent avec un jeton de session signé par lui. Mots de passe en scrypt,
  8 essais par 15 minutes, cookie `HttpOnly`/`Secure`/`SameSite=Strict`, CSP
  stricte.
- Le proxy ne relie qu'au SSH local ou à Xray : jamais vers l'hôte demandé
  par la payload.
- Les tunnels ne joignent ni les services du VPS (127.0.0.1, réseaux privés)
  ni le courriel sortant (25, 465, 587) ; le DNS du VPS reste permis.
- `sshd_config` n'est pas remplacé : un bloc pour le groupe `corridor`,
  vérifié par `sshd -t` ; root et les autres comptes ne changent pas.
- Téléchargements à empreinte vérifiée : Node.js, Xray, ZiVPN, UDP Custom ;
  badvpn compilé depuis un commit fixé.

## Essais

Installé et essayé sur un VPS Ubuntu 24.04 : SSH direct, payload et SSL sur
80 et 443, CONNECT, VLESS/VMESS/Trojan avec un vrai client Xray, passage par
CloudFront, lien de suivi, certificat Let's Encrypt, comptage de la data,
anti-robots. Le proxy, le chiffrement des notifications et l'anti-robots ont
aussi leurs essais hors ligne (`CORRIDOR_SIMULATION=1` : tout tourne sur un
PC, Windows compris, sans toucher au système).

## Attention

Le proxy du port 80 sert surtout aux payloads qui passent par les forfaits
gratuits ou les bonus des opérateurs : c'est contraire à leurs conditions,
et ils peuvent couper ces passages du jour au lendemain. ZiVPN et UDP Custom
sont des programmes fermés : CORRIDOR vérifie que ce sont bien les fichiers
attendus et leur interdit les services du VPS, mais ne peut pas dire ce
qu'ils font d'autre.

## Licence

[MIT](LICENSE) : libre d'utiliser, de modifier et de redistribuer CORRIDOR,
y compris dans un produit commercial, en gardant la mention du droit
d'auteur et de la licence. Le logiciel est fourni tel quel, sans garantie.

Xray, Node.js, badvpn, ZiVPN et UDP Custom, téléchargés par l'installateur,
gardent leurs propres licences.
