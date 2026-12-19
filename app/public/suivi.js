'use strict';
// CORRIDOR : page de suivi d'un client (/c/<jeton>), sans connexion.
// Le client y voit l'état de son compte, sa date de fin et sa data.

(() => {
  const en = /^en\b/i.test(navigator.language || '');
  const T = (fr, anglais) => (en ? anglais : fr);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lien = location.pathname.split('/').pop();
  const zone = document.getElementById('suivi');
  const JOUR = 86400000;

  function octets(o) {
    let v = Number(o) || 0;
    const u = en ? ['B', 'KB', 'MB', 'GB', 'TB'] : ['o', 'Ko', 'Mo', 'Go', 'To'];
    let i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${i === 0 ? Math.round(v) : v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
  }
  function date(ms) {
    if (!ms) return T('jamais', 'never');
    const d = new Date(ms);
    const z = (n) => String(n).padStart(2, '0');
    return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
  }
  function reste(ms) {
    if (ms === null) return { grand: '∞', petit: T('sans fin', 'no end') };
    if (ms <= 0) return { grand: '0', petit: T('expiré', 'expired') };
    const j = Math.floor(ms / JOUR);
    const h = Math.floor((ms % JOUR) / 3600000);
    if (j >= 1) return { grand: String(j), petit: `${T('jour', 'day')}${j > 1 ? 's' : ''} ${h} h` };
    const m = Math.floor((ms % 3600000) / 60000);
    return { grand: `${h} h`, petit: `${m} min` };
  }

  // Anneau : part de data restante (ou de temps restant si data illimitée).
  function anneau(pourcent, couleur, centre, sous) {
    const r = 70;
    const tour = 2 * Math.PI * r;
    return `<svg class="suivi-anneau" viewBox="0 0 180 180" aria-hidden="true">
      <circle cx="90" cy="90" r="${r}" fill="none" stroke="var(--bord)" stroke-width="14"/>
      <circle cx="90" cy="90" r="${r}" fill="none" stroke="${couleur}" stroke-width="14" stroke-linecap="round"
        stroke-dasharray="${(tour * Math.max(0, Math.min(100, pourcent))) / 100} ${tour}" transform="rotate(-90 90 90)"/>
      <text x="90" y="88" text-anchor="middle" font-size="26" font-weight="800" fill="var(--texte)">${esc(centre)}</text>
      <text x="90" y="112" text-anchor="middle" font-size="12.5" fill="var(--texte-3)">${esc(sous)}</text>
    </svg>`;
  }

  function dessiner(d) {
    const actif = d.etat === 'actif';
    const r = reste(d.resteMs);
    const total = d.expire && d.cree ? d.expire - d.cree : null;
    const partTemps = total ? Math.round((d.resteMs / total) * 100) : 100;
    const partData = d.quotaOctets ? Math.round((d.restant / d.quotaOctets) * 100) : null;
    const couleur = (p) => (p <= 10 ? 'var(--rouge)' : p <= 25 ? 'var(--jaune)' : 'var(--accent)');
    const libelles = {
      actif: T('Actif', 'Active'), expire: T('Expiré', 'Expired'), quota: T('Data épuisée', 'Data used up'),
      bloque: T('Bloqué', 'Blocked'), revendeur: T('Suspendu', 'Suspended'),
    };
    const contact = d.marque.contact
      ? `<div class="suivi-contact">📞 ${esc(d.marque.contact)}</div>` : '';
    zone.innerHTML = `
      <header class="suivi-tete">
        <div class="suivi-marque">${esc(d.marque.nom)}</div>
        <div class="suivi-sous">${T('Mon compte', 'My account')}</div>
      </header>
      <section class="carte suivi-carte">
        <div class="suivi-nom">
          <div><span class="muet petit">${T('Compte', 'Account')}</span><h1>${esc(d.nom)}</h1></div>
          <span class="badge b-${esc(d.etat)}">${esc(libelles[d.etat] || d.libelleEtat)}${d.test ? ` · ${T('test', 'trial')}` : ''}</span>
        </div>
        <div class="suivi-anneau-zone">
          ${partData !== null
    ? anneau(partData, couleur(partData), octets(d.restant), T('de data restante', 'data left'))
    : anneau(partTemps, couleur(partTemps), T('Illimitée', 'Unlimited'), T('data', 'data'))}
        </div>
        ${partData !== null ? `<div class="suivi-ligne"><span>${T('Utilisée', 'Used')}</span><b>${octets(d.utilise)} / ${octets(d.quotaOctets)}</b></div>
          <div class="barre ${partData <= 15 ? 'chaud' : ''}"><i data-w="${Math.min(100, Math.round((d.utilise / d.quotaOctets) * 100))}"></i></div>`
    : `<div class="suivi-ligne"><span>${T('Data utilisée', 'Data used')}</span><b>${octets(d.utilise)}</b></div>`}
      </section>
      <section class="suivi-grille">
        <div class="carte suivi-case"><span class="muet petit">${T('Il reste', 'Time left')}</span><b class="suivi-grand">${esc(r.grand)}</b><span class="petit">${esc(r.petit)}</span>
          ${total ? `<div class="barre ${partTemps <= 15 ? 'chaud' : ''}"><i data-w="${Math.max(0, partTemps)}"></i></div>` : ''}</div>
        <div class="carte suivi-case"><span class="muet petit">${T('Appareils connectés', 'Devices online')}</span><b class="suivi-grand">${d.enLigne} / ${d.appareils || '∞'}</b>
          <span class="petit">${d.enLigne ? T('en ligne maintenant', 'online now') : T('aucun pour l\'instant', 'none right now')}</span></div>
      </section>
      <section class="carte suivi-details">
        <div class="suivi-ligne"><span>${T('Fin du compte', 'Expires on')}</span><b>${date(d.expire)}</b></div>
        <div class="suivi-ligne"><span>${T('Protocoles', 'Protocols')}</span><b>${d.protocoles.map((p) => esc(p.toUpperCase())).join(' · ')}</b></div>
        ${!actif ? `<div class="encart attention">${d.etat === 'quota'
    ? T('Votre data est épuisée : contactez votre vendeur pour recharger.', 'Your data is used up: contact your seller to top up.')
    : d.etat === 'expire'
      ? T('Votre compte a expiré : contactez votre vendeur pour le prolonger.', 'Your account has expired: contact your seller to renew it.')
      : T('Votre compte est suspendu : contactez votre vendeur.', 'Your account is suspended: contact your seller.')}</div>` : ''}
      </section>
      ${d.historique ? '<div id="place-historique"></div>' : ''}
      ${d.marque.message ? `<p class="suivi-message">${esc(d.marque.message)}</p>` : ''}
      ${contact}
      <p class="suivi-maj muet petit">${T('Mis à jour', 'Updated')} ${date(d.maintenant)} · <a href="#" id="rafraichir">${T('Actualiser', 'Refresh')}</a></p>`;
    for (const b of zone.querySelectorAll('[data-w]')) b.style.width = `${b.dataset.w}%`;
    placerHistorique(d.historique);
    document.title = `${d.nom} · ${d.marque.nom}`;
    const a = document.getElementById('rafraichir');
    if (a) a.addEventListener('click', (e) => { e.preventDefault(); charger(); });
  }

  // Consommation par heure et par jour. La carte est gardée d'un
  // rafraîchissement à l'autre : la vue choisie et le détail ouvert restent.
  let carteHistorique = null;
  let grapheHistorique = null;
  function placerHistorique(h) {
    const place = document.getElementById('place-historique');
    if (!place || !h || !window.CorridorGraphe) return;
    if (!carteHistorique) {
      carteHistorique = document.createElement('section');
      carteHistorique.className = 'carte suivi-carte';
      const titre = document.createElement('div');
      titre.className = 'suivi-ligne';
      const b = document.createElement('b');
      b.textContent = T('Ma consommation', 'My data use');
      titre.appendChild(b);
      const contenu = document.createElement('div');
      carteHistorique.append(titre, contenu);
      place.replaceWith(carteHistorique);
      grapheHistorique = window.CorridorGraphe.dessiner(contenu, h, { en, octets });
      return;
    }
    place.replaceWith(carteHistorique);
    grapheHistorique.maj(h);
  }

  async function charger() {
    try {
      const r = await fetch('/api/suivi', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Corridor': '1' },
        body: JSON.stringify({ lien }),
        credentials: 'omit',
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erreur || `Erreur ${r.status}`);
      dessiner(j);
      if (!alertesPretes) {
        alertesPretes = true;
        preparerAlertes(j.alertes || {});
      }
    } catch (e) {
      zone.innerHTML = `<section class="carte suivi-carte"><div class="vide"><b>${T('Impossible d\'afficher ce compte', 'Cannot show this account')}</b><p>${esc(e.message)}</p></div></section>`;
    }
  }

  // --- Alertes sur ce téléphone (notifications web) ------------------------
  let alertesPretes = false;
  const zoneAlertes = document.getElementById('alertes');

  function cleServeur(b64) {
    const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  }

  async function api(action, params) {
    const r = await fetch(`/api/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Corridor': '1' },
      body: JSON.stringify(params),
      credentials: 'omit',
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erreur || `Erreur ${r.status}`);
    return j;
  }

  function carteAlertes(contenu) {
    zoneAlertes.innerHTML = `<section class="carte suivi-carte suivi-alertes"><div class="suivi-ligne"><b>🔔 ${T('Alertes sur ce téléphone', 'Alerts on this phone')}</b></div>${contenu}</section>`;
  }

  async function preparerAlertes(conf) {
    if (!conf.actif || !conf.cle) return;
    const palier = `${conf.palierMo} ${T('Mo', 'MB')}`;
    const explication = T(
      `Recevez une notification tous les ${palier} consommés, quand votre data baisse et avant la fin de votre compte, même page fermée.`,
      `Get a notification every ${palier} used, when your data runs low and before your account ends, even with this page closed.`,
    );
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const surEcran = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (!window.isSecureContext || !('serviceWorker' in navigator)) {
      carteAlertes(`<p class="petit muet">${T('Les alertes demandent une connexion sécurisée (certificat) : votre vendeur doit l\'installer.', 'Alerts need a secure connection (certificate): ask your seller to install it.')}</p>`);
      return;
    }
    if (ios && !surEcran) {
      carteAlertes(`<p class="petit">${explication}</p><p class="petit muet">${T('Sur iPhone : touchez Partager puis « Sur l\'écran d\'accueil », ouvrez la page depuis l\'écran d\'accueil, puis activez les alertes.', 'On iPhone: tap Share then « Add to Home Screen », open the page from the home screen, then turn alerts on.')}</p>`);
      return;
    }
    if (!('PushManager' in window) || !('Notification' in window)) {
      carteAlertes(`<p class="petit muet">${T('Ce navigateur ne reçoit pas les notifications : ouvrez ce lien dans Chrome.', 'This browser cannot receive notifications: open this link in Chrome.')}</p>`);
      return;
    }
    let reg;
    try {
      reg = await navigator.serviceWorker.register('/sw.js', { scope: '/c/' });
      await navigator.serviceWorker.ready;
    } catch {
      carteAlertes(`<p class="petit muet">${T('Les alertes ne peuvent pas démarrer sur cette page (certificat non reconnu ?).', 'Alerts cannot start on this page (certificate not trusted?).')}</p>`);
      return;
    }
    const etat = async (message) => {
      const abo = await reg.pushManager.getSubscription();
      if (abo) {
        carteAlertes(`<p class="petit">✅ ${T('Activées : vous serez prévenu sur ce téléphone.', 'On: you will be told on this phone.')}</p>${message ? `<p class="petit muet">${esc(message)}</p>` : ''}
          <button class="btn petit" type="button" id="alertes-non">${T('Désactiver', 'Turn off')}</button>`);
        document.getElementById('alertes-non').addEventListener('click', async () => {
          try { await api('suivi.desabonner', { lien, endpoint: abo.endpoint }); } catch { /* déjà oublié */ }
          await abo.unsubscribe();
          etat();
        });
      } else {
        const refuse = Notification.permission === 'denied';
        carteAlertes(`<p class="petit">${explication}</p>${message ? `<p class="petit muet">${esc(message)}</p>` : ''}
          ${refuse ? `<p class="petit muet">${T('Les notifications sont bloquées pour ce site : autorisez-les dans les réglages du navigateur (cadenas à côté de l\'adresse).', 'Notifications are blocked for this site: allow them in the browser settings (padlock next to the address).')}</p>` : ''}
          <button class="btn primaire large" type="button" id="alertes-oui" ${refuse ? 'disabled' : ''}>🔔 ${T('Activer les alertes', 'Turn alerts on')}</button>`);
        const b = document.getElementById('alertes-oui');
        b.addEventListener('click', async () => {
          b.disabled = true;
          try {
            if ((await Notification.requestPermission()) !== 'granted') {
              etat(T('Vous avez refusé les notifications.', 'You declined notifications.'));
              return;
            }
            const abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleServeur(conf.cle) });
            await api('suivi.abonner', { lien, abonnement: abo.toJSON(), langue: en ? 'en' : 'fr' });
            etat(T('Une première notification vient de partir.', 'A first notification is on its way.'));
          } catch (e) {
            etat(`${T('Impossible d\'activer les alertes', 'Could not turn alerts on')} : ${e.message}`);
          }
        });
      }
    };
    etat();
  }

  charger();
  setInterval(charger, 30000);
})();
