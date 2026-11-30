'use strict';
// CORRIDOR : la fiche d'un compte, prête à copier dans WhatsApp ou Telegram,
// et ses lignes pour le panel et le menu.

const { formatOctets, dateFr, resteLisible, PORTS_INTERNES } = require('./commun');
const xray = require('./xray');
const { PLAGE_ZIVPN } = require('./reseau');

function hoteClient(reglages) {
  return reglages.domaine || reglages.ip || '0.0.0.0';
}

// Page publique où le client voit sa consommation (sans se connecter).
function lienSuivi(c, reglages) {
  if (!c.lien) return '';
  return `https://${hoteClient(reglages)}:${reglages.ports.panel}/c/${c.lien}`;
}

// Rend { texte, sections: [{ titre, lignes: [[libellé, valeur]] }], liens }.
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
      ['Appareils', String(c.appareils)],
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
  // Par le CDN (CloudFront…) : payload WebSocket complète, avec User-Agent
  // (le pare-feu d'AWS refuse une requête sans lui).
  const cdn = reglages.cdn && reglages.cdn.hote;
  if (cdn && c.protocoles.includes('ssh')) {
    sections.push({
      titre: `CDN (${cdn})`,
      lignes: [
        ['Serveur SSL', `${cdn}:443 (SNI ${cdn})`],
        ['Serveur', `${cdn}:80`],
        ['HTTP Custom (SSL)', `${cdn}:443@${c.nom}:${c.motDePasse}`],
        ['HTTP Custom (WS)', `${cdn}:80@${c.nom}:${c.motDePasse}`],
        ['Payload', (reglages.cdn.payload || '').split('[cdn]').join(cdn)],
      ],
    });
  }
  const v2ray = c.protocoles.includes('v2ray') && m.v2ray;
  const liens = v2ray ? xray.liens(c, hote, reglages) : [];
  if (v2ray && cdn) liens.push(...xray.liens(c, cdn, reglages, { cdn: true }));

  const trait = '━━━━━━━━━━━━━━━━━━━━';
  const t = [trait, `   🚀 ${reglages.marque.nom}`, trait];
  for (const s of sections) {
    if (s.titre !== 'Compte') t.push(`━━━ ${s.titre} ━━━`);
    for (const [a, b] of s.lignes) t.push(`${emoji(a)} ${a} : ${b}`);
  }
  if (liens.length) {
    t.push('━━━ V2Ray ━━━');
    for (const l of liens) t.push(`🔗 ${l.type}${l.cdn ? ' CDN' : ''} ${l.tls ? 'TLS' : 'sans TLS'} ${l.port} :`, l.url);
  }
  const suivi = lienSuivi(c, reglages);
  if (suivi) t.push('━━━ Suivi ━━━', '📊 Votre data et votre date de fin :', suivi);
  t.push(trait);
  if (reglages.marque.message) t.push(reglages.marque.message);
  if (reglages.marque.contact) t.push(`📞 ${reglages.marque.contact}`);
  return { texte: t.join('\n'), sections, liens, suivi };
}

function emoji(libelle) {
  return {
    Utilisateur: '👤', 'Mot de passe': '🔑', Hôte: '🌐', IP: '📍', Fin: '📅', Appareils: '📱', Data: '📦',
  }[libelle] || '▫️';
}

module.exports = { construire, hoteClient, lienSuivi };
