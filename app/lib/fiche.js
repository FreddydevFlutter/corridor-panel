'use strict';
// CORRIDOR : la fiche d'un compte, prête à copier dans WhatsApp ou Telegram,
// et ses lignes pour le panel et le menu.

const { formatOctets, dateFr, resteLisible, PORTS_INTERNES } = require('./commun');
const xray = require('./xray');
const { PLAGE_ZIVPN } = require('./reseau');
const { PAYLOAD_CDN } = require('./base');

function hoteClient(reglages) {
  return reglages.domaine || reglages.ip || '0.0.0.0';
}

// Les hosts du serveur : le host par défaut (le CDN), puis ceux de la liste.
function hostsServeur(reglages) {
  const cdn = reglages.cdn || {};
  const l = [];
  if (cdn.hote) l.push({ ...cdn, nom: '', defaut: true });
  for (const h of reglages.hosts || []) {
    if (h && h.hote && h.hote !== cdn.hote) l.push({ ...h, nom: h.nom || '', defaut: false });
  }
  return l;
}

// Adresse du host d'un compte (vide : aucun CDN).
function adresseHostDu(c, reglages) {
  return c.host || (reglages.cdn && reglages.cdn.hote) || '';
}

// Le host d'un compte, prêt pour sa fiche, ou null (aucun CDN). Un host qui
// n'est pas dans la liste du serveur est le « propre host » du compte. Les
// champs vides prennent ceux du host par défaut, puis l'adresse du host :
// l'en-tête Host change d'un compte à l'autre, l'adresse de connexion et le
// SNI peuvent rester ceux du serveur.
function hostDuCompte(c, reglages) {
  const voulu = adresseHostDu(c, reglages);
  if (!voulu) return null;
  const cdn = reglages.cdn || {};
  const connu = hostsServeur(reglages).find((x) => x.hote === voulu);
  const h = connu || { hote: voulu, nom: '' };
  return {
    hote: h.hote,
    nom: h.nom || '',
    defaut: !!(connu && connu.defaut),
    propre: !connu,
    // Un propre host est du même type que le host par défaut.
    type: (connu ? h.type : cdn.type) === 'relais' ? 'relais' : 'cdn',
    connexion: h.connexion || cdn.connexion || h.hote,
    sni: h.sni || cdn.sni || h.hote,
    payload: h.payload || cdn.payload || PAYLOAD_CDN,
  };
}

// Page publique où le client voit sa consommation (sans se connecter).
function lienSuivi(c, reglages) {
  if (!c.lien) return '';
  return `https://${hoteClient(reglages)}:${reglages.ports.panel}/c/${c.lien}`;
}

// Rend { texte, sections: [{ titre, lignes: [[libellé, valeur]] }], liens,
// suivi, configMux } (configMux : JSON d'un client Xray avec le Mux, ou '').
function construire(c, reglages, maintenant = Date.now()) {
  const hote = hoteClient(reglages);
  const ip = reglages.ip || hote;
  const p = reglages.ports;
  const m = reglages.modules;
  const sections = [];

  sections.push({
    titre: 'Compte',
    lignes: [
      ['Utilisateur', c.nom],
      ['Mot de passe', c.motDePasse],
      ['Hôte', hote],
      ...(reglages.domaine && reglages.ip ? [['IP', reglages.ip]] : []),
      ['Fin', `${dateFr(c.expire)} (${resteLisible(c.expire, maintenant)})`],
      ['Appareils', c.appareils ? String(c.appareils) : 'illimité'],
      ['Data', c.quotaOctets ? `${formatOctets(c.quotaOctets)} (utilisée : ${formatOctets(c.utilise)})` : 'illimitée'],
    ],
  });

  if (c.protocoles.includes('ssh')) {
    const l = [
      ['SSH direct', `${hote}:${p.ssh}`],
      ['Payload / WebSocket', p.http.join(', ')],
      ['SSL / TLS (tout SNI)', p.tls.join(', ')],
    ];
    if (m.udpgw) l.push(['UDPGW', `127.0.0.1:${p.udpgw}`]);
    l.push(['HTTP Custom (WS)', `${hote}:${p.http[0]}@${c.nom}:${c.motDePasse}`]);
    if (p.tls[0]) l.push(['HTTP Custom (SSL)', `${hote}:${p.tls[0]}@${c.nom}:${c.motDePasse}`]);
    sections.push({ titre: 'SSH', lignes: l });
  }
  if (c.protocoles.includes('udp') && m.udpCustom) {
    sections.push({
      titre: 'UDP Custom',
      lignes: [
        ['Serveur', `${ip}:1-65535@${c.nom}:${c.motDePasse}`],
        ['Port', `1-65535 (ou ${PORTS_INTERNES.udpCustom})`],
      ],
    });
  }
  if (c.protocoles.includes('zivpn') && m.zivpn) {
    sections.push({
      titre: 'ZiVPN',
      lignes: [
        ['Serveur', ip],
        ['Mot de passe', c.motDePasse],
        ['Ports UDP', `${PLAGE_ZIVPN[0]}-${PLAGE_ZIVPN[1]} (ou ${PORTS_INTERNES.zivpn})`],
      ],
    });
  }
  // Par le host du compte (un CDN : CloudFront…) : payload WebSocket
  // complète, avec User-Agent (le pare-feu d'AWS refuse une requête sans lui).
  const h = hostDuCompte(c, reglages);
  // Un relais WebSocket ne fait passer que le V2Ray : pas de payload SSH.
  if (h && h.type !== 'relais' && c.protocoles.includes('ssh')) {
    const lignes = [];
    if (h.connexion !== h.hote) lignes.push(['Host', h.hote]);
    lignes.push(
      ['Serveur SSL', `${h.connexion}:443 (SNI ${h.sni})`],
      ['Serveur', `${h.connexion}:80`],
      ['HTTP Custom (SSL)', `${h.connexion}:443@${c.nom}:${c.motDePasse}`],
      ['HTTP Custom (WS)', `${h.connexion}:80@${c.nom}:${c.motDePasse}`],
      ['Payload', h.payload.split('[cdn]').join(h.hote)],
    );
    sections.push({ titre: h.nom ? `CDN · ${h.nom} (${h.hote})` : `CDN (${h.hote})`, lignes });
  }
  const v2ray = c.protocoles.includes('v2ray') && m.v2ray;
  const liens = v2ray ? xray.liens(c, hote, reglages) : [];
  const parHost = h ? { cdn: true, connexion: h.connexion, sni: h.sni, relais: h.type === 'relais' } : null;
  if (v2ray && h) liens.push(...xray.liens(c, h.hote, reglages, parHost));
  // Configuration complète avec le Mux : par le host du compte (relais ou
  // CDN) s'il en a un, sinon en direct. Seulement dans le panel : elle porte
  // l'identifiant V2Ray, comme les liens.
  let configMux = '';
  if (v2ray) configMux = h ? xray.configMux(c, h.hote, reglages, parHost) : xray.configMux(c, hote, reglages);

  const trait = '━━━━━━━━━━━━━━━━━━━━';
  const t = [trait, `   🚀 ${reglages.marque.nom}`, trait];
  for (const s of sections) {
    if (s.titre !== 'Compte') t.push(`━━━ ${s.titre} ━━━`);
    for (const [a, b] of s.lignes) t.push(`${emoji(a)} ${a} : ${b}`);
  }
  if (liens.length) {
    t.push('━━━ V2Ray ━━━');
    for (const l of liens) {
      t.push(`🔗 ${l.type}${l.cdn ? ' CDN' : ''} ${l.tls ? 'TLS' : 'sans TLS'} ${l.port} :`, l.url);
      // Par un CDN ou un relais, aussi la version sans Mux (NPV Tunnel…).
      if (l.cdn) t.push(`🔗 ${l.type} CDN ${l.tls ? 'TLS' : 'sans TLS'} ${l.port} sans Mux :`, l.urlSansMux);
    }
    t.push(`⚡ Mux : activez-le dans votre application V2Ray (concurrence ${xray.MUX.concurrency}), les pages s'ouvrent plus vite. Si un lien ne s'importe pas (NPV Tunnel…), prenez sa version « sans Mux ».`);
  }
  const suivi = lienSuivi(c, reglages);
  if (suivi) t.push('━━━ Suivi ━━━', '📊 Votre data et votre date de fin :', suivi);
  t.push(trait);
  if (reglages.marque.message) t.push(reglages.marque.message);
  if (reglages.marque.contact) t.push(`📞 ${reglages.marque.contact}`);
  return {
    texte: t.join('\n'), sections, liens, suivi, configMux,
  };
}

function emoji(libelle) {
  return {
    Utilisateur: '👤', 'Mot de passe': '🔑', Hôte: '🌐', IP: '📍', Fin: '📅', Appareils: '📱', Data: '📦',
  }[libelle] || '▫️';
}

module.exports = {
  construire, hoteClient, lienSuivi, hostsServeur, hostDuCompte, adresseHostDu,
};
