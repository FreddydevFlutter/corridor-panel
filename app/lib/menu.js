'use strict';
// CORRIDOR : le menu du terminal (« corridor » ou « menu », en root).
//
// Il passe par l'agent comme le panel web : mêmes règles, mêmes données.

const readline = require('readline/promises');
const fs = require('fs');
const { CHEMINS, VERSION, formatOctets, dateFr, resteLisible, ErreurCorridor } = require('./commun');
const { demander } = require('./client');

const C = {
  r: '\x1b[0m', g: '\x1b[1m', d: '\x1b[2m',
  rouge: '\x1b[38;5;203m', vert: '\x1b[38;5;84m', jaune: '\x1b[38;5;221m', bleu: '\x1b[38;5;75m',
  cyan: '\x1b[38;5;51m', violet: '\x1b[38;5;141m', gris: '\x1b[38;5;245m', blanc: '\x1b[38;5;255m',
};
const ETATS = { actif: C.vert, expire: C.rouge, quota: C.jaune, bloque: C.rouge, revendeur: C.jaune };

function agent(action, params = {}, delai = 60000) {
  return demander(CHEMINS.socketAgent, { action, params }, delai);
}

// users.db de NOVA avec la data de chaque compte (voir nova.js).
const { contenuNova } = require('./nova');

// Largeur affichée (les emoji comptent pour deux).
function largeur(t) {
  // eslint-disable-next-line no-control-regex
  const s = String(t).replace(/\x1b\[[0-9;]*m/g, '');
  let n = 0;
  for (const ch of s) n += /\p{Extended_Pictographic}/u.test(ch) ? 2 : (ch === '️' ? 0 : 1);
  return n;
}
function pad(t, n) {
  return `${t}${' '.repeat(Math.max(0, n - largeur(t)))}`;
}

const L = 58;
function cadre(lignes, couleur = C.violet) {
  console.log(`${couleur}╭${'─'.repeat(L)}╮${C.r}`);
  for (const l of lignes) {
    if (l === '-') console.log(`${couleur}├${'─'.repeat(L)}┤${C.r}`);
    else console.log(`${couleur}│${C.r} ${pad(l, L - 1)}${couleur}│${C.r}`);
  }
  console.log(`${couleur}╰${'─'.repeat(L)}╯${C.r}`);
}

function ok(t) { console.log(`${C.vert}✔ ${t}${C.r}`); }
function ko(t) { console.log(`${C.rouge}✖ ${t}${C.r}`); }
function info(t) { console.log(`${C.cyan}${t}${C.r}`); }

function duree(s) {
  const j = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return j ? `${j} j ${h} h` : `${h} h ${m} min`;
}

async function banniere() {
  const t = await agent('tableau');
  const m = t.systeme.mesures[t.systeme.mesures.length - 1] || {};
  const mem = m.memoire ? Math.round((m.memoire.utilise / m.memoire.total) * 100) : 0;
  console.clear();
  console.log(`${C.cyan}${C.g}
   ██████╗ ██████╗ ██████╗ ██████╗ ██╗██████╗  ██████╗ ██████╗
  ██╔════╝██╔═══██╗██╔══██╗██╔══██╗██║██╔══██╗██╔═══██╗██╔══██╗
  ██║     ██║   ██║██████╔╝██████╔╝██║██║  ██║██║   ██║██████╔╝
  ██║     ██║   ██║██╔══██╗██╔══██╗██║██║  ██║██║   ██║██╔══██╗
  ╚██████╗╚██████╔╝██║  ██║██║  ██║██║██████╔╝╚██████╔╝██║  ██║
   ╚═════╝ ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═════╝  ╚═════╝ ╚═╝  ╚═╝${C.r}
  ${C.gris}            SSH · V2Ray · UDP  —  version ${VERSION}${C.r}
`);
  cadre([
    `🖥️  ${C.gris}Système${C.r}   ${t.systeme.nom}`,
    `🌐 ${C.gris}Hôte${C.r}      ${C.blanc}${t.systeme.domaine || t.systeme.ip}${C.r}${t.systeme.domaine ? `  ${C.gris}(${t.systeme.ip})${C.r}` : ''}`,
    `⏱️  ${C.gris}En marche${C.r} ${duree(m.enMarche || 0)}`,
    '-',
    `⚙️  ${C.gris}Processeur${C.r} ${m.cpu ?? '?'} %   ${C.gris}Mémoire${C.r} ${mem} %   ${C.gris}Charge${C.r} ${(m.charge || [])[0] ?? '?'}`,
    `👥 ${C.gris}Comptes${C.r}   ${C.blanc}${t.comptes.total}${C.r}  ${C.vert}● ${t.comptes.enLigne} en ligne${C.r}  ${C.rouge}${t.comptes.expires} expiré(s)${C.r}`,
  ]);
}

async function choisir(rl, question, defaut) {
  const r = (await rl.question(`${C.bleu}👉 ${question}${defaut !== undefined && defaut !== '' ? ` ${C.gris}[${defaut}]${C.r}` : ''} : ${C.r}`)).trim();
  return r === '' && defaut !== undefined ? String(defaut) : r;
}

function afficherFiche(f) {
  console.log(`\n${C.jaune}${f.texte}${C.r}\n`);
}

async function listeComptes(filtre) {
  const { comptes } = await agent('comptes.liste');
  const l = filtre ? comptes.filter(filtre) : comptes;
  console.log(`${C.violet}${pad('COMPTE', 18)}${pad('FIN', 18)}${pad('RESTE', 12)}${pad('APP.', 7)}${pad('DATA', 22)}ÉTAT${C.r}`);
  for (const c of l) {
    const data = c.quotaOctets ? `${formatOctets(c.utilise)}/${formatOctets(c.quotaOctets)}` : formatOctets(c.utilise);
    console.log(`${pad(c.nom, 18)}${pad(dateFr(c.expire), 18)}${pad(resteLisible(c.expire), 12)}${pad(`${c.enLigne}/${c.appareils || '∞'}`, 7)}${pad(data, 22)}${ETATS[c.etat] || ''}${c.libelleEtat}${c.test ? ' (test)' : ''}${C.r}`);
  }
  console.log(`${C.g}${l.length} compte(s).${C.r}`);
  return l;
}

const ACTIONS = {
  async 1(rl) {
    info('— Nouveau compte —');
    const nom = await choisir(rl, 'Nom (vide : automatique)');
    const motDePasse = await choisir(rl, 'Mot de passe (vide : automatique)');
    const jours = await choisir(rl, 'Durée en jours', 30);
    const appareils = await choisir(rl, 'Appareils', 1);
    const quotaGo = await choisir(rl, 'Data en Go (0 : illimitée)', 0);
    const r = await agent('comptes.creer', { nom: nom || undefined, motDePasse: motDePasse || undefined, jours: Number(jours), appareils: Number(appareils), quotaGo: Number(quotaGo), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'] });
    ok(`Compte « ${r.compte.nom} » créé.`);
    afficherFiche(r.fiche);
  },
  async 2(rl) {
    info('— Compte de test —');
    const heures = await choisir(rl, 'Durée en heures', 2);
    const r = await agent('comptes.test', { heures: Number(heures), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'] });
    ok(`Test « ${r.compte.nom} » créé (fin ${dateFr(r.compte.expire)}).`);
    afficherFiche(r.fiche);
  },
  async 3(rl) {
    const nom = await choisir(rl, 'Compte à prolonger');
    const jours = await choisir(rl, 'Jours à ajouter', 30);
    const r = await agent('comptes.prolonger', { nom, jours: Number(jours) });
    ok(`« ${r.compte.nom} » : fin le ${dateFr(r.compte.expire)}.`);
  },
  async 4(rl) {
    const nom = await choisir(rl, 'Compte à modifier');
    const { compte } = await agent('comptes.fiche', { nom });
    const motDePasse = await choisir(rl, 'Nouveau mot de passe (vide : inchangé)');
    const appareils = await choisir(rl, 'Appareils', compte.appareils);
    const quotaGo = await choisir(rl, 'Data en Go (0 : illimitée)', compte.quotaOctets ? (compte.quotaOctets / 1024 ** 3).toFixed(2) : 0);
    const r = await agent('comptes.modifier', { nom, motDePasse: motDePasse || undefined, appareils: Number(appareils), quotaGo: Number(quotaGo) });
    ok(`« ${r.compte.nom} » modifié.`);
  },
  async 5(rl) {
    const nom = await choisir(rl, 'Compte');
    const { compte } = await agent('comptes.fiche', { nom });
    const r = await agent('comptes.bloquer', { nom, bloque: !compte.bloque });
    ok(`« ${r.compte.nom} » ${r.compte.bloque ? 'bloqué' : 'débloqué'}.`);
  },
  async 6(rl) {
    const noms = (await choisir(rl, 'Compte(s) à supprimer (séparés par des espaces)')).split(/[\s,]+/).filter(Boolean);
    if (!noms.length) return;
    if ((await choisir(rl, `Supprimer ${noms.join(', ')} ? (o/n)`, 'n')).toLowerCase() !== 'o') return info('Annulé.');
    const r = await agent('comptes.supprimer', { noms });
    ok(`Supprimé(s) : ${r.supprimes.join(', ')}`);
  },
  async 7() { await listeComptes(); },
  async 8() { await listeComptes((c) => c.enLigne > 0); },
  async 9(rl) {
    const nom = await choisir(rl, 'Compte');
    afficherFiche((await agent('comptes.fiche', { nom })).fiche);
  },
  async 10(rl) {
    info('— Plusieurs comptes —');
    const prefixe = await choisir(rl, 'Préfixe (ex. : promo)');
    const nombre = await choisir(rl, 'Nombre de comptes', 10);
    const jours = await choisir(rl, 'Durée en jours', 30);
    const appareils = await choisir(rl, 'Appareils', 1);
    const motDePasse = await choisir(rl, 'Même mot de passe pour tous (vide : un par compte)');
    const r = await agent('comptes.multiples', { prefixe, nombre: Number(nombre), jours: Number(jours), appareils: Number(appareils), motDePasse: motDePasse || undefined, protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'] });
    ok(`${r.crees.length} compte(s) créé(s).`);
    for (const c of r.crees) console.log(`  ${pad(c.nom, 20)} ${c.motDePasse}`);
    for (const e of r.erreurs) ko(e);
  },
  async 11(rl) {
    const l = await listeComptes((c) => c.etat === 'expire');
    if (!l.length) return;
    if ((await choisir(rl, 'Les supprimer ? (o/n)', 'n')).toLowerCase() !== 'o') return;
    const r = await agent('comptes.supprimerExpires');
    ok(`${r.supprimes.length} compte(s) supprimé(s).`);
  },
  async 12() {
    const { revendeurs } = await agent('revendeurs.liste');
    console.log(`${C.violet}${pad('REVENDEUR', 18)}${pad('COMPTES', 12)}${pad('EN LIGNE', 10)}${pad('FIN', 18)}ÉTAT${C.r}`);
    for (const r of revendeurs) {
      console.log(`${pad(r.nom, 18)}${pad(`${r.stats.comptes}/${r.limiteComptes}`, 12)}${pad(String(r.stats.enLigne), 10)}${pad(dateFr(r.expire), 18)}${r.etat === 'actif' ? C.vert : C.rouge}${r.etat}${C.r}`);
    }
    console.log(`${C.g}${revendeurs.length} revendeur(s).${C.r}`);
  },
  async 13(rl) {
    info('— Nouveau revendeur —');
    const nom = await choisir(rl, 'Nom de connexion');
    const motDePasse = await choisir(rl, 'Mot de passe (vide : automatique)');
    const limiteComptes = await choisir(rl, 'Comptes au plus', 20);
    const jours = await choisir(rl, 'Validité en jours (0 : sans fin)', 30);
    const r = await agent('revendeurs.creer', { nom, motDePasse: motDePasse || undefined, limiteComptes: Number(limiteComptes), jours: Number(jours), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'] });
    ok(`Revendeur « ${r.revendeur.nom} » créé. Mot de passe : ${r.motDePasse}`);
  },
  async 14() {
    const { services } = await agent('services.etat');
    for (const s of services) console.log(`  ${pad(s.libelle, 28)} ${s.etat === 'active' ? `${C.vert}● actif` : `${C.rouge}○ ${s.etat}`}${C.r}`);
  },
  async 15(rl) {
    const { services } = await agent('services.etat');
    services.forEach((s, i) => console.log(`  ${C.cyan}[${i + 1}]${C.r} ${s.libelle}`));
    const i = Number(await choisir(rl, 'Service')) - 1;
    if (!services[i]) return ko('Choix inconnu.');
    await agent('services.redemarrer', { nom: services[i].nom });
    ok(`${services[i].libelle} redémarré.`);
  },
  async 16(rl) {
    const { reglages } = await agent('reglages.lire');
    const domaine = await choisir(rl, 'Nom de domaine donné aux clients (« aucun » pour l\'IP)', reglages.domaine || 'aucun');
    const r = await agent('reglages.modifier', { reglages: { domaine: domaine === 'aucun' ? '' : domaine } });
    for (const a of r.avertissements) console.log(`${C.jaune}⚠ ${a}${C.r}`);
    ok(`Hôte des clients : ${r.reglages.domaine || r.reglages.ip}.`);
  },
  async 17(rl) {
    const { reglages, certificat } = await agent('reglages.lire');
    info(`Certificat actuel : ${certificat.type}${certificat.fin ? `, jusqu'au ${dateFr(certificat.fin)}` : ''}`);
    if (!reglages.domaine) return ko('Réglez d\'abord le nom de domaine (option 16).');
    if ((await choisir(rl, `Demander un certificat Let's Encrypt pour ${reglages.domaine} (conditions de Let's Encrypt acceptées) ? (o/n)`, 'o')).toLowerCase() !== 'o') return;
    await agent('certificat.obtenir');
    info('Demande en cours…');
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const { travaux } = await agent('reglages.lire');
      const t = travaux.certificat;
      if (t && t.etat !== 'en cours') {
        if (t.etat === 'fait') ok(t.message);
        else ko(t.message);
        return;
      }
    }
    ko('Toujours en cours : regardez plus tard (option 17).');
  },
  async 18(rl) {
    const { reglages } = await agent('reglages.lire');
    const code = await choisir(rl, 'Réponse aux payloads (101 ou 200)', reglages.reponse.code);
    const texte = await choisir(rl, 'Texte de la réponse (vide : standard)', reglages.reponse.texte);
    await agent('reglages.modifier', { reglages: { reponse: { code, texte } } });
    ok(`Le proxy répond ${code}.`);
  },
  async 19() {
    const { reglages, certificat } = await agent('reglages.lire');
    const hote = reglages.domaine || reglages.ip;
    cadre([
      `${C.g}Panel web${C.r}`,
      `https://${hote}:${reglages.ports.panel}`,
      `${C.gris}Certificat : ${certificat.type}${certificat.type === 'auto-signé' ? ' (le navigateur avertit : normal)' : ''}${C.r}`,
    ], C.cyan);
  },
  async 20(rl) {
    const nom = await choisir(rl, 'Administrateur', 'admin');
    const motDePasse = await choisir(rl, 'Nouveau mot de passe (vide : automatique)');
    const r = await agent('admins.motDePasse', { nom, motDePasse: motDePasse || undefined });
    ok(`Mot de passe de « ${r.nom} » : ${r.motDePasse}`);
  },
  async 21(rl) {
    const f = await choisir(rl, 'Fichier users.db de NOVA', '/etc/novaxtunnel/users.db');
    const d = await choisir(rl, 'Dossier de la data de NOVA (vide : aucun)', '/etc/novaxtunnel/bandwidth');
    const choix = (await choisir(rl, 'Comptes à importer, séparés par des virgules (vide : tous ; pour cocher, le panel web)')).split(',').map((x) => x.trim()).filter(Boolean);
    info('Import en cours (une à deux minutes pour quelques centaines de comptes)…');
    const r = await agent('import.nova', { contenu: contenuNova(f, d), ...(choix.length ? { noms: choix } : {}) }, 600000);
    ok(`${r.importes.length} compte(s) importé(s) (${r.expires} déjà expiré(s), data reprise pour ${r.dataReprise}).`);
    for (const i of r.ignores.slice(0, 20)) console.log(`${C.jaune}  ignoré : ${i}${C.r}`);
  },
  async 22(rl) {
    const f = await choisir(rl, 'Fichier de sauvegarde', `/root/corridor-${new Date().toISOString().slice(0, 10)}.json`);
    const r = await agent('sauvegarde.exporter');
    fs.writeFileSync(f, r.contenu, { mode: 0o600 });
    ok(`Sauvegarde écrite : ${f} (gardez-la en lieu sûr : elle contient les mots de passe).`);
  },
};

const ENTREES = [
  ['COMPTES', [['1', '✨ Créer un compte'], ['2', '⏱️ Créer un test'], ['3', '🔄 Prolonger'], ['4', '✏️ Modifier'],
    ['5', '🔒 Bloquer / débloquer'], ['6', '🗑️ Supprimer'], ['7', '📋 Liste des comptes'], ['8', '🟢 Connectés'],
    ['9', '📱 Fiche d\'un compte'], ['10', '👥 Plusieurs comptes'], ['11', '🧹 Supprimer les expirés']]],
  ['REVENDEURS', [['12', '🏪 Liste des revendeurs'], ['13', '➕ Créer un revendeur']]],
  ['SERVEUR', [['14', '📡 État des services'], ['15', '♻️ Redémarrer un service'], ['16', '🌍 Nom de domaine'],
    ['17', '🔐 Certificat Let\'s Encrypt'], ['18', '💬 Réponse du proxy'], ['19', '💻 Adresse du panel web'],
    ['20', '🔑 Mot de passe admin du panel'], ['21', '📥 Importer NOVA (users.db)'], ['22', '💾 Sauvegarder la base']]],
];

async function menu() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  rl.on('close', () => process.exit(0));
  for (;;) {
    try {
      await banniere();
    } catch (e) {
      ko(e.message);
      process.exit(1);
    }
    for (const [titre, items] of ENTREES) {
      console.log(`\n${C.violet}${C.g}  ${titre}${C.r}`);
      for (let i = 0; i < items.length; i += 2) {
        const a = items[i];
        const b = items[i + 1];
        console.log(`  ${C.cyan}[${a[0].padStart(2)}]${C.r} ${pad(a[1], 26)}${b ? `${C.cyan}[${b[0].padStart(2)}]${C.r} ${b[1]}` : ''}`);
      }
    }
    console.log(`\n  ${C.jaune}[ 0]${C.r} Quitter`);
    const choix = await choisir(rl, 'Choix');
    if (choix === '0') {
      rl.close();
      return;
    }
    console.log();
    if (!ACTIONS[choix]) ko('Choix inconnu.');
    else {
      try {
        await ACTIONS[choix](rl);
      } catch (e) {
        ko(e instanceof ErreurCorridor ? e.message : `${e.message}`);
      }
    }
    await rl.question(`\n${C.gris}Entrée pour revenir au menu${C.r}`);
  }
}

module.exports = { menu, agent, afficherFiche, listeComptes, contenuNova };
