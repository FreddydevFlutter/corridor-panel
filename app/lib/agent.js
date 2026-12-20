'use strict';
// CORRIDOR : l'agent (root). Le seul à écrire la base et à toucher au système.
//
// - Deux sockets Unix, jamais de port réseau :
//     /run/corridor/agent.sock (root seulement) : menu et commandes ;
//     /run/corridor/panel.sock (groupe corridor-web) : le panel web, qui
//       n'a aucun droit sur le VPS. Chaque demande du panel porte un jeton
//       de session signé par l'agent : un panel compromis ne peut ni se faire
//       passer pour l'administrateur, ni lancer une commande hors de la liste.
// - Toutes les 20 s : connexions, data consommée (SSH et V2Ray), fin des
//   comptes (à la minute), limite d'appareils, tests finis, bannières.
// - Toutes les 5 s : mesures du VPS pour le tableau de bord.

const fs = require('fs');
const net = require('net');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises;
const {
  VERSION, SIMULATION, CHEMINS, PORTS_INTERNES, journal, executer, executerAsync, assurerDossier,
  ecrireAtomique, ecrireSiChange, lireTexte, motDePasseAleatoire, empreinte, verifierEmpreinte,
  ErreurCorridor, GO, JOUR, HEURE, formatOctets, dateFr,
} = require('./commun');
const { Base, reglagesParDefaut, completer, nouveauLien } = require('./base');
const R = require('./regles');
const systeme = require('./systeme');
const xray = require('./xray');
const haproxy = require('./haproxy');
const ssh = require('./ssh');
const reseau = require('./reseau');
const udp = require('./udp');
const fiche = require('./fiche');
const nova = require('./nova');
const push = require('./push');
const { Robots, adresseValide: ipValide } = require('./robots');
const { Telegram } = require('./telegram');
const { Historique, fuseauValide } = require('./historique');

const TOUR = 20000;
// V2Ray : un compte compte autant d'appareils que d'adresses IP différentes
// en ligne chez Xray (lues dans X-Forwarded-For, posé par les CDN et les
// relais). Sans ces adresses (connexion directe : tout arrive du proxy local,
// que Xray ignore), il compte pour 1 si son trafic a bougé depuis 2 minutes.
const V2RAY_EN_LIGNE = 2 * 60 * 1000;
const SAUVER_HISTORIQUE = 5 * 60000;
const MESURE = 5000;
const DUREE_SESSION = 12 * HEURE;
const SERVICES = {
  'corridor-agent': 'Agent',
  'corridor-panel': 'Panel web',
  'corridor-proxy': 'Proxy des payloads',
  haproxy: 'HAProxy (ports publics)',
  ssh: 'SSH',
  'corridor-xray': 'V2Ray (Xray)',
  'corridor-udpgw': 'UDPGW (appels)',
  'corridor-udp-custom': 'UDP Custom',
  'corridor-zivpn': 'ZiVPN',
};
const SERVICE_MODULE = {
  v2ray: 'corridor-xray', udpgw: 'corridor-udpgw', udpCustom: 'corridor-udp-custom', zivpn: 'corridor-zivpn',
};

function b64(x) {
  return Buffer.from(x).toString('base64url');
}

class Agent {
  constructor() {
    assurerDossier(CHEMINS.donnees, 0o711);
    assurerDossier(CHEMINS.conf, 0o755);
    this.base = new Base();
    this.secret = this.lireSecret();
    this.uids = new Map(); // nom -> uid Linux
    this.ombre = new Map(); // nom -> { verrouille, expireJour }
    this.sessions = new Map(); // nom -> [{ pid, debut, io }]
    this.ioAvant = new Map(); // pid -> octets lus + écrits au tour d'avant
    this.v2rayVu = new Map(); // nom -> dernier trafic V2Ray (ms)
    this.v2rayIps = new Map(); // nom -> adresses IP en ligne chez Xray
    this.historique = new Historique(); // data par heure et par jour, pour chaque compte
    this.debut = Date.now();
    this.mesures = [];
    this.essais = new Map(); // anti force brute : clé -> [horodatages]
    this.travaux = {}; // certificat, modules : { etat, message, fin }
    this.synchroPrevue = null;
    this.orphelins = [];
    this.robots = new Robots(this);
    this.telegram = new Telegram(this);
  }

  lireSecret() {
    let s = lireTexte(CHEMINS.secretAgent).trim();
    if (s.length < 32) {
      s = crypto.randomBytes(32).toString('hex');
      ecrireAtomique(CHEMINS.secretAgent, `${s}\n`, 0o600);
    }
    return s;
  }

  // --- Démarrage ----------------------------------------------------------

  demarrer() {
    if (!this.base.d.admins.length) {
      const mdp = process.env.CORRIDOR_ADMIN_MDP || motDePasseAleatoire(12);
      const nom = process.env.CORRIDOR_ADMIN_NOM || 'admin';
      this.base.d.admins.push({ id: this.base.nouvelId(), nom, hash: empreinte(mdp), ver: 1, cree: Date.now() });
      this.base.sauverMaintenant();
      ecrireAtomique(path.join(CHEMINS.conf, 'premier-admin.txt'), `${nom}\n${mdp}\n`, 0o600);
      journal.info(`Premier administrateur créé : ${nom} (mot de passe dans ${CHEMINS.conf}/premier-admin.txt)`);
    }
    if (!this.base.reglages.ip) {
      this.base.reglages.ip = systeme.ipLocale();
      this.base.marquer();
    }
    this.toutAppliquer();
    this.reconcilier();
    try {
      this.robots.demarrer();
    } catch (e) {
      journal.erreur('anti-robots :', e.message);
    }
    this.telegram.appliquer();
    this.tour();
    this.mesurer();
    setInterval(() => this.tour(), TOUR);
    setInterval(() => this.mesurer(), MESURE);
    setInterval(() => this.sauvegardeDuJour(), HEURE);
    setInterval(() => this.sauverHistorique(), SAUVER_HISTORIQUE);
    this.sauvegardeDuJour();
    this.ecouter();
    const fin = () => {
      this.base.sauverMaintenant();
      this.sauverHistorique();
      process.exit(0);
    };
    process.on('SIGTERM', fin);
    process.on('SIGINT', fin);
    journal.info(`corridor-agent ${VERSION} démarré${SIMULATION ? ' (simulation)' : ''}.`);
  }

  // Écrit toute la configuration du VPS depuis les réglages (au démarrage et
  // après un changement des réglages). Une erreur n'arrête pas les autres.
  toutAppliquer() {
    const g = this.base.reglages;
    const etapes = [
      ['proxy', () => this.ecrireConfProxy()],
      ['bannière', () => ssh.ecrireBanniereStatique(g)],
      ['sshd (global)', () => ssh.appliquerGlobal()],
      ['PAM', () => ssh.appliquerPam()],
      ['HAProxy', () => haproxy.appliquer(g)],
      ['pare-feu', () => reseau.appliquer(g)],
      ['anti-robots', () => this.robots && this.robots.appliquer()],
      ['UDP Custom', () => g.modules.udpCustom && udp.ecrireConfigUdpCustom()],
      // Configurations de Xray et ZiVPN écrites avant de démarrer leurs services.
      ['comptes', () => this.synchroniser(true)],
      ['services', () => this.appliquerModules()],
      ['redémarrage', () => this.ecrireRedemarrage()],
    ];
    const erreurs = [];
    for (const [nom, f] of etapes) {
      try {
        f();
      } catch (e) {
        erreurs.push(`${nom} : ${e.message}`);
        journal.erreur(nom, e.message);
      }
    }
    return erreurs;
  }

  ecrireConfProxy() {
    const g = this.base.reglages;
    const v2ray = {};
    if (g.modules.v2ray) {
      v2ray[g.v2ray.vless] = PORTS_INTERNES.vless;
      v2ray[g.v2ray.vmess] = PORTS_INTERNES.vmess;
      v2ray[g.v2ray.trojan] = PORTS_INTERNES.trojan;
    }
    ecrireSiChange(path.join(CHEMINS.conf, 'proxy.json'), `${JSON.stringify({ ssh: g.ports.ssh, reponse: g.reponse, v2ray }, null, 1)}\n`, 0o644);
    ecrireSiChange(path.join(CHEMINS.conf, 'panel.json'), `${JSON.stringify({ port: g.ports.panel, marque: g.marque.nom }, null, 1)}\n`, 0o644);
  }

  appliquerModules() {
    if (SIMULATION) return;
    const m = this.base.reglages.modules;
    for (const [module, service] of Object.entries(SERVICE_MODULE)) {
      const installe = module === 'zivpn' || module === 'udpCustom' ? udp.installe(module) : true;
      const voulu = m[module] && installe;
      const actif = systeme.etatServices([service])[service] === 'active';
      const active = executer('systemctl', ['is-enabled', service], { silencieux: true }).sortie.trim() === 'enabled';
      // Démarré et activé au démarrage du VPS, ou ni l'un ni l'autre.
      if (voulu && (!actif || !active)) executer('systemctl', ['enable', '--now', service], { silencieux: true });
      if (!voulu && (actif || active)) executer('systemctl', ['disable', '--now', service], { silencieux: true });
    }
  }

  ecrireRedemarrage() {
    const f = SIMULATION ? path.join(CHEMINS.conf, 'cron-redemarrage') : '/etc/cron.d/corridor-redemarrage';
    const h = this.base.reglages.redemarrage.heure;
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(h || '');
    if (!m) {
      try { fs.unlinkSync(f); } catch { /* rien */ }
      return;
    }
    ecrireSiChange(f, `# CORRIDOR : redémarrage du VPS chaque jour (réglages du panel)\n${Number(m[2])} ${Number(m[1])} * * * root /sbin/shutdown -r now\n`, 0o644);
  }

  // Comptes de la base <-> comptes Linux : crée ceux qui manquent, verrouille
  // les comptes du groupe qui ne sont plus dans la base.
  reconcilier(motsDePasseAussi = false) {
    let sys = systeme.utilisateursCorridor();
    for (const c of this.base.d.comptes) {
      if (sys.has(c.nom)) continue;
      if (systeme.existeSurLeSysteme(c.nom)) {
        journal.alerte(`« ${c.nom} » existe sur le VPS hors du groupe corridor : laissé tel quel.`);
        continue;
      }
      try {
        systeme.creerUtilisateur(c.nom, c.motDePasse, c.expire);
      } catch (e) {
        journal.erreur(e.message);
      }
    }
    sys = systeme.utilisateursCorridor();
    this.uids = sys;
    if (motsDePasseAussi) {
      try {
        systeme.changerMotsDePasse(this.base.d.comptes.filter((c) => sys.has(c.nom)));
      } catch (e) {
        journal.erreur(e.message);
      }
    }
    this.ombre = systeme.ombre([...sys.keys()]);
    if (motsDePasseAussi) for (const o of this.ombre.values()) o.verrouille = false;
    this.orphelins = [...sys.keys()].filter((n) => !this.base.compte(n));
    for (const nom of this.orphelins) {
      const o = this.ombre.get(nom);
      if (!o || !o.verrouille) {
        systeme.appliquerVerrou(nom, true, null);
        systeme.tuerProcessusDe(sys.get(nom));
        journal.alerte(`Compte Linux « ${nom} » absent de la base : verrouillé.`);
      }
    }
    this.appliquerEtats();
  }

  // --- Le tour de l'agent ---------------------------------------------------

  tour() {
    const maintenant = Date.now();
    try {
      const uidVersNom = new Map([...this.uids].map(([n, u]) => [u, n]));
      this.sessions = systeme.connexions(uidVersNom);
      this.compterData();
      this.alerter(maintenant); // avant nettoyer : un test fini reçoit son alerte
      this.nettoyer(maintenant);
      this.robots.nettoyer(maintenant);
      this.appliquerEtats(maintenant);
      this.synchroniser();
    } catch (e) {
      journal.erreur('tour :', e.stack || e.message);
    }
  }

  // Data consommée depuis le tour d'avant. SSH : octets lus et écrits par
  // chaque connexion, divisés par deux (sshd lit chez le client et écrit vers
  // Internet, puis l'inverse) ; V2Ray : compteurs de Xray.
  compterData() {
    const ajout = new Map();
    const vus = new Set();
    for (const [nom, liste] of this.sessions) {
      for (const s of liste) {
        vus.add(s.pid);
        const avant = this.ioAvant.get(s.pid);
        let delta = 0;
        if (avant === undefined) delta = s.debut >= this.debut ? s.io : 0; // ouverte avant l'agent : base
        else if (s.io >= avant) delta = s.io - avant;
        this.ioAvant.set(s.pid, s.io);
        if (delta > 0) ajout.set(nom, (ajout.get(nom) || 0) + delta / 2);
      }
    }
    for (const pid of this.ioAvant.keys()) if (!vus.has(pid)) this.ioAvant.delete(pid);
    if (this.base.reglages.modules.v2ray) {
      const t = Date.now();
      for (const [nom, o] of xray.consommation()) {
        ajout.set(nom, (ajout.get(nom) || 0) + o);
        if (o > 0) this.v2rayVu.set(nom, t);
      }
      for (const [nom, t0] of this.v2rayVu) if (t - t0 > V2RAY_EN_LIGNE) this.v2rayVu.delete(nom);
      const ips = xray.ipsEnLigne();
      if (ips) this.v2rayIps = ips; // null : Xray ne sait pas répondre, on garde l'ancien calcul
    } else {
      this.v2rayVu.clear();
      this.v2rayIps.clear();
    }
    let change = false;
    const maintenant = Date.now();
    for (const [nom, o] of ajout) {
      const c = this.base.compte(nom);
      if (!c || o <= 0) continue;
      c.utilise = Math.round(c.utilise + o);
      this.historique.ajouter(c.nom, o, maintenant, this.base.reglages.fuseau);
      change = true;
    }
    if (change) this.base.marquer();
  }

  // Appareils en ligne d'un compte : ses connexions SSH, plus ses adresses IP
  // V2Ray en ligne, ou 1 si son V2Ray a eu du trafic depuis 2 minutes sans
  // adresse connue (connexion directe).
  enLigneDe(nom) {
    const ips = this.v2rayIps.get(nom) || 0;
    const t = this.v2rayVu.get(nom);
    const v2ray = ips || (t && Date.now() - t <= V2RAY_EN_LIGNE ? 1 : 0);
    return (this.sessions.get(nom) || []).length + v2ray;
  }

  enLigneParNom() {
    const m = new Map();
    for (const nom of new Set([...this.sessions.keys(), ...this.v2rayVu.keys(), ...this.v2rayIps.keys()])) {
      const n = this.enLigneDe(nom);
      if (n) m.set(nom, n);
    }
    return m;
  }

  sauverHistorique() {
    try {
      this.historique.sauver((nom) => !!this.base.compte(nom), Date.now(), this.base.reglages.fuseau);
    } catch (e) {
      journal.alerte('historique de la data non écrit :', e.message);
    }
  }

  // Data d'un compte par heure (48 h) et par jour (30 j).
  historiqueCompte(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    return { compte: this.vue(c), historique: this.historique.vue(c.nom, Date.now(), this.base.reglages.fuseau) };
  }

  // Tests finis et comptes expirés depuis trop longtemps : supprimés.
  nettoyer(maintenant) {
    const g = this.base.reglages;
    const apres = (g.expires.supprimerApresJours || 0) * JOUR;
    for (const c of [...this.base.d.comptes]) {
      if (!c.expire || c.expire > maintenant) continue;
      const finTest = c.test && g.tests.supprimerALaFin;
      const tropVieux = apres > 0 && c.expire + apres <= maintenant;
      if (finTest || tropVieux) {
        this.supprimerCompte(c, 'systeme');
        this.base.noter('systeme', 'compte_supprime_auto', `« ${c.nom} » supprimé (${finTest ? 'test fini' : 'expiré depuis longtemps'})`, c.revendeur);
      }
    }
  }

  // Verrous Linux (à la minute près) et limite d'appareils.
  appliquerEtats(maintenant = Date.now()) {
    for (const c of this.base.d.comptes) {
      const etat = R.etatCompte(c, this.base, maintenant);
      const verrou = etat !== 'actif';
      const jour = verrou ? 1 : systeme.jourSecurite(c.expire);
      const o = this.ombre.get(c.nom);
      if (this.uids.has(c.nom) && (!o || o.verrouille !== verrou || o.expireJour !== jour)) {
        systeme.appliquerVerrou(c.nom, verrou, c.expire);
        this.ombre.set(c.nom, { verrouille: verrou, expireJour: jour });
        if (o && o.verrouille !== verrou) {
          this.base.noter('systeme', verrou ? 'compte_coupe' : 'compte_retabli', `« ${c.nom} » ${verrou ? `coupé (${R.LIBELLES_ETAT[etat]})` : 'rétabli'}`, c.revendeur);
        }
      }
      const liste = this.sessions.get(c.nom) || [];
      if (verrou) { // retiré de Xray à la synchro
        this.v2rayVu.delete(c.nom);
        this.v2rayIps.delete(c.nom);
      }
      if (verrou && liste.length) {
        for (const s of liste) systeme.tuer(s.pid);
        this.sessions.delete(c.nom);
      } else if (c.appareils > 0 && liste.length > c.appareils) {
        // (appareils 0 : illimité)
        // Les plus anciennes partent : une connexion morte (téléphone qui a
        // changé de réseau) ne coupe pas la reconnexion.
        const tri = [...liste].sort((a, b) => a.debut - b.debut);
        const trop = tri.slice(0, liste.length - c.appareils);
        for (const s of trop) systeme.tuer(s.pid);
        this.sessions.set(c.nom, tri.slice(trop.length));
      }
    }
  }

  // Xray, ZiVPN, bannières et bloc sshd suivent les comptes. Après une
  // action du panel, c'est fait dans la seconde (planifierSynchro).
  synchroniser(force = false) {
    const g = this.base.reglages;
    const maintenant = Date.now();
    const actifs = this.base.d.comptes.filter((c) => R.etatCompte(c, this.base, maintenant) === 'actif');
    try {
      const r = xray.synchroniser(actifs.filter((c) => c.protocoles.includes('v2ray')), g, g.modules.v2ray);
      if (r === 'relance') journal.info('Xray relancé (nouvelle configuration).');
    } catch (e) {
      journal.erreur('Xray :', e.message);
    }
    try {
      udp.synchroniserZivpn(actifs.filter((c) => c.protocoles.includes('zivpn')), g.modules.zivpn && udp.installe('zivpn'));
    } catch (e) {
      journal.erreur('ZiVPN :', e.message);
    }
    try {
      ssh.ecrireBannieres(g, this.base.d.comptes.map((c) => this.vue(c, maintenant)));
      ssh.appliquer(g, this.base.d.comptes.map((c) => c.nom).sort());
    } catch (e) {
      journal.erreur('sshd :', e.message);
      if (force) throw e;
    }
  }

  planifierSynchro() {
    if (this.synchroPrevue) return;
    this.synchroPrevue = setTimeout(() => {
      this.synchroPrevue = null;
      this.appliquerEtats();
      this.synchroniser();
    }, 400);
  }

  mesurer() {
    try {
      const m = systeme.mesurer();
      this.mesures.push(m);
      if (this.mesures.length > 180) this.mesures.shift();
    } catch (e) {
      journal.erreur('mesure :', e.message);
    }
  }

  // Une copie de la base par jour, les 14 dernières gardées.
  sauvegardeDuJour() {
    try {
      assurerDossier(CHEMINS.sauvegardes, 0o700);
      const nom = `base-${new Date().toISOString().slice(0, 10)}.json`;
      const f = path.join(CHEMINS.sauvegardes, nom);
      if (!fs.existsSync(f)) {
        ecrireAtomique(f, JSON.stringify(this.base.d), 0o600);
        const liste = fs.readdirSync(CHEMINS.sauvegardes).filter((n) => /^base-\d{4}-\d\d-\d\d\.json$/.test(n)).sort();
        for (const vieux of liste.slice(0, Math.max(0, liste.length - 14))) fs.unlinkSync(path.join(CHEMINS.sauvegardes, vieux));
      }
    } catch (e) {
      journal.erreur('sauvegarde :', e.message);
    }
  }

  // --- Vues ---------------------------------------------------------------

  vue(c, maintenant = Date.now()) {
    const etat = R.etatCompte(c, this.base, maintenant);
    const r = c.revendeur ? this.base.revendeur(c.revendeur) : null;
    return {
      nom: c.nom,
      motDePasse: c.motDePasse,
      uuid: c.uuid,
      lienSuivi: fiche.lienSuivi(c, this.base.reglages),
      revendeur: r ? { id: r.id, nom: r.nom } : null,
      cree: c.cree,
      expire: c.expire,
      appareils: c.appareils,
      enLigne: this.enLigneDe(c.nom),
      quotaOctets: c.quotaOctets || null,
      utilise: c.utilise,
      protocoles: c.protocoles,
      // host : celui choisi (vide : le host par défaut) ; hostEffectif : celui
      // de sa fiche (vide : aucun CDN).
      host: c.host || '',
      hostEffectif: fiche.adresseHostDu(c, this.base.reglages),
      alertes: (c.alertes || []).length,
      etat,
      libelleEtat: R.LIBELLES_ETAT[etat],
      bloque: !!c.bloque,
      test: !!c.test,
      note: c.note || '',
    };
  }

  vueRevendeur(r) {
    const enLigne = this.enLigneParNom();
    const parent = r.parent ? this.base.revendeur(r.parent) : null;
    return {
      id: r.id,
      nom: r.nom,
      etat: R.etatRevendeur(r, Date.now(), this.base),
      parent: parent ? { id: parent.id, nom: parent.nom } : null,
      creerRevendeurs: !!r.creerRevendeurs,
      bloque: !!r.bloque,
      expire: r.expire || null,
      limiteComptes: r.limiteComptes,
      limiteAppareils: r.limiteAppareils || null,
      quotaOctets: r.quotaOctets || null,
      protocoles: r.protocoles,
      dureeMaxJours: r.dureeMaxJours || null,
      tests: !!r.tests,
      host: r.host || '',
      hostLibre: !!r.hostLibre,
      note: r.note || '',
      cree: r.cree,
      deplace: R.deplacement(r, this.base),
      stats: R.statsRevendeur(r, this.base, enLigne),
    };
  }

  // --- Sessions du panel --------------------------------------------------

  signer(donnees) {
    const p = b64(JSON.stringify(donnees));
    const s = crypto.createHmac('sha256', this.secret).update(p).digest('base64url');
    return `${p}.${s}`;
  }

  jetonPour(role, compte) {
    return this.signer({ r: role, i: compte.id, v: compte.ver, e: Date.now() + DUREE_SESSION });
  }

  verifierJeton(jeton) {
    const [p, s] = String(jeton || '').split('.');
    if (!p || !s) throw new ErreurCorridor('Session expirée : reconnectez-vous.', 401);
    const attendu = crypto.createHmac('sha256', this.secret).update(p).digest('base64url');
    if (s.length !== attendu.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(attendu))) {
      throw new ErreurCorridor('Session invalide : reconnectez-vous.', 401);
    }
    let d;
    try {
      d = JSON.parse(Buffer.from(p, 'base64url').toString());
    } catch {
      throw new ErreurCorridor('Session invalide.', 401);
    }
    if (!d.e || d.e < Date.now()) throw new ErreurCorridor('Session expirée : reconnectez-vous.', 401);
    const compte = d.r === 'admin' ? this.base.admin(d.i) : this.base.revendeur(d.i);
    if (!compte || compte.ver !== d.v) throw new ErreurCorridor('Session fermée : reconnectez-vous.', 401);
    return { role: d.r, id: compte.id, nom: compte.nom };
  }

  limiterEssais(cle) {
    const maintenant = Date.now();
    const liste = (this.essais.get(cle) || []).filter((t) => t > maintenant - 15 * 60000);
    this.essais.set(cle, liste);
    if (liste.length >= 8) {
      const attente = Math.ceil((liste[0] + 15 * 60000 - maintenant) / 60000);
      throw new ErreurCorridor(`Trop d'essais : réessayez dans ${attente} min.`, 429);
    }
  }

  // --- Les actions --------------------------------------------------------

  qui(acteur) {
    return acteur.role === 'root' ? 'root' : `${acteur.role}:${acteur.nom}`;
  }

  // Le nom exact, sinon le seul compte qui s'écrit pareil aux majuscules près.
  compteGerable(acteur, nom) {
    const n = String(nom || '').trim();
    let c = this.base.compte(n);
    if (!c) {
      const proches = this.base.d.comptes.filter((x) => x.nom.toLowerCase() === n.toLowerCase());
      if (proches.length === 1) [c] = proches;
    }
    if (!c || !R.peutGerer(acteur, c)) throw new ErreurCorridor(`Compte « ${nom} » introuvable.`, 404);
    return c;
  }

  revendeurDe(acteur) {
    return acteur.role === 'revendeur' ? this.base.revendeur(acteur.id) : null;
  }

  connexion({ nom, motDePasse, ip }) {
    const n = String(nom || '').trim().toLowerCase();
    this.limiterEssais(`ip:${ip || '?'}`);
    this.limiterEssais(`nom:${n}`);
    const a = this.base.adminParNom(n);
    const r = a ? null : this.base.revendeurParNom(n);
    const compte = a || r;
    if (!compte || !verifierEmpreinte(motDePasse, compte.hash)) {
      for (const cle of [`ip:${ip || '?'}`, `nom:${n}`]) this.essais.get(cle).push(Date.now());
      if (compte) this.base.noter('systeme', 'connexion_refusee', `Mot de passe faux pour « ${n} » (${ip || '?'})`, r ? r.id : null);
      throw new ErreurCorridor('Nom ou mot de passe incorrect.', 401);
    }
    this.essais.delete(`nom:${n}`);
    const role = a ? 'admin' : 'revendeur';
    this.base.noter(`${role}:${compte.nom}`, 'connexion', `Connexion depuis ${ip || '?'}`, r ? r.id : null);
    return { jeton: this.jetonPour(role, compte), role, nom: compte.nom };
  }

  profil(acteur) {
    const g = this.base.reglages;
    const r = this.revendeurDe(acteur);
    return {
      role: acteur.role,
      nom: acteur.nom,
      version: VERSION,
      marque: g.marque,
      modules: g.modules,
      protocolesPermis: r ? r.protocoles : R.PROTOCOLES,
      revendeur: r ? this.vueRevendeur(r) : null,
      // Sous-revendeurs : l'onglet Revendeurs s'ouvre au revendeur qui peut en créer ou en a.
      peutCreerRevendeurs: r ? !!r.creerRevendeurs : true,
      sousRevendeurs: r ? this.base.sousRevendeursDe(r.id).length : this.base.d.revendeurs.length,
      testsHeuresMax: g.tests.heuresMax,
      // Hosts que l'on peut donner à un compte (le premier : celui par défaut),
      // si l'on peut en choisir un (hostLibre), et celui du revendeur.
      hosts: fiche.hostsServeur(g).map((h) => ({ hote: h.hote, nom: h.nom || '', defaut: !!h.defaut, type: h.type === 'relais' ? 'relais' : 'cdn' })),
      hostDefaut: g.cdn.hote || '',
      hostLibre: r ? !!r.hostLibre : true,
      hostRevendeur: r ? r.host || '' : '',
      // Robot Telegram : un revendeur s'y lie avec son propre code.
      telegram: r && g.telegram.jeton ? {
        robot: g.telegram.nom ? `@${g.telegram.nom}` : null,
        code: this.telegram.codeRevendeur(r),
        lie: (g.telegram.discussions || []).some((x) => x.revendeur === r.id),
      } : null,
      simulation: SIMULATION,
    };
  }

  changerMonMotDePasse(acteur, { ancien, nouveau }) {
    const compte = acteur.role === 'admin' ? this.base.admin(acteur.id) : this.base.revendeur(acteur.id);
    if (!compte) throw new ErreurCorridor('Compte introuvable.', 404);
    if (acteur.role !== 'root' && !verifierEmpreinte(ancien, compte.hash)) throw new ErreurCorridor('Mot de passe actuel incorrect.');
    if (String(nouveau || '').length < 8) throw new ErreurCorridor('Nouveau mot de passe : 8 caractères au moins.');
    compte.hash = empreinte(nouveau);
    compte.ver += 1; // ferme les autres sessions
    this.base.noter(this.qui(acteur), 'mot_de_passe', 'Mot de passe du panel changé', acteur.role === 'revendeur' ? compte.id : null);
    this.base.sauverMaintenant();
    return { jeton: this.jetonPour(acteur.role, compte) };
  }

  tableau(acteur) {
    const maintenant = Date.now();
    const r = this.revendeurDe(acteur);
    const comptes = r ? this.base.comptesDe(r.id) : this.base.d.comptes;
    const s = { total: comptes.length, actifs: 0, expires: 0, bloques: 0, tests: 0, enLigne: 0, connexions: 0, bientot: 0, data: 0 };
    for (const c of comptes) {
      const e = R.etatCompte(c, this.base, maintenant);
      if (e === 'actif') s.actifs += 1;
      else if (e === 'expire') s.expires += 1;
      else s.bloques += 1;
      if (c.test) s.tests += 1;
      const n = this.enLigneDe(c.nom);
      if (n) s.enLigne += 1;
      s.connexions += n;
      if (e === 'actif' && c.expire && c.expire - maintenant < 3 * JOUR) s.bientot += 1;
      s.data += c.utilise;
    }
    const journalRecent = this.base.d.journal.filter((j) => !r || j.rev === r.id).slice(-8).reverse();
    const res = { comptes: s, journal: journalRecent, maintenant };
    if (acteur.role !== 'revendeur') {
      res.systeme = {
        nom: systeme.nomSysteme(),
        ip: this.base.reglages.ip,
        domaine: this.base.reglages.domaine,
        version: VERSION,
        mesures: this.mesures.slice(-60),
        services: this.etatServices(),
        revendeurs: this.base.d.revendeurs.length,
        orphelins: this.orphelins.length,
      };
    } else {
      res.revendeur = this.vueRevendeur(r);
    }
    return res;
  }

  etatServices() {
    const m = this.base.reglages.modules;
    const noms = Object.keys(SERVICES).filter((s) => {
      const module = Object.keys(SERVICE_MODULE).find((k) => SERVICE_MODULE[k] === s);
      return !module || m[module];
    });
    const etats = systeme.etatServices(noms);
    return noms.map((n) => ({ nom: n, libelle: SERVICES[n], etat: etats[n] }));
  }

  listeComptes(acteur) {
    const maintenant = Date.now();
    const r = this.revendeurDe(acteur);
    const comptes = r ? this.base.comptesDe(r.id) : this.base.d.comptes;
    return { comptes: comptes.map((c) => this.vue(c, maintenant)).sort((a, b) => b.cree - a.cree) };
  }

  // --- Hosts ----------------------------------------------------------------

  // Adresse d'un host, validée : vide (ou « defaut ») et l'adresse du host par
  // défaut donnent un host vide, qui suit le host par défaut s'il change.
  hoteNormal(v, libelle = 'Host') {
    const s = String(v ?? '').trim();
    if (['', '-', 'defaut', 'défaut', 'default'].includes(s.toLowerCase())) return '';
    const h = R.adresseHost(s, libelle);
    return h === (this.base.reglages.cdn.hote || '') ? '' : h;
  }

  // Host d'un compte : celui demandé (un host du serveur ou son propre host),
  // sinon celui qu'il a déjà, sinon celui de son revendeur. Un revendeur dont
  // le host est imposé (hostLibre faux) ne peut pas en donner un autre.
  hostPour(acteur, voulu, { actuel = null, revendeur = null } = {}) {
    const r = this.revendeurDe(acteur);
    let h;
    if (voulu === undefined || voulu === null) {
      if (actuel !== null) return actuel;
      const rv = r || revendeur;
      h = rv ? this.hoteNormalSur(rv.host) : '';
    } else h = this.hoteNormal(voulu);
    if (r && !r.hostLibre && h !== this.hoteNormalSur(r.host)) {
      throw new ErreurCorridor(`Vos comptes restent sur ${r.host || 'le host par défaut'} : demandez à ${r.parent ? 'votre revendeur' : 'l\'administrateur'} pour en changer.`, 403);
    }
    return h;
  }

  // Un host déjà enregistré (sans le valider de nouveau).
  hoteNormalSur(h) {
    return h && h !== this.base.reglages.cdn.hote ? h : '';
  }

  // Host venu d'un autre serveur (déplacement de revendeurs) : un host mène à
  // un seul serveur, il n'est gardé que s'il est aussi dans la liste d'ici.
  hostConnu(h) {
    const a = typeof h === 'string' ? h : '';
    return a && fiche.hostsServeur(this.base.reglages).some((x) => x.hote === a && !x.defaut) ? a : '';
  }

  // Un compte ou un revendeur sur le host par défaut garde un host vide : il
  // suit le host par défaut quand son adresse change.
  normaliserHosts() {
    const d = this.base.reglages.cdn.hote;
    if (!d) return;
    for (const c of this.base.d.comptes) if (c.host === d) c.host = '';
    for (const r of this.base.d.revendeurs) if (r.host === d) r.host = '';
  }

  // Les hosts et leurs comptes : tous pour l'administrateur, les siens pour
  // un revendeur.
  listeHosts(acteur) {
    const g = this.base.reglages;
    const r = this.revendeurDe(acteur);
    const comptes = r ? this.base.comptesDe(r.id) : this.base.d.comptes;
    const maintenant = Date.now();
    const parHote = new Map();
    const ajouter = (h) => {
      if (!parHote.has(h.hote)) {
        const x = {
          hote: h.hote, nom: h.nom || '', defaut: !!h.defaut, propre: !!h.propre, type: h.type === 'relais' ? 'relais' : 'cdn', comptes: 0, actifs: 0, enLigne: 0,
        };
        if (!r) Object.assign(x, { connexion: h.connexion || '', sni: h.sni || '', payload: h.payload || '', revendeurs: 0 });
        parHote.set(h.hote, x);
      }
      return parHote.get(h.hote);
    };
    const serveur = fiche.hostsServeur(g);
    if (!r || r.hostLibre) serveur.forEach(ajouter);
    else {
      const sien = r.host || g.cdn.hote;
      const connu = serveur.find((h) => h.hote === sien);
      if (sien) ajouter(connu || { hote: sien, propre: true });
    }
    let sansHost = 0;
    for (const c of comptes) {
      const a = fiche.adresseHostDu(c, g);
      if (!a) {
        sansHost += 1;
        continue;
      }
      const x = ajouter({ hote: a, propre: true });
      x.comptes += 1;
      if (R.etatCompte(c, this.base, maintenant) === 'actif') x.actifs += 1;
      if (this.enLigneDe(c.nom)) x.enLigne += 1;
    }
    if (!r) {
      for (const rv of this.base.d.revendeurs) {
        const a = rv.host || g.cdn.hote;
        if (a) ajouter({ hote: a, propre: true }).revendeurs += 1;
      }
    }
    return {
      hosts: [...parHote.values()],
      sansHost,
      defaut: g.cdn.hote || '',
      libre: !r || !!r.hostLibre,
      hostRevendeur: r ? r.host || '' : '',
    };
  }

  // Ajouter ou modifier un host (administrateur). Le host par défaut est le
  // CDN (p.defaut). Changer l'adresse d'un host de la liste y emmène ses
  // comptes et ses revendeurs : utile quand une adresse ne passe plus.
  enregistrerHost(acteur, p) {
    const g = this.base.reglages;
    let deplaces = 0;
    let detail;
    if (p.defaut) {
      const n = R.host(p, { defaut: true });
      if (n.hote && g.hosts.some((h) => h.hote === n.hote)) {
        throw new ErreurCorridor(`${n.hote} est déjà dans la liste des hosts : retirez-le de la liste (ses comptes passent alors sur le host par défaut), puis donnez-le ici.`);
      }
      g.cdn = { ...g.cdn, ...n, payload: n.payload || reglagesParDefaut().cdn.payload };
      this.normaliserHosts();
      detail = `Host par défaut : ${n.hote || 'aucun'}`;
    } else {
      const n = R.host(p);
      if (n.hote === g.cdn.hote) throw new ErreurCorridor(`${n.hote} est déjà le host par défaut.`);
      const ancien = p.ancien ? R.adresseHost(p.ancien) : '';
      const i = ancien ? g.hosts.findIndex((h) => h.hote === ancien) : -1;
      if (ancien && i < 0) throw new ErreurCorridor('Host introuvable : rechargez la page.', 404);
      if (g.hosts.some((h, j) => h.hote === n.hote && j !== i)) throw new ErreurCorridor(`${n.hote} est déjà dans la liste.`);
      if (i < 0 && g.hosts.length >= 500) throw new ErreurCorridor('500 hosts au plus.');
      if (i >= 0) g.hosts[i] = n;
      else g.hosts.push(n);
      if (ancien && ancien !== n.hote) {
        for (const c of this.base.d.comptes) {
          if (c.host === ancien) {
            c.host = n.hote;
            deplaces += 1;
          }
        }
        for (const r of this.base.d.revendeurs) if (r.host === ancien) r.host = n.hote;
      }
      detail = i >= 0
        ? `Host ${ancien}${ancien !== n.hote ? ` devenu ${n.hote} (${deplaces} compte(s))` : ' modifié'}`
        : `Host ${n.hote} ajouté`;
    }
    this.base.noter(this.qui(acteur), 'hosts', detail);
    this.base.sauverMaintenant();
    return { reglages: g, deplaces, ...this.listeHosts(acteur) };
  }

  // Retirer un host de la liste : ses comptes et ses revendeurs passent sur
  // le host par défaut.
  supprimerHost(acteur, p) {
    const g = this.base.reglages;
    const hote = R.adresseHost(p.hote);
    const i = g.hosts.findIndex((h) => h.hote === hote);
    if (!hote || i < 0) throw new ErreurCorridor('Host introuvable (le host par défaut se vide dans son formulaire).', 404);
    g.hosts.splice(i, 1);
    let deplaces = 0;
    for (const c of this.base.d.comptes) {
      if (c.host === hote) {
        c.host = '';
        deplaces += 1;
      }
    }
    for (const r of this.base.d.revendeurs) if (r.host === hote) r.host = '';
    this.base.noter(this.qui(acteur), 'hosts', `Host ${hote} retiré : ${deplaces} compte(s) sur le host par défaut`);
    this.base.sauverMaintenant();
    return { reglages: g, deplaces, ...this.listeHosts(acteur) };
  }

  // Faire passer tous les comptes d'un host sur un autre (les siens pour un
  // revendeur qui peut choisir le host). L'administrateur peut y joindre les
  // revendeurs de ce host (leurs prochains comptes).
  deplacerHost(acteur, p) {
    const g = this.base.reglages;
    const r = this.revendeurDe(acteur);
    if (r && !r.hostLibre) throw new ErreurCorridor(`Vos comptes restent sur ${r.host || 'le host par défaut'}.`, 403);
    const de = R.adresseHost(p.de);
    if (!de) throw new ErreurCorridor('Choisissez le host à vider.');
    const vers = this.hostPour(acteur, p.vers === undefined ? '' : p.vers);
    if ((vers || g.cdn.hote) === de) throw new ErreurCorridor('Choisissez un autre host que celui à vider.');
    const comptes = r ? this.base.comptesDe(r.id) : this.base.d.comptes;
    let deplaces = 0;
    for (const c of comptes) {
      if (fiche.adresseHostDu(c, g) !== de) continue;
      c.host = vers;
      deplaces += 1;
    }
    let revendeurs = 0;
    if (!r && p.revendeurs) {
      for (const rv of this.base.d.revendeurs) {
        if ((rv.host || g.cdn.hote) !== de) continue;
        rv.host = vers;
        revendeurs += 1;
      }
    }
    this.base.noter(this.qui(acteur), 'hosts', `${deplaces} compte(s)${revendeurs ? ` et ${revendeurs} revendeur(s)` : ''} de ${de} vers ${vers || g.cdn.hote || 'le host par défaut'}`, r ? r.id : null);
    this.base.sauverMaintenant();
    return { deplaces, revendeurs, ...this.listeHosts(acteur) };
  }

  // Champs d'un compte à créer, validés.
  lireChamps(p, acteur, test) {
    const g = this.base.reglages;
    const r = this.revendeurDe(acteur);
    const permis = r ? r.protocoles : R.PROTOCOLES;
    const parDefaut = permis.filter((x) => x === 'ssh' || x === 'v2ray');
    const champs = {
      motDePasse: p.motDePasse ? R.motDePasse(p.motDePasse) : motDePasseAleatoire(8),
      appareils: R.appareils(p.appareils ?? 1),
      quotaOctets: R.quota(p.quotaGo),
      protocoles: R.protocoles(p.protocoles, parDefaut.length ? parDefaut : permis),
      note: R.texteCourt(p.note),
      test,
    };
    if (test) {
      champs.heures = R.entier(p.heures ?? 2, 1, g.tests.heuresMax, 'Durée du test (heures)');
      champs.jours = 0;
    } else {
      champs.jours = R.entier(p.jours ?? 30, 1, 3650, 'Durée (jours)');
      champs.heures = 0;
    }
    return champs;
  }

  creerCompte(acteur, p, test = false) {
    const g = this.base.reglages;
    let nom;
    if (p.nom) nom = R.nomCompte(p.nom);
    else {
      do nom = `${test ? 'test' : 'client'}${crypto.randomInt(1000, 9999)}`; while (this.base.compte(nom));
    }
    if (this.base.compte(nom)) throw new ErreurCorridor(`« ${nom} » existe déjà.`);
    if (systeme.existeSurLeSysteme(nom)) throw new ErreurCorridor(`« ${nom} » est déjà un compte du VPS : choisissez un autre nom.`);
    const champs = this.lireChamps(p, acteur, test);
    const r = this.revendeurDe(acteur);
    let revendeur = r ? r.id : null;
    if (acteur.role !== 'revendeur' && p.revendeur) {
      const rv = this.base.revendeur(p.revendeur);
      if (!rv) throw new ErreurCorridor('Revendeur introuvable.');
      revendeur = rv.id;
    }
    if (r) R.verifierPasDeplace(r, this.base);
    else if (revendeur && R.deplacement(this.base.revendeur(revendeur), this.base)) {
      throw new ErreurCorridor('Ce revendeur est passé sur un autre serveur : annulez son déplacement (Serveur → Maintenance) pour lui créer des comptes ici.');
    }
    if (r) R.verifierRevendeur(r, this.base, champs);
    if (champs.protocoles.includes('zivpn') && !udp.motDePasseZivpnLibre(this.base, nom, champs.motDePasse)) {
      throw new ErreurCorridor('Ce mot de passe sert déjà à un autre compte ZiVPN : choisissez-en un autre.');
    }
    const host = this.hostPour(acteur, p.host, { revendeur: revendeur ? this.base.revendeur(revendeur) : null });
    const maintenant = Date.now();
    const c = {
      nom,
      motDePasse: champs.motDePasse,
      uuid: crypto.randomUUID(),
      lien: nouveauLien(),
      host,
      revendeur,
      cree: maintenant,
      expire: R.finDepuis(maintenant, champs.jours, champs.heures),
      appareils: champs.appareils,
      quotaOctets: champs.quotaOctets,
      utilise: 0,
      protocoles: champs.protocoles,
      bloque: false,
      test,
      note: champs.note,
    };
    systeme.creerUtilisateur(c.nom, c.motDePasse, c.expire);
    this.uids = systeme.utilisateursCorridor();
    this.ombre.set(c.nom, { verrouille: false, expireJour: systeme.jourSecurite(c.expire) });
    this.base.ajouterCompte(c);
    this.base.noter(this.qui(acteur), test ? 'test_cree' : 'compte_cree',
      `« ${c.nom} » créé : ${test ? `${champs.heures} h` : `${champs.jours} j`}, ${c.appareils ? `${c.appareils} appareil(s)` : 'appareils illimités'}, data ${c.quotaOctets ? formatOctets(c.quotaOctets) : 'illimitée'}${c.host ? `, host ${c.host}` : ''}`, revendeur);
    this.planifierSynchro();
    return { compte: this.vue(c), fiche: fiche.construire(c, g) };
  }

  creerMultiples(acteur, p) {
    const prefixe = String(p.prefixe || '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_-]{1,20}$/.test(prefixe)) throw new ErreurCorridor('Préfixe : 2 à 21 caractères, minuscules et chiffres, une lettre au début.');
    const nombre = R.entier(p.nombre, 1, 200, 'Nombre de comptes');
    const crees = [];
    const erreurs = [];
    let i = 1;
    while (crees.length < nombre && i < nombre + 1000) {
      const nom = `${prefixe}${i}`;
      i += 1;
      if (this.base.compte(nom) || systeme.existeSurLeSysteme(nom)) continue;
      try {
        crees.push(this.creerCompte(acteur, { ...p, nom, motDePasse: p.motDePasse || undefined }));
      } catch (e) {
        erreurs.push(e.message);
        break; // limite du revendeur atteinte, par exemple
      }
    }
    return {
      crees: crees.map((x) => x.compte),
      texte: crees.map((x) => x.fiche.texte).join('\n\n'),
      erreurs,
    };
  }

  modifierCompte(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    const r = this.revendeurDe(acteur);
    const nouveau = {
      appareils: p.appareils !== undefined ? R.appareils(p.appareils) : c.appareils,
      quotaOctets: p.quotaGo !== undefined ? R.quota(p.quotaGo) : c.quotaOctets,
      protocoles: p.protocoles !== undefined ? R.protocoles(p.protocoles) : c.protocoles,
    };
    if (r) R.verifierRevendeur(r, this.base, nouveau, c);
    // Fin du compte : « dans N jours » ou une date précise, pour l'administrateur
    // comme pour le revendeur (dans sa durée maximale par compte).
    let fin = null;
    if (p.finJours !== undefined && p.finJours !== null && p.finJours !== '') {
      fin = Date.now() + R.entier(p.finJours, 1, 3650, 'Fin dans (jours)') * JOUR;
    } else if (p.expire !== undefined && p.expire !== null && p.expire !== '') {
      fin = Number(p.expire);
      if (!Number.isFinite(fin) || fin < 0) throw new ErreurCorridor('Date de fin invalide.');
    }
    if (fin !== null && r) R.verifierFinCompte(r, fin);
    // Revendeur déplacé : la fin peut avancer, pas reculer.
    if (fin !== null && r && fin > (c.expire || 0)) R.verifierPasDeplace(r, this.base, 'prolonger');
    const mdp = p.motDePasse ? R.motDePasse(p.motDePasse) : null;
    const zivpn = nouveau.protocoles.includes('zivpn');
    if (zivpn && !udp.motDePasseZivpnLibre(this.base, c.nom, mdp || c.motDePasse)) {
      throw new ErreurCorridor('Ce mot de passe sert déjà à un autre compte ZiVPN : choisissez-en un autre.');
    }
    const host = this.hostPour(acteur, p.host, { actuel: c.host || '' });
    const changes = [];
    if (host !== (c.host || '')) {
      c.host = host;
      changes.push(`host ${host || 'par défaut'}`);
    }
    if (mdp && mdp !== c.motDePasse) {
      systeme.changerMotsDePasse([{ nom: c.nom, motDePasse: mdp }]);
      const o = this.ombre.get(c.nom);
      if (o) o.verrouille = false; // chpasswd a retiré le verrou : appliquerEtats le remet si besoin
      c.motDePasse = mdp;
      changes.push('mot de passe');
    }
    if (nouveau.appareils !== c.appareils) changes.push(nouveau.appareils ? `${nouveau.appareils} appareil(s)` : 'appareils illimités');
    if (nouveau.quotaOctets !== c.quotaOctets) changes.push(`data ${nouveau.quotaOctets ? formatOctets(nouveau.quotaOctets) : 'illimitée'}`);
    if (nouveau.protocoles.join() !== c.protocoles.join()) changes.push(`protocoles ${nouveau.protocoles.join(', ')}`);
    Object.assign(c, nouveau);
    if (p.note !== undefined) c.note = R.texteCourt(p.note);
    if (fin !== null && fin !== c.expire) {
      c.expire = fin;
      changes.push(`fin le ${dateFr(fin)}`);
    }
    if (acteur.role !== 'revendeur') {
      if (p.revendeur !== undefined) {
        const rv = p.revendeur ? this.base.revendeur(p.revendeur) : null;
        if (p.revendeur && !rv) throw new ErreurCorridor('Revendeur introuvable.');
        c.revendeur = rv ? rv.id : null;
        changes.push(rv ? `confié à ${rv.nom}` : 'repris par l\'administrateur');
      }
    }
    this.base.noter(this.qui(acteur), 'compte_modifie', `« ${c.nom} » : ${changes.join(', ') || 'note'}`, c.revendeur);
    this.planifierSynchro();
    return { compte: this.vue(c) };
  }

  prolongerCompte(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    const jours = R.entier(p.jours, 1, 3650, 'Jours à ajouter');
    const r = this.revendeurDe(acteur);
    if (r) R.verifierPasDeplace(r, this.base, 'prolonger');
    if (r) R.verifierRevendeur(r, this.base, { appareils: c.appareils, quotaOctets: c.quotaOctets, protocoles: c.protocoles, jours }, c);
    const depart = Math.max(Date.now(), c.expire || 0);
    c.expire = depart + jours * JOUR;
    c.test = false; // un test prolongé devient un compte normal
    this.base.noter(this.qui(acteur), 'compte_prolonge', `« ${c.nom} » : +${jours} j, fin le ${dateFr(c.expire)}`, c.revendeur);
    this.planifierSynchro();
    return { compte: this.vue(c) };
  }

  bloquerCompte(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    c.bloque = !!p.bloque;
    this.base.noter(this.qui(acteur), c.bloque ? 'compte_bloque' : 'compte_debloque', `« ${c.nom} » ${c.bloque ? 'bloqué' : 'débloqué'}`, c.revendeur);
    this.appliquerEtats();
    this.planifierSynchro();
    return { compte: this.vue(c) };
  }

  remettreAZero(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    c.utilise = 0;
    this.base.noter(this.qui(acteur), 'compte_data_zero', `Data de « ${c.nom} » remise à zéro`, c.revendeur);
    this.planifierSynchro();
    return { compte: this.vue(c) };
  }

  supprimerCompte(c, qui) {
    if (c.revendeur) {
      const r = this.base.revendeur(c.revendeur);
      if (r) r.consommeSupprimes = (r.consommeSupprimes || 0) + c.utilise;
    }
    systeme.supprimerUtilisateur(c.nom, this.uids.get(c.nom));
    this.uids.delete(c.nom);
    this.ombre.delete(c.nom);
    this.sessions.delete(c.nom);
    this.v2rayVu.delete(c.nom);
    this.v2rayIps.delete(c.nom);
    this.historique.oublier(c.nom); // un nouveau compte du même nom repart de rien
    this.base.retirerCompte(c.nom);
    if (qui !== 'systeme') this.base.noter(qui, 'compte_supprime', `« ${c.nom} » supprimé`, c.revendeur);
  }

  supprimerComptes(acteur, p) {
    const noms = [].concat(p.noms || p.nom || []);
    if (!noms.length) throw new ErreurCorridor('Aucun compte choisi.');
    const faits = [];
    for (const nom of noms) {
      const c = this.compteGerable(acteur, nom);
      this.supprimerCompte(c, this.qui(acteur));
      faits.push(c.nom);
    }
    this.planifierSynchro();
    return { supprimes: faits };
  }

  supprimerExpires(acteur) {
    const maintenant = Date.now();
    const r = this.revendeurDe(acteur);
    const liste = (r ? this.base.comptesDe(r.id) : this.base.d.comptes)
      .filter((c) => R.etatCompte(c, this.base, maintenant) === 'expire');
    for (const c of liste) this.supprimerCompte(c, this.qui(acteur));
    this.planifierSynchro();
    return { supprimes: liste.map((c) => c.nom) };
  }

  ficheCompte(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    return { compte: this.vue(c), fiche: fiche.construire(c, this.base.reglages) };
  }

  // --- Alertes sur le téléphone du client (notifications web) -------------

  sujetVapid() {
    const g = this.base.reglages;
    return g.email ? `mailto:${g.email}` : `https://${g.domaine || g.ip || 'localhost'}`;
  }

  // Texte d'une alerte, dans la langue du navigateur du client.
  messageAlerte(type, c, en) {
    const g = this.base.reglages;
    const T = (fr, anglais) => (en ? anglais : fr);
    const o = (x) => formatOctets(x).replace(' Go', en ? ' GB' : ' Go').replace(' Mo', en ? ' MB' : ' Mo').replace(' Ko', en ? ' KB' : ' Ko');
    const restant = c.quotaOctets ? Math.max(0, c.quotaOctets - c.utilise) : null;
    const contact = g.marque.contact ? `\n📞 ${g.marque.contact}` : '';
    const m = {
      palier: {
        titre: T(`📦 ${o(c.utilise)} utilisés`, `📦 ${o(c.utilise)} used`),
        corps: restant !== null
          ? T(`Il vous reste ${o(restant)} sur ${o(c.quotaOctets)}.`, `${o(restant)} left out of ${o(c.quotaOctets)}.`)
          : T('Votre data est illimitée.', 'Your data is unlimited.'),
      },
      q80: {
        titre: T('⚠️ Plus que 20 % de votre data', '⚠️ Less than 20% of your data left'),
        corps: T(`Il vous reste ${o(restant || 0)}. Pensez à recharger.`, `${o(restant || 0)} left. Remember to top up.`) + contact,
      },
      q100: {
        titre: T('⛔ Data épuisée', '⛔ Data used up'),
        corps: T('Votre forfait est terminé : contactez votre vendeur pour recharger.', 'Your plan is used up: contact your seller to top up.') + contact,
      },
      fin: {
        titre: T('⏰ Votre compte se termine bientôt', '⏰ Your account ends soon'),
        corps: T(`Fin le ${dateFr(c.expire)} : contactez votre vendeur pour prolonger.`, `Ends on ${dateFr(c.expire)}: contact your seller to renew.`) + contact,
      },
      expire: {
        titre: T('⛔ Compte expiré', '⛔ Account expired'),
        corps: T('Contactez votre vendeur pour le prolonger.', 'Contact your seller to renew it.') + contact,
      },
      bienvenue: {
        titre: T('🔔 Alertes activées', '🔔 Alerts on'),
        corps: T(`Vous serez prévenu tous les ${g.alertes.palierMo} Mo, quand votre data baisse et avant la fin de votre compte.`,
          `You will be told every ${g.alertes.palierMo} MB, when your data runs low and before your account ends.`),
      },
      test: {
        titre: T('🔔 Essai d\'alerte', '🔔 Test alert'),
        corps: T(`Les alertes de ${g.marque.nom} marchent sur ce téléphone.`, `${g.marque.nom} alerts work on this phone.`),
      },
    }[type];
    return { ...m, titre: `${g.marque.nom} · ${m.titre}`, url: fiche.lienSuivi(c, g), tag: `corridor-${c.nom}-${type}` };
  }

  // Envoie une alerte à tous les téléphones abonnés du compte ; oublie ceux
  // que le service ne connaît plus. Rend { envoyes, echecs }.
  async notifier(c, type) {
    const abonnements = (c.alertes || []).slice();
    let envoyes = 0;
    for (const a of abonnements) {
      const urgence = ['q100', 'expire', 'q80', 'fin'].includes(type) ? 'high' : 'normal';
      const r = await push.envoyer(a, this.messageAlerte(type, c, a.langue === 'en'), this.sujetVapid(), { urgence });
      if (r.ok) envoyes += 1;
      if (r.perime) {
        c.alertes = (c.alertes || []).filter((x) => x.endpoint !== a.endpoint);
        this.base.marquer();
      }
    }
    return { envoyes, echecs: abonnements.length - envoyes };
  }

  // Au tour de l'agent : chaque palier de data franchi (500 Mo par défaut),
  // 80 % et 100 % du forfait, fin dans les prochaines heures, fin passée.
  // Une alerte à la fois par compte (la plus importante), jamais deux fois.
  alerter(maintenant) {
    const g = this.base.reglages.alertes;
    if (!g.actif) return;
    const palier = Math.max(50, Number(g.palierMo) || 500) * 1024 * 1024;
    for (const c of this.base.d.comptes) {
      if (!c.alertes || !c.alertes.length) continue;
      const e = c.alertesEtat || (c.alertesEtat = {});
      const avant = JSON.stringify(e);
      const types = [];
      const n = Math.floor(c.utilise / palier);
      if (e.palier === undefined || n < e.palier) e.palier = n; // abonnement neuf ou data remise à zéro
      else if (n > e.palier) {
        e.palier = n;
        types.push('palier');
      }
      if (c.quotaOctets) {
        const part = c.utilise / c.quotaOctets;
        if (part < 0.8) e.q80 = false;
        if (part < 1) e.q100 = false;
        if (part >= 1 && !e.q100) {
          e.q100 = true;
          e.q80 = true;
          types.push('q100');
        } else if (g.quota80 && part >= 0.8 && !e.q80) {
          e.q80 = true;
          types.push('q80');
        }
      }
      if (c.expire) {
        const reste = c.expire - maintenant;
        if (reste <= 0 && e.expire !== c.expire) {
          e.expire = c.expire;
          e.fin = c.expire;
          types.push('expire');
        } else if (reste > 0 && reste <= (g.finAvantHeures || 24) * HEURE && e.fin !== c.expire) {
          e.fin = c.expire;
          types.push('fin');
        }
      }
      if (JSON.stringify(e) !== avant) this.base.marquer();
      const ordre = ['q100', 'expire', 'q80', 'fin', 'palier'];
      const type = ordre.find((t) => types.includes(t));
      if (type) this.notifier(c, type).catch((err) => journal.alerte('alerte :', err.message));
    }
  }

  compteDuLien(lien) {
    const l = String(lien || '');
    const c = /^[A-Za-z0-9_-]{16,64}$/.test(l) ? this.base.compteParLien(l) : null;
    if (!c) throw new ErreurCorridor('Lien inconnu ou remplacé : demandez le nouveau lien à votre vendeur.', 404);
    return c;
  }

  // Depuis la page de suivi : ce téléphone recevra les alertes du compte.
  async abonner(p) {
    const c = this.compteDuLien(p.lien);
    if (!this.base.reglages.alertes.actif) throw new ErreurCorridor('Les alertes ne sont pas activées sur ce serveur.', 403);
    const a = p.abonnement;
    if (!push.abonnementValide(a)) throw new ErreurCorridor('Abonnement aux notifications invalide.');
    const nouveau = { endpoint: a.endpoint, keys: { p256dh: a.keys.p256dh, auth: a.keys.auth }, langue: p.langue === 'en' ? 'en' : 'fr', cree: Date.now() };
    c.alertes = (c.alertes || []).filter((x) => x.endpoint !== a.endpoint);
    c.alertes.push(nouveau);
    if (c.alertes.length > 5) c.alertes.splice(0, c.alertes.length - 5); // 5 téléphones au plus
    c.alertesEtat = c.alertesEtat || {};
    this.base.noter('systeme', 'alertes', `« ${c.nom} » a activé les alertes (${c.alertes.length} téléphone(s))`, c.revendeur);
    this.base.sauverMaintenant();
    const r = await push.envoyer(nouveau, this.messageAlerte('bienvenue', c, nouveau.langue === 'en'), this.sujetVapid(), { urgence: 'normal' });
    return { ok: true, envoye: r.ok };
  }

  desabonner(p) {
    const c = this.compteDuLien(p.lien);
    const avant = (c.alertes || []).length;
    c.alertes = (c.alertes || []).filter((x) => x.endpoint !== String(p.endpoint || ''));
    if (c.alertes.length !== avant) this.base.marquer();
    return { ok: true };
  }

  async alerteTest(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    if (!(c.alertes || []).length) {
      throw new ErreurCorridor(`« ${c.nom} » n'a pas activé les alertes : il doit ouvrir son lien de suivi et appuyer sur « Activer les alertes ».`);
    }
    const r = await this.notifier(c, 'test');
    this.base.noter(this.qui(acteur), 'alerte_test', `Alerte d'essai envoyée à « ${c.nom} » : ${r.envoyes} reçue(s), ${r.echecs} échec(s)`, c.revendeur);
    return r;
  }

  // Le lien de suivi a circulé : un nouveau, l'ancien ne marche plus.
  remplacerLien(acteur, p) {
    const c = this.compteGerable(acteur, p.nom);
    c.lien = nouveauLien();
    c.alertes = []; // un inconnu a pu s'abonner avec l'ancien lien
    this.base.noter(this.qui(acteur), 'lien_remplace', `Nouveau lien de suivi pour « ${c.nom} » (alertes à réactiver)`, c.revendeur);
    this.base.marquer();
    return { compte: this.vue(c), fiche: fiche.construire(c, this.base.reglages) };
  }

  // Page publique du client (/c/<jeton>) : son état et sa consommation,
  // sans connexion au panel. Ni mot de passe, ni liens, ni identifiant V2Ray.
  suivi(p) {
    const lien = String(p.lien || '');
    const c = /^[A-Za-z0-9_-]{16,64}$/.test(lien) ? this.base.compteParLien(lien) : null;
    const g = this.base.reglages;
    if (!c) throw new ErreurCorridor('Lien inconnu ou remplacé : demandez le nouveau lien à votre vendeur.', 404);
    const v = this.vue(c);
    return {
      nom: v.nom,
      etat: v.etat,
      libelleEtat: v.libelleEtat,
      test: v.test,
      cree: v.cree,
      expire: v.expire,
      resteMs: v.expire ? Math.max(0, v.expire - Date.now()) : null,
      appareils: v.appareils,
      enLigne: v.enLigne,
      quotaOctets: v.quotaOctets,
      utilise: v.utilise,
      restant: v.quotaOctets ? Math.max(0, v.quotaOctets - v.utilise) : null,
      protocoles: v.protocoles,
      marque: { nom: g.marque.nom, contact: g.marque.contact, message: g.marque.message },
      alertes: { actif: !!g.alertes.actif, cle: g.alertes.actif ? push.clesVapid().publique : null, palierMo: g.alertes.palierMo },
      // Quand la data a été utilisée : par heure (48 h) et par jour (30 j).
      historique: this.historique.vue(c.nom, Date.now(), g.fuseau),
      maintenant: Date.now(),
    };
  }

  // --- Revendeurs -----------------------------------------------------------

  nomPanel(nom) {
    const n = String(nom || '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(n)) throw new ErreurCorridor('Nom : 3 à 32 caractères (minuscules, chiffres, . - _).');
    if (this.base.adminParNom(n) || this.base.revendeurParNom(n)) throw new ErreurCorridor(`« ${n} » existe déjà.`);
    return n;
  }

  lireRevendeur(p, ancien = {}) {
    const val = (k, f, defaut) => (p[k] !== undefined ? f(p[k]) : (ancien[k] !== undefined ? ancien[k] : defaut));
    const r = {
      limiteComptes: val('limiteComptes', (v) => R.entier(v, 1, 100000, 'Nombre de comptes'), 10),
      limiteAppareils: val('limiteAppareils', (v) => (v === '' || v === null || Number(v) === 0 ? null : R.entier(v, 1, 1000000, 'Appareils')), null),
      dureeMaxJours: val('dureeMaxJours', (v) => (v === '' || v === null || Number(v) === 0 ? null : R.entier(v, 1, 3650, 'Durée maximale')), null),
      protocoles: val('protocoles', (v) => R.protocoles(v), ['ssh', 'v2ray']),
      tests: val('tests', (v) => !!v, true),
      creerRevendeurs: val('creerRevendeurs', (v) => !!v, true),
      // Host de ses nouveaux comptes, et s'il peut en choisir un autre.
      host: val('host', (v) => this.hoteNormal(v, 'Host du revendeur'), ''),
      hostLibre: val('hostLibre', (v) => !!v, true),
      note: val('note', (v) => R.texteCourt(v, 300), ''),
    };
    if (p.quotaGo !== undefined) r.quotaOctets = R.quota(p.quotaGo);
    else r.quotaOctets = ancien.quotaOctets !== undefined ? ancien.quotaOctets : null;
    return r;
  }

  // L'administrateur voit tous les revendeurs ; un revendeur, ses sous-revendeurs.
  listeRevendeurs(acteur) {
    const parent = acteur ? this.revendeurDe(acteur) : null;
    const liste = parent ? this.base.sousRevendeursDe(parent.id) : this.base.d.revendeurs;
    return { revendeurs: liste.map((r) => this.vueRevendeur(r)) };
  }

  // Le journal d'une action sur un sous-revendeur va aussi à son parent.
  revJournal(acteur, r) {
    const parent = this.revendeurDe(acteur);
    return parent ? parent.id : r.id;
  }

  creerRevendeur(acteur, p) {
    const parent = this.revendeurDe(acteur);
    if (parent && !parent.creerRevendeurs) {
      throw new ErreurCorridor(`Vous ne pouvez pas créer de revendeurs : demandez-le à ${parent.parent ? 'votre revendeur' : 'l\'administrateur'}.`, 403);
    }
    if (parent) R.verifierPasDeplace(parent, this.base);
    const nom = this.nomPanel(p.nom);
    const mdp = String(p.motDePasse || '') || motDePasseAleatoire(10);
    if (mdp.length < 6) throw new ErreurCorridor('Mot de passe du revendeur : 6 caractères au moins.');
    const jours = p.jours === '' || p.jours === undefined || p.jours === null || Number(p.jours) === 0 ? null : R.entier(p.jours, 1, 3650, 'Validité (jours)');
    // Un sous-revendeur ne crée pas d'autres revendeurs, sauf si son parent le lui permet.
    const limites = this.lireRevendeur(p, parent
      ? {
        creerRevendeurs: false,
        tests: !!parent.tests,
        protocoles: parent.protocoles.slice(),
        dureeMaxJours: parent.dureeMaxJours || null,
        host: this.hoteNormalSur(parent.host),
        hostLibre: !!parent.hostLibre,
      }
      : {});
    const expire = jours ? Date.now() + jours * JOUR : null;
    if (parent) R.verifierSousRevendeur(parent, this.base, { ...limites, expire });
    const r = {
      id: this.base.nouvelId(),
      nom,
      hash: empreinte(mdp),
      ver: 1,
      bloque: false,
      expire,
      consommeSupprimes: 0,
      cree: Date.now(),
      parent: parent ? parent.id : null,
      ...limites,
    };
    this.base.d.revendeurs.push(r);
    this.base.noter(this.qui(acteur), 'revendeur_cree',
      `${parent ? 'Sous-revendeur' : 'Revendeur'} « ${nom} » : ${r.limiteComptes} compte(s), ${jours ? `${jours} j` : 'sans fin'}`, this.revJournal(acteur, r));
    this.base.sauverMaintenant();
    return { revendeur: this.vueRevendeur(r), motDePasse: mdp };
  }

  revendeurParId(id) {
    const r = this.base.revendeur(id);
    if (!r) throw new ErreurCorridor('Revendeur introuvable.', 404);
    return r;
  }

  // Le revendeur que l'acteur peut gérer : tous pour l'administrateur, ses
  // sous-revendeurs directs pour un revendeur.
  revendeurGerable(acteur, id) {
    const r = this.revendeurParId(id);
    const parent = this.revendeurDe(acteur);
    if (parent && r.parent !== parent.id) throw new ErreurCorridor('Revendeur introuvable.', 404);
    return r;
  }

  modifierRevendeur(acteur, p) {
    const r = this.revendeurGerable(acteur, p.id);
    const parent = this.revendeurDe(acteur);
    const limites = this.lireRevendeur(p, r);
    let expire = r.expire || null;
    if (p.finJours !== undefined && p.finJours !== null && p.finJours !== '') {
      expire = Date.now() + R.entier(p.finJours, 1, 3650, 'Fin dans (jours)') * JOUR;
    } else if (p.expire !== undefined) {
      expire = p.expire === null || p.expire === '' ? null : Number(p.expire);
      if (expire !== null && (!Number.isFinite(expire) || expire < 0)) throw new ErreurCorridor('Date de fin invalide.');
    }
    if (parent) R.verifierSousRevendeur(parent, this.base, { ...limites, expire }, r);
    if (p.motDePasse && String(p.motDePasse).length < 6) throw new ErreurCorridor('Mot de passe : 6 caractères au moins.');
    Object.assign(r, limites);
    r.expire = expire;
    if (p.motDePasse) {
      r.hash = empreinte(p.motDePasse);
      r.ver += 1;
    }
    this.base.noter(this.qui(acteur), 'revendeur_modifie', `Revendeur « ${r.nom} » modifié${p.motDePasse ? ' (mot de passe changé)' : ''}`, this.revJournal(acteur, r));
    this.base.marquer();
    this.planifierSynchro();
    return { revendeur: this.vueRevendeur(r) };
  }

  prolongerRevendeur(acteur, p) {
    const r = this.revendeurGerable(acteur, p.id);
    const jours = R.entier(p.jours, 1, 3650, 'Jours');
    const expire = Math.max(Date.now(), r.expire || Date.now()) + jours * JOUR;
    const parent = this.revendeurDe(acteur);
    if (parent) R.verifierSousRevendeur(parent, this.base, { ...r, expire }, r);
    r.expire = expire;
    this.base.noter(this.qui(acteur), 'revendeur_prolonge', `Revendeur « ${r.nom} » : +${jours} j (fin le ${dateFr(r.expire)})`, this.revJournal(acteur, r));
    this.base.marquer();
    this.planifierSynchro();
    return { revendeur: this.vueRevendeur(r) };
  }

  bloquerRevendeur(acteur, p) {
    const r = this.revendeurGerable(acteur, p.id);
    r.bloque = !!p.bloque;
    if (r.bloque) r.ver += 1; // le revendeur bloqué est déconnecté
    this.base.noter(this.qui(acteur), r.bloque ? 'revendeur_bloque' : 'revendeur_debloque',
      `Revendeur « ${r.nom} » ${r.bloque ? 'bloqué : ses comptes sont coupés' : 'débloqué : ses comptes reviennent'}`, this.revJournal(acteur, r));
    this.base.marquer();
    this.appliquerEtats();
    this.planifierSynchro();
    return { revendeur: this.vueRevendeur(r) };
  }

  supprimerRevendeur(acteur, p) {
    const r = this.revendeurGerable(acteur, p.id);
    // Ses comptes et ses sous-revendeurs reviennent à celui qui l'a créé
    // (l'administrateur pour un revendeur de premier niveau).
    const parent = r.parent ? this.base.revendeur(r.parent) : null;
    const comptes = this.base.comptesDe(r.id);
    if (p.avecComptes) for (const c of comptes) this.supprimerCompte(c, this.qui(acteur));
    else for (const c of comptes) c.revendeur = parent ? parent.id : null;
    for (const x of this.base.sousRevendeursDe(r.id)) x.parent = parent ? parent.id : null;
    // La data déjà consommée reste engagée chez le parent.
    if (parent) parent.consommeSupprimes = (parent.consommeSupprimes || 0) + (r.consommeSupprimes || 0);
    this.base.d.revendeurs = this.base.d.revendeurs.filter((x) => x.id !== r.id);
    // Ses discussions Telegram ne commandent plus rien.
    this.base.reglages.telegram.discussions = (this.base.reglages.telegram.discussions || []).filter((x) => x.revendeur !== r.id);
    this.base.noter(this.qui(acteur), 'revendeur_supprime',
      `Revendeur « ${r.nom} » supprimé, ${comptes.length} compte(s) ${p.avecComptes ? 'supprimé(s)' : `repris par ${parent ? parent.nom : 'l\'administrateur'}`}`, parent ? parent.id : null);
    this.base.sauverMaintenant();
    this.planifierSynchro();
    return { ok: true };
  }

  // --- Déplacement de revendeurs vers un autre serveur -----------------------
  //
  // Sur l'ancien serveur, les revendeurs cochés (et tous leurs sous-revendeurs)
  // ne créent plus rien, mais leurs comptes en cours continuent jusqu'à leur
  // fin (même adresse, même CDN pour les clients). Le fichier rendu les recrée
  // sur le nouveau serveur : mêmes noms, mots de passe et limites. Avec
  // « avecComptes », il emporte aussi une copie de leurs comptes en cours :
  // le client marche alors des deux côtés (ancienne payload ici, nouvelle
  // fiche là-bas), chaque serveur comptant sa data à part.

  // Les revendeurs choisis et leurs sous-revendeurs, parents d'abord.
  avecSousRevendeurs(ids) {
    const choisis = [];
    const vus = new Set();
    const file = ids.map(Number);
    while (file.length) {
      const id = file.shift();
      if (vus.has(id)) continue;
      vus.add(id);
      const r = this.revendeurParId(id);
      choisis.push(r);
      for (const x of this.base.sousRevendeursDe(r.id)) file.push(x.id);
    }
    return choisis;
  }

  // Les comptes pas encore finis de ces revendeurs.
  comptesEnCours(liste, maintenant = Date.now()) {
    return liste.flatMap((r) => this.base.comptesDe(r.id).filter((c) => !c.expire || c.expire > maintenant));
  }

  fichierRevendeurs(liste, avecComptes = false) {
    const g = this.base.reglages;
    const maintenant = Date.now();
    const noms = new Map(liste.map((r) => [r.id, r.nom]));
    const comptes = avecComptes
      ? this.comptesEnCours(liste, maintenant).map((c) => ({
        nom: c.nom,
        motDePasse: c.motDePasse,
        uuid: c.uuid,
        revendeur: noms.get(c.revendeur),
        cree: c.cree || null,
        expire: c.expire || null,
        appareils: c.appareils,
        quotaOctets: c.quotaOctets || null,
        utilise: c.utilise || 0,
        protocoles: c.protocoles,
        bloque: !!c.bloque,
        test: !!c.test,
        host: c.host || '',
        note: c.note || '',
      }))
      : [];
    return {
      comptes,
      corridor: 'revendeurs',
      format: 1,
      depuis: g.domaine || g.ip || '',
      le: maintenant,
      revendeurs: liste.map((r) => {
        const parent = r.parent ? this.base.revendeur(r.parent) : null;
        return {
          nom: r.nom,
          hash: r.hash,
          parent: parent ? parent.nom : null,
          bloque: !!r.bloque,
          expire: r.expire || null,
          limiteComptes: r.limiteComptes,
          limiteAppareils: r.limiteAppareils || null,
          quotaOctets: r.quotaOctets || null,
          dureeMaxJours: r.dureeMaxJours || null,
          protocoles: r.protocoles,
          tests: !!r.tests,
          creerRevendeurs: !!r.creerRevendeurs,
          host: r.host || '',
          hostLibre: !!r.hostLibre,
          note: r.note || '',
          cree: r.cree || null,
          enCours: this.base.comptesDe(r.id).filter((c) => !c.expire || c.expire > maintenant).length,
        };
      }),
    };
  }

  deplacerRevendeurs(acteur, p) {
    const ids = Array.isArray(p.ids) ? p.ids : [];
    if (!ids.length) throw new ErreurCorridor('Aucun revendeur coché.');
    const liste = this.avecSousRevendeurs(ids);
    const vers = R.texteCourt(p.vers, 200);
    const le = Date.now();
    for (const r of liste) r.deplace = { vers, le };
    const avecComptes = !!p.avecComptes;
    const enCours = this.comptesEnCours(liste, le).length;
    this.base.noter(this.qui(acteur), 'revendeurs_deplaces',
      `${liste.length} revendeur(s) passé(s) sur un autre serveur${vers ? ` (${vers})` : ''} : ${liste.map((r) => r.nom).join(', ')} ; ${enCours} compte(s) en cours restent ici jusqu'à leur fin${avecComptes ? ' (copiés dans le fichier)' : ''}`);
    this.base.sauverMaintenant();
    return {
      nom: `revendeurs-deplaces-${new Date(le).toISOString().slice(0, 10)}.json`,
      contenu: JSON.stringify(this.fichierRevendeurs(liste, avecComptes), null, 1),
      revendeurs: liste.length,
      enCours,
      avecComptes,
    };
  }

  annulerDeplacement(acteur, p) {
    const ids = Array.isArray(p.ids) ? p.ids : [];
    if (!ids.length) throw new ErreurCorridor('Aucun revendeur coché.');
    const liste = this.avecSousRevendeurs(ids).filter((r) => r.deplace);
    for (const r of liste) delete r.deplace;
    this.base.noter(this.qui(acteur), 'revendeurs_ramenes', `Déplacement annulé : ${liste.map((r) => r.nom).join(', ') || 'aucun'}`);
    this.base.sauverMaintenant();
    return { revendeurs: liste.length };
  }

  // Sur le nouveau serveur : un fichier de déplacement, ou une sauvegarde
  // complète de CORRIDOR (ses revendeurs, et leurs comptes en cours).
  lireFichierRevendeurs(contenu) {
    let d;
    try {
      d = typeof contenu === 'string' ? JSON.parse(contenu) : contenu;
    } catch {
      throw new ErreurCorridor('Fichier illisible : ce n\'est pas un fichier de CORRIDOR.');
    }
    if (!d || !Array.isArray(d.revendeurs)) throw new ErreurCorridor('Ce fichier ne contient pas de revendeurs de CORRIDOR.');
    if (d.corridor === 'revendeurs') {
      return { source: String(d.depuis || ''), deplacement: true, revendeurs: d.revendeurs, comptes: Array.isArray(d.comptes) ? d.comptes : [] };
    }
    const maintenant = Date.now();
    const noms = new Map(d.revendeurs.map((r) => [Number(r.id), r.nom]));
    const enCours = (Array.isArray(d.comptes) ? d.comptes : []).filter((c) => c.revendeur && (!c.expire || c.expire > maintenant));
    const g = d.reglages || {};
    return {
      source: String(g.domaine || g.ip || ''),
      deplacement: false,
      revendeurs: d.revendeurs.map((r) => ({
        ...r,
        parent: r.parent ? noms.get(Number(r.parent)) || null : null,
        enCours: enCours.filter((c) => c.revendeur === r.id).length,
      })),
      comptes: enCours.map((c) => ({ ...c, revendeur: noms.get(Number(c.revendeur)) || null })),
    };
  }

  // Ce qui empêche de recréer ce revendeur ici (null : rien). Un revendeur
  // déjà présent n'est pas refusé : seuls ses comptes viennent alors.
  refusRevendeur(x) {
    const nom = String((x && x.nom) || '').toLowerCase();
    if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(nom)) return 'nom invalide';
    if (this.base.revendeurParNom(nom)) return null;
    if (!String(x.hash || '').startsWith('scrypt$')) return 'mot de passe absent';
    if (this.base.adminParNom(nom)) return 'nom d\'un administrateur ici';
    return null;
  }

  refusCompteRecu(x) {
    try {
      R.nomCompte(x.nom);
      R.motDePasse(x.motDePasse);
    } catch (e) {
      return e.message;
    }
    if (this.base.compte(x.nom)) return 'déjà sur ce serveur';
    if (systeme.existeSurLeSysteme(x.nom)) return 'compte du VPS';
    if (x.expire && Number(x.expire) <= Date.now()) return 'déjà fini';
    return null;
  }

  apercuRevendeurs(acteur, p) {
    if (!p.contenu) throw new ErreurCorridor('Fichier vide.');
    const f = this.lireFichierRevendeurs(p.contenu);
    if (!f.revendeurs.length) throw new ErreurCorridor('Aucun revendeur dans ce fichier.');
    return {
      source: f.source,
      deplacement: f.deplacement,
      comptes: f.comptes.length,
      revendeurs: f.revendeurs.map((x) => {
        const leurs = f.comptes.filter((c) => c.revendeur === x.nom);
        return {
          nom: String(x.nom || ''),
          parent: x.parent || null,
          enCours: Number(x.enCours) || 0,
          comptes: leurs.length,
          comptesPossibles: leurs.filter((c) => !this.refusCompteRecu(c)).length,
          existe: !!this.base.revendeurParNom(String(x.nom || '').toLowerCase()),
          expire: Number(x.expire) || null,
          limiteComptes: Number(x.limiteComptes) || 0,
          bloque: !!x.bloque,
          refus: this.refusRevendeur(x),
        };
      }),
    };
  }

  // Copie des comptes en cours (même nom, mot de passe, UUID, fin et data).
  recevoirComptes(liste, r) {
    const crees = [];
    for (const x of liste) {
      const rv = this.base.revendeurParNom(String(x.revendeur || '').toLowerCase());
      const refus = rv ? this.refusCompteRecu(x) : `revendeur « ${x.revendeur} » absent`;
      if (refus) {
        r.comptesIgnores.push(`${x.nom} (${refus})`);
        continue;
      }
      try {
        let protocoles = R.protocoles(x.protocoles);
        if (protocoles.includes('zivpn') && !udp.motDePasseZivpnLibre(this.base, x.nom, x.motDePasse)) {
          protocoles = protocoles.filter((v) => v !== 'zivpn');
          if (!protocoles.length) protocoles = ['ssh'];
          r.comptesIgnores.push(`${x.nom} (reçu sans ZiVPN : mot de passe déjà pris ici)`);
        }
        const uuidLibre = /^[0-9a-f-]{36}$/i.test(String(x.uuid || '')) && !this.base.d.comptes.some((c) => c.uuid === x.uuid);
        const expire = Number(x.expire);
        const quota = Number(x.quotaOctets);
        const c = {
          nom: String(x.nom),
          motDePasse: String(x.motDePasse),
          uuid: uuidLibre ? String(x.uuid) : crypto.randomUUID(),
          lien: nouveauLien(),
          revendeur: rv.id,
          cree: Number(x.cree) || Date.now(),
          expire: Number.isFinite(expire) && expire > 0 ? expire : null,
          appareils: R.appareils(x.appareils ?? 1),
          quotaOctets: Number.isFinite(quota) && quota > 0 ? quota : null,
          utilise: Math.max(0, Number(x.utilise) || 0),
          protocoles,
          bloque: !!x.bloque,
          test: !!x.test,
          host: this.hostConnu(x.host),
          note: R.texteCourt(x.note),
        };
        systeme.creerUtilisateur(c.nom, c.motDePasse, c.expire, { motDePasseApres: true });
        this.base.ajouterCompte(c);
        crees.push(c);
      } catch (e) {
        r.comptesIgnores.push(`${x.nom} (${e.message})`);
      }
    }
    try {
      systeme.changerMotsDePasse(crees);
    } catch (e) {
      r.comptesIgnores.push(`mots de passe : ${e.message}`);
    }
    if (crees.length) {
      this.uids = systeme.utilisateursCorridor();
      this.ombre = systeme.ombre([...this.uids.keys()]);
    }
    r.comptes = crees.length;
  }

  recevoirRevendeurs(acteur, p) {
    if (!p.contenu) throw new ErreurCorridor('Fichier vide.');
    const f = this.lireFichierRevendeurs(p.contenu);
    const voulus = new Set((Array.isArray(p.noms) ? p.noms : []).map(String));
    if (!voulus.size) throw new ErreurCorridor('Aucun revendeur coché.');
    // Les parents d'abord, pour y rattacher leurs sous-revendeurs.
    const parNom = new Map(f.revendeurs.map((x) => [x.nom, x]));
    const profondeur = (x, n = 0) => (x.parent && parNom.has(x.parent) && n < 20 ? profondeur(parNom.get(x.parent), n + 1) : n);
    const liste = f.revendeurs.filter((x) => voulus.has(String(x.nom))).sort((a, b) => profondeur(a) - profondeur(b));
    const r = { recus: [], dejaLa: [], seuls: [], ignores: [], comptes: 0, comptesIgnores: [] };
    for (const x of liste) {
      const refus = this.refusRevendeur(x);
      if (refus) {
        r.ignores.push(`${x.nom} (${refus})`);
        continue;
      }
      if (this.base.revendeurParNom(String(x.nom).toLowerCase())) {
        r.dejaLa.push(String(x.nom).toLowerCase());
        continue;
      }
      try {
        const nom = String(x.nom).toLowerCase();
        const limites = this.lireRevendeur({ ...x, host: this.hostConnu(x.host) }, {});
        const quota = Number(x.quotaOctets);
        limites.quotaOctets = Number.isFinite(quota) && quota > 0 ? quota : null;
        const parent = x.parent ? this.base.revendeurParNom(String(x.parent).toLowerCase()) : null;
        const expire = Number(x.expire);
        this.base.d.revendeurs.push({
          id: this.base.nouvelId(),
          nom,
          hash: String(x.hash),
          ver: 1,
          bloque: !!x.bloque,
          expire: Number.isFinite(expire) && expire > 0 ? expire : null,
          consommeSupprimes: 0,
          cree: Number(x.cree) || Date.now(),
          parent: parent ? parent.id : null,
          ...limites,
        });
        r.recus.push(nom);
        if (x.parent && !parent) r.seuls.push(`${nom} (sans « ${x.parent} » : rattaché à l'administrateur)`);
      } catch (e) {
        r.ignores.push(`${x.nom} (${e.message})`);
      }
    }
    // Les comptes des revendeurs cochés (reçus maintenant ou déjà là).
    if (p.avecComptes) {
      const leurs = new Set([...r.recus, ...r.dejaLa]);
      this.recevoirComptes(f.comptes.filter((c) => leurs.has(String(c.revendeur || '').toLowerCase())), r);
    }
    this.base.noter(this.qui(acteur), 'revendeurs_recus',
      `${r.recus.length} revendeur(s) reçu(s)${f.source ? ` de ${f.source}` : ''} : ${r.recus.join(', ') || 'aucun'}${r.ignores.length ? ` ; ${r.ignores.length} ignoré(s)` : ''}${p.avecComptes ? ` ; ${r.comptes} compte(s) copié(s)${r.comptesIgnores.length ? `, ${r.comptesIgnores.length} remarque(s)` : ''}` : ''}`);
    this.base.sauverMaintenant();
    if (r.comptes) {
      this.appliquerEtats();
      this.planifierSynchro();
    }
    return r;
  }

  // --- Administrateurs ------------------------------------------------------

  listeAdmins() {
    return { admins: this.base.d.admins.map((a) => ({ id: a.id, nom: a.nom, cree: a.cree })) };
  }

  creerAdmin(acteur, p) {
    const nom = this.nomPanel(p.nom);
    if (String(p.motDePasse || '').length < 8) throw new ErreurCorridor('Mot de passe : 8 caractères au moins.');
    const a = { id: this.base.nouvelId(), nom, hash: empreinte(p.motDePasse), ver: 1, cree: Date.now() };
    this.base.d.admins.push(a);
    this.base.noter(this.qui(acteur), 'admin_cree', `Administrateur « ${nom} » créé`);
    this.base.sauverMaintenant();
    return { admin: { id: a.id, nom } };
  }

  supprimerAdmin(acteur, p) {
    const a = this.base.admin(p.id);
    if (!a) throw new ErreurCorridor('Administrateur introuvable.', 404);
    if (a.id === acteur.id) throw new ErreurCorridor('Vous ne pouvez pas supprimer votre propre compte.');
    if (this.base.d.admins.length < 2) throw new ErreurCorridor('Il faut garder au moins un administrateur.');
    this.base.d.admins = this.base.d.admins.filter((x) => x.id !== a.id);
    this.base.noter(this.qui(acteur), 'admin_supprime', `Administrateur « ${a.nom} » supprimé`);
    this.base.sauverMaintenant();
    return { ok: true };
  }

  // Depuis le menu (root) : nouveau mot de passe pour un administrateur.
  motDePasseAdmin(acteur, p) {
    const a = this.base.adminParNom(String(p.nom || 'admin').toLowerCase()) || this.base.d.admins[0];
    const mdp = p.motDePasse || motDePasseAleatoire(12);
    if (mdp.length < 8) throw new ErreurCorridor('Mot de passe : 8 caractères au moins.');
    a.hash = empreinte(mdp);
    a.ver += 1;
    this.base.noter('root', 'admin_mot_de_passe', `Mot de passe de « ${a.nom} » changé depuis le terminal`);
    this.base.sauverMaintenant();
    return { nom: a.nom, motDePasse: mdp };
  }

  // --- Réglages -------------------------------------------------------------

  lireReglages() {
    const g = this.base.reglages;
    return {
      reglages: g,
      certificat: this.etatCertificat(),
      modulesInstalles: { zivpn: udp.installe('zivpn'), udpCustom: udp.installe('udpCustom') },
      travaux: this.travaux,
      telegram: { etat: this.telegram.etat, code: this.telegram.code() },
      defaut: reglagesParDefaut(),
    };
  }

  async modifierReglages(acteur, p) {
    const g = this.base.reglages;
    const n = completer(g, JSON.parse(JSON.stringify(p.reglages || {})));
    const avertissements = [];
    // Validation.
    const port = (v, l) => R.entier(v, 1, 65535, l);
    n.ports.ssh = port(n.ports.ssh, 'Port SSH');
    n.ports.panel = port(n.ports.panel, 'Port du panel');
    n.ports.udpgw = port(n.ports.udpgw, 'Port UDPGW');
    n.ports.http = [].concat(n.ports.http).map((v) => port(v, 'Port HTTP')).filter((v, i, a) => a.indexOf(v) === i);
    n.ports.tls = [].concat(n.ports.tls).map((v) => port(v, 'Port SSL')).filter((v, i, a) => a.indexOf(v) === i);
    if (!n.ports.http.length && !n.ports.tls.length) throw new ErreurCorridor('Gardez au moins un port HTTP ou SSL.');
    const publics = [...n.ports.http, ...n.ports.tls, n.ports.panel];
    if (new Set(publics).size !== publics.length) throw new ErreurCorridor('Un même port est donné deux fois (HTTP, SSL, panel).');
    const internes = Object.values(PORTS_INTERNES);
    for (const x of publics) if (internes.includes(x) || x === n.ports.ssh) throw new ErreurCorridor(`Le port ${x} est réservé.`);
    n.domaine = String(n.domaine || '').trim().toLowerCase();
    if (n.domaine && !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(n.domaine)) throw new ErreurCorridor('Nom de domaine invalide (exemple : vpn.mondomaine.com).');
    // Host par défaut (le CDN). Les autres hosts ne changent que par les
    // actions hosts.* : une page restée ouverte ne les remet pas en arrière.
    const cdn = R.host(n.cdn, { defaut: true });
    n.cdn = { ...cdn, payload: cdn.payload || reglagesParDefaut().cdn.payload };
    n.hosts = g.hosts;
    if (n.cdn.hote && n.hosts.some((h) => h.hote === n.cdn.hote)) {
      throw new ErreurCorridor(`${n.cdn.hote} est déjà dans la liste des hosts : retirez-le de la liste, puis donnez-le comme host par défaut.`);
    }
    n.ip = String(n.ip || '').trim();
    if (n.ip && !/^\d{1,3}(\.\d{1,3}){3}$/.test(n.ip)) throw new ErreurCorridor('IP invalide.');
    n.email = String(n.email || '').trim();
    if (n.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(n.email)) throw new ErreurCorridor('Adresse e-mail invalide.');
    if (!['101', '200'].includes(String(n.reponse.code))) throw new ErreurCorridor('Réponse du proxy : 101 ou 200.');
    n.reponse.code = String(n.reponse.code);
    n.reponse.texte = R.texteCourt(n.reponse.texte, 120);
    for (const k of ['vless', 'vmess', 'trojan']) {
      if (!/^\/[A-Za-z0-9_\-/]{1,60}$/.test(n.v2ray[k])) throw new ErreurCorridor(`Chemin ${k} invalide (exemple : /${k}).`);
    }
    if (new Set([n.v2ray.vless, n.v2ray.vmess, n.v2ray.trojan]).size !== 3) throw new ErreurCorridor('Les trois chemins V2Ray doivent être différents.');
    if (!['aucune', 'statique', 'dynamique'].includes(n.banniere.mode)) throw new ErreurCorridor('Bannière : aucune, statique ou dynamique.');
    n.banniere.texte = String(n.banniere.texte || '').slice(0, 4000);
    n.marque.nom = R.texteCourt(n.marque.nom, 40) || 'CORRIDOR';
    n.marque.contact = R.texteCourt(n.marque.contact, 120);
    n.marque.message = R.texteCourt(n.marque.message, 200);
    n.sitesBloques = [].concat(n.sitesBloques || []).map((s) => String(s).trim().toLowerCase()).filter((s) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s));
    // Le jeton est cherché dans ce qui est collé : caractères invisibles du
    // copier-coller, ou tout le message de @BotFather, sont tolérés.
    const brutTg = String(n.telegram.jeton || '').replace(/[​-‏‪-‮⁠-⁯﻿]/g, '');
    const trouveTg = /(?<![0-9])([0-9]{5,15}:[A-Za-z0-9_-]{30,60})(?![A-Za-z0-9_-])/.exec(brutTg);
    if (brutTg.trim() && !trouveTg) throw new ErreurCorridor('Jeton Telegram introuvable dans ce qui est collé : copiez la ligne du type 123456789:AAE… que donne @BotFather.');
    n.telegram.jeton = trouveTg ? trouveTg[1] : '';
    if (n.telegram.jeton && n.telegram.jeton !== g.telegram.jeton && !SIMULATION) {
      try {
        const moi = await require('./telegram').appel(n.telegram.jeton, 'getMe', {});
        avertissements.push(`Robot Telegram @${moi.username} prêt : envoyez-lui « /lier ${this.telegram.code()} ».`);
      } catch (e) {
        throw new ErreurCorridor(`Telegram refuse ce jeton (${e.message}) : recopiez-le depuis @BotFather.`);
      }
    }
    n.telegram.discussions = Array.isArray(n.telegram.discussions) ? n.telegram.discussions : [];
    n.antiRobots.actif = !!n.antiRobots.actif;
    n.antiRobots.essais = R.entier(n.antiRobots.essais, 3, 100, 'Échecs avant blocage');
    n.antiRobots.minutes = R.entier(n.antiRobots.minutes, 1, 1440, 'Fenêtre des échecs (minutes)');
    n.antiRobots.dureeMinutes = R.entier(n.antiRobots.dureeMinutes, 5, 1440, 'Durée du blocage (minutes)');
    n.antiRobots.exceptions = [].concat(n.antiRobots.exceptions || []).map((x) => String(x).trim()).filter((x) => ipValide(x));
    n.alertes.actif = !!n.alertes.actif;
    n.alertes.quota80 = !!n.alertes.quota80;
    n.alertes.palierMo = R.entier(n.alertes.palierMo, 50, 100000, 'Palier des alertes (Mo)');
    n.alertes.finAvantHeures = R.entier(n.alertes.finAvantHeures, 1, 240, 'Alerte avant la fin (heures)');
    n.tests.heuresMax = R.entier(n.tests.heuresMax, 1, 720, 'Durée maximale des tests');
    n.tests.supprimerALaFin = !!n.tests.supprimerALaFin;
    n.expires.supprimerApresJours = R.entier(n.expires.supprimerApresJours, 0, 3650, 'Suppression des expirés');
    if (n.redemarrage.heure && !/^([01]\d|2[0-3]):[0-5]\d$/.test(n.redemarrage.heure)) throw new ErreurCorridor('Heure du redémarrage : HH:MM (exemple 04:30), ou vide.');
    for (const k of Object.keys(n.modules)) n.modules[k] = !!n.modules[k];
    n.antiTorrent = !!n.antiTorrent;
    n.fuseau = String(n.fuseau || '').trim() || 'Africa/Douala';
    if (!fuseauValide(n.fuseau)) throw new ErreurCorridor('Fuseau horaire inconnu (exemple : Africa/Douala).');
    for (const m of ['zivpn', 'udpCustom']) {
      if (n.modules[m] && !g.modules[m] && !udp.installe(m)) {
        avertissements.push(`${m === 'zivpn' ? 'ZiVPN' : 'UDP Custom'} n'est pas encore installé : bouton « Installer » dans Modules.`);
      }
    }
    if (n.domaine && n.domaine !== g.domaine && !SIMULATION) {
      try {
        const ips = (await dns.lookup(n.domaine, { all: true, family: 4 })).map((x) => x.address);
        if (!ips.includes(n.ip || g.ip)) avertissements.push(`${n.domaine} pointe vers ${ips.join(', ')}, pas vers ce VPS (${n.ip || g.ip}). Normal derrière Cloudflare (nuage orange) ; sinon, corrigez le DNS.`);
      } catch {
        avertissements.push(`${n.domaine} ne se résout pas encore (DNS) : vérifiez l'enregistrement A.`);
      }
    }
    const portPanelChange = n.ports.panel !== g.ports.panel;
    this.base.d.reglages = n;
    this.normaliserHosts();
    this.base.noter(this.qui(acteur), 'reglages', 'Réglages du serveur modifiés');
    this.base.sauverMaintenant();
    const erreurs = this.toutAppliquer();
    this.telegram.appliquer();
    if (portPanelChange && !SIMULATION) {
      setTimeout(() => executer('systemctl', ['restart', 'corridor-panel']), 1500);
      avertissements.push(`Le panel passe sur le port ${n.ports.panel} : rouvrez-le à cette adresse.`);
    }
    return { reglages: n, avertissements, erreurs };
  }

  // --- Certificat Let's Encrypt -------------------------------------------

  etatCertificat() {
    const f = path.join(CHEMINS.tls, 'corridor.crt');
    if (SIMULATION) return { type: 'auto-signé', fin: null, domaine: '' };
    const r = executer('openssl', ['x509', '-in', f, '-noout', '-enddate', '-issuer', '-subject'], { silencieux: true });
    if (r.code !== 0) return { type: 'absent', fin: null };
    const fin = /notAfter=(.+)/.exec(r.sortie);
    const emetteur = /issuer=(.+)/.exec(r.sortie);
    const sujet = /subject=.*CN\s*=\s*([^,\n]+)/.exec(r.sortie);
    return {
      // Le certificat de secours d'install.sh porte « O = CORRIDOR ».
      type: emetteur && !/O\s*=\s*CORRIDOR/i.test(emetteur[1]) ? 'Let\'s Encrypt' : 'auto-signé',
      fin: fin ? Date.parse(fin[1]) : null,
      domaine: sujet ? sujet[1].trim() : '',
    };
  }

  obtenirCertificat(acteur) {
    const g = this.base.reglages;
    if (!g.domaine) throw new ErreurCorridor('Réglez d\'abord le nom de domaine (Serveur > Domaine).');
    if (!g.ports.http.includes(80)) throw new ErreurCorridor('Let\'s Encrypt vérifie par le port 80 : gardez 80 dans les ports HTTP.');
    if (this.travaux.certificat && this.travaux.certificat.etat === 'en cours') return { travail: this.travaux.certificat };
    this.travaux.certificat = { etat: 'en cours', message: `Demande pour ${g.domaine}…`, debut: Date.now() };
    const args = ['certonly', '--webroot', '-w', CHEMINS.acme, '-d', g.domaine, '--non-interactive', '--agree-tos',
      '--keep-until-expiring', '--deploy-hook', '/usr/local/bin/corridor certificat-installer'];
    if (g.email) args.push('-m', g.email);
    else args.push('--register-unsafely-without-email');
    assurerDossier(path.join(CHEMINS.acme, '.well-known', 'acme-challenge'), 0o755);
    this.base.noter(this.qui(acteur), 'certificat', `Certificat Let's Encrypt demandé pour ${g.domaine}`);
    executerAsync('certbot', args, { delai: 240000 }).then((r) => {
      if (r.code === 0) {
        try {
          this.installerCertificat();
          this.travaux.certificat = { etat: 'fait', message: `Certificat de ${g.domaine} en place, renouvelé tout seul.`, fin: Date.now() };
        } catch (e) {
          this.travaux.certificat = { etat: 'erreur', message: e.message, fin: Date.now() };
        }
      } else {
        const detail = (r.erreur || r.sortie).split('\n').filter((l) => /error|Detail|problem|Type/i.test(l)).slice(-4).join(' ');
        this.travaux.certificat = { etat: 'erreur', message: `certbot a échoué : ${detail || `code ${r.code}`}`, fin: Date.now() };
      }
      this.base.noter('systeme', 'certificat', this.travaux.certificat.message);
    });
    return { travail: this.travaux.certificat };
  }

  // Copie le certificat de certbot là où HAProxy et le panel le lisent.
  installerCertificat() {
    const d = this.base.reglages.domaine;
    const dossier = `/etc/letsencrypt/live/${d}`;
    if (SIMULATION) return { ok: true };
    if (!d || !fs.existsSync(`${dossier}/fullchain.pem`)) throw new ErreurCorridor('Certificat introuvable chez certbot.');
    const crt = fs.readFileSync(`${dossier}/fullchain.pem`, 'utf8');
    const cle = fs.readFileSync(`${dossier}/privkey.pem`, 'utf8');
    ecrireAtomique(path.join(CHEMINS.tls, 'corridor.crt'), crt, 0o644);
    ecrireAtomique(path.join(CHEMINS.tls, 'corridor.key'), cle, 0o640);
    ecrireAtomique(haproxy.PEM, crt + cle, 0o600);
    executer('chgrp', ['corridor-web', path.join(CHEMINS.tls, 'corridor.key')], { silencieux: true });
    executer('systemctl', ['reload-or-restart', 'haproxy']);
    return { ok: true };
  }

  // --- Modules UDP (installation par install.sh, empreintes fixées) -------

  installerModule(acteur, p) {
    const module = p.module === 'zivpn' ? 'zivpn' : p.module === 'udpCustom' ? 'udp-custom' : null;
    if (!module) throw new ErreurCorridor('Module inconnu.');
    const cle = `module_${p.module}`;
    if (this.travaux[cle] && this.travaux[cle].etat === 'en cours') return { travail: this.travaux[cle] };
    this.travaux[cle] = { etat: 'en cours', message: `Installation de ${module}…`, debut: Date.now() };
    this.base.noter(this.qui(acteur), 'module', `Installation de ${module} demandée`);
    executerAsync('bash', [path.join(CHEMINS.opt, 'install.sh'), '--module', module], { delai: 300000 }).then((r) => {
      this.travaux[cle] = r.code === 0
        ? { etat: 'fait', message: `${module} installé.`, fin: Date.now() }
        : { etat: 'erreur', message: (r.erreur || r.sortie).trim().split('\n').slice(-3).join(' '), fin: Date.now() };
      if (r.code === 0) {
        this.base.reglages.modules[p.module] = true;
        this.base.sauverMaintenant();
        this.toutAppliquer();
      }
      this.base.noter('systeme', 'module', this.travaux[cle].message);
    });
    return { travail: this.travaux[cle] };
  }

  // --- Services -------------------------------------------------------------

  redemarrerService(acteur, p) {
    if (!SERVICES[p.nom] || p.nom === 'corridor-agent') throw new ErreurCorridor('Service inconnu.');
    this.base.noter(this.qui(acteur), 'service', `Service ${p.nom} redémarré`);
    if (p.nom === 'corridor-panel') {
      setTimeout(() => executer('systemctl', ['restart', 'corridor-panel']), 800);
      return { ok: true };
    }
    executer('systemctl', ['restart', p.nom === 'ssh' ? 'ssh' : p.nom]);
    return { services: this.etatServices() };
  }

  // --- Journal, sauvegardes, import ----------------------------------------

  lireJournal(acteur, p) {
    const r = this.revendeurDe(acteur);
    const limite = Math.min(Number(p.limite) || 300, 3000);
    return { journal: this.base.d.journal.filter((j) => !r || j.rev === r.id).slice(-limite).reverse() };
  }

  exporter(acteur) {
    this.base.noter(this.qui(acteur), 'sauvegarde', 'Sauvegarde téléchargée');
    return { nom: `corridor-${new Date().toISOString().slice(0, 10)}.json`, contenu: JSON.stringify(this.base.d, null, 1) };
  }

  importer(acteur, p) {
    let d;
    try {
      d = typeof p.contenu === 'string' ? JSON.parse(p.contenu) : p.contenu;
    } catch {
      throw new ErreurCorridor('Fichier illisible : ce n\'est pas une sauvegarde de CORRIDOR.');
    }
    if (!d || !Array.isArray(d.comptes) || !Array.isArray(d.admins) || !d.admins.length) {
      throw new ErreurCorridor('Ce fichier n\'est pas une sauvegarde de CORRIDOR (comptes ou administrateurs absents).');
    }
    for (const c of d.comptes) {
      R.nomCompte(c.nom);
      R.motDePasse(c.motDePasse);
    }
    const avant = JSON.stringify(this.base.d);
    ecrireAtomique(path.join(CHEMINS.sauvegardes, `avant-restauration-${Date.now()}.json`), avant, 0o600);
    // L'adresse du VPS reste celle de celui-ci (la sauvegarde vient souvent
    // d'un autre VPS).
    const ip = this.base.reglages.ip;
    this.base.remplacer(d);
    this.base.reglages.ip = ip;
    this.base.noter(this.qui(acteur), 'restauration', `Sauvegarde restaurée : ${d.comptes.length} compte(s), ${(d.revendeurs || []).length} revendeur(s)`);
    this.base.sauverMaintenant();
    this.reconcilier(true);
    this.toutAppliquer();
    return { comptes: d.comptes.length, revendeurs: (d.revendeurs || []).length };
  }

  // Le contenu à importer : envoyé par le panel, ou le fichier de NOVA déjà
  // déposé sur ce VPS (/root/nova-export.txt ou /root/nova/users.db).
  contenuNova(p) {
    if (p.surLeVps) {
      const f = nova.lireSurLeVps();
      if (!f) throw new ErreurCorridor(`Aucun fichier de NOVA sur ce VPS (${nova.SUR_LE_VPS.export} ou ${nova.SUR_LE_VPS.usersDb}).`, 404);
      return f;
    }
    if (!p.contenu) throw new ErreurCorridor('Fichier vide.');
    return { source: 'fichier envoyé', contenu: p.contenu };
  }

  // Pourquoi un compte de NOVA ne peut pas venir (ou null s'il peut).
  refusNova(l) {
    try {
      R.nomCompte(l.nom);
      R.motDePasse(l.motDePasse);
    } catch (e) {
      return e.message;
    }
    if (this.base.compte(l.nom)) return 'déjà dans CORRIDOR';
    if (systeme.existeSurLeSysteme(l.nom)) return 'compte du VPS';
    return null;
  }

  // La liste des comptes du fichier, pour cocher ceux à importer (sans les
  // mots de passe).
  apercuNova(acteur, p) {
    const { source, contenu } = this.contenuNova(p);
    const maintenant = Date.now();
    const comptes = nova.lignes(contenu).map((l) => ({
      nom: l.nom,
      expire: l.expire,
      expire_deja: !!(l.expire && l.expire <= maintenant),
      appareils: l.appareils,
      quotaOctets: l.quotaOctets,
      utilise: l.utilise,
      refus: this.refusNova(l),
    }));
    if (!comptes.length) throw new ErreurCorridor('Aucun compte dans ce fichier.');
    return { source, comptes };
  }

  // Fichier de NOVA : seuls les noms de p.noms sont importés (tous si absent).
  // Les noms gardent leurs majuscules ; data déjà consommée reprise ; mots de
  // passe donnés à chpasswd en une fois.
  importerNova(acteur, p) {
    const { contenu } = this.contenuNova(p);
    const voulus = Array.isArray(p.noms) ? new Set(p.noms.map(String)) : null;
    const lignes = nova.lignes(contenu).filter((l) => !voulus || voulus.has(l.nom));
    if (!lignes.length) throw new ErreurCorridor(voulus ? 'Aucun compte coché.' : 'Fichier vide.');
    const r = { importes: [], ignores: [], expires: 0, dataReprise: 0 };
    const revendeur = p.revendeur ? this.revendeurParId(p.revendeur).id : null;
    const crees = [];
    for (const l of lignes) {
      const refus = this.refusNova(l);
      if (refus) {
        r.ignores.push(`${l.nom} (${refus})`);
        continue;
      }
      try {
        // Sans date (champ vide) ou « Never » : sans fin, comme chez NOVA.
        const expire = l.expire || Date.now() + 3650 * JOUR;
        const c = {
          nom: l.nom,
          motDePasse: l.motDePasse,
          uuid: crypto.randomUUID(),
          lien: nouveauLien(),
          revendeur,
          cree: Date.now(),
          expire,
          appareils: l.appareils,
          quotaOctets: l.quotaOctets,
          utilise: l.utilise,
          protocoles: ['ssh', 'v2ray', 'udp'],
          bloque: false,
          test: false,
          note: 'importé de NOVA',
        };
        systeme.creerUtilisateur(c.nom, c.motDePasse, c.expire, { motDePasseApres: true });
        this.base.ajouterCompte(c);
        crees.push(c);
        r.importes.push(c.nom);
        if (expire <= Date.now()) r.expires += 1;
        if (c.utilise) r.dataReprise += 1;
      } catch (e) {
        r.ignores.push(`${l.nom} (${e.message})`);
      }
    }
    try {
      systeme.changerMotsDePasse(crees);
    } catch (e) {
      r.ignores.push(`mots de passe : ${e.message}`);
    }
    this.uids = systeme.utilisateursCorridor();
    this.ombre = systeme.ombre([...this.uids.keys()]);
    this.base.noter(this.qui(acteur), 'import_nova', `Import NOVA : ${r.importes.length} compte(s) (${r.expires} déjà expiré(s), data reprise pour ${r.dataReprise}), ${r.ignores.length} ignoré(s)`, revendeur);
    this.base.sauverMaintenant();
    this.appliquerEtats();
    this.planifierSynchro();
    return r;
  }

  supprimerOrphelins(acteur) {
    const liste = this.orphelins.slice();
    for (const nom of liste) systeme.supprimerUtilisateur(nom, this.uids.get(nom));
    this.base.noter(this.qui(acteur), 'orphelins', `${liste.length} compte(s) Linux orphelin(s) supprimé(s)`);
    this.reconcilier();
    return { supprimes: liste };
  }

  // --- Aiguillage des demandes ----------------------------------------------

  async traiter(demande, depuisPanel) {
    const { action, params = {} } = demande;
    if (action === 'connexion') {
      if (!depuisPanel) throw new ErreurCorridor('Inutile depuis le terminal.');
      return this.connexion({ ...params, ip: demande.ip });
    }
    // Page publique du client : son état, et ses alertes sur son téléphone.
    if (action === 'suivi') return this.suivi(params);
    if (action === 'suivi.abonner') return this.abonner(params);
    if (action === 'suivi.desabonner') return this.desabonner(params);
    const acteur = depuisPanel ? this.verifierJeton(demande.jeton) : { role: 'root', id: 0, nom: 'root' };
    const def = ACTIONS[action];
    if (!def) throw new ErreurCorridor(`Action inconnue : ${action}`, 404);
    if (def.role === 'admin' && acteur.role === 'revendeur') throw new ErreurCorridor('Réservé à l\'administrateur.', 403);
    if (def.role === 'root' && acteur.role !== 'root') throw new ErreurCorridor('Seulement depuis le terminal du VPS.', 403);
    const resultat = await def.f.call(this, acteur, params);
    if (this.base.sale) this.base.sauverMaintenant();
    return resultat;
  }

  ecouter() {
    const servir = (chemin, depuisPanel) => {
      if (process.platform !== 'win32') {
        try { fs.unlinkSync(chemin); } catch { /* absent */ }
        assurerDossier(path.dirname(chemin), 0o750);
      }
      const serveur = net.createServer((s) => {
        let tampon = '';
        s.setEncoding('utf8');
        s.setTimeout(30000, () => s.destroy());
        s.on('error', () => {});
        s.on('data', async (d) => {
          tampon += d;
          if (tampon.length > 32 * 1024 * 1024) return s.destroy();
          const fin = tampon.indexOf('\n');
          if (fin < 0) return;
          const ligne = tampon.slice(0, fin);
          tampon = '';
          let reponse;
          try {
            const demande = JSON.parse(ligne);
            reponse = { ok: true, resultat: await this.traiter(demande, depuisPanel) };
          } catch (e) {
            if (!(e instanceof ErreurCorridor)) journal.erreur(e.stack || e.message);
            reponse = { ok: false, code: e.code || 500, erreur: e instanceof ErreurCorridor ? e.message : `Erreur interne : ${e.message}` };
          }
          s.end(`${JSON.stringify(reponse)}\n`);
        });
      });
      serveur.listen(chemin, () => {
        if (SIMULATION || process.platform === 'win32') return;
        if (depuisPanel) {
          const gid = gidDe('corridor-web');
          fs.chownSync(chemin, 0, gid);
          fs.chmodSync(chemin, 0o660);
          fs.chownSync(path.dirname(chemin), 0, gid);
          fs.chmodSync(path.dirname(chemin), 0o750);
        } else {
          fs.chmodSync(chemin, 0o600);
        }
      });
      serveur.on('error', (e) => {
        journal.erreur(`socket ${chemin} :`, e.message);
        process.exit(1);
      });
    };
    servir(CHEMINS.socketAgent, false);
    servir(CHEMINS.socketPanel, true);
  }
}

function gidDe(groupe) {
  for (const l of fs.readFileSync('/etc/group', 'utf8').split('\n')) {
    const c = l.split(':');
    if (c[0] === groupe) return Number(c[2]);
  }
  return 0;
}

// Les actions permises, et qui peut les demander. « tous » : administrateur
// ou revendeur (un revendeur ne voit que ses comptes).
const ACTIONS = {
  profil: { role: 'tous', f(a) { return this.profil(a); } },
  'moi.motDePasse': { role: 'tous', f(a, p) { return this.changerMonMotDePasse(a, p); } },
  tableau: { role: 'tous', f(a) { return this.tableau(a); } },
  'comptes.liste': { role: 'tous', f(a) { return this.listeComptes(a); } },
  'comptes.creer': { role: 'tous', f(a, p) { return this.creerCompte(a, p, false); } },
  'comptes.test': { role: 'tous', f(a, p) { return this.creerCompte(a, p, true); } },
  'comptes.multiples': { role: 'tous', f(a, p) { return this.creerMultiples(a, p); } },
  'comptes.modifier': { role: 'tous', f(a, p) { return this.modifierCompte(a, p); } },
  'comptes.prolonger': { role: 'tous', f(a, p) { return this.prolongerCompte(a, p); } },
  'comptes.bloquer': { role: 'tous', f(a, p) { return this.bloquerCompte(a, p); } },
  'comptes.zero': { role: 'admin', f(a, p) { return this.remettreAZero(a, p); } },
  'comptes.supprimer': { role: 'tous', f(a, p) { return this.supprimerComptes(a, p); } },
  'comptes.supprimerExpires': { role: 'tous', f(a) { return this.supprimerExpires(a); } },
  'comptes.fiche': { role: 'tous', f(a, p) { return this.ficheCompte(a, p); } },
  'comptes.historique': { role: 'tous', f(a, p) { return this.historiqueCompte(a, p); } },
  'hosts.liste': { role: 'tous', f(a) { return this.listeHosts(a); } },
  'hosts.enregistrer': { role: 'admin', f(a, p) { return this.enregistrerHost(a, p); } },
  'hosts.supprimer': { role: 'admin', f(a, p) { return this.supprimerHost(a, p); } },
  'hosts.deplacer': { role: 'tous', f(a, p) { return this.deplacerHost(a, p); } },
  'comptes.nouveauLien': { role: 'tous', f(a, p) { return this.remplacerLien(a, p); } },
  'comptes.alerteTest': { role: 'tous', f(a, p) { return this.alerteTest(a, p); } },
  'telegram.delier': {
    role: 'admin',
    f(a, p) {
      const g = this.base.reglages.telegram;
      g.discussions = (g.discussions || []).filter((d) => d.id !== Number(p.id));
      this.base.noter(this.qui(a), 'telegram', 'Discussion Telegram retirée');
      this.base.sauverMaintenant();
      return { discussions: g.discussions };
    },
  },
  'robots.liste': { role: 'admin', f() { return { bannis: this.robots.liste() }; } },
  'robots.debloquer': {
    role: 'admin',
    f(a, p) {
      const ok = this.robots.debloquer(String(p.ip || ''), `débloquée par ${this.qui(a)}`);
      if (!ok) throw new ErreurCorridor('Cette adresse n\'est pas bloquée.', 404);
      return { bannis: this.robots.liste() };
    },
  },
  // Un revendeur ne voit et ne gère que ses sous-revendeurs (revendeurGerable).
  'revendeurs.liste': { role: 'tous', f(a) { return this.listeRevendeurs(a); } },
  'revendeurs.creer': { role: 'tous', f(a, p) { return this.creerRevendeur(a, p); } },
  'revendeurs.modifier': { role: 'tous', f(a, p) { return this.modifierRevendeur(a, p); } },
  'revendeurs.prolonger': { role: 'tous', f(a, p) { return this.prolongerRevendeur(a, p); } },
  'revendeurs.bloquer': { role: 'tous', f(a, p) { return this.bloquerRevendeur(a, p); } },
  'revendeurs.supprimer': { role: 'tous', f(a, p) { return this.supprimerRevendeur(a, p); } },
  'revendeurs.deplacer': { role: 'admin', f(a, p) { return this.deplacerRevendeurs(a, p); } },
  'revendeurs.deplacer.annuler': { role: 'admin', f(a, p) { return this.annulerDeplacement(a, p); } },
  'revendeurs.recevoir.apercu': { role: 'admin', f(a, p) { return this.apercuRevendeurs(a, p); } },
  'revendeurs.recevoir': { role: 'admin', f(a, p) { return this.recevoirRevendeurs(a, p); } },
  'admins.liste': { role: 'admin', f() { return this.listeAdmins(); } },
  'admins.creer': { role: 'admin', f(a, p) { return this.creerAdmin(a, p); } },
  'admins.supprimer': { role: 'admin', f(a, p) { return this.supprimerAdmin(a, p); } },
  'admins.motDePasse': { role: 'root', f(a, p) { return this.motDePasseAdmin(a, p); } },
  'reglages.lire': { role: 'admin', f() { return this.lireReglages(); } },
  'reglages.modifier': { role: 'admin', f(a, p) { return this.modifierReglages(a, p); } },
  'certificat.obtenir': { role: 'admin', f(a) { return this.obtenirCertificat(a); } },
  'certificat.installer': { role: 'root', f() { return this.installerCertificat(); } },
  'modules.installer': { role: 'admin', f(a, p) { return this.installerModule(a, p); } },
  'services.etat': { role: 'admin', f() { return { services: this.etatServices() }; } },
  'services.redemarrer': { role: 'admin', f(a, p) { return this.redemarrerService(a, p); } },
  journal: { role: 'tous', f(a, p) { return this.lireJournal(a, p); } },
  'sauvegarde.exporter': { role: 'admin', f(a) { return this.exporter(a); } },
  'sauvegarde.importer': { role: 'admin', f(a, p) { return this.importer(a, p); } },
  'import.nova': { role: 'admin', f(a, p) { return this.importerNova(a, p); } },
  'import.nova.apercu': { role: 'admin', f(a, p) { return this.apercuNova(a, p); } },
  'orphelins.supprimer': { role: 'admin', f(a) { return this.supprimerOrphelins(a); } },
  appliquer: { role: 'root', f() { return { erreurs: this.toutAppliquer() }; } },
};

module.exports = { Agent, ACTIONS };
