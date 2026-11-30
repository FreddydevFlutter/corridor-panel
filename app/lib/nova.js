'use strict';
// CORRIDOR : lecture des comptes de NOVA XTUNNEL (pour l'import).
//
// users.db : « nom:mot de passe:AAAA-MM-JJ:appareils:Go » par ligne, et en
// sixième champ (facultatif) la data déjà consommée en octets, reprise du
// dossier bandwidth/<nom>.usage de NOVA.

const fs = require('fs');
const path = require('path');
const { SIMULATION, RACINE, GO, JOUR } = require('./commun');

// Fichiers de NOVA déposés sur ce VPS (le panel peut les lire sans envoi).
const SUR_LE_VPS = {
  export: path.join(RACINE || '/', 'root/nova-export.txt'),
  usersDb: path.join(RACINE || '/', 'root/nova/users.db'),
  bandwidth: path.join(RACINE || '/', 'root/nova/bandwidth'),
};

// users.db, avec la data de chaque compte (fichiers <nom>.usage) ajoutée en
// sixième champ quand le dossier est donné.
function contenuNova(fichier, dossierData) {
  const lignes = fs.readFileSync(fichier, 'utf8').split(/\r?\n/).filter((l) => l.trim());
  if (!dossierData || !fs.existsSync(dossierData)) return lignes.join('\n');
  return lignes.map((l) => {
    const c = l.split(':');
    let o = '';
    try { o = fs.readFileSync(path.join(dossierData, `${c[0]}.usage`), 'utf8').trim(); } catch { /* pas de data */ }
    return /^\d+$/.test(o) ? `${c.slice(0, 5).join(':')}:${o}` : l;
  }).join('\n');
}

// Le fichier de NOVA déjà sur ce VPS, s'il y en a un : { source, contenu } ou null.
function lireSurLeVps() {
  if (fs.existsSync(SUR_LE_VPS.export)) return { source: SUR_LE_VPS.export, contenu: fs.readFileSync(SUR_LE_VPS.export, 'utf8') };
  if (fs.existsSync(SUR_LE_VPS.usersDb)) {
    return {
      source: `${SUR_LE_VPS.usersDb}${fs.existsSync(SUR_LE_VPS.bandwidth) ? ' (+ bandwidth)' : ''}`,
      contenu: contenuNova(SUR_LE_VPS.usersDb, SUR_LE_VPS.bandwidth),
    };
  }
  return null;
}

// Les lignes du fichier, lues (sans rien vérifier côté CORRIDOR).
function lignes(contenu) {
  return String(contenu || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((ligne) => {
    const [nom, motDePasse, fin, appareils, go, deja] = ligne.split(':');
    let expire = fin && fin !== 'Never' ? Date.parse(`${fin}T23:59:00`) : null;
    if (fin && fin !== 'Never' && !Number.isFinite(expire)) expire = Date.now() + 30 * JOUR;
    return {
      nom: nom || '',
      motDePasse: motDePasse || '',
      fin: fin || '',
      expire, // null : sans fin
      appareils: Math.max(1, Math.min(10000, Number(appareils) || 1)),
      quotaOctets: Number(go) > 0 ? Math.round(Number(go) * GO) : null,
      utilise: /^\d+$/.test(deja || '') ? Number(deja) : 0,
    };
  });
}

module.exports = { contenuNova, lireSurLeVps, lignes, SUR_LE_VPS, SIMULATION };
