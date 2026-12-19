'use strict';
// CORRIDOR : configuration de sshd pour les comptes du tunnel, et bannières.
//
// - Un bloc à la fin de sshd_config (Match Group corridor) : mot de passe
//   permis, tunnel seulement (pas de terminal, de X11, de tunnel IP), et
//   connexions mortes fermées en 45 s. Vérifié par sshd -t ; l'ancien
//   fichier revient sinon. root et les autres comptes ne changent pas.
// - Une session PAM légère pour ces comptes : ni « systemd --user » ni
//   scripts du motd à chaque connexion (une charge inutile sur un VPS chargé).
// - Bannière : aucune, la même pour tous, ou l'état du compte (date de fin,
//   data, appareils), réécrite à chaque tour de l'agent.

const fs = require('fs');
const path = require('path');
const {
  CHEMINS, GROUPE, SIMULATION, executer, ecrireAtomique, ecrireSiChange, lireTexte, journal,
  formatOctets, dateFr, resteLisible, assurerDossier,
} = require('./commun');

const DEBUT = '# >>> corridor';
const FIN = '# <<< corridor';

function sansBloc(texte) {
  const lignes = texte.split('\n');
  const r = [];
  let dans = false;
  for (const l of lignes) {
    if (l.startsWith(DEBUT)) { dans = true; continue; }
    if (l.startsWith(FIN)) { dans = false; continue; }
    if (!dans) r.push(l);
  }
  while (r.length && r[r.length - 1] === '') r.pop();
  return r.join('\n');
}

function bloc(reglages, noms) {
  const l = [`${DEBUT} (CORRIDOR : écrit par l'agent, ne pas modifier à la main)`];
  if (reglages.banniere.mode === 'dynamique') {
    // Avant le bloc du groupe : pour sshd, la première valeur trouvée gagne.
    for (const nom of noms) {
      l.push(`Match User ${nom}`, `    Banner ${path.join(CHEMINS.bannieres, nom)}`);
    }
  }
  l.push(
    `Match Group ${GROUPE}`,
    '    PasswordAuthentication yes',
    '    AuthenticationMethods any',
    '    AllowTcpForwarding local',
    '    PermitOpen any',
    '    PermitTTY no',
    '    X11Forwarding no',
    '    AllowAgentForwarding no',
    '    AllowStreamLocalForwarding no',
    '    PermitTunnel no',
    '    GatewayPorts no',
    '    PermitUserRC no',
    // Un téléphone qui change de réseau laisse une connexion morte : elle
    // comptait comme un appareil jusqu'à 2 h. Vérifiée toutes les 15 s,
    // fermée sans réponse au bout de 45 s.
    '    ClientAliveInterval 15',
    '    ClientAliveCountMax 3',
  );
  if (reglages.banniere.mode !== 'aucune') l.push(`    Banner ${CHEMINS.banniere}`);
  l.push('Match all', FIN);
  return l.join('\n');
}

let dernierBloc = null;

function rechargerSshd() {
  if (SIMULATION) return;
  const r = executer('systemctl', ['reload', 'ssh'], { silencieux: true });
  if (r.code !== 0) executer('systemctl', ['reload', 'sshd'], { silencieux: true });
}

// Rend true si sshd_config a changé.
function appliquer(reglages, noms) {
  const nouveau = bloc(reglages, noms);
  if (nouveau === dernierBloc) return false;
  const avant = lireTexte(CHEMINS.sshd);
  if (!avant && !SIMULATION) throw new Error(`${CHEMINS.sshd} introuvable.`);
  const texte = `${sansBloc(avant)}\n\n${nouveau}\n`;
  if (texte === avant) {
    dernierBloc = nouveau;
    return false;
  }
  const secours = `${CHEMINS.sshd}.avant-corridor`;
  if (!SIMULATION && !fs.existsSync(secours)) fs.copyFileSync(CHEMINS.sshd, secours);
  ecrireAtomique(CHEMINS.sshd, texte, 0o644);
  if (!SIMULATION) {
    fs.mkdirSync('/run/sshd', { recursive: true });
    const t = executer('sshd', ['-t'], { silencieux: true });
    if (t.code !== 0) {
      ecrireAtomique(CHEMINS.sshd, avant, 0o644);
      journal.erreur('sshd refuse le bloc corridor, ancien fichier remis :', t.erreur);
      throw new Error(`sshd refuse la configuration (ancienne remise) : ${t.erreur.trim().slice(-300)}`);
    }
  }
  dernierBloc = nouveau;
  rechargerSshd();
  return true;
}

// Réglages globaux (dans sshd_config.d, lu en tête de sshd_config) : plus de
// connexions simultanées en attente d'authentification (des centaines de
// téléphones qui se reconnectent ensemble), authentification plus courte.
function appliquerGlobal() {
  if (!SIMULATION && !/^\s*Include\s+\/etc\/ssh\/sshd_config\.d\//m.test(lireTexte(CHEMINS.sshd))) return false;
  const fichier = path.join(path.dirname(CHEMINS.sshdInclus), '10-corridor.conf');
  const texte = '# CORRIDOR : connexions en attente plus nombreuses (téléphones qui se reconnectent).\nMaxStartups 200:30:800\nLoginGraceTime 40\n';
  const change = ecrireSiChange(fichier, texte, 0o644);
  if (change && !SIMULATION && executer('sshd', ['-t'], { silencieux: true }).code !== 0) {
    fs.unlinkSync(fichier);
    journal.alerte('sshd refuse MaxStartups : réglage retiré.');
    return false;
  }
  return change;
}

const PAM_REGLE = `session [success=done default=ignore] pam_succeed_if.so quiet user ingroup ${GROUPE}`;

function appliquerPam() {
  const avant = lireTexte(CHEMINS.pamSshd);
  if (!avant || avant.includes(PAM_REGLE)) return false;
  const lignes = sansBloc(avant).split('\n');
  const i = lignes.findIndex((l) => /^@include\s+common-session\b/.test(l.trim()));
  if (i < 0) return false; // autre système : on ne touche à rien
  lignes.splice(i, 0, `${DEBUT} : session légère des comptes du tunnel (ni systemd --user ni motd)`, PAM_REGLE, FIN);
  ecrireAtomique(CHEMINS.pamSshd, `${lignes.join('\n')}\n`, 0o644);
  return true;
}

function retirer() {
  for (const f of [CHEMINS.sshd, CHEMINS.pamSshd]) {
    const t = lireTexte(f);
    if (t.includes(DEBUT)) ecrireAtomique(f, `${sansBloc(t)}\n`, 0o644);
  }
  try { fs.unlinkSync(path.join(path.dirname(CHEMINS.sshdInclus), '10-corridor.conf')); } catch { /* rien */ }
  rechargerSshd();
}

// --- Bannières ----------------------------------------------------------------

function echapper(t) {
  return String(t).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
}

function ecrireBanniereStatique(reglages) {
  return ecrireSiChange(CHEMINS.banniere, `${reglages.banniere.texte || ''}\n`, 0o644);
}

// Une bannière par compte : texte commun + état du compte.
function ecrireBannieres(reglages, vues) {
  if (reglages.banniere.mode !== 'dynamique') return;
  assurerDossier(CHEMINS.bannieres, 0o755);
  const garder = new Set();
  for (const v of vues) {
    garder.add(v.nom);
    const data = v.quotaOctets ? `${formatOctets(v.utilise)} / ${formatOctets(v.quotaOctets)}` : `${formatOctets(v.utilise)} (illimitée)`;
    const couleur = v.etat === 'actif' ? '#22c55e' : '#ef4444';
    const texte = [
      reglages.banniere.texte || '',
      '<br><font color="#94a3b8">━━━━━━━━━━━━━━━━━━</font><br>',
      `<b>👤 ${echapper(v.nom)}</b> · <font color="${couleur}">${echapper(v.libelleEtat)}</font><br>`,
      `📅 Fin : ${dateFr(v.expire)} (${resteLisible(v.expire)})<br>`,
      `📦 Data : ${data}<br>`,
      `📱 Appareils : ${v.enLigne}/${v.appareils || '∞'}<br>`,
      reglages.marque.contact ? `📞 ${echapper(reglages.marque.contact)}<br>` : '',
    ].join('');
    ecrireSiChange(path.join(CHEMINS.bannieres, v.nom), `${texte}\n`, 0o644);
  }
  for (const f of fs.readdirSync(CHEMINS.bannieres)) {
    if (!garder.has(f)) {
      try { fs.unlinkSync(path.join(CHEMINS.bannieres, f)); } catch { /* rien */ }
    }
  }
}

module.exports = { appliquer, appliquerGlobal, appliquerPam, retirer, ecrireBanniereStatique, ecrireBannieres, bloc };
