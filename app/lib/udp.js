'use strict';
// CORRIDOR : modules UDP facultatifs, ZiVPN et UDP Custom.
//
// Leurs programmes ne sont pas libres : install.sh ne les télécharge que sur
// demande, et refuse un fichier dont l'empreinte n'est pas celle attendue.
// Leurs services systemd leur interdisent les adresses locales et privées
// (IPAddressDeny) : un client ne peut pas s'en servir pour joindre les
// services du VPS.
//
// - ZiVPN : un mot de passe par compte (celui du compte), seulement les
//   comptes actifs ; la configuration n'est réécrite (et ZiVPN relancé) que
//   si la liste change.
// - UDP Custom : il vérifie lui-même le nom et le mot de passe Linux du
//   compte ; un compte verrouillé par l'agent est donc refusé.

const path = require('path');
const fs = require('fs');
const { CHEMINS, PORTS_INTERNES, ecrireSiChange, executer, SIMULATION } = require('./commun');

const CONF_ZIVPN = path.join(CHEMINS.zivpnDossier, 'config.json');
const CONF_UDP = path.join(CHEMINS.udpCustomDossier, 'config.json');

function configZivpn(motsDePasse) {
  return `${JSON.stringify({
    listen: `:${PORTS_INTERNES.zivpn}`,
    cert: path.join(CHEMINS.zivpnDossier, 'zivpn.crt'),
    key: path.join(CHEMINS.zivpnDossier, 'zivpn.key'),
    obfs: 'zivpn',
    auth: { mode: 'passwords', config: motsDePasse.length ? motsDePasse : ['corridor-aucun-compte'] },
  }, null, 1)}\n`;
}

// Rend true si ZiVPN a été relancé.
function synchroniserZivpn(comptes, actif) {
  if (!actif) return false;
  const mdp = [...new Set(comptes.map((c) => c.motDePasse))].sort();
  const change = ecrireSiChange(CONF_ZIVPN, configZivpn(mdp), 0o600);
  if (change && !SIMULATION) executer('systemctl', ['restart', 'corridor-zivpn']);
  return change;
}

function ecrireConfigUdpCustom() {
  const texte = `${JSON.stringify({
    listen: `:${PORTS_INTERNES.udpCustom}`,
    stream_buffer: 33554432,
    receive_buffer: 83886080,
    auth: { mode: 'passwords' },
  }, null, 1)}\n`;
  return ecrireSiChange(CONF_UDP, texte, 0o644);
}

// Deux comptes ZiVPN ne peuvent pas avoir le même mot de passe (ZiVPN ne
// connaît que le mot de passe).
function motDePasseZivpnLibre(base, nom, motDePasse) {
  return !base.d.comptes.some((c) => c.nom !== nom && c.protocoles.includes('zivpn') && c.motDePasse === motDePasse);
}

function installe(module) {
  return fs.existsSync(module === 'zivpn' ? CHEMINS.zivpn : CHEMINS.udpCustom) || SIMULATION;
}

module.exports = { synchroniserZivpn, ecrireConfigUdpCustom, motDePasseZivpnLibre, installe, CONF_ZIVPN, CONF_UDP };
