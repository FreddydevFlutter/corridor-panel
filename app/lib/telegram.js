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
  '/client nom motdepasse jours [appareils] [Go]',
  '/test heures',
  '/prolonger nom jours',
  '/supprimer nom',
  '/fiche nom',
  '/liste',
];
const FIN_AIDE = ['', 'Exemple : /client paul 1234 30 2 10', 'Mot de passe « - » : automatique. Go 0 : illimité.'];

const AIDE = ['🤖 Commandes', ...COMMANDES.slice(0, 2), '/revendeur nom motdepasse comptes jours', ...COMMANDES.slice(2),
  '/quota [revendeur] : ce qu\'il reste aux revendeurs', ...FIN_AIDE].join('\n');

// Un revendeur ne crée pas de revendeur et ne voit que son propre quota.
const AIDE_REVENDEUR = ['🤖 Commandes', ...COMMANDES, '/quota : ce qu\'il vous reste', ...FIN_AIDE].join('\n');

const ETATS = { actif: 'actif', bloque: 'bloqué', expire: 'expiré' };

// Ce qu'un revendeur a utilisé et ce qu'il lui reste (vueRevendeur de l'agent).
function texteQuota(v) {
  const s = v.stats;
  const ligne = (emoji, libelle, utilise, max, f = String) => (max
    ? `${emoji} ${libelle} : ${f(utilise)} / ${f(max)} · reste ${f(Math.max(0, max - utilise))}`
    : `${emoji} ${libelle} : ${f(utilise)} · illimité`);
  return [
    `📊 Quota de ${v.nom} (${ETATS[v.etat] || v.etat})`,
    '',
    ligne('👥', 'Comptes', s.comptes, v.limiteComptes),
    ligne('📱', 'Appareils', s.appareils, v.limiteAppareils),
    ligne('💾', 'Data répartie', s.quotaEngage, v.quotaOctets, formatOctets),
    `📉 Consommée par les clients : ${formatOctets(s.utilise)}`,
    `🟢 ${s.enLigne} en ligne · ${s.actifs} actif(s) · ${s.expires} expiré(s)`,
    `⏳ Fin du compte revendeur : ${v.expire ? `${dateFr(v.expire)} (${resteLisible(v.expire)})` : 'sans fin'}`,
    `${v.dureeMaxJours ? `📅 ${v.dureeMaxJours} jour(s) au plus par compte · ` : ''}🧪 Tests : ${v.tests ? 'oui' : 'non'}`,
  ].join('\n');
}

// Une ligne par revendeur, pour l'administrateur.
function resumeQuota(v) {
  const s = v.stats;
  const data = v.quotaOctets ? `data reste ${formatOctets(Math.max(0, v.quotaOctets - s.quotaEngage))}` : 'data illimitée';
  return `🏪 ${v.nom} (${ETATS[v.etat] || v.etat}) : ${s.comptes}/${v.limiteComptes} comptes · ${data} · ${v.expire ? resteLisible(v.expire) : 'sans fin'}`;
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

  async boucle() {
    // Le nom du robot, montré aux revendeurs dans leur panel.
    this.etat = 'démarrage';
    appel(this.jetonEnCours, 'getMe', {}).then((moi) => {
      this.etat = 'en marche';
      if (this.g.nom !== moi.username) {
        this.g.nom = moi.username;
        this.agent.base.marquer();
      }
    }).catch(() => {});
    while (this.jetonEnCours) {
      const jeton = this.jetonEnCours;
      try {
        const maj = await appel(jeton, 'getUpdates', { offset: this.decalage, timeout: 50, allowed_updates: ['message'] });
        this.etat = 'en marche';
        for (const u of maj) {
          this.decalage = u.update_id + 1;
          if (u.message && u.message.text) await this.message(jeton, u.message);
        }
      } catch (e) {
        this.etat = `erreur : ${e.message}`;
        journal.alerte('telegram :', e.message);
        await new Promise((r) => setTimeout(r, 15000));
      }
    }
    this.enMarche = false;
  }

  repondre(jeton, chat, texte) {
    return appel(jeton, 'sendMessage', { chat_id: chat, text: texte.slice(0, 4000), disable_web_page_preview: true })
      .catch((e) => journal.alerte('telegram (envoi) :', e.message));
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
          return this.repondre(jeton, chat, `✅ Discussion liée à ${base.reglages.marque.nom}${r ? ` (revendeur ${r.nom})` : ''}.\n\n${r ? AIDE_REVENDEUR : AIDE}`);
        }
      }
      return this.repondre(jeton, chat, 'Ce robot n\'obéit qu\'aux comptes liés. Envoyez « /lier CODE » avec le code de votre panel (administrateur : Serveur > Telegram ; revendeur : Mon compte).');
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
        if (a.length < 3) return 'Usage : /client nom motdepasse jours [appareils] [Go]';
        const r = ag.creerCompte(acteur, {
          nom: a[0], motDePasse: mdp(a[1]), jours: Number(a[2]), appareils: Number(a[3] || 1), quotaGo: Number(a[4] || 0),
          protocoles,
        });
        return r.fiche.texte;
      }
      case '/test': {
        const r = ag.creerCompte(acteur, { heures: Number(a[0] || 2), protocoles }, true);
        return r.fiche.texte;
      }
      case '/revendeur': {
        if (revendeur) return '⛔ Réservé à l\'administrateur.';
        if (a.length < 4) return 'Usage : /revendeur nom motdepasse comptes jours';
        const r = ag.creerRevendeur(acteur, {
          nom: a[0], motDePasse: mdp(a[1]), limiteComptes: Number(a[2]), jours: Number(a[3]), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'],
        });
        const g = ag.base.reglages;
        return `✅ Revendeur créé\n🌐 Panel : https://${g.domaine || g.ip}:${g.ports.panel}\n👤 ${r.revendeur.nom}\n🔑 ${r.motDePasse}\n📦 ${r.revendeur.limiteComptes} compte(s), fin le ${dateFr(r.revendeur.expire)}`;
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

module.exports = { Telegram, AIDE, AIDE_REVENDEUR, appel };
