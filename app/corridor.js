#!/usr/bin/env node
'use strict';
// CORRIDOR : point d'entrée.
//
//   corridor                 menu du terminal (root)
//   corridor agent|panel|proxy   services (lancés par systemd)
//   corridor aide            toutes les commandes

const fs = require('fs');
const { VERSION, CHEMINS, SIMULATION, formatOctets, dateFr, resteLisible } = require('./lib/commun');

const AIDE = `CORRIDOR ${VERSION} : SSH, V2Ray et UDP, avec panel web (administrateur et revendeurs).

  corridor                                   menu
  corridor creer <nom> <mot de passe> <jours> [appareils] [data Go]
  corridor test <heures>                     compte de test (nom et mot de passe automatiques)
  corridor prolonger <nom> <jours>
  corridor motdepasse <nom> <mot de passe>
  corridor bloquer|debloquer <nom>
  corridor supprimer <nom> [nom…]
  corridor fiche <nom>
  corridor host <nom> <adresse|defaut>       host du compte (payload CDN et liens V2Ray)
  corridor hosts                             les hosts et leurs comptes
  corridor lien <nom> [nouveau]              lien de suivi du client (sa data, sa date de fin)
  corridor liste | connectes
  corridor panel-adresse                     adresse du panel web
  corridor regler <réglage> <valeur>         domaine, cdn, ip, email, panel, reponse, zivpn, udp-custom…
  corridor certificat                        certificat Let's Encrypt (nom de domaine réglé)
  corridor admin-motdepasse [nom] [mot de passe]
  corridor importer-nova [users.db] [dossier bandwidth] [--noms a,b,c]   comptes de NOVA (tous ou ceux-là), et leur data
  corridor sauvegarder <fichier> | restaurer <fichier>
  corridor appliquer                         réécrit la configuration du VPS
  corridor orphelins-supprimer               comptes Linux du groupe absents de la base
  corridor version`;

async function cli(args) {
  const { agent, afficherFiche, listeComptes } = require('./lib/menu');
  const [cmd, ...a] = args;
  switch (cmd) {
    case 'creer': {
      const r = await agent('comptes.creer', {
        nom: a[0], motDePasse: a[1], jours: Number(a[2] || 30), appareils: Number(a[3] || 1), quotaGo: Number(a[4] || 0),
        protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'],
      });
      return afficherFiche(r.fiche);
    }
    case 'test': {
      const r = await agent('comptes.test', { heures: Number(a[0] || 2), protocoles: ['ssh', 'v2ray', 'udp', 'zivpn'] });
      return afficherFiche(r.fiche);
    }
    case 'prolonger': {
      const r = await agent('comptes.prolonger', { nom: a[0], jours: Number(a[1]) });
      return console.log(`« ${r.compte.nom} » : fin le ${dateFr(r.compte.expire)} (${resteLisible(r.compte.expire)}).`);
    }
    case 'motdepasse':
      await agent('comptes.modifier', { nom: a[0], motDePasse: a[1] });
      return console.log(`Mot de passe de « ${a[0]} » changé.`);
    case 'bloquer':
    case 'debloquer':
      await agent('comptes.bloquer', { nom: a[0], bloque: cmd === 'bloquer' });
      return console.log(`« ${a[0]} » ${cmd === 'bloquer' ? 'bloqué' : 'débloqué'}.`);
    case 'supprimer': {
      const r = await agent('comptes.supprimer', { noms: a });
      return console.log(`Supprimé(s) : ${r.supprimes.join(', ')}`);
    }
    case 'host': {
      if (a.length < 2) throw new Error('corridor host <nom> <adresse|defaut>');
      await agent('comptes.modifier', { nom: a[0], host: a[1] });
      return afficherFiche((await agent('comptes.fiche', { nom: a[0] })).fiche);
    }
    case 'hosts': {
      const d = await agent('hosts.liste');
      if (!d.hosts.length) return console.log('Aucun host : corridor regler cdn <adresse>, ou le panel (Serveur → Hosts).');
      for (const h of d.hosts) {
        console.log(`${h.hote}${h.nom ? ` (${h.nom})` : ''}${h.defaut ? ' [par défaut]' : ''}${h.propre ? ' [propre host]' : ''} : ${h.comptes} compte(s), ${h.enLigne} en ligne${h.revendeurs ? `, ${h.revendeurs} revendeur(s)` : ''}`);
      }
      if (d.sansHost) console.log(`${d.sansHost} compte(s) sans CDN.`);
      return null;
    }
    case 'fiche':
      return afficherFiche((await agent('comptes.fiche', { nom: a[0] })).fiche);
    case 'lien': {
      // Lien de suivi du client ; « corridor lien <nom> nouveau » en crée un autre.
      const r = a[1] === 'nouveau'
        ? await agent('comptes.nouveauLien', { nom: a[0] })
        : await agent('comptes.fiche', { nom: a[0] });
      return console.log(r.fiche.suivi);
    }
    case 'liste':
      return listeComptes();
    case 'connectes':
      return listeComptes((c) => c.enLigne > 0);
    case 'panel-adresse': {
      const { reglages } = await agent('reglages.lire');
      return console.log(`https://${reglages.domaine || reglages.ip}:${reglages.ports.panel}`);
    }
    case 'admin-motdepasse': {
      const r = await agent('admins.motDePasse', { nom: a[0], motDePasse: a[1] });
      return console.log(`Administrateur : ${r.nom}\nMot de passe  : ${r.motDePasse}`);
    }
    case 'importer-nova': {
      // corridor importer-nova [users.db] [dossier bandwidth de NOVA] [--noms a,b,c]
      const { contenuNova } = require('./lib/nova');
      const i = a.indexOf('--noms');
      const noms = i >= 0 ? String(a[i + 1] || '').split(',').map((x) => x.trim()).filter(Boolean) : null;
      const fichiers = i >= 0 ? a.slice(0, i) : a;
      const f = fichiers[0] || '/etc/novaxtunnel/users.db';
      console.log('Import en cours (une à deux minutes pour quelques centaines de comptes)…');
      const r = await agent('import.nova', { contenu: contenuNova(f, fichiers[1]), ...(noms ? { noms } : {}) }, 600000);
      console.log(`${r.importes.length} compte(s) importé(s) (${r.expires} déjà expiré(s), data reprise pour ${r.dataReprise}), ${r.ignores.length} ignoré(s).`);
      for (const i of r.ignores) console.log(`  ignoré : ${i}`);
      return null;
    }
    case 'sauvegarder': {
      if (!a[0]) throw new Error('Fichier manquant.');
      const r = await agent('sauvegarde.exporter');
      fs.writeFileSync(a[0], r.contenu, { mode: 0o600 });
      return console.log(`Sauvegarde : ${a[0]}`);
    }
    case 'restaurer': {
      const r = await agent('sauvegarde.importer', { contenu: fs.readFileSync(a[0], 'utf8') });
      return console.log(`Restauré : ${r.comptes} compte(s), ${r.revendeurs} revendeur(s).`);
    }
    case 'appliquer': {
      const r = await agent('appliquer');
      if (r.erreurs.length) {
        for (const e of r.erreurs) console.error(`  ${e}`);
        process.exitCode = 1;
      }
      return console.log(r.erreurs.length ? 'Configuration écrite, avec des erreurs (ci-dessus).' : 'Configuration du VPS écrite.');
    }
    case 'certificat-installer':
      await agent('certificat.installer');
      return console.log('Certificat installé.');
    case 'certificat': {
      await agent('certificat.obtenir');
      console.log('Demande à Let\'s Encrypt en cours…');
      for (let i = 0; i < 100; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const t = (await agent('reglages.lire')).travaux.certificat;
        if (t && t.etat !== 'en cours') {
          console.log(t.message);
          if (t.etat !== 'fait') process.exitCode = 1;
          return null;
        }
      }
      process.exitCode = 1;
      return console.log('Toujours en cours : « corridor certificat » plus tard.');
    }
    case 'regler': {
      // Réglages simples depuis le terminal (install.sh s'en sert).
      const [cle, valeur = ''] = a;
      const oui = ['oui', 'on', '1', 'true'].includes(valeur.toLowerCase());
      const r = {
        domaine: { domaine: valeur === 'aucun' ? '' : valeur },
        cdn: { cdn: { hote: valeur === 'aucun' ? '' : valeur } },
        ip: { ip: valeur },
        email: { email: valeur },
        panel: { ports: { panel: Number(valeur) } },
        reponse: { reponse: { code: valeur } },
        zivpn: { modules: { zivpn: oui } },
        'udp-custom': { modules: { udpCustom: oui } },
        v2ray: { modules: { v2ray: oui } },
        'anti-torrent': { antiTorrent: oui },
        nom: { marque: { nom: valeur } },
        contact: { marque: { contact: valeur } },
      }[cle];
      if (!r) throw new Error('corridor regler domaine|cdn|ip|email|panel|reponse|zivpn|udp-custom|v2ray|anti-torrent|nom|contact <valeur>');
      const res = await agent('reglages.modifier', { reglages: r });
      for (const x of res.avertissements) console.log(`Attention : ${x}`);
      for (const x of res.erreurs) console.error(`Erreur : ${x}`);
      return console.log(`Réglage « ${cle} » enregistré.`);
    }
    case 'orphelins-supprimer': {
      const r = await agent('orphelins.supprimer');
      return console.log(`Supprimé(s) : ${r.supprimes.join(', ') || 'aucun'}`);
    }
    case 'data': {
      const { comptes } = await agent('comptes.liste');
      for (const c of comptes) console.log(`${c.nom}\t${formatOctets(c.utilise)}`);
      return null;
    }
    default:
      console.error(AIDE);
      process.exitCode = 1;
      return null;
  }
}

async function principal() {
  const [cmd, ...reste] = process.argv.slice(2);
  if (cmd === 'agent') {
    const { Agent } = require('./lib/agent');
    return new Agent().demarrer();
  }
  if (cmd === 'panel') return require('./lib/panel').demarrer();
  if (cmd === 'proxy') return require('./lib/proxy').demarrer();
  if (cmd === 'version' || cmd === '--version') return console.log(VERSION);
  if (cmd === 'aide' || cmd === '--help' || cmd === '-h') return console.log(AIDE);
  if (!SIMULATION && process.getuid && process.getuid() !== 0) {
    console.error('corridor : à lancer en root (sudo corridor).');
    process.exit(1);
  }
  if (!cmd || cmd === 'menu') return require('./lib/menu').menu();
  return cli([cmd, ...reste]);
}

principal().catch((e) => {
  console.error(`corridor : ${e.message}`);
  if (!e.code && process.env.CORRIDOR_TRACE === '1') console.error(e.stack);
  process.exit(1);
});

module.exports = { CHEMINS };
