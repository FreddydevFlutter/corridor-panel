'use strict';
// CORRIDOR : historique de la data de chaque compte, heure par heure (48
// dernières heures) et jour par jour (30 derniers jours). Le client et son
// vendeur voient ainsi quand la data a été utilisée.
//
// Gardé à part de base.json, qui est réécrit à chaque tour : historique.json
// est écrit toutes les 5 minutes et à l'arrêt de l'agent. Les heures sont
// comptées en temps universel (le navigateur les montre à son heure) ; les
// jours suivent le fuseau des réglages (Africa/Douala par défaut).

const path = require('path');
const { CHEMINS, HEURE, lireJson, ecrireAtomique } = require('./commun');

const FICHIER = path.join(CHEMINS.donnees, 'historique.json');
const HEURES = 48;
const JOURS = 30;
const FUSEAU_DEFAUT = 'Africa/Douala';

const formats = new Map();
// « AAAA-MM-JJ » de l'instant t dans le fuseau donné.
function jourDe(t, fuseau) {
  let f = formats.get(fuseau);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-CA', { timeZone: fuseau, year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch {
      f = jourDe.defaut || (jourDe.defaut = new Intl.DateTimeFormat('en-CA', { timeZone: FUSEAU_DEFAUT, year: 'numeric', month: '2-digit', day: '2-digit' }));
    }
    formats.set(fuseau, f);
  }
  return f.format(t);
}

// Le jour n jours avant « AAAA-MM-JJ » (calendrier, sans souci d'heure d'été).
function jourAvant(jour, n) {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function fuseauValide(fuseau) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: fuseau }).format(0);
    return true;
  } catch {
    return false;
  }
}

class Historique {
  constructor(fichier = FICHIER) {
    this.fichier = fichier;
    const d = lireJson(fichier, null) || {};
    this.heures = d.heures && typeof d.heures === 'object' ? d.heures : {};
    this.jours = d.jours && typeof d.jours === 'object' ? d.jours : {};
    // Début de l'historique sur ce serveur : la data d'avant n'est que dans le total.
    this.debut = Number(d.debut) || Date.now();
    this.sale = !d.debut;
  }

  ajouter(nom, octets, t, fuseau) {
    if (!(octets > 0)) return;
    const h = String(Math.floor(t / HEURE));
    const j = jourDe(t, fuseau);
    const hs = this.heures[nom] || (this.heures[nom] = {});
    hs[h] = Math.round((hs[h] || 0) + octets);
    const js = this.jours[nom] || (this.jours[nom] = {});
    js[j] = Math.round((js[j] || 0) + octets);
    this.sale = true;
  }

  oublier(nom) {
    if (!this.heures[nom] && !this.jours[nom]) return;
    delete this.heures[nom];
    delete this.jours[nom];
    this.sale = true;
  }

  // Retire les heures et les jours trop anciens, et les comptes disparus.
  elaguer(existe, t, fuseau) {
    const hMin = Math.floor(t / HEURE) - HEURES + 1;
    const jMin = jourAvant(jourDe(t, fuseau), JOURS - 1);
    for (const [table, garder] of [[this.heures, (k) => Number(k) >= hMin], [this.jours, (k) => k >= jMin]]) {
      for (const nom of Object.keys(table)) {
        if (!existe(nom)) {
          delete table[nom];
          this.sale = true;
          continue;
        }
        const v = table[nom];
        for (const k of Object.keys(v)) {
          if (!garder(k)) {
            delete v[k];
            this.sale = true;
          }
        }
        if (!Object.keys(v).length) delete table[nom];
      }
    }
  }

  sauver(existe, t, fuseau) {
    this.elaguer(existe, t, fuseau);
    if (!this.sale) return;
    ecrireAtomique(this.fichier, `${JSON.stringify({ v: 1, debut: this.debut, heures: this.heures, jours: this.jours })}\n`, 0o600);
    this.sale = false;
  }

  // Les 48 dernières heures (début de chaque heure, en ms) et les 30 derniers
  // jours, zéros compris ; la dernière heure et le dernier jour sont en cours.
  vue(nom, t, fuseau) {
    const maintenant = Math.floor(t / HEURE);
    const hs = this.heures[nom] || {};
    const heures = [];
    for (let i = HEURES - 1; i >= 0; i--) heures.push([(maintenant - i) * HEURE, hs[maintenant - i] || 0]);
    const aujourdhui = jourDe(t, fuseau);
    const js = this.jours[nom] || {};
    const jours = [];
    for (let i = JOURS - 1; i >= 0; i--) {
      const j = jourAvant(aujourdhui, i);
      jours.push([j, js[j] || 0]);
    }
    return { heures, jours, debut: this.debut };
  }
}

module.exports = { Historique, jourDe, jourAvant, fuseauValide, FUSEAU_DEFAUT, HEURES, JOURS };
