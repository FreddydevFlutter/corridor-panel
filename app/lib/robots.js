'use strict';
// CORRIDOR : blocage des robots qui essaient des mots de passe sur le SSH.
//
// L'agent lit en direct le journal de sshd. Une adresse qui rate trop de
// connexions en peu de temps (10 en 10 minutes par défaut) est bloquée sur
// le port SSH (iptables, chaîne CORRIDOR_ROBOTS en tête de INPUT) pendant un
// moment (1 h, puis le double à chaque récidive, 24 h au plus).
//
// Jamais bloqués : 127.0.0.0/8 et ::1 (tous les clients qui passent par
// HAProxy : payload, SSL, CloudFront), les réseaux privés, l'IP du VPS, les
// exceptions des réglages, et une adresse qui a réussi une connexion root
// dans les dernières 24 h (l'administrateur). Seul le port SSH direct est
// bloqué : un client derrière la même adresse (réseau mobile) garde 80 et 443.

const { spawn } = require('child_process');
const { CHEMINS, SIMULATION, executer, ecrireAtomique, lireJson, journal, HEURE } = require('./commun');

const FICHIER = `${CHEMINS.donnees}/robots.json`;
const CHAINE = 'CORRIDOR_ROBOTS';
const ECHEC = /(?:Failed (?:password|publickey|keyboard-interactive\/pam|none) for (?:invalid user )?\S* ?from|Invalid user \S* from|maximum authentication attempts exceeded for (?:invalid user )?\S+ from) ([0-9a-fA-F:.]+) port/;
const REUSSITE_ROOT = /Accepted (?:password|publickey|keyboard-interactive\/pam) for root from ([0-9a-fA-F:.]+) port/;

function adresseValide(ip) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip) || (/^[0-9a-fA-F:]+$/.test(ip) && ip.includes(':'));
}

function privee(ip) {
  if (ip.includes(':')) {
    const m = ip.toLowerCase();
    return m === '::1' || m.startsWith('fc') || m.startsWith('fd') || m.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 127 || a === 10 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254);
}

class Robots {
  constructor(agent) {
    this.agent = agent;
    this.echecs = new Map(); // ip -> [horodatages]
    const d = lireJson(FICHIER, {});
    this.bannis = d.bannis || {}; // ip -> { jusqua, echecs, fois, depuis }
    this.admins = d.admins || {}; // ip -> horodatage de la dernière connexion root réussie
    this.lecteur = null;
  }

  get reglages() {
    return this.agent.base.reglages.antiRobots;
  }

  sauver() {
    ecrireAtomique(FICHIER, JSON.stringify({ bannis: this.bannis, admins: this.admins }), 0o600);
  }

  exempte(ip) {
    const g = this.agent.base.reglages;
    if (privee(ip) || ip === g.ip) return true;
    if ((this.reglages.exceptions || []).includes(ip)) return true;
    const a = this.admins[ip];
    return !!(a && a > Date.now() - 24 * HEURE);
  }

  // Une ligne du journal de sshd.
  ligne(texte, maintenant = Date.now()) {
    const actif = (ip) => this.bannis[ip] && this.bannis[ip].jusqua > maintenant;
    const ok = REUSSITE_ROOT.exec(texte);
    if (ok) {
      this.admins[ok[1]] = maintenant;
      if (actif(ok[1])) this.debloquer(ok[1], 'connexion root réussie');
      this.sauver();
      return null;
    }
    const m = ECHEC.exec(texte);
    if (!m || !this.reglages.actif) return null;
    const ip = m[1];
    // Un blocage levé reste noté un jour (récidives) : l'adresse peut être rebloquée.
    if (!adresseValide(ip) || this.exempte(ip) || actif(ip)) return null;
    const fenetre = this.reglages.minutes * 60000;
    const liste = (this.echecs.get(ip) || []).filter((t) => t > maintenant - fenetre);
    liste.push(maintenant);
    this.echecs.set(ip, liste);
    if (this.echecs.size > 20000) this.echecs.clear(); // garde-fou mémoire
    if (liste.length >= this.reglages.essais) return this.bloquer(ip, liste.length, maintenant);
    return null;
  }

  bloquer(ip, echecs, maintenant = Date.now()) {
    const avant = this.bannis[ip];
    const fois = avant && avant.depuis > maintenant - 24 * HEURE ? avant.fois + 1 : 1;
    const duree = Math.min(24 * 60, this.reglages.dureeMinutes * 2 ** (fois - 1)) * 60000;
    this.bannis[ip] = { jusqua: maintenant + duree, echecs, fois, depuis: maintenant };
    this.echecs.delete(ip);
    this.regle(ip, true);
    this.sauver();
    this.agent.base.noter('systeme', 'robot_bloque',
      `Adresse ${ip} bloquée sur le SSH pendant ${Math.round(duree / 60000)} min (${echecs} échecs${fois > 1 ? `, ${fois}e fois` : ''})`);
    return ip;
  }

  debloquer(ip, raison = 'débloquée') {
    if (!this.bannis[ip]) return false;
    delete this.bannis[ip];
    this.regle(ip, false);
    this.sauver();
    this.agent.base.noter('systeme', 'robot_debloque', `Adresse ${ip} ${raison}`);
    return true;
  }

  // Ajoute ou retire la règle d'une adresse.
  regle(ip, ajouter) {
    if (SIMULATION) return;
    const outil = ip.includes(':') ? 'ip6tables' : 'iptables';
    const args = ['-w', ajouter ? '-I' : '-D', CHAINE, ...(ajouter ? ['1'] : []), '-s', ip, '-j', 'DROP'];
    if (!ajouter) {
      for (let i = 0; i < 5 && executer(outil, args, { silencieux: true }).code === 0; i++) { /* doublons */ }
    } else {
      executer(outil, args, { silencieux: true });
    }
  }

  // Chaîne et saut (port SSH direct), puis toutes les adresses encore bloquées.
  appliquer() {
    if (SIMULATION) return;
    const port = this.agent.base.reglages.ports.ssh;
    for (const outil of ['iptables', 'ip6tables']) {
      const v6 = outil === 'ip6tables';
      const lignes = ['*filter', `:${CHAINE} - [0:0]`];
      for (const [ip, b] of Object.entries(this.bannis)) {
        if (b.jusqua > Date.now() && ip.includes(':') === v6) lignes.push(`-A ${CHAINE} -s ${ip} -j DROP`);
      }
      lignes.push('COMMIT', '');
      const r = executer(`${outil}-restore`, ['--noflush', '-w', '5'], { entree: lignes.join('\n'), silencieux: true });
      if (r.code !== 0) executer(`${outil}-restore`, ['--noflush'], { entree: lignes.join('\n'), silencieux: true });
      // Le saut suit le port SSH des réglages : on retire les anciens.
      const existants = executer(outil, ['-w', '-S', 'INPUT'], { silencieux: true }).sortie.split('\n').filter((l) => l.includes(`-j ${CHAINE}`));
      const voulu = `-A INPUT -p tcp -m tcp --dport ${port} -j ${CHAINE}`;
      for (const l of existants) if (l.trim() !== voulu) executer(outil, ['-w', ...l.trim().replace(/^-A /, '-D ').split(/\s+/)], { silencieux: true });
      if (!existants.some((l) => l.trim() === voulu)) executer(outil, ['-w', '-I', 'INPUT', '1', '-p', 'tcp', '--dport', String(port), '-j', CHAINE]);
    }
  }

  retirer() {
    if (SIMULATION) return;
    for (const outil of ['iptables', 'ip6tables']) {
      const existants = executer(outil, ['-w', '-S', 'INPUT'], { silencieux: true }).sortie.split('\n').filter((l) => l.includes(`-j ${CHAINE}`));
      for (const l of existants) executer(outil, ['-w', ...l.trim().replace(/^-A /, '-D ').split(/\s+/)], { silencieux: true });
      executer(outil, ['-w', '-F', CHAINE], { silencieux: true });
      executer(outil, ['-w', '-X', CHAINE], { silencieux: true });
    }
  }

  // Au tour de l'agent : les blocages finis sont levés.
  nettoyer(maintenant = Date.now()) {
    let change = false;
    for (const [ip, b] of Object.entries(this.bannis)) {
      if (b.jusqua <= maintenant) {
        this.regle(ip, false);
        // Gardé un jour pour compter les récidives, sans règle.
        if (b.depuis < maintenant - 24 * HEURE) delete this.bannis[ip];
        else b.leve = true;
        change = true;
      }
    }
    for (const [ip, t] of Object.entries(this.admins)) if (t < maintenant - 24 * HEURE) { delete this.admins[ip]; change = true; }
    if (change) this.sauver();
  }

  // Lecture en direct du journal de sshd (relancée si journalctl s'arrête).
  // Les 10 dernières minutes sont relues au démarrage.
  demarrer() {
    if (SIMULATION) return;
    this.appliquer();
    const historique = executer('journalctl', ['-o', 'cat', '-t', 'sshd', '-t', 'sshd-session', '--since', `-${this.reglages.minutes} min`, '--no-pager'], { silencieux: true, delai: 30000 });
    for (const l of historique.sortie.split('\n')) this.ligne(l);
    const lancer = () => {
      const p = spawn('journalctl', ['-f', '-n', '0', '-o', 'cat', '-t', 'sshd', '-t', 'sshd-session'], { stdio: ['ignore', 'pipe', 'ignore'] });
      this.lecteur = p;
      let reste = '';
      p.stdout.setEncoding('utf8');
      p.stdout.on('data', (d) => {
        reste += d;
        const lignes = reste.split('\n');
        reste = lignes.pop();
        for (const l of lignes) {
          try { this.ligne(l); } catch (e) { journal.alerte('anti-robots :', e.message); }
        }
      });
      p.on('close', () => setTimeout(lancer, 10000));
      p.on('error', (e) => journal.alerte('anti-robots : journalctl indisponible :', e.message));
    };
    lancer();
  }

  liste(maintenant = Date.now()) {
    return Object.entries(this.bannis)
      .filter(([, b]) => b.jusqua > maintenant)
      .map(([ip, b]) => ({ ip, jusqua: b.jusqua, echecs: b.echecs, fois: b.fois }))
      .sort((a, b) => b.jusqua - a.jusqua);
  }
}

module.exports = { Robots, privee, adresseValide, ECHEC, REUSSITE_ROOT, CHAINE };
