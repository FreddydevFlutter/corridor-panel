'use strict';
// CORRIDOR : robot Telegram de l'administrateur.
//
// Créer des clients, des tests et des revendeurs, prolonger, supprimer, voir
// une fiche, sans ouvrir le panel. Le jeton du robot (BotFather) se met dans
// le panel (Serveur > Telegram). Seules les discussions liées obéissent :
// on envoie au robot « /lier <code> », avec le code à 6 chiffres affiché dans
// le panel (il change après chaque liaison). L'agent interroge Telegram
// (getUpdates) : aucun port à ouvrir sur le VPS.

const https = require('https');
const crypto = require('crypto');
const { journal, dateFr, resteLisible, formatOctets, SIMULATION } = require('./commun');

const COMMANDES = [
  '/client nom motdepasse jours [appareils] [Go] [host]',
  '/test heures',
  '/prolonger nom jours',
  '/supprimer nom',
  '/fiche nom',
  '/liste',
  '/host nom adresse : changer le host d\'un compte (« defaut » : celui du serveur)',
  '/hosts : les hosts et leurs comptes',
];
const FIN_AIDE = ['', 'Exemple : /client paul 1234 30 2 10', 'Mot de passe « - » : automatique. Go 0 : illimité.'];

const AIDE = ['🤖 Commandes', ...COMMANDES.slice(0, 2), ...COMMANDES.slice(2),
  '', '🏪 Revendeurs',
  '/revendeur nom motdepasse comptes jours [appareils] [Go]',
  '/limites revendeur comptes [appareils] [Go]',
  '/quota [revendeur] : ce qu\'il leur reste',
  ...FIN_AIDE, 'Appareils ou Go 0 = illimité (comptes et revendeurs) ; « - » = inchangé (/limites).',
  '', '🔗 Liaison',
  '/delier : cette discussion n\'obéit plus au robot',
  '/detacher oui : libérer le robot de ce serveur, pour le mettre sur un autre'].join('\n');

// Un revendeur ne crée pas de revendeur et ne voit que son propre quota.
const AIDE_REVENDEUR = ['🤖 Commandes', ...COMMANDES, '/quota : ce qu\'il vous reste', ...FIN_AIDE,
  '', '/delier : délier cette discussion (puis « /lier CODE » pour la relier)'].join('\n');

const ETATS = { actif: 'actif', bloque: 'bloqué', expire: 'expiré' };

// Adresse du serveur, pour dire de quel serveur on parle.
const serveurDe = (base) => base.reglages.domaine || base.reglages.ip || 'ce serveur';

// Ce qu'un revendeur a utilisé et ce qu'il lui reste (vueRevendeur de l'agent).
function texteQuota(v) {
  const s = v.stats;
  const ligne = (emoji, libelle, utilise, max, f = String) => (max
    ? `${emoji} ${libelle} : ${f(utilise)} / ${f(max)} · reste ${f(Math.max(0, max - utilise))}`
    : `${emoji} ${libelle} : ${f(utilise)} · illimité`);
  return [
    `📊 Quota de ${v.nom} (${ETATS[v.etat] || v.etat})`,
    '',
    ligne('👥', 'Comptes', s.comptesEngages, v.limiteComptes),
    ligne('📱', 'Appareils', s.appareilsEngages, v.limiteAppareils),
    ...(s.sousRevendeurs ? [`🏪 ${s.sousRevendeurs} sous-revendeur(s) : leurs limites sont comptées dans les vôtres`] : []),
    ligne('💾', 'Data répartie', s.quotaEngage, v.quotaOctets, formatOctets),
    `📉 Consommée par les clients : ${formatOctets(s.utilise)}`,
    `🟢 ${s.enLigne} en ligne · ${s.actifs} actif(s) · ${s.expires} expiré(s)`,
    `⏳ Fin du compte revendeur : ${v.expire ? `${dateFr(v.expire)} (${resteLisible(v.expire)})` : 'sans fin'}`,
    `${v.dureeMaxJours ? `📅 ${v.dureeMaxJours} jour(s) au plus par compte · ` : ''}🧪 Tests : ${v.tests ? 'oui' : 'non'}`,
  ].join('\n');
}

// Les plafonds d'un revendeur, sur une ligne.
function limitesTexte(v) {
  return `📦 ${v.limiteComptes} compte(s) · 📱 ${v.limiteAppareils ? `${v.limiteAppareils} appareil(s)` : 'appareils illimités'} · 💾 ${v.quotaOctets ? formatOctets(v.quotaOctets) : 'data illimitée'}`;
}

// Une ligne par revendeur, pour l'administrateur.
function resumeQuota(v) {
  const s = v.stats;
  const data = v.quotaOctets ? `data reste ${formatOctets(Math.max(0, v.quotaOctets - s.quotaEngage))}` : 'data illimitée';
  return `🏪 ${v.nom} (${ETATS[v.etat] || v.etat}) : ${s.comptesEngages}/${v.limiteComptes} comptes${v.parent ? ` · sous ${v.parent.nom}` : ''} · ${data} · ${v.expire ? resteLisible(v.expire) : 'sans fin'}`;
}

// Coupe un texte en messages d'au plus `max` caractères : avant un titre de
// section (« ━━━ V2Ray ━━━ »…) si possible, sinon entre deux lignes.
function decouper(texte, max = 3800) {
  const blocs = [];
  for (const l of String(texte).split('\n')) {
    if (!blocs.length || /^━━━ /.test(l)) blocs.push([]);
    blocs[blocs.length - 1].push(l);
  }
  const messages = [];
  let cur = '';
  const pousser = (m) => {
    if (cur && cur.length + 1 + m.length > max) {
      messages.push(cur);
      cur = '';
    }
    cur = cur ? `${cur}\n${m}` : m;
  };
  for (const b of blocs) {
    const s = b.join('\n');
    if (s.length <= max) pousser(s);
    else for (const l of b) pousser(l.slice(0, max));
  }
  if (cur) messages.push(cur);
  return messages.length ? messages : [''];
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Les liens V2Ray, la payload et les lignes HTTP Custom en <code> : un appui
// dans Telegram les copie, sans avoir à sélectionner le texte.
function enHtml(texte) {
  return texte.split('\n').map((l) => {
    if (/^(vless|vmess|trojan|ss):\/\//.test(l)) return `<code>${esc(l)}</code>`;
    const m = l.match(/^(\S+ (?:Payload|HTTP Custom \((?:WS|SSL)\)) : )(.+)$/u);
    if (m) return `${esc(m[1])}<code>${esc(m[2])}</code>`;
    return esc(l);
  }).join('\n');
}

function appel(jeton, methode, params) {
  return new Promise((ok, ko) => {
    const corps = JSON.stringify(params || {});
    const req = https.request({
      hostname: 'api.telegram.org',
      path: `/bot${jeton}/${methode}`,
      method: 'POST',
      timeout: 70000,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(corps) },
    }, (res) => {
      let t = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { t += d; });
      res.on('end', () => {
        try {
          const j = JSON.parse(t);
          if (j.ok) ok(j.result);
          else ko(new Error(j.description || `Telegram ${res.statusCode}`));
        } catch {
          ko(new Error(`Telegram ${res.statusCode}`));
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('délai dépassé')));
    req.on('error', ko);
    req.end(corps);
  });
}

// Menu des commandes proposé par Telegram quand on tape « / » (setMyCommands).
// Toutes les discussions : celles d'un revendeur ; l'administrateur a en plus
// les siennes, sur ses discussions liées.
const COMMANDES_REVENDEUR = [
  ['client', 'Créer un compte : nom motdepasse jours [appareils] [Go]'],
  ['test', 'Créer un compte de test : [heures]'],
  ['prolonger', 'Prolonger un compte : nom jours'],
  ['supprimer', 'Supprimer un compte : nom'],
  ['fiche', 'Fiche et liens d\'un compte : nom'],
  ['liste', 'Liste des comptes'],
  ['host', 'Changer le host d\'un compte : nom adresse (ou defaut)'],
  ['hosts', 'Les hosts et leurs comptes'],
  ['quota', 'Ce qui vous reste : comptes, appareils, data'],
  ['aide', 'Toutes les commandes'],
  ['lier', 'Lier cette discussion : code du panel'],
  ['delier', 'Délier cette discussion'],
];
const COMMANDES_ADMIN = [
  ...COMMANDES_REVENDEUR.slice(0, 8),
  ['revendeur', 'Créer un revendeur : nom motdepasse comptes jours [appareils] [Go]'],
  ['limites', 'Limites d\'un revendeur : nom comptes [appareils] [Go]'],
  ['quota', 'Quotas des revendeurs : [nom]'],
  ['aide', 'Toutes les commandes'],
  ['delier', 'Délier cette discussion'],
  ['detacher', 'Détacher le robot de ce serveur : oui'],
];
const enCommandes = (l) => l.map(([command, description]) => ({ command, description }));

class Telegram {
  constructor(agent) {
    this.agent = agent;
    this.decalage = 0;
    this.enMarche = false;
    this.jetonEnCours = '';
    this.etat = 'arrêté';
  }

  get g() {
    return this.agent.base.reglages.telegram;
  }

  // Code à donner au robot pour lier une discussion (renouvelé après usage).
  code() {
    if (!this.g.code) {
      this.g.code = String(crypto.randomInt(100000, 999999));
      this.agent.base.marquer();
    }
    return this.g.code;
  }

  // (Re)démarre la boucle si le jeton a changé.
  appliquer() {
    const jeton = this.g.jeton;
    if (jeton === this.jetonEnCours && this.enMarche) return;
    this.jetonEnCours = jeton;
    this.decalage = 0;
    if (!jeton || SIMULATION) {
      this.etat = jeton ? 'simulation' : 'pas de jeton';
      return;
    }
    if (!this.enMarche) {
      this.enMarche = true;
      this.boucle();
    }
  }

  // Envoie à Telegram le menu des commandes : celui du revendeur pour toutes
  // les discussions, celui de l'administrateur pour ses discussions liées.
  async publierMenu(jeton) {
    try {
      await appel(jeton, 'setMyCommands', { commands: enCommandes(COMMANDES_REVENDEUR) });
      for (const d of (this.g.discussions || []).filter((x) => x.role !== 'revendeur')) {
        await appel(jeton, 'setMyCommands', { commands: enCommandes(COMMANDES_ADMIN), scope: { type: 'chat', chat_id: d.id } });
      }
    } catch (e) {
      journal.alerte('telegram : menu des commandes :', e.message);
    }
  }

  async boucle() {
    // Le nom du robot, montré aux revendeurs dans leur panel.
    this.etat = 'démarrage';
    appel(this.jetonEnCours, 'getMe', {}).then((moi) => {
      this.etat = 'en marche';
      if (this.g.nom !== moi.username) {
        this.g.nom = moi.username;
        this.agent.base.marquer();
      }
      return this.publierMenu(this.jetonEnCours);
    }).catch(() => {});
    while (this.jetonEnCours) {
      const jeton = this.jetonEnCours;
      try {
        const maj = await appel(jeton, 'getUpdates', { offset: this.decalage, timeout: 50, allowed_updates: ['message'] });
        this.etat = 'en marche';
        for (const u of maj) {
          this.decalage = u.update_id + 1;
          if (u.message && u.message.text) await this.message(jeton, u.message);
          // Détaché (/detacher) : la suite du lot revient au prochain serveur.
          if (this.jetonEnCours !== jeton) break;
        }
      } catch (e) {
        this.etat = `erreur : ${e.message}`;
        journal.alerte('telegram :', e.message);
        await new Promise((r) => setTimeout(r, 15000));
      }
    }
    this.enMarche = false;
  }

  // Un message Telegram fait 4096 caractères au plus : une fiche avec ses
  // liens V2Ray en fait souvent 4500 et plus. On l'envoie donc en plusieurs
  // messages, coupés entre deux sections, sans jamais couper un lien.
  async repondre(jeton, chat, texte) {
    for (const morceau of decouper(texte)) {
      try {
        await appel(jeton, 'sendMessage', { chat_id: chat, text: enHtml(morceau), parse_mode: 'HTML', disable_web_page_preview: true });
      } catch (e) {
        // HTML refusé : le même texte, brut.
        await appel(jeton, 'sendMessage', { chat_id: chat, text: morceau, disable_web_page_preview: true })
          .catch((e2) => journal.alerte('telegram (envoi) :', e2.message || e.message));
      }
    }
  }

  // Code de liaison d'un revendeur (dans son panel, Mon compte).
  codeRevendeur(r) {
    if (!r.codeTelegram) {
      r.codeTelegram = String(crypto.randomInt(100000, 999999));
      this.agent.base.marquer();
    }
    return r.codeTelegram;
  }

  async message(jeton, m) {
    const chat = m.chat.id;
    const qui = m.from && (m.from.username ? `@${m.from.username}` : m.from.first_name) || String(chat);
    const [cmd, ...a] = m.text.trim().split(/\s+/);
    const commande = cmd.toLowerCase().replace(/@.*$/, '');
    const base = this.agent.base;
    const d = (this.g.discussions || []).find((x) => x.id === chat);
    if (!d) {
      if (commande === '/lier' && a[0]) {
        // Le code de l'administrateur, ou celui d'un revendeur (son panel).
        const r = a[0] !== this.code() ? base.d.revendeurs.find((x) => x.codeTelegram && x.codeTelegram === a[0]) : null;
        if (a[0] === this.code() || r) {
          const lien = { id: chat, nom: qui, depuis: Date.now(), role: r ? 'revendeur' : 'admin', ...(r ? { revendeur: r.id } : {}) };
          this.g.discussions = [...(this.g.discussions || []).filter((x) => x.id !== chat), lien];
          if (r) r.codeTelegram = '';
          else this.g.code = ''; // un nouveau code pour la prochaine liaison
          base.noter('systeme', 'telegram', `Robot Telegram lié à ${qui}${r ? ` (revendeur ${r.nom})` : ' (administrateur)'}`, r ? r.id : null);
          base.sauverMaintenant();
          if (!r) this.publierMenu(jeton); // le menu de l'administrateur sur cette discussion
          return this.repondre(jeton, chat, `✅ Discussion liée à ${base.reglages.marque.nom}${r ? ` (revendeur ${r.nom})` : ''}.\n\n${r ? AIDE_REVENDEUR : AIDE}`);
        }
      }
      return this.repondre(jeton, chat, 'Ce robot n\'obéit qu\'aux comptes liés. Envoyez « /lier CODE » avec le code de votre panel (administrateur : Serveur > Telegram ; revendeur : Mon compte).');
    }
    if (commande === '/delier') return this.delier(jeton, chat, qui, d);
    if (commande === '/detacher') {
      if (d.role === 'revendeur') return this.repondre(jeton, chat, '⛔ Réservé à l\'administrateur.');
      if ((a[0] || '').toLowerCase() !== 'oui') {
        return this.repondre(jeton, chat, `⚠️ Le robot ne répondra plus sur ce serveur (${serveurDe(base)}) et toutes ses discussions seront déliées, revendeurs compris.\n\nPour confirmer : /detacher oui`);
      }
      return this.detacher(jeton, chat, qui);
    }
    let acteur = { role: 'admin', id: 0, nom: `telegram ${qui}` };
    if (d.role === 'revendeur') {
      const r = base.revendeur(d.revendeur);
      if (!r) {
        this.g.discussions = this.g.discussions.filter((x) => x.id !== chat);
        base.sauverMaintenant();
        return this.repondre(jeton, chat, 'Ce compte revendeur n\'existe plus : discussion retirée.');
      }
      // Les mêmes droits que dans son panel : ses comptes et ses limites.
      acteur = { role: 'revendeur', id: r.id, nom: r.nom };
    }
    try {
      const texte = await this.executer(acteur, commande, a);
      return this.repondre(jeton, chat, texte);
    } catch (e) {
      return this.repondre(jeton, chat, `❌ ${e.message}`);
    }
  }

  // /delier : cette discussion n'obéit plus au robot (comme « Supprimer »
  // dans Serveur > Telegram). Elle peut se relier avec « /lier CODE ».
  async delier(jeton, chat, qui, d) {
    const base = this.agent.base;
    this.g.discussions = (this.g.discussions || []).filter((x) => x.id !== chat);
    base.noter('systeme', 'telegram', `Discussion Telegram ${qui} déliée depuis le robot`, d.role === 'revendeur' ? d.revendeur : null);
    base.sauverMaintenant();
    // Le menu de l'administrateur n'a plus lieu d'être sur cette discussion.
    if (d.role !== 'revendeur') await appel(jeton, 'deleteMyCommands', { scope: { type: 'chat', chat_id: chat } }).catch(() => {});
    return this.repondre(jeton, chat, `🔓 Discussion déliée de ${base.reglages.marque.nom} (${serveurDe(base)}) : le robot ne lui obéit plus.\n\nPour la relier : « /lier CODE » avec le code d'un panel (administrateur : Serveur > Telegram ; revendeur : Mon compte).${d.role === 'revendeur' ? '' : '\nPour mettre le robot sur un autre serveur : /detacher oui.'}`);
  }

  // /detacher oui : le robot quitte ce serveur (jeton oublié, discussions
  // déliées) pour qu'un autre serveur puisse l'utiliser. Deux serveurs ne
  // peuvent pas lire le même robot à la fois (Telegram : « Conflict »).
  async detacher(jeton, chat, qui) {
    const base = this.agent.base;
    await this.repondre(jeton, chat, [
      `✅ Robot détaché de ${base.reglages.marque.nom} (${serveurDe(base)}). Ce serveur ne lit plus ses messages.`,
      '',
      'Pour le rattacher à un autre serveur :',
      '1. Panel de l\'autre serveur, Serveur > Telegram : collez le jeton de @BotFather et enregistrez.',
      '2. Envoyez ici « /lier CODE » avec le code affiché dans ce panel.',
      '3. Les revendeurs se relient avec le code de leur panel (Mon compte).',
    ].join('\n'));
    // Confirmer ce message à Telegram : sinon le prochain serveur le relirait
    // et se détacherait aussitôt.
    await appel(jeton, 'getUpdates', { offset: this.decalage, timeout: 0, limit: 1 }).catch(() => {});
    // Les menus d'administrateur de ce serveur ; le suivant publiera les siens.
    for (const x of (this.g.discussions || []).filter((y) => y.role !== 'revendeur')) {
      await appel(jeton, 'deleteMyCommands', { scope: { type: 'chat', chat_id: x.id } }).catch(() => {});
    }
    this.g.jeton = '';
    this.g.nom = '';
    this.g.discussions = [];
    this.g.code = '';
    base.noter('systeme', 'telegram', `Robot Telegram détaché de ce serveur par ${qui}`);
    base.sauverMaintenant();
    this.appliquer();
    return null;
  }

  async executer(acteur, commande, a) {
    const ag = this.agent;
    const mdp = (x) => (x && x !== '-' ? x : undefined);
    const revendeur = acteur.role === 'revendeur';
    // Un revendeur : les protocoles par défaut de ses droits (comme son panel).
    const protocoles = revendeur ? undefined : ['ssh', 'v2ray', 'udp', 'zivpn'];
    switch (commande) {
      case '/start':
      case '/aide':
      case '/help':
        return revendeur ? AIDE_REVENDEUR : AIDE;
      case '/client': {
        if (a.length < 3) return 'Usage : /client nom motdepasse jours [appareils] [Go] [host]\n(appareils ou Go 0 : illimité)';
        const r = ag.creerCompte(acteur, {
          nom: a[0], motDePasse: mdp(a[1]), jours: Number(a[2]), appareils: Number(a[3] || 1), quotaGo: Number(a[4] || 0),
          protocoles,
          ...(a[5] !== undefined ? { host: a[5] } : {}),
        });
        return r.fiche.texte;
      }
      case '/host': {
        if (a.length < 2) return 'Usage : /host nom adresse\n« defaut » : le host par défaut du serveur.';
        ag.modifierCompte(acteur, { nom: a[0], host: a[1] });
        return ag.ficheCompte(acteur, { nom: a[0] }).fiche.texte;
      }
      case '/hosts': {
        const d = ag.listeHosts(acteur);
        if (!d.hosts.length) return 'Aucun host : l\'adresse du CDN se règle dans le panel (Serveur → Hosts).';
        const lignes = d.hosts.map((h) => `🌐 ${h.nom ? `${h.nom} · ` : ''}${h.hote}${h.defaut ? ' (par défaut)' : ''}${h.propre ? ' (propre host)' : ''} : ${h.comptes} compte(s), ${h.enLigne} en ligne`);
        return [
          `${d.hosts.length} host(s)`, '', ...lignes,
          ...(d.sansHost ? ['', `${d.sansHost} compte(s) sans CDN`] : []),
          ...(d.libre ? [] : ['', `Vos comptes restent sur ${d.hostRevendeur || d.defaut}.`]),
        ].join('\n');
      }
      case '/test': {
        const r = ag.creerCompte(acteur, { heures: Number(a[0] || 2), protocoles }, true);
        return r.fiche.texte;
      }
      case '/revendeur': {
        if (revendeur) return '⛔ Réservé à l\'administrateur.';
        if (a.length < 4) return 'Usage : /revendeur nom motdepasse comptes jours [appareils] [Go]\nExemple : /revendeur awa 123456 50 30 100 200\n(appareils ou Go 0 : illimité)';
        const r = ag.creerRevendeur(acteur, {
          nom: a[0], motDePasse: mdp(a[1]), limiteComptes: Number(a[2]), jours: Number(a[3]), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'],
          ...(a[4] !== undefined ? { limiteAppareils: Number(a[4]) } : {}),
          ...(a[5] !== undefined ? { quotaGo: Number(a[5]) } : {}),
        });
        const g = ag.base.reglages;
        return `✅ Revendeur créé\n🌐 Panel : https://${g.domaine || g.ip}:${g.ports.panel}\n👤 ${r.revendeur.nom}\n🔑 ${r.motDePasse}\n${limitesTexte(r.revendeur)}\n⏳ Fin : ${r.revendeur.expire ? dateFr(r.revendeur.expire) : 'sans fin'}`;
      }
      case '/limites': {
        // Changer le quota d'un revendeur qui existe : « - » garde la valeur.
        if (revendeur) return '⛔ Réservé à l\'administrateur.';
        if (a.length < 2) return 'Usage : /limites revendeur comptes [appareils] [Go]\nExemple : /limites awa 80 150 300\n« - » : inchangé ; appareils ou Go 0 : illimité';
        const n = a[0].toLowerCase();
        const r = ag.base.d.revendeurs.find((x) => x.nom.toLowerCase() === n);
        if (!r) return `Revendeur introuvable : ${a[0]}`;
        const garde = (x) => x === undefined || x === '-';
        const p = { id: r.id };
        if (!garde(a[1])) p.limiteComptes = Number(a[1]);
        if (!garde(a[2])) p.limiteAppareils = Number(a[2]);
        if (!garde(a[3])) p.quotaGo = Number(a[3]);
        const v = ag.modifierRevendeur(acteur, p).revendeur;
        return `✅ Limites de ${v.nom}\n${limitesTexte(v)}\n\n${texteQuota(v)}`;
      }
      case '/prolonger': {
        const r = ag.prolongerCompte(acteur, { nom: a[0], jours: Number(a[1]) });
        return `✅ ${r.compte.nom} : fin le ${dateFr(r.compte.expire)} (${resteLisible(r.compte.expire)})`;
      }
      case '/supprimer': {
        const r = ag.supprimerComptes(acteur, { noms: [a[0]] });
        return `🗑️ Supprimé : ${r.supprimes.join(', ')}`;
      }
      case '/fiche':
        return ag.ficheCompte(acteur, { nom: a[0] }).fiche.texte;
      case '/liste': {
        const { comptes } = ag.listeComptes(acteur);
        const lignes = comptes.slice(0, 40).map((c) => `${c.enLigne ? '🟢' : '⚪'} ${c.nom} · ${c.libelleEtat} · ${resteLisible(c.expire)} · ${formatOctets(c.utilise)}`);
        return `${comptes.length} compte(s), ${comptes.filter((c) => c.enLigne).length} en ligne\n\n${lignes.join('\n')}${comptes.length > 40 ? '\n…' : ''}`;
      }
      case '/quota': {
        // Un revendeur : le sien, quoi qu'il écrive après.
        if (revendeur) {
          const r = ag.base.revendeur(acteur.id);
          return texteQuota(ag.vueRevendeur(r));
        }
        const tous = ag.base.d.revendeurs;
        if (a[0]) {
          const n = a[0].toLowerCase();
          const r = tous.find((x) => x.nom.toLowerCase() === n);
          if (!r) return `Revendeur introuvable : ${a[0]}`;
          return texteQuota(ag.vueRevendeur(r));
        }
        if (!tous.length) return 'Aucun revendeur.';
        const lignes = tous.slice(0, 40).map((r) => resumeQuota(ag.vueRevendeur(r)));
        return `${tous.length} revendeur(s)\n\n${lignes.join('\n')}${tous.length > 40 ? '\n…' : ''}\n\nDétail : /quota nom`;
      }
      default:
        return `Commande inconnue.\n\n${revendeur ? AIDE_REVENDEUR : AIDE}`;
    }
  }
}

module.exports = { Telegram, AIDE, AIDE_REVENDEUR, appel, decouper, enHtml };
