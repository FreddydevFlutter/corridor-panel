'use strict';
// CORRIDOR : interface du panel web (administrateur et revendeurs).
// Sans bibliothèque : tout est ici. Le français est la langue du code ;
// t('…') donne l'anglais quand il est choisi.

(() => {
  // --- Langue ---------------------------------------------------------------
  const EN = {
    'Tableau de bord': 'Dashboard', Comptes: 'Accounts', Revendeurs: 'Resellers', Serveur: 'Server', Journal: 'Activity',
    'Mon compte': 'My account', Déconnexion: 'Log out', Connexion: 'Sign in', 'Nom d\'utilisateur': 'Username',
    'Mot de passe': 'Password', 'Se connecter': 'Sign in', 'Espace administrateur et revendeurs': 'Admin and reseller area',
    Administrateur: 'Administrator', Revendeur: 'Reseller', 'Comptes actifs': 'Active accounts', 'En ligne': 'Online',
    'Expirent sous 3 jours': 'Expiring within 3 days', 'Data consommée': 'Data used', Processeur: 'CPU', Mémoire: 'Memory',
    Disque: 'Disk', Trafic: 'Traffic', Services: 'Services', 'Activité récente': 'Recent activity', Reçu: 'Received', Envoyé: 'Sent',
    'Nouveau compte': 'New account', Test: 'Trial', 'Plusieurs comptes': 'Bulk accounts', 'Exporter (CSV)': 'Export (CSV)',
    'Supprimer les expirés': 'Delete expired', Rechercher: 'Search', Tous: 'All', Actifs: 'Active', Expirés: 'Expired',
    Bloqués: 'Blocked', Tests: 'Trials', Compte: 'Account', État: 'Status', Fin: 'Expires', Appareils: 'Devices', Data: 'Data',
    Protocoles: 'Protocols', Fiche: 'Details', Prolonger: 'Extend', Modifier: 'Edit', Bloquer: 'Block', Débloquer: 'Unblock',
    Supprimer: 'Delete', Annuler: 'Cancel', Enregistrer: 'Save', Créer: 'Create', Fermer: 'Close', 'Copier tout': 'Copy all',
    Copié: 'Copied', illimitée: 'unlimited', illimité: 'unlimited', jamais: 'never', 'Durée (jours)': 'Duration (days)',
    'Durée (heures)': 'Duration (hours)', 'Data (Go)': 'Data (GB)', 'vide ou 0 : illimitée': 'empty or 0: unlimited',
    Note: 'Note', 'Nom (vide : automatique)': 'Name (empty: automatic)', 'Mot de passe (vide : automatique)': 'Password (empty: automatic)',
    Générer: 'Generate', 'Aucun compte': 'No account', 'Nouveau revendeur': 'New reseller', 'Comptes au plus': 'Max accounts',
    'Appareils au plus (tous comptes)': 'Max devices (all accounts)', 'Data à répartir (Go)': 'Data to share (GB)',
    'Validité (jours, 0 : sans fin)': 'Validity (days, 0: no end)', 'Durée maximale d\'un compte (jours)': 'Max account duration (days)',
    'Peut créer des tests': 'Can create trials', Général: 'General', 'Ports et réponse': 'Ports and response', Modules: 'Modules',
    'Bannière SSH': 'SSH banner', Sécurité: 'Security', Maintenance: 'Maintenance', 'Nom affiché': 'Display name', Contact: 'Contact',
    'Message de la fiche': 'Card message', 'Nom de domaine': 'Domain name', 'Adresse e-mail (Let\'s Encrypt)': 'E-mail (Let\'s Encrypt)',
    Certificat: 'Certificate', 'Obtenir un certificat Let\'s Encrypt': 'Get a Let\'s Encrypt certificate', Installer: 'Install',
    Installé: 'Installed', 'Non installé': 'Not installed', Sauvegarde: 'Backup', 'Télécharger la sauvegarde': 'Download backup',
    'Restaurer une sauvegarde': 'Restore a backup', 'Importer NOVA XTUNNEL (users.db)': 'Import NOVA XTUNNEL (users.db)',
    Administrateurs: 'Administrators', 'Changer le mot de passe': 'Change password', 'Mot de passe actuel': 'Current password',
    'Nouveau mot de passe': 'New password', Langue: 'Language', Thème: 'Theme', Automatique: 'Automatic', Clair: 'Light', Sombre: 'Dark',
    Redémarrer: 'Restart', actif: 'active', 'Mes limites': 'My limits', 'Fin de mon compte revendeur': 'My reseller account expires',
    Rechercher_journal: 'Search activity', 'Réglages enregistrés.': 'Settings saved.', 'Jours à ajouter': 'Days to add',
    Autre: 'Other', 'Compte créé.': 'Account created.', 'Compte modifié.': 'Account updated.', 'Compte(s) supprimé(s).': 'Account(s) deleted.',
    Partager: 'Share', 'Liens V2Ray': 'V2Ray links', 'Texte complet': 'Full text', sélectionné: 'selected', 'Tout désélectionner': 'Clear selection',
    Préfixe: 'Prefix', 'Nombre de comptes': 'Number of accounts', 'Même mot de passe pour tous (vide : un par compte)': 'Same password for all (empty: one per account)',
    'Date de fin': 'End date', 'Confier au revendeur': 'Assign to reseller', '— Administrateur —': '— Administrator —',
    'Réponse aux payloads': 'Payload response', 'Texte de la réponse': 'Response text', 'Ports HTTP (payload, WebSocket)': 'HTTP ports (payload, WebSocket)',
    'Ports SSL/TLS': 'SSL/TLS ports', 'Port du panel': 'Panel port', 'Port SSH': 'SSH port', 'Port UDPGW': 'UDPGW port',
    'Anti-torrent': 'Anti-torrent', 'Sites refusés aux tunnels (un par ligne)': 'Sites blocked for tunnels (one per line)',
    'Durée maximale d\'un test (heures)': 'Max trial duration (hours)', 'Supprimer les tests à la fin': 'Delete trials when they end',
    'Supprimer les comptes expirés après (jours, 0 : jamais)': 'Delete expired accounts after (days, 0: never)',
    'Redémarrage automatique du VPS (HH:MM, vide : jamais)': 'Automatic VPS reboot (HH:MM, empty: never)', Aperçu: 'Preview',
    Mode: 'Mode', Aucune: 'None', 'La même pour tous': 'Same for everyone', 'État du compte (dynamique)': 'Account status (dynamic)',
    'Ou fin dans (jours)': 'Or ends in (days)', 'Peut créer des sous-revendeurs': 'Can create sub-resellers', 'Sous-revendeurs': 'Sub-resellers',
  };
  let langue = lireLocal('corridor.langue') || 'fr';
  const t = (s) => (langue === 'en' && EN[s]) || s;

  function lireLocal(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function ecrireLocal(k, v) {
    try { localStorage.setItem(k, v); } catch { /* navigation privée */ }
  }

  // --- Outils ---------------------------------------------------------------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GO = 1024 ** 3;
  const JOUR = 86400000;

  function fmtOctets(o) {
    let v = Number(o) || 0;
    const u = langue === 'en' ? ['B', 'KB', 'MB', 'GB', 'TB'] : ['o', 'Ko', 'Mo', 'Go', 'To'];
    let i = 0;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    return `${i === 0 ? Math.round(v) : v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
  }
  function fmtDebit(o) { return `${fmtOctets(o)}/s`; }
  function fmtDate(ms, heure = true) {
    if (!ms) return t('jamais');
    const d = new Date(ms);
    const z = (n) => String(n).padStart(2, '0');
    return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()}${heure ? ` ${z(d.getHours())}:${z(d.getMinutes())}` : ''}`;
  }
  function reste(ms) {
    if (!ms) return '∞';
    const d = ms - Date.now();
    if (d <= 0) return langue === 'en' ? 'expired' : 'expiré';
    const j = Math.floor(d / JOUR);
    const h = Math.floor((d % JOUR) / 3600000);
    if (j > 0) return langue === 'en' ? `${j}d ${h}h` : `${j} j ${h} h`;
    const m = Math.floor((d % 3600000) / 60000);
    return `${h} h ${m} min`;
  }
  function ilYa(ms) {
    const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 60) return langue === 'en' ? 'just now' : 'à l\'instant';
    if (s < 3600) return langue === 'en' ? `${Math.floor(s / 60)} min ago` : `il y a ${Math.floor(s / 60)} min`;
    if (s < 86400) return langue === 'en' ? `${Math.floor(s / 3600)} h ago` : `il y a ${Math.floor(s / 3600)} h`;
    return fmtDate(ms);
  }
  function fmtDuree(s) {
    const j = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    return j ? `${j} j ${h} h` : `${h} h ${Math.floor((s % 3600) / 60)} min`;
  }
  function pourcent(a, b) { return b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0; }
  function largeurs(el) {
    for (const b of $$('[data-w]', el)) b.style.width = `${b.dataset.w}%`;
  }
  function motDePasse(n = 8) {
    const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const v = new Uint32Array(n);
    crypto.getRandomValues(v);
    return [...v].map((x) => a[x % a.length]).join('');
  }
  function telecharger(nom, contenu, type = 'application/json') {
    const url = URL.createObjectURL(new Blob([contenu], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function copier(texte) {
    try {
      await navigator.clipboard.writeText(texte);
    } catch {
      const z = document.createElement('textarea');
      z.value = texte;
      document.body.appendChild(z);
      z.select();
      document.execCommand('copy');
      z.remove();
    }
    toast(t('Copié'));
  }
  function lireFichier(f) {
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => ok(r.result);
      r.onerror = () => ko(new Error('Lecture impossible'));
      r.readAsText(f);
    });
  }

  // --- Icônes ---------------------------------------------------------------
  const P = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const I = {
    tableau: P('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
    comptes: P('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
    revendeurs: P('<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9h18M9 20v-6h6v6"/>'),
    serveur: P('<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>'),
    journal: P('<path d="M12 8v4l3 2"/><circle cx="12" cy="12" r="9"/>'),
    moi: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    plus: P('<path d="M12 5v14M5 12h14"/>'),
    test: P('<path d="M10 2h4M12 14l3-3"/><circle cx="12" cy="14" r="8"/>'),
    groupe: P('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>'),
    export: P('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    oeil: P('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    stylo: P('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
    cadenas: P('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
    ouvert: P('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>'),
    poubelle: P('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
    horloge: P('<circle cx="12" cy="12" r="9"/><path d="M12 7v5h4"/>'),
    copie: P('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
    loupe: P('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
    x: P('<path d="M18 6L6 18M6 6l12 12"/>'),
    sortie: P('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
    signal: P('<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01M1.5 9a15 15 0 0 1 21 0"/>'),
    alerte: P('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
    data: P('<path d="M3 12h4l3 8 4-16 3 8h4"/>'),
    relance: P('<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'),
    whatsapp: P('<path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.5-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>'),
    telegram: P('<path d="M21 4L3 11l6 2 2 6 3-4 5 4z"/><path d="M9 13l12-9"/>'),
    lune: P('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  };
  let nLogo = 0;
  const logo = () => { nLogo += 1; return `<svg viewBox="0 0 64 64"><defs><linearGradient id="lg${nLogo}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#8b7bff"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="#0c1222"/><path d="M44 20.5A16 16 0 1 0 44 43.5" fill="none" stroke="url(#lg${nLogo})" stroke-width="7" stroke-linecap="round"/><path d="M22 32h22m-6-6 6 6-6 6" fill="none" stroke="#e8ecf6" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };

  // --- État -----------------------------------------------------------------
  const S = {
    profil: null,
    page: 'tableau',
    comptes: [],
    revendeurs: [],
    filtre: 'tous',
    recherche: '',
    // Recherche de la page Revendeurs (gardée quand la page se redessine)
    rechercheRev: '',
    filtreRevendeur: null,
    // Host choisi dans le panneau Hosts : la liste des comptes n'en montre que les siens.
    filtreHost: null,
    hostsServeur: [],
    selection: new Set(),
    minuteries: [],
    reglages: null,
    onglet: 'general',
  };
  const admin = () => S.profil && S.profil.role !== 'revendeur';

  // --- API ------------------------------------------------------------------
  // Le panel a été mis à jour pendant que la page était ouverte : l'ancien
  // écran ne connaît pas les nouvelles options. Un bouton propose de
  // recharger, et le prochain changement de page recharge tout seul.
  const VERSION_PAGE = (() => {
    try { return new URL(document.currentScript.src).searchParams.get('v') || ''; } catch { return ''; }
  })();
  function verifierVersion(v) {
    if (!v || !VERSION_PAGE || v === VERSION_PAGE || S.miseAJour) return;
    S.miseAJour = true;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn primaire maj-panel';
    b.textContent = langue === 'en' ? 'The panel has been updated: reload' : 'Le panel a été mis à jour : recharger';
    b.addEventListener('click', () => location.reload());
    document.body.appendChild(b);
  }

  async function api(action, params = {}) {
    let r;
    try {
      r = await fetch(`/api/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Corridor': '1' },
        body: JSON.stringify(params),
        credentials: 'same-origin',
      });
    } catch {
      throw new Error(langue === 'en' ? 'Server unreachable.' : 'Serveur injoignable.');
    }
    verifierVersion(r.headers.get('X-Corridor-Version'));
    let j = {};
    try { j = await r.json(); } catch { /* vide */ }
    if (r.status === 401 && action !== 'connexion') {
      const avait = !!S.profil;
      S.profil = null;
      arreterMinuteries();
      afficherConnexion(avait ? j.erreur : null);
      throw new Error(j.erreur || 'Session expirée');
    }
    if (!r.ok) throw new Error(j.erreur || `Erreur ${r.status}`);
    return j;
  }

  // Lance une action, affiche l'erreur s'il y en a une.
  async function essayer(f, bouton) {
    const avant = bouton ? bouton.innerHTML : null;
    if (bouton) {
      bouton.disabled = true;
      bouton.innerHTML = '<span class="chargement"></span>';
    }
    try {
      return await f();
    } catch (e) {
      toast(e.message, 'ko');
      return undefined;
    } finally {
      if (bouton && bouton.isConnected) {
        bouton.disabled = false;
        bouton.innerHTML = avant;
      }
    }
  }

  function toast(message, type = 'ok') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), type === 'ko' ? 7000 : 3500);
  }

  // --- Fenêtres -------------------------------------------------------------
  function fenetre({ titre, corps, pied = '', large = false }) {
    const v = document.createElement('div');
    v.className = 'voile';
    v.innerHTML = `<div class="fenetre ${large ? 'large' : ''}" role="dialog" aria-modal="true">
      <div class="fenetre-tete"><h3>${titre}</h3><button class="btn fantome icone" data-fermer aria-label="${t('Fermer')}">${I.x}</button></div>
      <div class="fenetre-corps">${corps}</div>
      ${pied ? `<div class="fenetre-pied">${pied}</div>` : ''}
    </div>`;
    const fermer = () => {
      v.remove();
      document.removeEventListener('keydown', touche);
    };
    const touche = (e) => { if (e.key === 'Escape') fermer(); };
    v.addEventListener('mousedown', (e) => { if (e.target === v) fermer(); });
    v.addEventListener('click', (e) => { if (e.target.closest('[data-fermer]')) fermer(); });
    document.addEventListener('keydown', touche);
    document.body.appendChild(v);
    largeurs(v);
    const premier = $('input:not([type=hidden]):not([type=checkbox]), select, textarea', v);
    if (premier) setTimeout(() => premier.focus(), 30);
    v.fermer = fermer;
    return v;
  }

  function confirmer(message, { bouton = t('Supprimer'), danger = true } = {}) {
    return new Promise((ok) => {
      const f = fenetre({
        titre: langue === 'en' ? 'Confirm' : 'Confirmer',
        corps: `<p>${message}</p>`,
        pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn ${danger ? 'danger' : 'primaire'}" data-oui>${bouton}</button>`,
      });
      let repondu = false;
      $('[data-oui]', f).addEventListener('click', () => { repondu = true; f.fermer(); ok(true); });
      const obs = new MutationObserver(() => { if (!f.isConnected) { obs.disconnect(); if (!repondu) ok(false); } });
      obs.observe(document.body, { childList: true });
    });
  }

  function valeurs(form) {
    const d = {};
    for (const el of $$('[name]', form)) {
      if (el.type === 'checkbox') {
        if (el.dataset.liste !== undefined) {
          d[el.name] = d[el.name] || [];
          if (el.checked) d[el.name].push(el.value);
        } else d[el.name] = el.checked;
      } else d[el.name] = el.value.trim();
    }
    return d;
  }

  // --- Connexion ------------------------------------------------------------
  function afficherConnexion(message) {
    $('#app').innerHTML = `<div class="connexion"><form class="connexion-carte" id="form-connexion" autocomplete="on">
      <div class="logo">${logo()}<div>CORRIDOR<small>${t('Espace administrateur et revendeurs')}</small></div></div>
      <h1>${t('Connexion')}</h1>
      <p>${langue === 'en' ? 'Manage your SSH, V2Ray and UDP accounts.' : 'Gérez vos comptes SSH, V2Ray et UDP.'}</p>
      ${message ? `<div class="encart attention">${esc(message)}</div>` : ''}
      <div class="champ"><label for="c-nom">${t('Nom d\'utilisateur')}</label><input class="entree" id="c-nom" name="nom" autocomplete="username" required autocapitalize="none" spellcheck="false"></div>
      <div class="champ"><label for="c-mdp">${t('Mot de passe')}</label><input class="entree" id="c-mdp" name="motDePasse" type="password" autocomplete="current-password" required></div>
      <button class="btn primaire large" type="submit">${t('Se connecter')}</button>
      <div class="connexion-pied"><span>CORRIDOR</span><span><a href="#" data-langue="fr">FR</a> · <a href="#" data-langue="en">EN</a></span></div>
    </form></div>`;
    $('#c-nom').focus();
    $('#form-connexion').addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = $('button[type=submit]', e.target);
      const d = valeurs(e.target);
      const r = await essayer(() => api('connexion', d), b);
      if (r) demarrer();
    });
  }

  // --- Coquille -------------------------------------------------------------
  function pages() {
    const p = [
      ['tableau', t('Tableau de bord'), I.tableau],
      ['comptes', t('Comptes'), I.comptes],
    ];
    if (admin()) p.push(['revendeurs', t('Revendeurs'), I.revendeurs], ['serveur', t('Serveur'), I.serveur]);
    // Un revendeur qui peut créer des sous-revendeurs (ou en a) les gère ici.
    else if (S.profil.peutCreerRevendeurs || S.profil.sousRevendeurs) p.push(['revendeurs', t('Sous-revendeurs'), I.revendeurs]);
    p.push(['journal', t('Journal'), I.journal], ['moi', t('Mon compte'), I.moi]);
    return p;
  }

  function afficherCoquille() {
    const p = S.profil;
    const nav = pages().map(([id, nom, ic]) => `<button class="nav-lien" data-page="${id}">${ic}<span>${nom}</span></button>`).join('');
    const navMobile = pages().filter(([id]) => id !== 'journal').map(([id, nom, ic]) => `<button class="nav-lien" data-page="${id}">${ic}<span>${nom.split(' ')[0]}</span></button>`).join('');
    $('#app').innerHTML = `<div class="coquille">
      <aside class="cote">
        <div class="logo">${logo()}<div>${esc(p.marque.nom)}<small>Panel ${esc(p.version)}${p.simulation ? ' · simulation' : ''}</small></div></div>
        <div class="nav-titre">${langue === 'en' ? 'Menu' : 'Menu'}</div>
        ${nav}
        <div class="cote-pied">
          <div class="qui"><div class="avatar">${esc(p.nom.slice(0, 2).toUpperCase())}</div><div><b>${esc(p.nom)}</b><span>${p.role === 'revendeur' ? t('Revendeur') : t('Administrateur')}</span></div></div>
          <button class="nav-lien" data-action="deconnexion">${I.sortie}<span>${t('Déconnexion')}</span></button>
        </div>
      </aside>
      <div>
        <div class="mobile-haut"><div class="logo">${logo()}<div>${esc(p.marque.nom)}</div></div><button class="btn fantome icone" data-action="deconnexion" aria-label="${t('Déconnexion')}">${I.sortie}</button></div>
        <main class="principal" id="contenu"></main>
      </div>
      <nav class="mobile-nav">${navMobile}</nav>
    </div>`;
  }

  function arreterMinuteries() {
    for (const m of S.minuteries) clearInterval(m);
    S.minuteries = [];
  }

  function aller(page) {
    if (!pages().some(([id]) => id === page)) page = 'tableau';
    if (S.miseAJour) { location.hash = `#/${page}`; location.reload(); return; }
    S.page = page;
    if (location.hash !== `#/${page}`) history.replaceState(null, '', `#/${page}`);
    arreterMinuteries();
    for (const b of $$('[data-page]')) b.classList.toggle('actif', b.dataset.page === page);
    const c = $('#contenu');
    c.innerHTML = '<div class="vide"><span class="chargement"></span></div>';
    window.scrollTo(0, 0);
    ({ tableau: pageTableau, comptes: pageComptes, revendeurs: pageRevendeurs, serveur: pageServeur, journal: pageJournal, moi: pageMoi })[page]();
  }

  function entete(titre, sous, actions = '') {
    return `<div class="haut"><div><h2>${titre}</h2>${sous ? `<p>${sous}</p>` : ''}</div><div class="haut-actions">${actions}</div></div>`;
  }

  // --- Tableau de bord ------------------------------------------------------
  function jauge(valeur, libelle, detail) {
    const r = 38;
    const tour = 2 * Math.PI * r;
    const couleur = valeur > 85 ? 'var(--rouge)' : valeur > 65 ? 'var(--jaune)' : 'var(--accent)';
    return `<div class="jauge"><svg viewBox="0 0 92 92"><circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--bord)" stroke-width="8"/>
      <circle cx="46" cy="46" r="${r}" fill="none" stroke="${couleur}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(tour * valeur) / 100} ${tour}" transform="rotate(-90 46 46)"/>
      <text x="46" y="51" text-anchor="middle" font-size="17" font-weight="800" fill="var(--texte)">${valeur}%</text></svg>
      <div class="t">${libelle}</div><div class="v">${detail || ''}</div></div>`;
  }

  function courbe(mesures) {
    const L = 600;
    const H = 120;
    if (mesures.length < 2) return `<svg class="courbe" viewBox="0 0 ${L} ${H}"></svg>`;
    const max = Math.max(1024, ...mesures.map((m) => Math.max(m.reseau.rx, m.reseau.tx)));
    const chemin = (k) => mesures.map((m, i) => `${i ? 'L' : 'M'}${((i / (mesures.length - 1)) * L).toFixed(1)},${(H - 6 - ((m.reseau[k] / max) * (H - 14))).toFixed(1)}`).join(' ');
    const rx = chemin('rx');
    return `<svg class="courbe" viewBox="0 0 ${L} ${H}" preserveAspectRatio="none">
      <defs><linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity="0.3"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
      <path d="${rx} L${L},${H} L0,${H} Z" fill="url(#gr)"/>
      <path d="${rx}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <path d="${chemin('tx')}" fill="none" stroke="var(--accent-2)" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
    </svg>`;
  }

  function kpi(libelle, valeur, sous, icone, classe) {
    return `<div class="carte kpi"><div class="etiquette"><span class="pastille ${classe}">${icone}</span>${libelle}</div><div class="valeur">${valeur}</div><div class="sous">${sous}</div></div>`;
  }

  function evenements(liste) {
    if (!liste.length) return `<div class="muet petit">${langue === 'en' ? 'Nothing yet.' : 'Rien pour l\'instant.'}</div>`;
    return `<div class="activite">${liste.map((j) => `<div class="evt"><div class="quand">${ilYa(j.t)}</div><div><div class="quoi">${esc(j.detail)}</div><div class="par">${esc(j.qui)}</div></div></div>`).join('')}</div>`;
  }

  // f : mise en forme des nombres (fmtOctets pour la data) ; montre aussi ce qui reste.
  function limite(libelle, utilise, max, f = String) {
    if (!max) return `<div class="limite"><div class="limite-tete"><b>${libelle}</b><span>${f(utilise)} · ${t('illimité')}</span></div></div>`;
    const p = pourcent(utilise, max);
    const r = Math.max(0, max - utilise);
    return `<div class="limite"><div class="limite-tete"><b>${libelle}</b><span>${f(utilise)} / ${f(max)} · <b class="${r ? 'reste-ok' : 'reste-zero'}">${langue === 'en' ? `${f(r)} left` : `reste ${f(r)}`}</b></span></div><div class="barre ${p > 85 ? 'chaud' : ''}"><i data-w="${p}"></i></div></div>`;
  }

  async function pageTableau() {
    const c = $('#contenu');
    const dessiner = async () => {
      const d = await api('tableau').catch((e) => { toast(e.message, 'ko'); return null; });
      if (!d || S.page !== 'tableau') return;
      const k = d.comptes;
      let html = entete(t('Tableau de bord'), admin() ? `${esc(d.systeme.domaine || d.systeme.ip)} · ${esc(d.systeme.nom)}` : `${t('Revendeur')} · ${esc(S.profil.nom)}`,
        `<button class="btn primaire" data-action="nouveau">${I.plus}${t('Nouveau compte')}</button>`);
      // Revendeur passé sur un autre serveur : ses comptes d'ici continuent.
      const dep = !admin() && S.profil.revendeur && S.profil.revendeur.deplace;
      if (dep) {
        const lien = /^https?:\/\//i.test(dep.vers || '') ? `<a href="${esc(dep.vers)}" target="_blank" rel="noopener">${esc(dep.vers)}</a>` : esc(dep.vers || '');
        html += `<div class="encart attention">${langue === 'en'
          ? `<b>You have moved to the new server</b>${lien ? ` : ${lien}` : ''}. Create and renew your accounts there. Your accounts on this server keep working until they end, without extension.`
          : `<b>Vous êtes passé sur le nouveau serveur</b>${lien ? ` : ${lien}` : ''}. Créez et renouvelez-y vos comptes. Vos comptes de ce serveur continuent jusqu'à leur fin, sans prolongation.`}</div>`;
      }
      html += `<div class="kpis">
        ${kpi(t('Comptes actifs'), k.actifs, `${k.total} ${langue === 'en' ? 'in total' : 'au total'} · ${k.expires} ${langue === 'en' ? 'expired' : 'expiré(s)'}`, I.comptes, 'p-accent')}
        ${kpi(t('En ligne'), k.enLigne, `${k.connexions} ${langue === 'en' ? 'connection(s)' : 'connexion(s)'}`, I.signal, 'p-vert')}
        ${kpi(t('Expirent sous 3 jours'), k.bientot, `${k.tests} ${langue === 'en' ? 'trial(s)' : 'test(s)'}`, I.horloge, 'p-jaune')}
        ${kpi(t('Data consommée'), fmtOctets(k.data), langue === 'en' ? 'all accounts' : 'tous les comptes', I.data, 'p-violet')}
      </div>`;
      if (admin()) {
        const s = d.systeme;
        const m = s.mesures[s.mesures.length - 1] || { memoire: {}, reseau: {}, charge: [] };
        const mem = pourcent(m.memoire.utilise, m.memoire.total);
        const disque = m.disque ? pourcent(m.disque.total - m.disque.libre, m.disque.total) : 0;
        html += `<div class="tableau-bord"><div class="pile">
          <div class="carte"><div class="carte-tete"><h3>${t('Serveur')}</h3><span class="muet petit">${langue === 'en' ? 'Up' : 'En marche'} ${fmtDuree(m.enMarche || 0)} · ${langue === 'en' ? 'load' : 'charge'} ${(m.charge || [])[0] ?? '–'}</span></div>
            <div class="carte-corps"><div class="jauges">
              ${jauge(m.cpu || 0, t('Processeur'), `${m.coeurs || '?'} ${langue === 'en' ? 'cores' : 'cœurs'}`)}
              ${jauge(mem, t('Mémoire'), `${fmtOctets(m.memoire.utilise)} / ${fmtOctets(m.memoire.total)}`)}
              ${jauge(disque, t('Disque'), m.disque ? `${fmtOctets(m.disque.libre)} ${langue === 'en' ? 'free' : 'libres'}` : '')}
            </div></div></div>
          <div class="carte"><div class="carte-tete"><h3>${t('Trafic')} <span class="muet petit">${esc(m.reseau.iface || '')}</span></h3><span class="petit">↓ ${fmtDebit(m.reseau.rx || 0)} · ↑ ${fmtDebit(m.reseau.tx || 0)}</span></div>
            <div class="carte-corps">${courbe(s.mesures)}<div class="legende"><span><i class="l-rx"></i>${t('Reçu')}</span><span><i class="l-tx"></i>${t('Envoyé')}</span>
            ${m.reseau.totalRx != null ? `<span class="muet">${langue === 'en' ? 'Since boot' : 'Depuis le démarrage'} : ↓ ${fmtOctets(m.reseau.totalRx)} · ↑ ${fmtOctets(m.reseau.totalTx)}</span>` : ''}</div></div></div>
        </div><div class="pile">
          <div class="carte"><div class="carte-tete"><h3>${t('Services')}</h3></div><div class="carte-corps"><div class="services">
            ${s.services.map((x) => `<div class="service"><span><span class="point ${x.etat === 'active' ? 'ok' : 'ko'}"></span>${esc(x.libelle)}</span>
              ${x.etat === 'active' ? `<span class="muet petit">${t('actif')}</span>` : `<button class="btn petit" data-action="relancer" data-service="${esc(x.nom)}">${I.relance}${t('Redémarrer')}</button>`}</div>`).join('')}
          </div>${s.orphelins ? `<div class="encart attention petit">${s.orphelins} ${langue === 'en' ? 'Linux account(s) of the group are missing from the database (locked).' : 'compte(s) Linux du groupe absent(s) de la base (verrouillés).'} <a href="#" data-action="orphelins">${t('Supprimer')}</a></div>` : ''}</div></div>
          <div class="carte"><div class="carte-tete"><h3>${t('Activité récente')}</h3><a href="#/journal" class="petit">${langue === 'en' ? 'All' : 'Tout voir'}</a></div><div class="carte-corps">${evenements(d.journal)}</div></div>
        </div></div>`;
      } else {
        const r = d.revendeur;
        html += `<div class="tableau-bord"><div class="carte"><div class="carte-tete"><h3>${t('Mes limites')}</h3><span class="badge b-${r.etat === 'actif' ? 'actif' : 'expire'}">${esc(r.etat)}</span></div><div class="carte-corps">
          ${limite(t('Comptes'), r.stats.comptesEngages, r.limiteComptes)}
          ${limite(t('Appareils'), r.stats.appareilsEngages, r.limiteAppareils)}
          ${limite(langue === 'en' ? 'Data allotted' : 'Data répartie', r.stats.quotaEngage, r.quotaOctets, fmtOctets)}
          ${r.stats.sousRevendeurs ? `<div class="petit muet">🏪 ${r.stats.sousRevendeurs} ${langue === 'en' ? 'sub-reseller(s): their limits are counted in yours' : 'sous-revendeur(s) : leurs limites sont comptées dans les vôtres'}</div>` : ''}
          <div class="petit muet">${langue === 'en' ? 'Used by your customers' : 'Consommée par vos clients'} : <b>${fmtOctets(r.stats.utilise)}</b> · ${r.stats.enLigne} ${t('En ligne').toLowerCase()}</div>
          <div class="encart">${t('Fin de mon compte revendeur')} : <b>${fmtDate(r.expire)}</b> (${reste(r.expire)})${r.dureeMaxJours ? ` · ${langue === 'en' ? 'max' : 'au plus'} ${r.dureeMaxJours} ${langue === 'en' ? 'days per account' : 'jours par compte'}` : ''}</div>
          <div class="puces">${r.protocoles.map((x) => `<span class="proto">${esc(x.toUpperCase())}</span>`).join('')}</div>
        </div></div>
        <div class="carte"><div class="carte-tete"><h3>${t('Activité récente')}</h3></div><div class="carte-corps">${evenements(d.journal)}</div></div></div>`;
      }
      c.innerHTML = html;
      largeurs(c);
    };
    await dessiner();
    S.minuteries.push(setInterval(dessiner, 5000));
  }

  // --- Comptes --------------------------------------------------------------
  const FILTRES = [
    ['tous', 'Tous', () => true],
    ['actif', 'Actifs', (c) => c.etat === 'actif'],
    ['enligne', 'En ligne', (c) => c.enLigne > 0],
    ['expire', 'Expirés', (c) => c.etat === 'expire'],
    ['bloque', 'Bloqués', (c) => ['bloque', 'quota', 'revendeur'].includes(c.etat)],
    ['test', 'Tests', (c) => c.test],
  ];

  function comptesFiltres() {
    const f = FILTRES.find((x) => x[0] === S.filtre)[2];
    const q = S.recherche.toLowerCase();
    return S.comptes.filter((c) => f(c)
      && (!S.filtreRevendeur || (c.revendeur && c.revendeur.id === S.filtreRevendeur))
      && (!S.filtreHost || c.hostEffectif === S.filtreHost)
      && (!q || c.nom.toLowerCase().includes(q) || (c.note || '').toLowerCase().includes(q) || (c.revendeur && c.revendeur.nom.includes(q)) || (c.host || '').includes(q)));
  }

  function ligneCompte(c) {
    const p = c.quotaOctets ? pourcent(c.utilise, c.quotaOctets) : 0;
    return `<tr data-nom="${esc(c.nom)}">
      <td class="case"><input type="checkbox" data-choix="${esc(c.nom)}" ${S.selection.has(c.nom) ? 'checked' : ''} aria-label="${esc(c.nom)}"></td>
      <td data-l="${t('Compte')}"><div class="nom">${esc(c.nom)}${c.test ? `<span class="badge b-test">${t('Test')}</span>` : ''}</div>
        <div class="petit muet">${[c.revendeur && admin() ? `🏪 ${esc(c.revendeur.nom)}` : '', c.host ? `🌐 ${esc(c.host)}` : '', esc(c.note)].filter(Boolean).join(' · ')}</div></td>
      <td data-l="${t('État')}"><span class="badge b-${c.etat}">${esc(langue === 'en' ? c.etat : c.libelleEtat)}</span></td>
      <td data-l="${t('Fin')}"><div>${fmtDate(c.expire)}</div><div class="petit muet">${reste(c.expire)}</div></td>
      <td data-l="${t('Appareils')}"><span class="${c.enLigne ? 'en-ligne' : 'muet'}">${c.enLigne}</span> / ${c.appareils || '∞'}</td>
      <td data-l="${t('Data')}" class="cellule-data"><div class="petit">${fmtOctets(c.utilise)} ${c.quotaOctets ? `/ ${fmtOctets(c.quotaOctets)}` : `<span class="muet">· ${t('illimitée')}</span>`}</div>
        ${c.quotaOctets ? `<div class="barre ${p > 85 ? 'chaud' : ''}"><i data-w="${p}"></i></div>` : ''}</td>
      <td data-l="${t('Protocoles')}">${c.protocoles.map((x) => `<span class="proto">${esc(x.toUpperCase())}</span>`).join('')}</td>
      <td><div class="actions-ligne">
        <button class="btn petit" data-action="fiche" title="${t('Fiche')}">${I.oeil}<span>${t('Fiche')}</span></button>
        ${admin() || !(S.profil.revendeur && S.profil.revendeur.deplace) ? `<button class="btn icone petit fantome" data-action="prolonger" title="${t('Prolonger')}">${I.horloge}</button>` : ''}
        <button class="btn icone petit fantome" data-action="modifier" title="${t('Modifier')}">${I.stylo}</button>
        <button class="btn icone petit fantome" data-action="bloquer" title="${c.bloque ? t('Débloquer') : t('Bloquer')}">${c.bloque ? I.ouvert : I.cadenas}</button>
        <button class="btn icone petit fantome" data-action="supprimer" title="${t('Supprimer')}">${I.poubelle}</button>
      </div></td></tr>`;
  }

  function dessinerListe() {
    const zone = $('#zone-comptes');
    if (!zone) return;
    const liste = comptesFiltres();
    for (const [id, , f] of FILTRES) {
      const b = $(`[data-filtre="${id}"] b`);
      if (b) b.textContent = S.comptes.filter(f).length;
    }
    $$('[data-filtre]').forEach((b) => b.classList.toggle('actif', b.dataset.filtre === S.filtre));
    const sel = [...S.selection].filter((n) => S.comptes.some((c) => c.nom === n));
    S.selection = new Set(sel);
    $('#zone-selection').innerHTML = sel.length
      ? `<div class="selection"><b>${sel.length}</b> ${t('sélectionné')} <button class="btn petit danger" data-action="supprimer-selection">${I.poubelle}${t('Supprimer')}</button><button class="btn petit fantome" data-action="deselectionner">${t('Tout désélectionner')}</button></div>`
      : '';
    if (!liste.length) {
      zone.innerHTML = `<div class="vide">${I.comptes}<div>${t('Aucun compte')}</div></div>`;
      return;
    }
    zone.innerHTML = `<div class="table-enveloppe"><table class="liste cartes"><thead><tr>
      <th class="case"><input type="checkbox" data-action="tout" aria-label="Tout"></th><th>${t('Compte')}</th><th>${t('État')}</th><th>${t('Fin')}</th><th>${t('Appareils')}</th><th>${t('Data')}</th><th>${t('Protocoles')}</th><th></th>
    </tr></thead><tbody>${liste.map(ligneCompte).join('')}</tbody></table></div>`;
    largeurs(zone);
  }

  async function chargerComptes() {
    const r = await api('comptes.liste');
    S.comptes = r.comptes;
    if (S.page === 'comptes') dessinerListe();
  }

  async function pageComptes() {
    const c = $('#contenu');
    const titreRev = S.filtreRevendeur ? (S.revendeurs.find((r) => r.id === S.filtreRevendeur) || {}).nom : null;
    const voirTout = langue === 'en' ? 'show all' : 'voir tout';
    const filtres = [
      titreRev ? `🏪 ${esc(titreRev)} · <a href="#" data-action="tous-revendeurs">${voirTout}</a>` : '',
      S.filtreHost ? `🌐 ${esc(S.filtreHost)} · <a href="#" data-action="tous-hosts">${voirTout}</a>` : '',
    ].filter(Boolean).join(' &nbsp; ');
    c.innerHTML = `${entete(t('Comptes'), filtres || (langue === 'en' ? 'SSH, V2Ray and UDP accounts' : 'Comptes SSH, V2Ray et UDP'),
      `<button class="btn primaire" data-action="nouveau">${I.plus}${t('Nouveau compte')}</button>
       <button class="btn" data-action="test">${I.test}${t('Test')}</button>
       <button class="btn" data-action="multiples">${I.groupe}${t('Plusieurs comptes')}</button>`)}
      <div class="barre-outils">
        <div class="recherche">${I.loupe}<input class="entree" id="recherche" placeholder="${t('Rechercher')}…" value="${esc(S.recherche)}" autocomplete="off"></div>
        <div class="filtres">${FILTRES.map(([id, nom]) => `<button class="filtre" data-filtre="${id}">${t(nom)} <b>0</b></button>`).join('')}</div>
        <span class="muet"></span>
        <button class="btn fantome petit" data-action="hosts">${I.globe}Hosts</button>
        <button class="btn fantome petit" data-action="csv">${I.export}${t('Exporter (CSV)')}</button>
        <button class="btn fantome petit" data-action="supprimer-expires">${I.poubelle}${t('Supprimer les expirés')}</button>
      </div>
      <div id="zone-selection"></div>
      <div class="carte" id="zone-comptes"><div class="vide"><span class="chargement"></span></div></div>`;
    $('#recherche').addEventListener('input', (e) => { S.recherche = e.target.value.trim(); dessinerListe(); });
    if (admin() && !S.revendeurs.length) api('revendeurs.liste').then((r) => { S.revendeurs = r.revendeurs; }).catch(() => {});
    await chargerComptes().catch((e) => toast(e.message, 'ko'));
    S.minuteries.push(setInterval(() => {
      if (!document.querySelector('.voile')) chargerComptes().catch(() => {});
    }, 15000));
  }

  function choixProtocoles(choisis) {
    const p = S.profil;
    const noms = { ssh: 'SSH', v2ray: 'V2Ray', udp: 'UDP Custom', zivpn: 'ZiVPN' };
    const modules = { ssh: true, v2ray: p.modules.v2ray, udp: p.modules.udpCustom, zivpn: p.modules.zivpn };
    return `<div class="puces">${p.protocolesPermis.map((x) => `<label class="puce-choix"><input type="checkbox" name="protocoles" data-liste value="${x}" ${choisis.includes(x) ? 'checked' : ''}>${noms[x]}${modules[x] ? '' : ` <span class="muet petit">(${langue === 'en' ? 'off' : 'arrêté'})</span>`}</label>`).join('')}</div>`;
  }

  function choixRevendeur(actuel) {
    if (!admin() || !S.revendeurs.length) return '';
    return `<div class="champ"><label>${t('Confier au revendeur')}</label><select class="entree" name="revendeur"><option value="">${t('— Administrateur —')}</option>
      ${S.revendeurs.map((r) => `<option value="${r.id}" ${actuel === r.id ? 'selected' : ''}>${esc(r.nom)}</option>`).join('')}</select></div>`;
  }

  // --- Hosts ----------------------------------------------------------------
  // Le host d'un compte : un host du serveur (le host par défaut, ou un de la
  // liste) ou son propre host, qui va dans sa payload CDN et ses liens V2Ray.
  // Un revendeur dont le host est imposé n'a pas le choix.
  const nomHost = (h) => `${h.nom ? `${h.nom} · ${h.hote}` : h.hote}${h.type === 'relais' ? ` (${langue === 'en' ? 'relay, V2Ray only' : 'relais, V2Ray seulement'})` : ''}`;

  // Propres hosts (hors liste du serveur) déjà donnés à des comptes.
  function hostsPropres() {
    const serveur = new Set(S.profil.hosts.map((h) => h.hote));
    return [...new Set(S.comptes.map((c) => c.host).filter((h) => h && !serveur.has(h)))].sort();
  }

  // actuel : host du compte ('' : le host par défaut).
  function choixHost(actuel, { libelle = 'Host', aide = true } = {}) {
    const p = S.profil;
    const defaut = p.hostDefaut;
    if (!p.hostLibre) {
      const h = p.hostRevendeur || defaut;
      return h ? `<div class="champ"><label>${libelle}</label><div class="encart petit">🌐 ${esc(h)}</div></div>` : '';
    }
    const autres = p.hosts.filter((h) => !h.defaut);
    const propres = hostsPropres();
    const v = actuel || '';
    const autre = !!v && !autres.some((h) => h.hote === v) && !propres.includes(v);
    return `<div class="champ" data-host><label>${libelle}</label>
      <select class="entree" data-host-choix aria-label="${libelle}">
        <option value="" ${v ? '' : 'selected'}>${defaut ? `${langue === 'en' ? 'Default' : 'Par défaut'} · ${esc(nomHost(p.hosts.find((h) => h.defaut) || { hote: defaut }))}` : (langue === 'en' ? 'Default (no CDN)' : 'Par défaut (aucun CDN)')}</option>
        ${autres.map((h) => `<option value="${esc(h.hote)}" ${v === h.hote ? 'selected' : ''}>${esc(nomHost(h))}</option>`).join('')}
        ${propres.length ? `<optgroup label="${langue === 'en' ? 'Own hosts already given' : 'Propres hosts déjà donnés'}">${propres.map((h) => `<option value="${esc(h)}" ${v === h ? 'selected' : ''}>${esc(h)}</option>`).join('')}</optgroup>` : ''}
        <option value="__autre" ${autre ? 'selected' : ''}>${langue === 'en' ? 'Its own host…' : 'Son propre host…'}</option>
      </select>
      <input class="entree mono ${autre ? '' : 'cache'}" data-host-autre value="${autre ? esc(v) : ''}" placeholder="d1234abcd.cloudfront.net" autocapitalize="none" spellcheck="false" maxlength="253" aria-label="${langue === 'en' ? 'Own host' : 'Propre host'}">
      ${aide ? `<span class="aide">${langue === 'en' ? 'Goes into the CDN payload and the V2Ray links of the account.' : 'Va dans la payload CDN et les liens V2Ray du compte.'}</span>` : ''}
    </div>`;
  }

  // Host choisi dans une fenêtre (undefined : pas de choix possible).
  function lireHost(zone) {
    const s = $('[data-host-choix]', zone);
    if (!s) return undefined;
    return s.value === '__autre' ? $('[data-host-autre]', zone).value.trim() : s.value;
  }

  function poserHost(zone, h) {
    const s = $('[data-host-choix]', zone);
    if (!s) return;
    const autre = $('[data-host-autre]', zone);
    const connu = [...s.options].some((o) => o.value === (h || '') && o.value !== '__autre');
    s.value = connu ? (h || '') : '__autre';
    autre.value = connu ? '' : h;
    autre.classList.toggle('cache', connu);
  }

  function brancherHost(zone) {
    const s = $('[data-host-choix]', zone);
    if (!s) return;
    const autre = $('[data-host-autre]', zone);
    s.addEventListener('change', () => {
      autre.classList.toggle('cache', s.value !== '__autre');
      if (s.value === '__autre') autre.focus();
    });
    // L'administrateur qui confie le compte à un revendeur : le host de ce revendeur.
    const rv = $('[name=revendeur]', zone);
    if (rv && $('[data-host]', zone)) {
      rv.addEventListener('change', () => {
        const r = S.revendeurs.find((x) => x.id === Number(rv.value));
        poserHost(zone, r ? r.host : '');
      });
    }
  }

  // Panneau Hosts de la page Comptes : chaque host et ses comptes.
  async function fenetreHosts() {
    const d = await essayer(() => api('hosts.liste'));
    if (!d) return;
    const en = langue === 'en';
    const ligne = (h) => `<div class="host-ligne" data-hote="${esc(h.hote)}">
      <div class="host-nom"><b>${esc(h.nom || h.hote)}</b>${h.nom ? `<span class="petit muet mono">${esc(h.hote)}</span>` : ''}
        <span>${h.defaut ? `<span class="badge b-actif">${en ? 'default' : 'par défaut'}</span>` : ''}${h.propre ? `<span class="badge b-neutre">${en ? 'own host' : 'propre host'}</span>` : ''}${badgeType(h)}</span></div>
      <div class="host-chiffres"><b>${h.comptes}</b> <span class="petit muet">${en ? 'account(s)' : 'compte(s)'} · ${h.enLigne} ${t('En ligne').toLowerCase()}</span></div>
      <div class="actions-ligne">
        <button class="btn petit" type="button" data-voir ${h.comptes ? '' : 'disabled'}>${I.comptes}${t('Comptes')}</button>
        ${d.libre && h.comptes ? `<button class="btn petit fantome" type="button" data-deplacer>${en ? 'Move…' : 'Déplacer…'}</button>` : ''}
      </div></div>`;
    const f = fenetre({
      titre: '🌐 Hosts',
      large: true,
      corps: `<p class="petit muet">${en ? 'The host of an account goes into its CDN payload and V2Ray links. Choose it when creating or editing an account.' : 'Le host d\'un compte va dans sa payload CDN et ses liens V2Ray. Il se choisit à la création du compte ou dans « Modifier ».'}${d.libre ? '' : ` ${en ? 'Your accounts stay on' : 'Vos comptes restent sur'} <b>${esc(d.hostRevendeur || d.defaut)}</b>.`}</p>
        <div class="hosts-liste">${d.hosts.length ? d.hosts.map(ligne).join('') : `<div class="vide">${I.globe}<div>${en ? 'No host yet: the CDN address is set in Server → Hosts.' : 'Aucun host : l\'adresse du CDN se règle dans Serveur → Hosts.'}</div></div>`}</div>
        ${d.sansHost ? `<p class="petit muet">${d.sansHost} ${en ? 'account(s) without CDN.' : 'compte(s) sans CDN.'}</p>` : ''}`,
      pied: `${admin() ? `<button class="btn" data-gerer>${I.serveur}${en ? 'Manage hosts' : 'Gérer les hosts'}</button>` : ''}<button class="btn primaire" data-fermer>${t('Fermer')}</button>`,
    });
    const hostDe = (el) => d.hosts.find((x) => x.hote === el.closest('[data-hote]').dataset.hote);
    for (const el of $$('[data-voir]', f)) {
      el.addEventListener('click', () => {
        S.filtreHost = hostDe(el).hote;
        S.filtre = 'tous';
        f.fermer();
        aller('comptes');
      });
    }
    for (const el of $$('[data-deplacer]', f)) el.addEventListener('click', () => { const h = hostDe(el); f.fermer(); formDeplacerHost(h); });
    const gerer = $('[data-gerer]', f);
    if (gerer) gerer.addEventListener('click', () => { f.fermer(); S.onglet = 'hosts'; aller('serveur'); });
  }

  // Tous les comptes d'un host vers un autre (une adresse bloquée, par exemple).
  function formDeplacerHost(h, apres) {
    const en = langue === 'en';
    const f = fenetre({
      titre: `${en ? 'Move the accounts of' : 'Déplacer les comptes de'} ${esc(h.nom || h.hote)}`,
      corps: `<form id="form-dh">
        <p class="muet">${h.comptes} ${en ? 'account(s): their card and V2Ray links will use the new host. Send your customers their new payload or link.' : 'compte(s) : leur fiche et leurs liens V2Ray prendront le nouveau host. Envoyez à vos clients leur nouvelle payload ou leur nouveau lien.'}</p>
        ${choixHost('', { libelle: en ? 'New host' : 'Nouveau host', aide: false })}
        ${admin() ? `<label class="puce-choix"><input type="checkbox" name="revendeurs" checked>${en ? 'Resellers on this host too (their next accounts)' : 'Les revendeurs de ce host aussi (leurs prochains comptes)'}</label>` : ''}
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${en ? 'Move' : 'Déplacer'}</button>`,
    });
    brancherHost(f);
    $('[data-ok]', f).addEventListener('click', async (e) => {
      const rv = $('[name=revendeurs]', f);
      const r = await essayer(() => api('hosts.deplacer', { de: h.hote, vers: lireHost(f), revendeurs: rv ? rv.checked : false }), e.currentTarget);
      if (!r) return;
      f.fermer();
      toast(`${r.deplaces} ${en ? 'account(s) moved' : 'compte(s) déplacé(s)'}${r.revendeurs ? ` · ${r.revendeurs} ${en ? 'reseller(s)' : 'revendeur(s)'}` : ''}.`);
      if (apres) apres(r);
      else chargerComptes().catch(() => {});
    });
  }

  function formCompte(mode) {
    const test = mode === 'test';
    const defaut = S.profil.protocolesPermis.filter((x) => x === 'ssh' || x === 'v2ray');
    const f = fenetre({
      titre: test ? (langue === 'en' ? 'New trial account' : 'Nouveau compte de test') : t('Nouveau compte'),
      corps: `<form id="form-compte">
        <div class="grille-2">
          <div class="champ"><label>${t('Nom (vide : automatique)')}</label><input class="entree" name="nom" autocapitalize="none" spellcheck="false" maxlength="32" placeholder="${test ? 'test1234' : 'paul'}"></div>
          <div class="champ"><label>${t('Mot de passe')}</label><div class="ligne-champ"><input class="entree mono" name="motDePasse" value="${motDePasse()}" maxlength="64"><button type="button" class="btn icone" data-generer title="${t('Générer')}">${I.relance}</button></div></div>
        </div>
        <div class="grille-3">
          ${test
    ? `<div class="champ"><label>${t('Durée (heures)')}</label><input class="entree" name="heures" type="number" min="1" max="${S.profil.testsHeuresMax}" value="2"></div>`
    : `<div class="champ"><label>${t('Durée (jours)')}</label><input class="entree" name="jours" type="number" min="1" max="3650" value="30"></div>`}
          <div class="champ"><label>${t('Appareils')} <span class="muet petit">(0 = ∞)</span></label><input class="entree" name="appareils" type="number" min="0" max="10000" value="1"></div>
          <div class="champ"><label>${t('Data (Go)')}</label><input class="entree" name="quotaGo" type="number" min="0" step="0.5" placeholder="∞"><span class="aide">${t('vide ou 0 : illimitée')}</span></div>
        </div>
        ${!test ? '<div class="raccourcis">' + [7, 15, 30, 60, 90].map((j) => `<button type="button" class="btn petit" data-jours="${j}">${j} ${langue === 'en' ? 'd' : 'j'}</button>`).join('') + '</div>' : ''}
        <div class="champ"><label>${t('Protocoles')}</label>${choixProtocoles(test ? S.profil.protocolesPermis : defaut)}</div>
        ${choixRevendeur(null)}
        ${choixHost(S.profil.hostRevendeur)}
        <div class="champ"><label>${t('Note')}</label><input class="entree" name="note" maxlength="200" placeholder="${langue === 'en' ? 'Phone, customer name…' : 'Téléphone, nom du client…'}"></div>
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-creer>${I.plus}${t('Créer')}</button>`,
    });
    $('[data-generer]', f).addEventListener('click', () => { $('[name=motDePasse]', f).value = motDePasse(); });
    for (const b of $$('[data-jours]', f)) b.addEventListener('click', () => { $('[name=jours]', f).value = b.dataset.jours; });
    brancherHost(f);
    const envoyer = async (e) => {
      if (e) e.preventDefault();
      const d = valeurs($('#form-compte', f));
      const params = { ...d, nom: d.nom || undefined, motDePasse: d.motDePasse || undefined, appareils: Number(d.appareils), revendeur: d.revendeur ? Number(d.revendeur) : undefined, host: lireHost(f) };
      if (test) params.heures = Number(d.heures);
      else params.jours = Number(d.jours);
      const r = await essayer(() => api(test ? 'comptes.test' : 'comptes.creer', params), $('[data-creer]', f));
      if (!r) return;
      f.fermer();
      toast(t('Compte créé.'));
      montrerFiche(r.fiche, r.compte);
      chargerComptes().catch(() => {});
    };
    $('[data-creer]', f).addEventListener('click', envoyer);
    $('#form-compte', f).addEventListener('submit', envoyer);
  }

  function formMultiples() {
    const defaut = S.profil.protocolesPermis.filter((x) => x === 'ssh' || x === 'v2ray');
    const f = fenetre({
      titre: t('Plusieurs comptes'),
      corps: `<form id="form-multi">
        <div class="grille-2">
          <div class="champ"><label>${t('Préfixe')}</label><input class="entree" name="prefixe" placeholder="promo" autocapitalize="none" maxlength="21"><span class="aide">promo1, promo2…</span></div>
          <div class="champ"><label>${t('Nombre de comptes')}</label><input class="entree" name="nombre" type="number" min="1" max="200" value="10"></div>
        </div>
        <div class="grille-3">
          <div class="champ"><label>${t('Durée (jours)')}</label><input class="entree" name="jours" type="number" min="1" value="30"></div>
          <div class="champ"><label>${t('Appareils')} <span class="muet petit">(0 = ∞)</span></label><input class="entree" name="appareils" type="number" min="0" max="10000" value="1"></div>
          <div class="champ"><label>${t('Data (Go)')}</label><input class="entree" name="quotaGo" type="number" min="0" step="0.5" placeholder="∞"></div>
        </div>
        <div class="champ"><label>${t('Même mot de passe pour tous (vide : un par compte)')}</label><input class="entree mono" name="motDePasse" maxlength="64"></div>
        <div class="champ"><label>${t('Protocoles')}</label>${choixProtocoles(defaut)}</div>
        ${choixRevendeur(null)}
        ${choixHost(S.profil.hostRevendeur)}
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-creer>${t('Créer')}</button>`,
    });
    brancherHost(f);
    $('[data-creer]', f).addEventListener('click', async () => {
      const d = valeurs($('#form-multi', f));
      const r = await essayer(() => api('comptes.multiples', { ...d, nombre: Number(d.nombre), jours: Number(d.jours), appareils: Number(d.appareils), motDePasse: d.motDePasse || undefined, revendeur: d.revendeur ? Number(d.revendeur) : undefined, host: lireHost(f) }), $('[data-creer]', f));
      if (!r) return;
      f.fermer();
      for (const e of r.erreurs) toast(e, 'av');
      const liste = r.crees.map((c) => `${c.nom}  ${c.motDePasse}`).join('\n');
      const g = fenetre({
        titre: `${r.crees.length} ${langue === 'en' ? 'account(s) created' : 'compte(s) créé(s)'}`,
        large: true,
        corps: `<pre class="fiche">${esc(liste)}</pre>`,
        pied: `<button class="btn" data-copier-liste>${I.copie}${langue === 'en' ? 'Copy list' : 'Copier la liste'}</button><button class="btn" data-copier-fiches>${I.copie}${langue === 'en' ? 'Copy all cards' : 'Copier toutes les fiches'}</button><button class="btn primaire" data-fermer>${t('Fermer')}</button>`,
      });
      $('[data-copier-liste]', g).addEventListener('click', () => copier(liste));
      $('[data-copier-fiches]', g).addEventListener('click', () => copier(r.texte));
      chargerComptes().catch(() => {});
    });
  }

  function montrerFiche(fiche, compte) {
    const sections = fiche.sections.map((s) => `<div class="fiche-section"><h4>${esc(s.titre)}</h4>
      ${s.lignes.map(([a, b]) => `<div class="kv"><span>${esc(a)}</span><code>${esc(b)}</code><button class="btn icone petit fantome" data-copie="${esc(b)}" title="Copier">${I.copie}</button></div>`).join('')}</div>`).join('');
    const liens = fiche.liens.length ? `<div class="fiche-section"><h4>${t('Liens V2Ray')}</h4>${fiche.liens.map((l) => `<div class="lien-v2ray"><div><b>${esc(l.type)}${l.cdn ? ' · CDN' : ''} · ${l.tls ? 'TLS' : (langue === 'en' ? 'no TLS' : 'sans TLS')} · ${l.port}</b><code>${esc(l.url)}</code>${l.urlSansMux ? `<details><summary class="petit muet">${langue === 'en' ? 'Without Mux (NPV Tunnel…)' : 'Sans Mux (NPV Tunnel…)'}</summary><code>${esc(l.urlSansMux)}</code> <button class="btn petit" data-copie="${esc(l.urlSansMux)}">${I.copie}</button></details>` : ''}</div><button class="btn petit" data-copie="${esc(l.url)}">${I.copie}</button></div>`).join('')}</div>` : '';
    // Configuration complète avec le Mux (les liens ne peuvent pas le porter).
    const mux = fiche.configMux ? `<div class="fiche-section"><h4>${langue === 'en' ? 'Full V2Ray config (Mux)' : 'Configuration V2Ray complète (Mux)'}</h4>
      <p class="petit muet">${langue === 'en'
    ? 'Several connections of the app share one WebSocket: pages open faster, and a relay holds many more customers. In v2rayNG: ⋮ › Import custom config from clipboard. With a link instead, turn Mux on in the app settings (concurrency 8).'
    : 'Plusieurs connexions de l\'application passent dans un seul WebSocket : les pages s\'ouvrent plus vite, et un relais tient bien plus de clients. Dans v2rayNG : ⋮ › Importer une config personnalisée depuis le presse-papiers. Avec un lien, activer plutôt le Mux dans les réglages de l\'application (concurrence 8).'}</p>
      <div class="lien-v2ray"><div><b>VLESS · Mux</b><details><summary class="petit muet">${langue === 'en' ? 'Show the JSON' : 'Voir le JSON'}</summary><pre class="fiche">${esc(fiche.configMux)}</pre></details></div><button class="btn petit" data-copie="${esc(fiche.configMux)}">${I.copie}</button></div></div>` : '';
    const suivi = fiche.suivi ? `<div class="fiche-section"><h4>${langue === 'en' ? 'Customer tracking link' : 'Lien de suivi du client'}</h4>
      <p class="petit muet">${langue === 'en' ? 'Your customer opens it without logging in: status, end date, data used and left, devices.' : 'Le client l\'ouvre sans se connecter : état, date de fin, data utilisée et restante, appareils.'}</p>
      <div class="lien-v2ray"><div><b>📊 ${langue === 'en' ? 'Tracking' : 'Suivi'}</b><code>${esc(fiche.suivi)}</code></div>
      <div class="puces"><button class="btn petit" data-copie="${esc(fiche.suivi)}">${I.copie}</button><a class="btn petit" target="_blank" rel="noopener" href="${esc(fiche.suivi)}">${I.oeil}</a><button class="btn petit" data-nouveau-lien title="${langue === 'en' ? 'New link (the old one stops working)' : 'Nouveau lien (l\'ancien ne marche plus)'}">${I.relance}</button></div></div>
      <div class="kv"><span>🔔 ${langue === 'en' ? 'Alerts' : 'Alertes'}</span><code>${compte.alertes ? `${compte.alertes} ${langue === 'en' ? 'phone(s)' : 'téléphone(s)'}` : (langue === 'en' ? 'not turned on by the customer' : 'pas activées par le client')}</code>
      ${compte.alertes ? `<button class="btn petit" data-alerte-test>${langue === 'en' ? 'Send a test' : 'Envoyer un essai'}</button>` : '<span></span>'}</div></div>` : '';
    // Quand la data a été utilisée : chargé une fois la fiche ouverte.
    const historique = `<div class="fiche-section"><h4>${langue === 'en' ? 'Data used over time' : 'Consommation de la data'}</h4>
      <div data-historique><span class="chargement"></span></div></div>`;
    const f = fenetre({
      titre: `${t('Fiche')} · ${esc(compte.nom)}`,
      large: true,
      corps: `<div class="fiche-sections">${sections}${liens}${mux}${suivi}${historique}</div>
        <details><summary class="petit muet">${t('Texte complet')}</summary><pre class="fiche">${esc(fiche.texte)}</pre></details>`,
      pied: `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(fiche.texte)}">${I.whatsapp}WhatsApp</a>
        <a class="btn" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(fiche.texte)}">${I.telegram}Telegram</a>
        <button class="btn primaire" data-copie-tout>${I.copie}${t('Copier tout')}</button>`,
    });
    f.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-copie]');
      if (b) copier(b.dataset.copie);
      const t1 = e.target.closest('[data-alerte-test]');
      if (t1) {
        const r = await essayer(() => api('comptes.alerteTest', { nom: compte.nom }), t1);
        if (r) toast(`${r.envoyes} ${langue === 'en' ? 'sent' : 'envoyée(s)'}${r.echecs ? `, ${r.echecs} ${langue === 'en' ? 'failed' : 'échec(s)'}` : ''}`, r.echecs ? 'av' : 'ok');
      }
      const n = e.target.closest('[data-nouveau-lien]');
      if (n && await confirmer(langue === 'en' ? 'Create a new tracking link? The old one will stop working.' : 'Créer un nouveau lien de suivi ? L\'ancien ne marchera plus.', { bouton: langue === 'en' ? 'New link' : 'Nouveau lien', danger: false })) {
        const r = await essayer(() => api('comptes.nouveauLien', { nom: compte.nom }));
        if (r) { f.fermer(); montrerFiche(r.fiche, r.compte); }
      }
    });
    $('[data-copie-tout]', f).addEventListener('click', () => copier(fiche.texte));
    dessinerHistorique($('[data-historique]', f), compte.nom);
  }

  async function dessinerHistorique(zone, nom) {
    try {
      const r = await api('comptes.historique', { nom });
      if (!zone.isConnected) return;
      window.CorridorGraphe.dessiner(zone, r.historique, { en: langue === 'en', octets: fmtOctets });
    } catch (e) {
      zone.className = 'petit muet';
      zone.textContent = e.message;
    }
  }

  function formModifier(c) {
    const enDate = (ms) => {
      if (!ms) return '';
      const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
      return d.toISOString().slice(0, 16);
    };
    // Un revendeur fixe la fin dans sa durée maximale par compte.
    const dureeMax = !admin() && S.profil.revendeur ? S.profil.revendeur.dureeMaxJours : null;
    const f = fenetre({
      titre: `${t('Modifier')} · ${esc(c.nom)}`,
      corps: `<form id="form-modif">
        <div class="champ"><label>${t('Nouveau mot de passe')}</label><div class="ligne-champ"><input class="entree mono" name="motDePasse" placeholder="${esc(c.motDePasse)}" maxlength="64"><button type="button" class="btn icone" data-generer>${I.relance}</button></div></div>
        <div class="grille-2">
          <div class="champ"><label>${t('Appareils')} <span class="muet petit">(0 = ∞)</span></label><input class="entree" name="appareils" type="number" min="0" max="10000" value="${c.appareils}"></div>
          <div class="champ"><label>${t('Data (Go)')}</label><input class="entree" name="quotaGo" type="number" min="0" step="0.5" value="${c.quotaOctets ? +(c.quotaOctets / GO).toFixed(2) : ''}" placeholder="∞"></div>
        </div>
        <div class="grille-2">
          <div class="champ"><label>${t('Date de fin')}</label><input class="entree" name="expire" type="datetime-local" value="${enDate(c.expire)}"></div>
          <div class="champ"><label>${t('Ou fin dans (jours)')}</label><input class="entree" name="finJours" type="number" min="1" max="3650" placeholder="—">${dureeMax ? `<span class="aide">${langue === 'en' ? `at most ${dureeMax} days` : `au plus ${dureeMax} jours`}</span>` : ''}</div>
        </div>
        <div class="raccourcis">${[1, 7, 15, 30, 60, 90].filter((j) => !dureeMax || j <= dureeMax).map((j) => `<button type="button" class="btn petit" data-fin="${j}">${j} ${langue === 'en' ? 'd' : 'j'}</button>`).join('')}</div>
        <div class="champ"><label>${t('Protocoles')}</label>${choixProtocoles(c.protocoles)}</div>
        ${choixRevendeur(c.revendeur ? c.revendeur.id : null)}
        ${choixHost(c.host)}
        <div class="champ"><label>${t('Note')}</label><input class="entree" name="note" maxlength="200" value="${esc(c.note)}"></div>
        ${admin() && c.utilise ? `<div class="encart">${t('Data consommée')} : <b>${fmtOctets(c.utilise)}</b> · <a href="#" data-zero>${langue === 'en' ? 'reset to zero' : 'remettre à zéro'}</a></div>` : ''}
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${t('Enregistrer')}</button>`,
    });
    $('[data-generer]', f).addEventListener('click', () => { $('[name=motDePasse]', f).value = motDePasse(); });
    for (const b of $$('[data-fin]', f)) b.addEventListener('click', () => { $('[name=finJours]', f).value = b.dataset.fin; });
    // Ici, choisir un autre revendeur ne change pas le host : le compte garde le sien.
    const choixH = $('[data-host-choix]', f);
    if (choixH) {
      choixH.addEventListener('change', () => {
        const autre = $('[data-host-autre]', f);
        autre.classList.toggle('cache', choixH.value !== '__autre');
        if (choixH.value === '__autre') autre.focus();
      });
    }
    const zero = $('[data-zero]', f);
    if (zero) {
      zero.addEventListener('click', async (e) => {
        e.preventDefault();
        if (await essayer(() => api('comptes.zero', { nom: c.nom }))) { toast(t('Compte modifié.')); f.fermer(); chargerComptes(); }
      });
    }
    $('[data-ok]', f).addEventListener('click', async () => {
      const d = valeurs($('#form-modif', f));
      const p = { nom: c.nom, motDePasse: d.motDePasse || undefined, appareils: Number(d.appareils), quotaGo: d.quotaGo === '' ? 0 : Number(d.quotaGo), protocoles: d.protocoles, note: d.note, host: lireHost(f) };
      // « Fin dans N jours » l'emporte ; sinon la date, seulement si elle a changé.
      if (d.finJours) p.finJours = Number(d.finJours);
      else if (d.expire && d.expire !== enDate(c.expire)) p.expire = new Date(d.expire).getTime();
      if (admin() && S.revendeurs.length) p.revendeur = d.revendeur ? Number(d.revendeur) : null;
      if (await essayer(() => api('comptes.modifier', p), $('[data-ok]', f))) {
        f.fermer();
        toast(t('Compte modifié.'));
        chargerComptes();
      }
    });
  }

  function formProlonger(c) {
    const f = fenetre({
      titre: `${t('Prolonger')} · ${esc(c.nom)}`,
      corps: `<p class="muet">${t('Fin')} : <b>${fmtDate(c.expire)}</b> (${reste(c.expire)})</p>
        <div class="raccourcis">${[1, 3, 7, 15, 30, 60, 90].map((j) => `<button type="button" class="btn" data-j="${j}">+${j} ${langue === 'en' ? 'd' : 'j'}</button>`).join('')}</div>
        <div class="champ"><label>${t('Jours à ajouter')}</label><input class="entree" name="jours" type="number" min="1" max="3650" value="30"></div>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${t('Prolonger')}</button>`,
    });
    const go = async (jours, b) => {
      const r = await essayer(() => api('comptes.prolonger', { nom: c.nom, jours }), b);
      if (r) {
        f.fermer();
        toast(`${c.nom} : ${fmtDate(r.compte.expire)}`);
        chargerComptes();
      }
    };
    for (const b of $$('[data-j]', f)) b.addEventListener('click', () => go(Number(b.dataset.j), b));
    $('[data-ok]', f).addEventListener('click', (e) => go(Number($('[name=jours]', f).value), e.currentTarget));
  }

  function exporterCsv() {
    const l = comptesFiltres();
    const lignes = [['nom', 'mot_de_passe', 'etat', 'fin', 'appareils', 'en_ligne', 'data_utilisee_go', 'data_max_go', 'protocoles', 'revendeur', 'host', 'note']];
    for (const c of l) {
      lignes.push([c.nom, c.motDePasse, c.etat, fmtDate(c.expire), c.appareils, c.enLigne, (c.utilise / GO).toFixed(3),
        c.quotaOctets ? (c.quotaOctets / GO).toFixed(2) : '', c.protocoles.join(' '), c.revendeur ? c.revendeur.nom : '', c.hostEffectif, c.note]);
    }
    const csv = lignes.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
    telecharger(`corridor-comptes-${new Date().toISOString().slice(0, 10)}.csv`, `﻿${csv}`, 'text/csv');
  }

  // --- Revendeurs -----------------------------------------------------------
  // Recherche sans majuscules ni accents, sur le nom et la note du revendeur.
  const simplifier = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  function revendeursFiltres() {
    const q = simplifier(S.rechercheRev);
    if (!q) return S.revendeurs;
    const commence = (x) => (simplifier(x.nom).startsWith(q) ? 0 : 1);
    // Les noms qui commencent par la recherche viennent d'abord.
    return S.revendeurs.filter((x) => simplifier(x.nom).includes(q) || simplifier(x.note).includes(q))
      .sort((a, b) => commence(a) - commence(b));
  }

  function dessinerRevendeurs() {
    const zone = $('#zone-revendeurs');
    if (!zone) return;
    const en = langue === 'en';
    const liste = revendeursFiltres();
    const n = $('#nb-revendeurs');
    if (n) n.textContent = S.rechercheRev ? `${liste.length} / ${S.revendeurs.length}` : `${S.revendeurs.length} ${en ? 'reseller(s)' : 'revendeur(s)'}`;
    if (!liste.length) {
      zone.innerHTML = `<div class="carte"><div class="vide">${I.revendeurs}<div>${S.revendeurs.length
        ? (en ? `No reseller matches “${esc(S.rechercheRev)}”.` : `Aucun revendeur ne correspond à « ${esc(S.rechercheRev)} ».`)
        : (en ? 'No reseller yet.' : 'Aucun revendeur pour l\'instant.')}</div></div></div>`;
      return;
    }
    zone.innerHTML = `<div class="grille-cartes">${liste.map(carteRevendeur).join('')}</div>`;
    largeurs(zone);
  }

  async function pageRevendeurs() {
    const c = $('#contenu');
    const r = await api('revendeurs.liste').catch((e) => { toast(e.message, 'ko'); return { revendeurs: [] }; });
    S.revendeurs = r.revendeurs;
    const en = langue === 'en';
    const estAdmin = admin();
    const peutCreer = estAdmin || S.profil.peutCreerRevendeurs;
    const sousTitre = estAdmin
      ? (en ? 'Each reseller manages their own accounts, within the limits you set.' : 'Chaque revendeur gère ses comptes, dans les limites que vous fixez.')
      : (en ? 'Your sub-resellers: what you give them comes out of your own limits.' : 'Vos sous-revendeurs : ce que vous leur confiez est pris sur vos propres limites.');
    c.innerHTML = `${entete(estAdmin ? t('Revendeurs') : t('Sous-revendeurs'), sousTitre,
      peutCreer ? `<button class="btn primaire" data-action="nouveau-revendeur">${I.plus}${t('Nouveau revendeur')}</button>` : '')}
      ${S.revendeurs.length ? `<div class="barre-outils">
        <div class="recherche">${I.loupe}<input class="entree" id="recherche-rev" placeholder="${en ? 'Search a reseller' : 'Rechercher un revendeur'}…" title="${en ? 'Name or note · Enter: edit' : 'Nom ou note · Entrée : modifier'}" value="${esc(S.rechercheRev)}" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="search"></div>
        <span class="muet petit" id="nb-revendeurs"></span></div>` : ''}
      <div id="zone-revendeurs"></div>`;
    dessinerRevendeurs();
    const champ = $('#recherche-rev');
    if (!champ) return;
    champ.addEventListener('input', () => { S.rechercheRev = champ.value.trim(); dessinerRevendeurs(); });
    champ.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && champ.value) {
        e.stopPropagation();
        champ.value = '';
        S.rechercheRev = '';
        dessinerRevendeurs();
      } else if (e.key === 'Enter') {
        // Entrée ouvre directement « Modifier » quand la recherche désigne un seul revendeur.
        e.preventDefault();
        const l = revendeursFiltres();
        const q = simplifier(S.rechercheRev);
        const x = l.length === 1 ? l[0] : l.find((y) => simplifier(y.nom) === q);
        if (q && x) { champ.blur(); formRevendeur(x); }
      }
    });
  }

  function carteRevendeur(x) {
    const estAdmin = admin();
    return `<div class="carte revendeur" data-id="${x.id}">
        <div class="carte-tete"><div><h3>🏪 ${esc(x.nom)} <span class="badge b-${x.etat === 'actif' ? 'actif' : 'expire'}">${esc(x.etat)}</span>${x.deplace ? ` <span class="badge b-neutre" title="${esc(x.deplace.vers || '')}">${langue === 'en' ? 'moved' : 'déplacé'}</span>` : ''}</h3>
          <div class="meta">${t('Fin')} : ${fmtDate(x.expire)} (${reste(x.expire)}) · ${x.stats.enLigne} ${t('En ligne').toLowerCase()}${estAdmin && x.parent ? ` · ${langue === 'en' ? 'under' : 'sous'} ${esc(x.parent.nom)}` : ''}${x.stats.sousRevendeurs ? ` · ${x.stats.sousRevendeurs} ${t('Sous-revendeurs').toLowerCase()}` : ''}</div></div></div>
        <div class="carte-corps">
          ${limite(t('Comptes'), x.stats.comptesEngages, x.limiteComptes)}
          ${limite(t('Appareils'), x.stats.appareilsEngages, x.limiteAppareils)}
          ${limite(langue === 'en' ? 'Data allotted' : 'Data répartie', x.stats.quotaEngage, x.quotaOctets, fmtOctets)}
          <div class="petit muet">${langue === 'en' ? 'Used by customers' : 'Consommée par ses clients'} : ${fmtOctets(x.stats.utilise)}</div>
          ${x.host || !x.hostLibre ? `<div class="petit muet">🌐 ${esc(x.host || (langue === 'en' ? 'default host' : 'host par défaut'))}${x.hostLibre ? '' : ` · ${langue === 'en' ? 'imposed' : 'imposé'}`}</div>` : ''}
          <div class="puces">${x.protocoles.map((p) => `<span class="proto">${esc(p.toUpperCase())}</span>`).join('')}${x.tests ? `<span class="proto">${t('Tests').toUpperCase()}</span>` : ''}${x.creerRevendeurs ? `<span class="proto">${langue === 'en' ? 'SUB-RESELLERS' : 'SOUS-REVENDEURS'}</span>` : ''}</div>
          ${x.note ? `<div class="petit muet">${esc(x.note)}</div>` : ''}
        </div>
        <div class="pied">
          ${estAdmin ? `<button class="btn petit" data-action="rev-comptes">${I.comptes}${t('Comptes')} (${x.stats.comptes})</button>` : ''}
          <button class="btn petit" data-action="rev-prolonger">${I.horloge}${t('Prolonger')}</button>
          <button class="btn petit" data-action="rev-modifier">${I.stylo}${t('Modifier')}</button>
          <button class="btn petit" data-action="rev-bloquer">${x.bloque ? I.ouvert : I.cadenas}${x.bloque ? t('Débloquer') : t('Bloquer')}</button>
          <button class="btn petit danger" data-action="rev-supprimer">${I.poubelle}</button>
        </div></div>`;
  }

  function formRevendeur(x) {
    const nouveau = !x;
    // Un revendeur ne confie que ce qu'il a : ses protocoles, ses tests, son droit de créer des revendeurs.
    const moi = admin() ? null : S.profil.revendeur;
    const v = x || { limiteComptes: moi ? 5 : 20, limiteAppareils: null, quotaOctets: null, protocoles: ['ssh', 'v2ray'], tests: moi ? moi.tests : true, dureeMaxJours: moi ? moi.dureeMaxJours : null, note: '', creerRevendeurs: !moi, host: moi ? moi.host : '', hostLibre: moi ? moi.hostLibre : true };
    const enDate = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
    const noms = { ssh: 'SSH', v2ray: 'V2Ray', udp: 'UDP Custom', zivpn: 'ZiVPN' };
    const protocolesPermis = moi ? moi.protocoles : ['ssh', 'v2ray', 'udp', 'zivpn'];
    const f = fenetre({
      titre: nouveau ? t('Nouveau revendeur') : `${t('Modifier')} · ${esc(x.nom)}`,
      corps: `<form id="form-rev">
        <div class="grille-2">
          ${nouveau ? `<div class="champ"><label>${t('Nom d\'utilisateur')}</label><input class="entree" name="nom" autocapitalize="none" maxlength="32"></div>` : ''}
          <div class="champ"><label>${nouveau ? t('Mot de passe (vide : automatique)') : t('Nouveau mot de passe')}</label><input class="entree mono" name="motDePasse" maxlength="64"></div>
        </div>
        <div class="grille-3">
          <div class="champ"><label>${t('Comptes au plus')}</label><input class="entree" name="limiteComptes" type="number" min="1" value="${v.limiteComptes}"></div>
          <div class="champ"><label>${t('Appareils au plus (tous comptes)')}</label><input class="entree" name="limiteAppareils" type="number" min="0" value="${v.limiteAppareils || ''}" placeholder="∞"></div>
          <div class="champ"><label>${t('Data à répartir (Go)')}</label><input class="entree" name="quotaGo" type="number" min="0" step="1" value="${v.quotaOctets ? Math.round(v.quotaOctets / GO) : ''}" placeholder="∞"></div>
        </div>
        <div class="grille-2">
          ${nouveau ? `<div class="champ"><label>${t('Validité (jours, 0 : sans fin)')}</label><input class="entree" name="jours" type="number" min="0" value="30"></div>`
    : `<div class="champ"><label>${t('Date de fin')}</label><input class="entree" name="expire" type="datetime-local" value="${enDate(v.expire)}"><span class="aide">${langue === 'en' ? 'empty: no end' : 'vide : sans fin'}</span></div>
          <div class="champ"><label>${t('Ou fin dans (jours)')}</label><input class="entree" name="finJours" type="number" min="1" max="3650" placeholder="—"></div>`}
          <div class="champ"><label>${t('Durée maximale d\'un compte (jours)')}</label><input class="entree" name="dureeMaxJours" type="number" min="0" value="${v.dureeMaxJours || ''}" placeholder="∞"></div>
        </div>
        ${moi ? `<div class="encart petit">${langue === 'en' ? 'Taken from your own limits' : 'Pris sur vos propres limites'}${moi.expire ? ` · ${langue === 'en' ? 'end no later than' : 'fin au plus tard le'} ${fmtDate(moi.expire)}` : ''}.</div>` : ''}
        <div class="champ"><label>${t('Protocoles')}</label><div class="puces">${protocolesPermis.map((p) => `<label class="puce-choix"><input type="checkbox" name="protocoles" data-liste value="${p}" ${v.protocoles.includes(p) ? 'checked' : ''}>${noms[p]}</label>`).join('')}
          ${!moi || moi.tests ? `<label class="puce-choix"><input type="checkbox" name="tests" ${v.tests ? 'checked' : ''}>${t('Peut créer des tests')}</label>` : ''}
          ${!moi || moi.creerRevendeurs ? `<label class="puce-choix"><input type="checkbox" name="creerRevendeurs" ${v.creerRevendeurs ? 'checked' : ''}>${t('Peut créer des sous-revendeurs')}</label>` : ''}</div></div>
        ${choixHost(v.host, { libelle: langue === 'en' ? 'Host of their accounts' : 'Host de ses comptes', aide: false })}
        ${!moi || moi.hostLibre ? `<div class="puces"><label class="puce-choix"><input type="checkbox" name="hostLibre" ${v.hostLibre ? 'checked' : ''}>${langue === 'en' ? 'Can choose another host (from the list or their own)' : 'Peut choisir un autre host (de la liste ou le sien)'}</label></div>` : ''}
        <div class="champ"><label>${t('Note')}</label><input class="entree" name="note" maxlength="300" value="${esc(v.note)}"></div>
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${nouveau ? t('Créer') : t('Enregistrer')}</button>`,
    });
    brancherHost(f);
    $('[data-ok]', f).addEventListener('click', async () => {
      const d = valeurs($('#form-rev', f));
      const p = { ...d, limiteComptes: Number(d.limiteComptes), limiteAppareils: d.limiteAppareils ? Number(d.limiteAppareils) : null, quotaGo: d.quotaGo === '' ? 0 : Number(d.quotaGo), dureeMaxJours: d.dureeMaxJours ? Number(d.dureeMaxJours) : null };
      const host = lireHost(f);
      if (host !== undefined) p.host = host;
      if (!d.motDePasse) delete p.motDePasse;
      if (nouveau) p.jours = Number(d.jours || 0);
      else {
        p.id = x.id;
        delete p.finJours;
        if (d.finJours) p.finJours = Number(d.finJours);
        else p.expire = d.expire ? new Date(d.expire).getTime() : null;
      }
      const r = await essayer(() => api(nouveau ? 'revendeurs.creer' : 'revendeurs.modifier', p), $('[data-ok]', f));
      if (!r) return;
      f.fermer();
      if (nouveau) {
        const adresse = `${location.origin}/`;
        const texte = `${S.profil.marque.nom} : ${langue === 'en' ? 'reseller panel' : 'panel revendeur'}\n${adresse}\n${t('Nom d\'utilisateur')} : ${r.revendeur.nom}\n${t('Mot de passe')} : ${r.motDePasse}`;
        const g = fenetre({
          titre: langue === 'en' ? 'Reseller created' : 'Revendeur créé',
          corps: `<pre class="fiche">${esc(texte)}</pre>`,
          pied: `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(texte)}">${I.whatsapp}WhatsApp</a><button class="btn primaire" data-c>${I.copie}${t('Copier tout')}</button>`,
        });
        $('[data-c]', g).addEventListener('click', () => copier(texte));
      } else toast(t('Réglages enregistrés.'));
      pageRevendeurs();
    });
  }

  // --- Serveur (réglages) ---------------------------------------------------
  const ONGLETS = [['general', 'Général'], ['hosts', 'Hosts'], ['ports', 'Ports et réponse'], ['modules', 'Modules'], ['banniere', 'Bannière SSH'], ['alertes', 'Alertes'], ['telegram', 'Telegram'], ['securite', 'Sécurité'], ['maintenance', 'Maintenance']];

  function interrupteur(nom, titre, sous, coche, extra = '') {
    return `<div class="interrupteur"><div><b>${titre}</b><span>${sous}</span>${extra}</div><label class="bascule"><input type="checkbox" name="${nom}" ${coche ? 'checked' : ''}><i></i></label></div>`;
  }

  // Aperçu de la bannière : seules quelques balises de mise en forme passent.
  function apercuBanniere(html) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const permis = new Set(['B', 'I', 'U', 'BR', 'FONT', 'H1', 'H2', 'H3', 'H4', 'P', 'SMALL', 'BIG', 'STRONG', 'EM', 'CENTER']);
    const nettoyer = (n) => {
      for (const e of [...n.childNodes]) {
        if (e.nodeType === 1) {
          if (!permis.has(e.tagName)) { e.replaceWith(...e.childNodes); continue; }
          for (const a of [...e.attributes]) {
            if (!(e.tagName === 'FONT' && a.name === 'color' && /^#?[a-zA-Z0-9]{3,20}$/.test(a.value))) e.removeAttribute(a.name);
          }
          nettoyer(e);
        } else if (e.nodeType !== 3) e.remove();
      }
    };
    nettoyer(doc.body.firstChild);
    return doc.body.firstChild.innerHTML;
  }

  async function pageServeur() {
    const d = await api('reglages.lire').catch((e) => { toast(e.message, 'ko'); return null; });
    if (!d) return;
    S.reglages = d;
    dessinerServeur();
  }

  function dessinerServeur() {
    const d = S.reglages;
    const g = d.reglages;
    const c = $('#contenu');
    const cert = d.certificat;
    const travail = (cle) => {
      const w = d.travaux[cle];
      if (!w) return '';
      return `<div class="encart ${w.etat === 'erreur' ? 'attention' : ''} petit">${w.etat === 'en cours' ? '<span class="chargement"></span> ' : ''}${esc(w.message)}</div>`;
    };
    let corps = '';
    if (S.onglet === 'general') {
      corps = `<div class="carte"><div class="carte-corps">
        <div class="section-titre">${langue === 'en' ? 'Brand shown on account cards' : 'Marque affichée sur les fiches'}</div>
        <div class="grille-2">
          <div class="champ"><label>${t('Nom affiché')}</label><input class="entree" name="marque.nom" value="${esc(g.marque.nom)}" maxlength="40"></div>
          <div class="champ"><label>${t('Contact')}</label><input class="entree" name="marque.contact" value="${esc(g.marque.contact)}" maxlength="120" placeholder="WhatsApp +237…, Telegram @…"></div>
        </div>
        <div class="champ"><label>${t('Message de la fiche')}</label><input class="entree" name="marque.message" value="${esc(g.marque.message)}" maxlength="200"></div>
        <div class="champ"><label>${langue === 'en' ? 'Time zone of the data history' : 'Fuseau horaire de l\'historique de data'}</label><input class="entree mono" name="fuseau" value="${esc(g.fuseau || 'Africa/Douala')}" placeholder="Africa/Douala" autocapitalize="none" spellcheck="false">
          <span class="aide">${langue === 'en' ? 'Where each day starts and ends in the per-day view (Africa/Douala: Cameroon time).' : 'Où commence et finit chaque jour dans la vue par jour (Africa/Douala : heure du Cameroun).'}</span></div>
        <div class="section-titre">${langue === 'en' ? 'Address given to customers' : 'Adresse donnée aux clients'}</div>
        <div class="grille-2">
          <div class="champ"><label>${t('Nom de domaine')}</label><input class="entree" name="domaine" value="${esc(g.domaine)}" placeholder="vpn.mondomaine.com" autocapitalize="none"><span class="aide">${langue === 'en' ? 'empty: the VPS IP' : 'vide : l\'IP du VPS'}</span></div>
          <div class="champ"><label>IP</label><input class="entree mono" name="ip" value="${esc(g.ip)}"></div>
        </div>
        <div class="encart petit">🌐 ${langue === 'en' ? 'The CDN (default host) and the other hosts are in the' : 'Le CDN (host par défaut) et les autres hosts sont dans l\'onglet'} <a href="#" data-onglet="hosts">Hosts</a>${langue === 'en' ? ' tab' : ''}.</div>
      </div></div>
      <div class="carte"><div class="carte-tete"><h3>${t('Certificat')}</h3><span class="badge ${cert.type === 'Let\'s Encrypt' ? 'b-actif' : 'b-quota'}">${esc(cert.type)}</span></div><div class="carte-corps">
        <p class="muet">${cert.domaine ? `${esc(cert.domaine)} · ` : ''}${cert.fin ? `${langue === 'en' ? 'valid until' : 'valable jusqu\'au'} ${fmtDate(cert.fin, false)}` : ''}</p>
        <div class="champ"><label>${t('Adresse e-mail (Let\'s Encrypt)')}</label><input class="entree" name="email" value="${esc(g.email)}" type="email" placeholder="facultatif"></div>
        ${travail('certificat')}
        <p class="petit muet">${langue === 'en' ? 'Uses the domain above (it must point to this VPS, port 80 open). Renewed automatically. By continuing you accept the Let\'s Encrypt terms.' : 'Pour le nom de domaine ci-dessus (il doit pointer vers ce VPS, port 80 ouvert). Renouvelé tout seul. En continuant, vous acceptez les conditions de Let\'s Encrypt.'}</p>
        <button class="btn" data-action="certificat" type="button">${I.cadenas}${t('Obtenir un certificat Let\'s Encrypt')}</button>
      </div></div>`;
    } else if (S.onglet === 'hosts') {
      const cdn = g.cdn || {};
      const en = langue === 'en';
      corps = `<div class="carte"><div class="carte-tete"><h3>${en ? 'Default host (CDN)' : 'Host par défaut (CDN)'}</h3></div><div class="carte-corps">
        <p class="petit muet">${en ? 'Accounts without a host of their own use this one: their card gives the payload, HTTP Custom lines and V2Ray links through it. Empty: no CDN.' : 'Les comptes sans host à eux passent par celui-ci : leur fiche donne la payload, les lignes HTTP Custom et les liens V2Ray qui passent par lui. Vide : aucun CDN.'}</p>
        <div class="champ"><label>${en ? 'CDN address (CloudFront, Cloudflare…)' : 'Adresse CDN (CloudFront, Cloudflare…)'}</label><input class="entree mono" name="cdn.hote" value="${esc(cdn.hote || '')}" placeholder="d1234abcd.cloudfront.net" autocapitalize="none" spellcheck="false">
          <span class="aide">${en ? 'Host header of the payload and of the V2Ray links.' : 'En-tête Host de la payload et des liens V2Ray.'}</span></div>
        <div class="grille-2">
          <div class="champ"><label>${en ? 'Connection address' : 'Adresse de connexion'}</label><input class="entree mono" name="cdn.connexion" value="${esc(cdn.connexion || '')}" placeholder="${en ? 'empty: the CDN address' : 'vide : l\'adresse CDN'}" autocapitalize="none" spellcheck="false">
            <span class="aide">${en ? 'Where the app connects (domain or IP), for every host that has none of its own.' : 'Où l\'application se connecte (domaine ou IP), pour tous les hosts qui n\'en ont pas à eux.'}</span></div>
          <div class="champ"><label>SNI</label><input class="entree mono" name="cdn.sni" value="${esc(cdn.sni || '')}" placeholder="${en ? 'empty: the CDN address' : 'vide : l\'adresse CDN'}" autocapitalize="none" spellcheck="false">
            <span class="aide">${en ? 'Name sent in TLS (port 443), for every host that has none of its own.' : 'Nom annoncé en TLS (port 443), pour tous les hosts qui n\'en ont pas à eux.'}</span></div>
        </div>
        ${choixTypeHost('cdn.type', cdn.type)}
        <div class="champ"><label>${en ? 'Payload given to customers (CDN)' : 'Payload donnée aux clients (CDN)'}</label><textarea class="entree" name="cdn.payload" rows="4" spellcheck="false">${esc(cdn.payload || '')}</textarea>
          <span class="aide">${en ? '[cdn] becomes the host of the account; [crlf], [host], [ua], [split]… are left for the customer\'s app. One line.' : '[cdn] devient le host du compte ; [crlf], [host], [ua], [split]… restent pour l\'application du client. Sur une seule ligne.'}</span></div>
      </div></div>
      <div class="carte"><div class="carte-tete"><h3>${en ? 'Other hosts' : 'Autres hosts'}</h3><button class="btn petit primaire" type="button" data-action="host-nouveau">${I.plus}${en ? 'Add a host' : 'Ajouter un host'}</button></div><div class="carte-corps">
        <p class="petit muet">${en ? 'Each account, and each reseller, can have its own host: another CDN distribution, to spread the customers or replace an address that no longer works. Changing the address of a host takes its accounts with it. Saved at once.' : 'Chaque compte, et chaque revendeur, peut avoir son host : une autre distribution CDN, pour répartir les clients ou remplacer une adresse qui ne passe plus. Changer l\'adresse d\'un host y emmène ses comptes. Enregistré tout de suite.'}</p>
        <div id="liste-hosts"><span class="chargement"></span></div>
      </div></div>`;
    } else if (S.onglet === 'ports') {
      corps = `<div class="carte"><div class="carte-corps">
        <div class="grille-2">
          <div class="champ"><label>${t('Ports HTTP (payload, WebSocket)')}</label><input class="entree mono" name="ports.http" value="${esc(g.ports.http.join(', '))}"><span class="aide">80, 8080, 8880…</span></div>
          <div class="champ"><label>${t('Ports SSL/TLS')}</label><input class="entree mono" name="ports.tls" value="${esc(g.ports.tls.join(', '))}"><span class="aide">443, 8443…</span></div>
        </div>
        <div class="grille-3">
          <div class="champ"><label>${t('Port SSH')}</label><input class="entree mono" name="ports.ssh" type="number" value="${g.ports.ssh}"></div>
          <div class="champ"><label>${t('Port UDPGW')}</label><input class="entree mono" name="ports.udpgw" type="number" value="${g.ports.udpgw}"></div>
          <div class="champ"><label>${t('Port du panel')}</label><input class="entree mono" name="ports.panel" type="number" value="${g.ports.panel}"><span class="aide">2053, 2083, 2087, 2096, 8443 : ${langue === 'en' ? 'work behind Cloudflare' : 'passent derrière Cloudflare'}</span></div>
        </div>
        <div class="encart petit">${langue === 'en' ? 'The SSH port must match sshd (22 by default). Changing the panel port: reopen the panel at the new address.' : 'Le port SSH doit être celui de sshd (22 par défaut). Si le port du panel change, rouvrez le panel à la nouvelle adresse.'}</div>
        <div class="section-titre">${t('Réponse aux payloads')}</div>
        <div class="grille-2">
          <div class="champ"><label>${t('Réponse aux payloads')}</label><select class="entree" name="reponse.code"><option value="101" ${g.reponse.code === '101' ? 'selected' : ''}>101 Switching Protocols (WebSocket)</option><option value="200" ${g.reponse.code === '200' ? 'selected' : ''}>200 Connection established</option></select></div>
          <div class="champ"><label>${t('Texte de la réponse')}</label><input class="entree" name="reponse.texte" value="${esc(g.reponse.texte)}" maxlength="120" placeholder="Switching Protocols"></div>
        </div>
      </div></div>`;
    } else if (S.onglet === 'modules') {
      const inst = d.modulesInstalles;
      const bouton = (m) => (inst[m] ? `<span class="badge b-actif">${t('Installé')}</span>` : `<div><button class="btn petit" type="button" data-action="installer-module" data-module="${m}">${t('Installer')}</button></div>${travail(`module_${m}`)}`);
      corps = `<div class="carte"><div class="carte-corps">
        ${interrupteur('modules.v2ray', 'V2Ray (VLESS, VMESS, Trojan)', langue === 'en' ? 'WebSocket on the same ports as SSH (Xray).' : 'WebSocket sur les mêmes ports que le SSH (Xray).', g.modules.v2ray)}
        ${interrupteur('modules.udpgw', 'UDPGW (badvpn)', langue === 'en' ? 'Calls and games through SSH: 127.0.0.1:' : 'Appels et jeux par le SSH : 127.0.0.1:' + g.ports.udpgw, g.modules.udpgw)}
        ${interrupteur('modules.udpCustom', 'UDP Custom', langue === 'en' ? 'HTTP Custom UDP, UDP ports 1-65535 (closed-source program, checked fingerprint).' : 'UDP de HTTP Custom, ports UDP 1-65535 (programme non libre, empreinte vérifiée).', g.modules.udpCustom, bouton('udpCustom'))}
        ${interrupteur('modules.zivpn', 'ZiVPN', langue === 'en' ? 'ZiVPN app, UDP ports 6000-19999 (closed-source program, checked fingerprint).' : 'Application ZiVPN, ports UDP 6000-19999 (programme non libre, empreinte vérifiée).', g.modules.zivpn, bouton('zivpn'))}
        <div class="section-titre">${langue === 'en' ? 'V2Ray paths' : 'Chemins V2Ray'}</div>
        <div class="grille-3">
          <div class="champ"><label>VLESS</label><input class="entree mono" name="v2ray.vless" value="${esc(g.v2ray.vless)}"></div>
          <div class="champ"><label>VMESS</label><input class="entree mono" name="v2ray.vmess" value="${esc(g.v2ray.vmess)}"></div>
          <div class="champ"><label>Trojan</label><input class="entree mono" name="v2ray.trojan" value="${esc(g.v2ray.trojan)}"></div>
        </div>
      </div></div>`;
    } else if (S.onglet === 'banniere') {
      corps = `<div class="carte"><div class="carte-corps">
        <div class="champ"><label>${t('Mode')}</label><select class="entree" name="banniere.mode">
          <option value="dynamique" ${g.banniere.mode === 'dynamique' ? 'selected' : ''}>${t('État du compte (dynamique)')}</option>
          <option value="statique" ${g.banniere.mode === 'statique' ? 'selected' : ''}>${t('La même pour tous')}</option>
          <option value="aucune" ${g.banniere.mode === 'aucune' ? 'selected' : ''}>${t('Aucune')}</option></select>
          <span class="aide">${langue === 'en' ? 'Dynamic: your text followed by the account\'s end date, data and devices.' : 'Dynamique : votre texte, puis la date de fin, la data et les appareils du compte.'}</span></div>
        <div class="champ"><label>HTML</label><textarea class="entree" name="banniere.texte" id="texte-banniere" rows="6">${esc(g.banniere.texte)}</textarea>
          <span class="aide">&lt;font color="#22d3ee"&gt;…&lt;/font&gt;, &lt;b&gt;, &lt;br&gt;</span></div>
        <div class="section-titre">${t('Aperçu')}</div>
        <div class="apercu-banniere" id="apercu-banniere"></div>
      </div></div>`;
    } else if (S.onglet === 'securite') {
      const ar = g.antiRobots || {};
      corps = `<div class="carte"><div class="carte-tete"><h3>🤖 ${langue === 'en' ? 'Password-guessing robots (SSH)' : 'Robots qui essaient les mots de passe (SSH)'}</h3></div><div class="carte-corps">
        <p class="petit muet">${langue === 'en' ? 'An address that fails too many SSH logins is blocked on the direct SSH port. Never blocked: customers through payload, SSL or CloudFront, private networks, and an address that logged in as root in the last 24 h (you).' : 'Une adresse qui rate trop de connexions SSH est bloquée sur le port SSH direct. Jamais bloqués : les clients par payload, SSL ou CloudFront, les réseaux privés, et une adresse qui s\'est connectée en root dans les dernières 24 h (vous).'}</p>
        ${interrupteur('antiRobots.actif', langue === 'en' ? 'Block robots' : 'Bloquer les robots', langue === 'en' ? 'Doubled on each repeat, 24 h at most.' : 'Doublé à chaque récidive, 24 h au plus.', ar.actif)}
        <div class="grille-3">
          <div class="champ"><label>${langue === 'en' ? 'Failures' : 'Échecs'}</label><input class="entree" name="antiRobots.essais" type="number" min="3" max="100" value="${ar.essais || 10}"></div>
          <div class="champ"><label>${langue === 'en' ? 'Within (minutes)' : 'En (minutes)'}</label><input class="entree" name="antiRobots.minutes" type="number" min="1" max="1440" value="${ar.minutes || 10}"></div>
          <div class="champ"><label>${langue === 'en' ? 'Blocked for (minutes)' : 'Bloquée pendant (minutes)'}</label><input class="entree" name="antiRobots.dureeMinutes" type="number" min="5" max="1440" value="${ar.dureeMinutes || 60}"></div>
        </div>
        <div class="champ"><label>${langue === 'en' ? 'Never block (one IP per line)' : 'Ne jamais bloquer (une IP par ligne)'}</label><textarea class="entree" name="antiRobots.exceptions" rows="2">${esc((ar.exceptions || []).join('\n'))}</textarea></div>
        <div class="section-titre">${langue === 'en' ? 'Blocked right now' : 'Bloquées en ce moment'}</div>
        <div id="liste-robots"><span class="chargement"></span></div>
      </div></div>
      <div class="carte"><div class="carte-corps">
        ${interrupteur('antiTorrent', t('Anti-torrent'), langue === 'en' ? 'Blocks BitTorrent for tunnel users (SSH and V2Ray).' : 'Refuse BitTorrent aux comptes (SSH et V2Ray).', g.antiTorrent)}
        <div class="encart petit">${langue === 'en' ? 'Always on: tunnels cannot reach the VPS services (127.0.0.1, private networks) or send e-mail (ports 25, 465, 587).' : 'Toujours actif : les tunnels ne joignent ni les services du VPS (127.0.0.1, réseaux privés) ni le courriel sortant (ports 25, 465, 587).'}</div>
        <div class="champ"><label>${t('Sites refusés aux tunnels (un par ligne)')}</label><textarea class="entree" name="sitesBloques" rows="10">${esc(g.sitesBloques.join('\n'))}</textarea>
          <span class="aide">${g.sitesBloques.length} ${langue === 'en' ? 'site(s), V2Ray only' : 'site(s), V2Ray seulement'}</span></div>
        <div class="section-titre">${t('Comptes')}</div>
        <div class="grille-2">
          <div class="champ"><label>${t('Durée maximale d\'un test (heures)')}</label><input class="entree" name="tests.heuresMax" type="number" min="1" max="720" value="${g.tests.heuresMax}"></div>
          <div class="champ"><label>${t('Supprimer les comptes expirés après (jours, 0 : jamais)')}</label><input class="entree" name="expires.supprimerApresJours" type="number" min="0" value="${g.expires.supprimerApresJours}"></div>
        </div>
        ${interrupteur('tests.supprimerALaFin', t('Supprimer les tests à la fin'), langue === 'en' ? 'Otherwise they stay, expired.' : 'Sinon ils restent, expirés.', g.tests.supprimerALaFin)}
        <div class="champ"><label>${t('Redémarrage automatique du VPS (HH:MM, vide : jamais)')}</label><input class="entree mono" name="redemarrage.heure" value="${esc(g.redemarrage.heure)}" placeholder="04:30" maxlength="5"></div>
      </div></div>`;
    } else if (S.onglet === 'alertes') {
      const a = g.alertes || {};
      const certOk = d.certificat && d.certificat.type === 'Let\'s Encrypt';
      corps = `<div class="carte"><div class="carte-corps">
        ${certOk ? '' : `<div class="encart attention">${langue === 'en' ? 'Phones accept alerts only with a valid certificate (Let\'s Encrypt, in General).' : 'Les téléphones n\'acceptent les alertes qu\'avec un certificat valide (Let\'s Encrypt, dans Général).'}</div>`}
        <p class="petit muet">${langue === 'en' ? 'The customer opens their tracking link once and taps « Turn alerts on »: the VPS then sends notifications to their phone, even with the page closed, whatever VPN app they use.' : 'Le client ouvre une fois son lien de suivi et touche « Activer les alertes » : le VPS envoie ensuite des notifications sur son téléphone, même page fermée, quelle que soit son application VPN.'}</p>
        ${interrupteur('alertes.actif', langue === 'en' ? 'Customer alerts' : 'Alertes des clients', langue === 'en' ? 'The « Turn alerts on » button on tracking pages.' : 'Le bouton « Activer les alertes » des pages de suivi.', a.actif)}
        <div class="grille-2">
          <div class="champ"><label>${langue === 'en' ? 'One alert every (MB used)' : 'Une alerte tous les (Mo consommés)'}</label><input class="entree" name="alertes.palierMo" type="number" min="50" max="100000" value="${a.palierMo || 500}"></div>
          <div class="champ"><label>${langue === 'en' ? 'Warn before the end (hours)' : 'Prévenir avant la fin (heures)'}</label><input class="entree" name="alertes.finAvantHeures" type="number" min="1" max="240" value="${a.finAvantHeures || 24}"></div>
        </div>
        ${interrupteur('alertes.quota80', langue === 'en' ? 'Alert at 80% of the data' : 'Alerte à 80 % de la data', langue === 'en' ? 'And always at 100% and when the account expires.' : 'Et toujours à 100 % et quand le compte expire.', a.quota80)}
      </div></div>`;
    } else if (S.onglet === 'telegram') {
      const tg = g.telegram || {};
      const etat = (d.telegram && d.telegram.etat) || '';
      const en = langue === 'en';
      corps = `<div class="carte"><div class="carte-tete"><h3>🤖 ${en ? 'Telegram bot' : 'Robot Telegram'}</h3><span class="badge ${etat === 'en marche' ? 'b-actif' : 'b-neutre'}">${esc(etat)}</span></div><div class="carte-corps">
        <p class="petit muet">${en ? 'Create customers, trials and resellers from Telegram, without opening the panel.' : 'Créez clients, tests et revendeurs depuis Telegram, sans ouvrir le panel.'}</p>
        <ol class="petit">
          <li>${en ? 'In Telegram, open @BotFather, send /newbot and follow the steps: it gives a token.' : 'Dans Telegram, ouvrez @BotFather, envoyez /newbot et suivez les étapes : il donne un jeton.'}</li>
          <li>${en ? 'Paste the token below and save.' : 'Collez le jeton ci-dessous et enregistrez.'}</li>
          <li>${en ? 'Send to your bot:' : 'Envoyez à votre robot :'} <code class="mono">/lier ${esc((d.telegram && d.telegram.code) || '')}</code></li>
        </ol>
        <div class="champ"><label>${en ? 'Bot token' : 'Jeton du robot'}</label><input class="entree mono" name="telegram.jeton" type="password" autocomplete="off" value="${esc(tg.jeton || '')}" placeholder="123456789:AAE…"></div>
        <div class="section-titre">${en ? 'Linked chats (only these are obeyed)' : 'Discussions liées (seules elles sont obéies)'}</div>
        ${(tg.discussions || []).length ? `<div class="services">${tg.discussions.map((x) => `<div class="service"><span><span class="point ok"></span>${esc(x.nom)} <span class="muet petit">${x.role === 'revendeur' ? (en ? 'reseller' : 'revendeur') : 'admin'} · ${fmtDate(x.depuis, false)}</span></span><button class="btn petit danger" type="button" data-action="telegram-delier" data-id="${x.id}">${t('Supprimer')}</button></div>`).join('')}</div>` : `<p class="petit muet">${en ? 'None yet.' : 'Aucune pour le moment.'}</p>`}
        <div class="encart petit">/client nom motdepasse jours [appareils] [Go] · /test heures · /prolonger nom jours · /supprimer nom · /fiche nom · /liste · /revendeur nom motdepasse comptes jours [appareils] [Go] · /limites revendeur comptes [appareils] [Go] · /quota [revendeur]</div>
      </div></div>`;
    } else if (S.onglet === 'maintenance') {
      corps = `<div class="carte"><div class="carte-tete"><h3>${t('Sauvegarde')}</h3></div><div class="carte-corps">
        <p class="muet petit">${langue === 'en' ? 'Accounts, passwords, resellers and settings. A copy is also kept every day on the VPS (14 days).' : 'Comptes, mots de passe, revendeurs et réglages. Une copie est aussi gardée chaque jour sur le VPS (14 jours).'}</p>
        <div class="puces"><button class="btn" type="button" data-action="sauvegarde">${I.export}${t('Télécharger la sauvegarde')}</button>
          <label class="btn">${I.relance}${t('Restaurer une sauvegarde')}<input type="file" accept=".json,application/json" class="cache" data-fichier="restaurer"></label></div>
      </div></div>
      <div class="carte"><div class="carte-tete"><h3>${langue === 'en' ? 'Move resellers to another server' : 'Déplacer des revendeurs vers un autre serveur'}</h3></div><div class="carte-corps">
        <p class="muet petit">${langue === 'en'
    ? 'On the old server: tick the resellers to move. Their running accounts stay here until they end, without extension (same address, same CDN for their customers); new accounts and renewals are made on the new server. You get a file: on the new server, “Receive resellers” with that file (same names, passwords and limits, and if ticked a copy of their running accounts).'
    : 'Sur l\'ancien serveur : cochez les revendeurs à déplacer. Leurs comptes en cours restent ici jusqu\'à leur fin, sans prolongation (même adresse, même CDN pour leurs clients) ; les nouveaux comptes et les renouvellements se font sur le nouveau serveur. Vous recevez un fichier : sur le nouveau serveur, « Recevoir des revendeurs » avec ce fichier (mêmes noms, mots de passe et limites, et si vous le cochez une copie de leurs comptes en cours).'}</p>
        <div class="puces"><button class="btn" type="button" data-action="deplacer-revendeurs">${I.revendeurs}${langue === 'en' ? 'Choose resellers to move' : 'Choisir les revendeurs à déplacer'}</button>
          <label class="btn">${I.export}${langue === 'en' ? 'Receive resellers (file)' : 'Recevoir des revendeurs (fichier)'}<input type="file" accept=".json,application/json" class="cache" data-fichier="revendeurs"></label></div>
      </div></div>
      <div class="carte"><div class="carte-tete"><h3>${t('Importer NOVA XTUNNEL (users.db)')}</h3></div><div class="carte-corps">
        <p class="muet petit">${langue === 'en' ? 'You pick the accounts to bring: same names, passwords, end dates, devices and data. Nothing is imported before you confirm.' : 'Vous cochez les comptes à reprendre : mêmes noms, mots de passe, dates de fin, appareils et data. Rien n\'est importé avant votre confirmation.'}</p>
        <div class="puces"><button class="btn" type="button" data-action="nova-vps">${I.serveur}${langue === 'en' ? 'NOVA file already on this VPS' : 'Fichier de NOVA déjà sur ce VPS'}</button>
          <label class="btn">${I.export}${langue === 'en' ? 'Choose a file (users.db)' : 'Choisir un fichier (users.db)'}<input type="file" class="cache" data-fichier="nova"></label></div>
      </div></div>
      <div class="carte"><div class="carte-tete"><h3>${t('Administrateurs')}</h3><button class="btn petit" type="button" data-action="nouvel-admin">${I.plus}${t('Créer')}</button></div><div class="carte-corps" id="liste-admins"><span class="chargement"></span></div></div>
      <div class="carte"><div class="carte-tete"><h3>${t('Services')}</h3></div><div class="carte-corps" id="liste-services"><span class="chargement"></span></div></div>`;
    }
    const sauver = !['maintenance'].includes(S.onglet);
    c.innerHTML = `${entete(t('Serveur'), langue === 'en' ? 'Everything the VPS does, set here.' : 'Tout ce que fait le VPS, réglé ici.')}
      <div class="onglets">${ONGLETS.map(([id, nom]) => `<button class="onglet ${S.onglet === id ? 'actif' : ''}" data-onglet="${id}">${t(nom)}</button>`).join('')}</div>
      <form class="reglages pile" id="form-reglages">${corps}
      ${sauver ? `<div class="enregistrer"><button class="btn primaire" type="submit">${t('Enregistrer')}</button></div>` : ''}</form>`;
    const texte = $('#texte-banniere');
    if (texte) {
      const maj = () => { $('#apercu-banniere').innerHTML = apercuBanniere(texte.value); };
      texte.addEventListener('input', maj);
      maj();
    }
    $('#form-reglages').addEventListener('submit', (e) => { e.preventDefault(); enregistrerReglages(e.submitter); });
    if (S.onglet === 'maintenance') { dessinerAdmins(); dessinerServices(); }
    if (S.onglet === 'hosts') dessinerHostsServeur();
    if (S.onglet === 'securite') dessinerRobots();
    if (Object.values(d.travaux).some((w) => w.etat === 'en cours')) {
      S.minuteries.push(setTimeout(async () => {
        const n = await api('reglages.lire').catch(() => null);
        if (n && S.page === 'serveur') {
          S.reglages.travaux = n.travaux;
          S.reglages.certificat = n.certificat;
          S.reglages.modulesInstalles = n.modulesInstalles;
          S.reglages.reglages.modules = n.reglages.modules;
          dessinerServeur();
        }
      }, 3000));
    }
  }

  async function enregistrerReglages(bouton) {
    const g = JSON.parse(JSON.stringify(S.reglages.reglages));
    for (const el of $$('#form-reglages [name]')) {
      const chemin = el.name.split('.');
      let o = g;
      for (const k of chemin.slice(0, -1)) o = o[k];
      const k = chemin[chemin.length - 1];
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.name === 'ports.http' || el.name === 'ports.tls') v = v.split(/[\s,;]+/).filter(Boolean).map(Number);
      else if (el.name === 'sitesBloques' || el.name === 'antiRobots.exceptions') v = v.split(/\s+/).filter(Boolean);
      else if (el.type === 'number') v = Number(v);
      o[k] = v;
    }
    const r = await essayer(() => api('reglages.modifier', { reglages: g }), bouton);
    if (!r) return;
    toast(t('Réglages enregistrés.'));
    for (const a of r.avertissements || []) toast(a, 'av');
    for (const e of r.erreurs || []) toast(e, 'ko');
    S.reglages.reglages = r.reglages;
    S.profil = await api('profil');
    dessinerServeur();
  }

  // Les hosts du serveur, leurs comptes et leurs revendeurs (onglet Hosts).
  async function dessinerHostsServeur(donnees) {
    const z = $('#liste-hosts');
    if (!z) return;
    const d = donnees || await api('hosts.liste').catch((e) => { z.textContent = e.message; return null; });
    if (!d) return;
    S.hostsServeur = d.hosts;
    const en = langue === 'en';
    if (!d.hosts.length) {
      z.innerHTML = `<p class="muet">${en ? 'No host yet.' : 'Aucun host pour le moment.'}</p>`;
      return;
    }
    z.innerHTML = `<div class="hosts-liste">${d.hosts.map((h) => `<div class="host-ligne" data-hote="${esc(h.hote)}">
      <div class="host-nom"><b>${esc(h.nom || h.hote)}</b>${h.nom ? `<span class="petit muet mono">${esc(h.hote)}</span>` : ''}
        <span>${h.defaut ? `<span class="badge b-actif">${en ? 'default' : 'par défaut'}</span>` : ''}${h.propre ? `<span class="badge b-neutre" title="${en ? 'Typed for an account, not in the list' : 'Tapé pour un compte, pas dans la liste'}">${en ? 'own host' : 'propre host'}</span>` : ''}${badgeType(h)}</span>
        ${h.connexion || h.sni ? `<span class="petit muet mono">${[h.connexion ? `→ ${esc(h.connexion)}` : '', h.sni ? `SNI ${esc(h.sni)}` : ''].filter(Boolean).join(' · ')}</span>` : ''}</div>
      <div class="host-chiffres"><b>${h.comptes}</b> <span class="petit muet">${en ? 'account(s)' : 'compte(s)'} · ${h.enLigne} ${t('En ligne').toLowerCase()}${h.revendeurs ? ` · ${h.revendeurs} ${en ? 'reseller(s)' : 'revendeur(s)'}` : ''}</span></div>
      <div class="actions-ligne">
        ${h.comptes ? `<button class="btn petit fantome" type="button" data-action="host-deplacer" title="${en ? 'Move its accounts' : 'Déplacer ses comptes'}">${en ? 'Move…' : 'Déplacer…'}</button>` : ''}
        ${h.defaut ? '' : (h.propre
    ? `<button class="btn petit" type="button" data-action="host-ajouter">${I.plus}${en ? 'Add to the list' : 'Ajouter à la liste'}</button>`
    : `<button class="btn icone petit fantome" type="button" data-action="host-modifier" title="${t('Modifier')}">${I.stylo}</button>
          <button class="btn icone petit fantome" type="button" data-action="host-supprimer" title="${en ? 'Remove' : 'Retirer'}">${I.poubelle}</button>`)}
      </div></div>`).join('')}</div>
      ${d.sansHost ? `<p class="petit muet">${d.sansHost} ${en ? 'account(s) without CDN.' : 'compte(s) sans CDN.'}</p>` : ''}`;
  }

  // Après un changement de host : réglages, profil (choix des formulaires) et liste.
  async function apresHosts(r) {
    if (r.reglages && S.reglages) S.reglages.reglages = r.reglages;
    S.profil = await api('profil').catch(() => S.profil);
    if (S.page === 'serveur' && S.onglet === 'hosts') dessinerHostsServeur(r.hosts ? r : null);
  }

  // Type d'un host : CDN (SSH par payload et V2Ray) ou relais WebSocket
  // (Cloud Run…), qui ne fait passer que le V2Ray, en TLS sur 443.
  function choixTypeHost(nom, actuel) {
    const en = langue === 'en';
    return `<div class="champ"><label>${en ? 'Type' : 'Type'}</label><select class="entree" name="${nom}">
        <option value="cdn" ${actuel !== 'relais' ? 'selected' : ''}>${en ? 'CDN (CloudFront…): SSH payload and V2Ray' : 'CDN (CloudFront…) : payload SSH et V2Ray'}</option>
        <option value="relais" ${actuel === 'relais' ? 'selected' : ''}>${en ? 'WebSocket relay (Cloud Run…): V2Ray only' : 'Relais WebSocket (Cloud Run…) : V2Ray seulement'}</option>
      </select><span class="aide">${en ? 'A relay only carries V2Ray, in TLS on 443: its cards give no SSH payload. It must target this VPS in plain ws:// on port 80 (IP:80).' : 'Un relais ne fait passer que le V2Ray, en TLS sur 443 : ses fiches ne donnent pas de payload SSH. Il doit viser ce VPS en ws:// clair sur le port 80 (IP:80).'}</span></div>`;
  }

  const badgeType = (h) => (h.type === 'relais' ? `<span class="badge b-neutre">${langue === 'en' ? 'relay' : 'relais'}</span>` : '');

  // Ajouter (h vide, ou un propre host à mettre dans la liste) ou modifier un host.
  function formHost(h, { ajout = false } = {}) {
    const en = langue === 'en';
    const nouveau = !h || ajout;
    const v = h || {};
    const cdn = (S.reglages && S.reglages.reglages.cdn) || {};
    const heritage = (x, y) => (x ? `${en ? 'empty' : 'vide'} : ${esc(x)}` : (en ? `empty: ${y}` : `vide : ${y}`));
    const f = fenetre({
      titre: nouveau ? (en ? 'New host' : 'Nouveau host') : `${t('Modifier')} · ${esc(v.nom || v.hote)}`,
      corps: `<form id="form-host">
        <div class="grille-2">
          <div class="champ"><label>${en ? 'Host address' : 'Adresse du host'}</label><input class="entree mono" name="hote" value="${esc(v.hote || '')}" placeholder="d1234abcd.cloudfront.net" autocapitalize="none" spellcheck="false" maxlength="253">
            <span class="aide">${en ? 'Host header of the payload and of the V2Ray links.' : 'En-tête Host de la payload et des liens V2Ray.'}</span></div>
          <div class="champ"><label>${en ? 'Name (optional)' : 'Nom (facultatif)'}</label><input class="entree" name="nom" value="${esc(v.nom || '')}" maxlength="40" placeholder="${en ? 'Group B, Orange…' : 'Groupe B, Orange…'}"></div>
        </div>
        <div class="grille-2">
          <div class="champ"><label>${en ? 'Connection address' : 'Adresse de connexion'}</label><input class="entree mono" name="connexion" value="${esc(v.connexion || '')}" placeholder="${heritage(cdn.connexion, en ? 'the host address' : 'l\'adresse du host')}" autocapitalize="none" spellcheck="false"></div>
          <div class="champ"><label>SNI</label><input class="entree mono" name="sni" value="${esc(v.sni || '')}" placeholder="${heritage(cdn.sni, en ? 'the host address' : 'l\'adresse du host')}" autocapitalize="none" spellcheck="false"></div>
        </div>
        ${choixTypeHost('type', v.type || cdn.type)}
        <div class="champ"><label>Payload</label><textarea class="entree" name="payload" rows="3" spellcheck="false" placeholder="${en ? 'empty: the payload of the default host' : 'vide : la payload du host par défaut'}">${esc(v.payload || '')}</textarea></div>
        ${!nouveau && v.comptes ? `<div class="encart petit">${en ? `If you change the address, its ${v.comptes} account(s) move to the new one.` : `Si vous changez l'adresse, ses ${v.comptes} compte(s) passent sur la nouvelle.`}</div>` : ''}
      </form>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${nouveau ? (en ? 'Add' : 'Ajouter') : t('Enregistrer')}</button>`,
    });
    $('[data-ok]', f).addEventListener('click', async (e) => {
      const d = valeurs($('#form-host', f));
      const r = await essayer(() => api('hosts.enregistrer', { ...d, ancien: nouveau ? undefined : v.hote }), e.currentTarget);
      if (!r) return;
      f.fermer();
      toast(r.deplaces ? `${r.deplaces} ${en ? 'account(s) moved to the new address.' : 'compte(s) passé(s) sur la nouvelle adresse.'}` : t('Réglages enregistrés.'));
      apresHosts(r);
    });
  }

  async function dessinerAdmins() {
    const r = await api('admins.liste').catch(() => ({ admins: [] }));
    const z = $('#liste-admins');
    if (!z) return;
    z.innerHTML = r.admins.map((a) => `<div class="service"><span><span class="point ok"></span><b>${esc(a.nom)}</b> <span class="muet petit">${fmtDate(a.cree, false)}</span></span>
      ${a.nom !== S.profil.nom ? `<button class="btn petit danger" type="button" data-action="supprimer-admin" data-id="${a.id}">${I.poubelle}</button>` : `<span class="muet petit">${langue === 'en' ? 'you' : 'vous'}</span>`}</div>`).join('');
  }

  async function dessinerRobots(donnees) {
    const r = donnees || await api('robots.liste').catch(() => ({ bannis: [] }));
    const z = $('#liste-robots');
    if (!z) return;
    z.innerHTML = r.bannis.length
      ? `<div class="services">${r.bannis.map((b) => `<div class="service"><span><span class="point ko"></span><b class="mono">${esc(b.ip)}</b>
          <span class="muet petit">${b.echecs} ${langue === 'en' ? 'failures' : 'échecs'}${b.fois > 1 ? ` · ${b.fois}${langue === 'en' ? 'x' : 'e fois'}` : ''} · ${langue === 'en' ? 'until' : 'jusqu\'à'} ${fmtDate(b.jusqua)}</span></span>
          <button class="btn petit" type="button" data-action="robot-debloquer" data-ip="${esc(b.ip)}">${t('Débloquer')}</button></div>`).join('')}</div>`
      : `<p class="petit muet">${langue === 'en' ? 'None.' : 'Aucune.'}</p>`;
  }

  async function dessinerServices() {
    const r = await api('services.etat').catch(() => ({ services: [] }));
    const z = $('#liste-services');
    if (!z) return;
    z.innerHTML = `<div class="services">${r.services.map((x) => `<div class="service"><span><span class="point ${x.etat === 'active' ? 'ok' : 'ko'}"></span>${esc(x.libelle)} <span class="muet petit mono">${esc(x.nom)}</span></span>
      ${x.nom !== 'corridor-agent' ? `<button class="btn petit" type="button" data-action="relancer" data-service="${esc(x.nom)}">${I.relance}${t('Redémarrer')}</button>` : ''}</div>`).join('')}</div>`;
  }

  // --- Journal --------------------------------------------------------------
  async function pageJournal() {
    const c = $('#contenu');
    const r = await api('journal', { limite: 1000 }).catch((e) => { toast(e.message, 'ko'); return { journal: [] }; });
    c.innerHTML = `${entete(t('Journal'), langue === 'en' ? 'What was done, by whom, and when.' : 'Ce qui a été fait, par qui, et quand.')}
      <div class="barre-outils"><div class="recherche">${I.loupe}<input class="entree" id="recherche-journal" placeholder="${t('Rechercher')}…"></div></div>
      <div class="carte"><div class="table-enveloppe"><table class="liste cartes"><thead><tr><th>${langue === 'en' ? 'When' : 'Quand'}</th><th>${langue === 'en' ? 'Who' : 'Qui'}</th><th>${langue === 'en' ? 'What' : 'Quoi'}</th></tr></thead>
      <tbody id="lignes-journal"></tbody></table></div></div>`;
    const dessiner = (q) => {
      const l = r.journal.filter((j) => !q || `${j.qui} ${j.detail}`.toLowerCase().includes(q));
      $('#lignes-journal').innerHTML = l.slice(0, 500).map((j) => `<tr><td data-l="${langue === 'en' ? 'When' : 'Quand'}" class="petit">${fmtDate(j.t)}</td><td data-l="${langue === 'en' ? 'Who' : 'Qui'}" class="petit mono">${esc(j.qui)}</td><td>${esc(j.detail)}</td></tr>`).join('')
        || `<tr><td colspan="3"><div class="vide">${langue === 'en' ? 'Nothing.' : 'Rien.'}</div></td></tr>`;
    };
    dessiner('');
    $('#recherche-journal').addEventListener('input', (e) => dessiner(e.target.value.trim().toLowerCase()));
  }

  // --- Mon compte -----------------------------------------------------------
  function pageMoi() {
    const c = $('#contenu');
    const theme = lireLocal('corridor.theme') || 'auto';
    c.innerHTML = `${entete(t('Mon compte'), `${esc(S.profil.nom)} · ${S.profil.role === 'revendeur' ? t('Revendeur') : t('Administrateur')}`)}
      <div class="reglages pile">
        <div class="carte"><div class="carte-tete"><h3>${t('Changer le mot de passe')}</h3></div><div class="carte-corps"><form id="form-mdp">
          <div class="champ"><label>${t('Mot de passe actuel')}</label><input class="entree" type="password" name="ancien" autocomplete="current-password"></div>
          <div class="grille-2"><div class="champ"><label>${t('Nouveau mot de passe')}</label><input class="entree" type="password" name="nouveau" autocomplete="new-password" minlength="8"></div>
          <div class="champ"><label>${langue === 'en' ? 'Repeat' : 'Encore une fois'}</label><input class="entree" type="password" name="encore" autocomplete="new-password"></div></div>
          <button class="btn primaire" type="submit">${t('Enregistrer')}</button>
        </form></div></div>
        <div class="carte"><div class="carte-corps"><div class="grille-2">
          <div class="champ"><label>${t('Langue')}</label><select class="entree" id="choix-langue"><option value="fr" ${langue === 'fr' ? 'selected' : ''}>Français</option><option value="en" ${langue === 'en' ? 'selected' : ''}>English</option></select></div>
          <div class="champ"><label>${t('Thème')}</label><select class="entree" id="choix-theme"><option value="auto" ${theme === 'auto' ? 'selected' : ''}>${t('Automatique')}</option><option value="light" ${theme === 'light' ? 'selected' : ''}>${t('Clair')}</option><option value="dark" ${theme === 'dark' ? 'selected' : ''}>${t('Sombre')}</option></select></div>
        </div><p class="petit muet">CORRIDOR ${esc(S.profil.version)}</p></div></div>
        ${S.profil.telegram ? `<div class="carte"><div class="carte-tete"><h3>🤖 ${langue === 'en' ? 'Telegram bot' : 'Robot Telegram'}</h3>${S.profil.telegram.lie ? `<span class="badge b-actif">${langue === 'en' ? 'linked' : 'lié'}</span>` : ''}</div><div class="carte-corps">
          <p class="petit muet">${langue === 'en' ? 'Create your customers and trials from Telegram, with the same limits as here.' : 'Créez vos clients et vos tests depuis Telegram, avec les mêmes limites qu’ici.'}</p>
          <p class="petit">${langue === 'en' ? 'Send to' : 'Envoyez à'} <b>${esc(S.profil.telegram.robot || (langue === 'en' ? 'the bot' : 'le robot'))}</b> :</p>
          <div class="kv"><span>${langue === 'en' ? 'Link' : 'Liaison'}</span><code>/lier ${esc(S.profil.telegram.code)}</code><button class="btn petit" type="button" data-copie-lier="/lier ${esc(S.profil.telegram.code)}">${I.copie}</button></div>
          <p class="petit muet">/client nom motdepasse jours [appareils] [Go] [host] · /test heures · /prolonger nom jours · /host nom adresse · /hosts · /supprimer nom · /fiche nom · /liste · /quota</p>
        </div></div>` : ''}
      </div>`;
    $('#form-mdp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = valeurs(e.target);
      if (d.nouveau !== d.encore) return toast(langue === 'en' ? 'The two passwords differ.' : 'Les deux mots de passe diffèrent.', 'ko');
      if (await essayer(() => api('moi.motDePasse', d), $('button', e.target))) {
        toast(t('Réglages enregistrés.'));
        e.target.reset();
      }
      return null;
    });
    $('#choix-langue').addEventListener('change', (e) => { langue = e.target.value; ecrireLocal('corridor.langue', langue); afficherCoquille(); aller('moi'); });
    const lier = $('[data-copie-lier]');
    if (lier) lier.addEventListener('click', () => copier(lier.dataset.copieLier));
    $('#choix-theme').addEventListener('change', (e) => { ecrireLocal('corridor.theme', e.target.value); appliquerTheme(); });
  }

  function appliquerTheme() {
    const th = lireLocal('corridor.theme');
    if (th === 'light' || th === 'dark') document.documentElement.dataset.theme = th;
    else delete document.documentElement.dataset.theme;
  }

  // --- Actions (délégation des clics) ---------------------------------------
  const compteDe = (el) => S.comptes.find((c) => c.nom === el.closest('[data-nom]').dataset.nom);
  const revendeurDe = (el) => S.revendeurs.find((r) => r.id === Number(el.closest('[data-id]').dataset.id));

  const ACTIONS = {
    async deconnexion() {
      await api('deconnexion').catch(() => {});
      S.profil = null;
      arreterMinuteries();
      afficherConnexion();
    },
    nouveau() {
      if (S.page !== 'comptes') aller('comptes');
      formCompte('creer');
    },
    test() { formCompte('test'); },
    multiples() { formMultiples(); },
    csv() { exporterCsv(); },
    async fiche(el) {
      const r = await essayer(() => api('comptes.fiche', { nom: compteDe(el).nom }), el);
      if (r) montrerFiche(r.fiche, r.compte);
    },
    prolonger(el) { formProlonger(compteDe(el)); },
    modifier(el) { formModifier(compteDe(el)); },
    async bloquer(el) {
      const c = compteDe(el);
      if (await essayer(() => api('comptes.bloquer', { nom: c.nom, bloque: !c.bloque }), el)) chargerComptes();
    },
    async supprimer(el) {
      const c = compteDe(el);
      if (!(await confirmer(langue === 'en' ? `Delete <b>${esc(c.nom)}</b>? Its connections are cut.` : `Supprimer <b>${esc(c.nom)}</b> ? Ses connexions sont coupées.`))) return;
      if (await essayer(() => api('comptes.supprimer', { noms: [c.nom] }))) { toast(t('Compte(s) supprimé(s).')); S.selection.delete(c.nom); chargerComptes(); }
    },
    async 'supprimer-selection'() {
      const noms = [...S.selection];
      if (!(await confirmer(langue === 'en' ? `Delete ${noms.length} account(s)?` : `Supprimer ${noms.length} compte(s) ?`))) return;
      if (await essayer(() => api('comptes.supprimer', { noms }))) { toast(t('Compte(s) supprimé(s).')); S.selection.clear(); chargerComptes(); }
    },
    deselectionner() { S.selection.clear(); dessinerListe(); },
    async 'supprimer-expires'() {
      const n = S.comptes.filter((c) => c.etat === 'expire').length;
      if (!n) return toast(langue === 'en' ? 'No expired account.' : 'Aucun compte expiré.', 'av');
      if (!(await confirmer(langue === 'en' ? `Delete the ${n} expired account(s)?` : `Supprimer les ${n} compte(s) expiré(s) ?`))) return null;
      const r = await essayer(() => api('comptes.supprimerExpires'));
      if (r) { toast(`${r.supprimes.length} ${t('Compte(s) supprimé(s).')}`); chargerComptes(); }
      return null;
    },
    'tous-revendeurs'() { S.filtreRevendeur = null; aller('comptes'); },
    'tous-hosts'() { S.filtreHost = null; aller('comptes'); },
    hosts() { fenetreHosts(); },
    'host-nouveau'() { formHost(null); },
    'host-modifier'(el) { formHost(S.hostsServeur.find((h) => h.hote === el.closest('[data-hote]').dataset.hote)); },
    'host-ajouter'(el) { formHost(S.hostsServeur.find((h) => h.hote === el.closest('[data-hote]').dataset.hote), { ajout: true }); },
    'host-deplacer'(el) {
      const h = S.hostsServeur.find((x) => x.hote === el.closest('[data-hote]').dataset.hote);
      formDeplacerHost(h, (r) => apresHosts(r));
    },
    async 'host-supprimer'(el) {
      const h = S.hostsServeur.find((x) => x.hote === el.closest('[data-hote]').dataset.hote);
      const en = langue === 'en';
      const defaut = (S.profil && S.profil.hostDefaut) || (en ? 'no CDN' : 'aucun CDN');
      if (!await confirmer(en ? `Remove ${esc(h.hote)} from the list? Its ${h.comptes} account(s) move to the default host (${esc(defaut)}).` : `Retirer ${esc(h.hote)} de la liste ? Ses ${h.comptes} compte(s) passent sur le host par défaut (${esc(defaut)}).`, { bouton: en ? 'Remove' : 'Retirer' })) return;
      const r = await essayer(() => api('hosts.supprimer', { hote: h.hote }));
      if (!r) return;
      toast(`${r.deplaces} ${en ? 'account(s) on the default host.' : 'compte(s) sur le host par défaut.'}`);
      apresHosts(r);
    },
    'nouveau-revendeur'() { formRevendeur(null); },
    'rev-modifier'(el) { formRevendeur(revendeurDe(el)); },
    'rev-comptes'(el) { S.filtreRevendeur = revendeurDe(el).id; S.filtre = 'tous'; aller('comptes'); },
    'rev-prolonger'(el) {
      const x = revendeurDe(el);
      const f = fenetre({
        titre: `${t('Prolonger')} · ${esc(x.nom)}`,
        corps: `<p class="muet">${t('Fin')} : <b>${fmtDate(x.expire)}</b></p><div class="raccourcis">${[7, 30, 90, 180, 365].map((j) => `<button class="btn" data-j="${j}">+${j} ${langue === 'en' ? 'd' : 'j'}</button>`).join('')}</div>`,
      });
      for (const b of $$('[data-j]', f)) {
        b.addEventListener('click', async () => {
          if (await essayer(() => api('revendeurs.prolonger', { id: x.id, jours: Number(b.dataset.j) }), b)) { f.fermer(); pageRevendeurs(); }
        });
      }
    },
    async 'rev-bloquer'(el) {
      const x = revendeurDe(el);
      if (!x.bloque && !(await confirmer(langue === 'en' ? `Block <b>${esc(x.nom)}</b>? All their accounts are cut until unblocked.` : `Bloquer <b>${esc(x.nom)}</b> ? Tous ses comptes sont coupés jusqu'au déblocage.`, { bouton: t('Bloquer') }))) return;
      if (await essayer(() => api('revendeurs.bloquer', { id: x.id, bloque: !x.bloque }), el)) pageRevendeurs();
    },
    async 'rev-supprimer'(el) {
      const x = revendeurDe(el);
      const f = fenetre({
        titre: `${t('Supprimer')} · ${esc(x.nom)}`,
        corps: `<p>${langue === 'en' ? `What to do with their ${x.stats.comptes} account(s)?` : `Que faire de ses ${x.stats.comptes} compte(s) ?`}</p>
          <label class="puce-choix"><input type="radio" name="sort" value="garder" checked>${!admin() ? (langue === 'en' ? 'Keep them (managed by you)' : 'Les garder (gérés par vous)')
    : x.parent ? (langue === 'en' ? `Keep them (managed by ${esc(x.parent.nom)})` : `Les garder (gérés par ${esc(x.parent.nom)})`)
      : (langue === 'en' ? 'Keep them (managed by the admin)' : 'Les garder (gérés par l\'administrateur)')}</label><br><br>
          <label class="puce-choix"><input type="radio" name="sort" value="supprimer">${langue === 'en' ? 'Delete them too' : 'Les supprimer aussi'}</label>`,
        pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn danger" data-ok>${t('Supprimer')}</button>`,
      });
      $('[data-ok]', f).addEventListener('click', async (e) => {
        const avecComptes = $('input[name=sort]:checked', f).value === 'supprimer';
        if (await essayer(() => api('revendeurs.supprimer', { id: x.id, avecComptes }), e.currentTarget)) { f.fermer(); pageRevendeurs(); }
      });
    },
    async relancer(el) {
      if (await essayer(() => api('services.redemarrer', { nom: el.dataset.service }), el)) {
        toast(`${el.dataset.service} ${langue === 'en' ? 'restarted' : 'redémarré'}.`);
        if (S.page === 'serveur') dessinerServices();
      }
    },
    async orphelins(el) {
      if (!(await confirmer(langue === 'en' ? 'Delete the Linux accounts of the group that are not in the database?' : 'Supprimer les comptes Linux du groupe qui ne sont pas dans la base ?'))) return;
      const r = await essayer(() => api('orphelins.supprimer'), el);
      if (r) toast(`${r.supprimes.length} ${langue === 'en' ? 'deleted' : 'supprimé(s)'}`);
    },
    async certificat(el) {
      const r = await essayer(() => api('certificat.obtenir'), el);
      if (r) { S.reglages.travaux.certificat = r.travail; dessinerServeur(); }
    },
    async 'installer-module'(el) {
      const r = await essayer(() => api('modules.installer', { module: el.dataset.module }), el);
      if (r) { S.reglages.travaux[`module_${el.dataset.module}`] = r.travail; dessinerServeur(); }
    },
    'nova-vps'() { choisirNova({ surLeVps: true }); },
    'deplacer-revendeurs'() { choisirDeplacement(); },
    async 'telegram-delier'(el) {
      if (!(await confirmer(langue === 'en' ? 'Remove this chat? It will no longer control the bot.' : 'Retirer cette discussion ? Elle ne commandera plus le robot.'))) return;
      if (await essayer(() => api('telegram.delier', { id: Number(el.dataset.id) }), el)) pageServeur();
    },
    async 'robot-debloquer'(el) {
      const r = await essayer(() => api('robots.debloquer', { ip: el.dataset.ip }), el);
      if (r) { toast(`${el.dataset.ip} ${langue === 'en' ? 'unblocked' : 'débloquée'}`); dessinerRobots(r); }
    },
    async sauvegarde(el) {
      const r = await essayer(() => api('sauvegarde.exporter'), el);
      if (r) telecharger(r.nom, r.contenu);
    },
    'nouvel-admin'() {
      const f = fenetre({
        titre: langue === 'en' ? 'New administrator' : 'Nouvel administrateur',
        corps: `<form id="form-admin"><div class="champ"><label>${t('Nom d\'utilisateur')}</label><input class="entree" name="nom" autocapitalize="none"></div>
          <div class="champ"><label>${t('Mot de passe')}</label><input class="entree mono" name="motDePasse" value="${motDePasse(12)}" minlength="8"></div></form>`,
        pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-ok>${t('Créer')}</button>`,
      });
      $('[data-ok]', f).addEventListener('click', async (e) => {
        if (await essayer(() => api('admins.creer', valeurs($('#form-admin', f))), e.currentTarget)) { f.fermer(); dessinerAdmins(); }
      });
    },
    async 'supprimer-admin'(el) {
      if (!(await confirmer(langue === 'en' ? 'Delete this administrator?' : 'Supprimer cet administrateur ?'))) return;
      if (await essayer(() => api('admins.supprimer', { id: Number(el.dataset.id) }), el)) dessinerAdmins();
    },
  };

  document.addEventListener('click', (e) => {
    const langueLien = e.target.closest('[data-langue]');
    if (langueLien) {
      e.preventDefault();
      langue = langueLien.dataset.langue;
      ecrireLocal('corridor.langue', langue);
      if (S.profil) { afficherCoquille(); aller(S.page); } else afficherConnexion();
      return;
    }
    const page = e.target.closest('[data-page]');
    if (page) {
      if (page.dataset.page === 'comptes') { S.filtreRevendeur = null; S.filtreHost = null; }
      aller(page.dataset.page);
      return;
    }
    const onglet = e.target.closest('[data-onglet]');
    if (onglet) {
      e.preventDefault(); // un lien vers un onglet ne change pas l'adresse de la page
      S.onglet = onglet.dataset.onglet;
      dessinerServeur();
      return;
    }
    const filtre = e.target.closest('[data-filtre]');
    if (filtre) {
      S.filtre = filtre.dataset.filtre;
      dessinerListe();
      return;
    }
    const choix = e.target.closest('[data-choix]');
    if (choix) {
      if (choix.checked) S.selection.add(choix.dataset.choix);
      else S.selection.delete(choix.dataset.choix);
      dessinerListe();
      return;
    }
    const a = e.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'tout') {
      const liste = comptesFiltres();
      if (a.checked) for (const c of liste) S.selection.add(c.nom);
      else S.selection.clear();
      dessinerListe();
      return;
    }
    const f = ACTIONS[a.dataset.action];
    if (f) {
      if (a.tagName === 'A') e.preventDefault();
      f(a);
    }
  });

  document.addEventListener('change', async (e) => {
    const champ = e.target.closest('[data-fichier]');
    if (!champ || !champ.files.length) return;
    const fichier = champ.files[0];
    champ.value = '';
    const contenu = await lireFichier(fichier);
    if (champ.dataset.fichier === 'restaurer') {
      if (!(await confirmer(langue === 'en' ? 'Replace ALL accounts, resellers and settings with this backup? (A copy of the current state is kept on the VPS.)' : 'Remplacer TOUS les comptes, revendeurs et réglages par cette sauvegarde ? (Une copie de l\'état actuel est gardée sur le VPS.)', { bouton: langue === 'en' ? 'Restore' : 'Restaurer' }))) return;
      const r = await essayer(() => api('sauvegarde.importer', { contenu }));
      if (r) { toast(`${r.comptes} ${langue === 'en' ? 'account(s) restored' : 'compte(s) restauré(s)'}`); pageServeur(); }
    } else if (champ.dataset.fichier === 'nova') {
      choisirNova({ contenu });
    } else if (champ.dataset.fichier === 'revendeurs') {
      recevoirRevendeurs(contenu);
    }
  });

  // Déplacer des revendeurs vers un autre serveur : cases à cocher (un
  // revendeur emmène ses sous-revendeurs), puis le fichier pour le nouveau.
  async function choisirDeplacement() {
    const d = await essayer(() => api('revendeurs.liste'));
    if (!d) return;
    const en = langue === 'en';
    const tous = d.revendeurs;
    if (!tous.length) { toast(en ? 'No reseller yet.' : 'Aucun revendeur pour l\'instant.', 'ko'); return; }
    const parId = new Map(tous.map((r) => [r.id, r]));
    const parentDe = (r) => (r.parent && parId.get(r.parent.id)) || null;
    const enfants = new Map();
    for (const r of tous) {
      const p = parentDe(r) ? r.parent.id : 0;
      if (!enfants.has(p)) enfants.set(p, []);
      enfants.get(p).push(r);
    }
    // L'arbre à plat : chaque revendeur suivi de ses sous-revendeurs.
    const ordre = [];
    const vus = new Set();
    const parcourir = (id, prof) => {
      for (const r of (enfants.get(id) || []).sort((a, b) => a.nom.localeCompare(b.nom))) {
        if (vus.has(r.id)) continue;
        vus.add(r.id);
        ordre.push({ r, prof });
        parcourir(r.id, prof + 1);
      }
    };
    parcourir(0, 0);
    for (const r of tous) if (!vus.has(r.id)) ordre.push({ r, prof: 0 });
    const coches = new Set();
    // Coché parce qu'un revendeur au-dessus de lui l'est : il le suit.
    const suit = (r) => {
      const v = new Set();
      for (let p = parentDe(r); p && !v.has(p.id); p = parentDe(p)) {
        if (coches.has(p.id)) return true;
        v.add(p.id);
      }
      return false;
    };
    const emmenes = () => {
      const s = new Set();
      const ajouter = (id) => { if (s.has(id)) return; s.add(id); for (const x of enfants.get(id) || []) ajouter(x.id); };
      for (const id of coches) ajouter(id);
      return s;
    };
    let q = '';
    const f = fenetre({
      titre: en ? 'Move resellers to another server' : 'Déplacer des revendeurs vers un autre serveur',
      large: true,
      corps: `<div class="encart">${en
        ? 'The ticked resellers <b>keep their running accounts on this server</b> until they end (same address, same CDN for their customers). They can no longer create, extend accounts or create sub-resellers here: they do it on the new server. A reseller takes its sub-resellers along.'
        : 'Les revendeurs cochés <b>gardent leurs comptes en cours sur ce serveur</b> jusqu\'à leur fin (même adresse, même CDN pour leurs clients). Ils ne peuvent plus y créer ni prolonger de comptes, ni créer de sous-revendeurs : ils le font sur le nouveau serveur. Un revendeur emmène ses sous-revendeurs.'}</div>
        <div class="champ"><label>${en ? 'New panel address (shown to the moved resellers)' : 'Adresse du nouveau panel (montrée aux revendeurs déplacés)'}</label><input class="entree" id="dep-vers" placeholder="https://…:2087" value="${esc(lireLocal('corridor-deplacement-vers') || '')}" autocomplete="off" autocapitalize="none"></div>
        <div class="champ"><label class="puce-choix"><input type="checkbox" id="dep-comptes" checked>${en
          ? 'Also take a copy of their running accounts: they will work on both servers (old payload here, new card there)'
          : 'Emporter aussi une copie de leurs comptes en cours : ils marcheront sur les deux serveurs (ancienne payload ici, nouvelle fiche là-bas)'}</label></div>
        <div class="barre-outils"><div class="recherche">${I.loupe}<input class="entree" id="dep-q" placeholder="${t('Rechercher')}…" autocomplete="off"></div></div>
        <div class="table-enveloppe nova-liste"><table class="liste"><thead><tr><th class="case"></th><th>${t('Revendeur')}</th><th>${en ? 'Running accounts' : 'Comptes en cours'}</th><th>${t('État')}</th></tr></thead><tbody id="dep-lignes"></tbody></table></div>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn" data-dep-annuler disabled>${en ? 'Bring back here' : 'Annuler le déplacement'}</button><button class="btn primaire" data-dep-ok disabled>${en ? 'Move' : 'Déplacer'} <b id="dep-n">0</b></button>`,
    });
    const dessiner = () => {
      const l = ordre.filter(({ r }) => !q || r.nom.includes(q));
      $('#dep-lignes', f).innerHTML = l.map(({ r, prof }) => {
        const herite = suit(r);
        const etat = r.deplace
          ? `<span class="badge b-neutre" title="${esc(r.deplace.vers || '')}">${en ? 'moved' : 'déplacé'} · ${fmtDate(r.deplace.le, false)}</span>`
          : `<span class="badge b-actif">${en ? 'here' : 'ici'}</span>`;
        return `<tr><td class="case"><input type="checkbox" data-dep="${r.id}" ${coches.has(r.id) || herite ? 'checked' : ''} ${herite ? 'disabled' : ''} aria-label="${esc(r.nom)}"></td>
          <td>${'&nbsp;&nbsp;&nbsp;&nbsp;'.repeat(prof)}${prof ? '↳ ' : ''}<b>${esc(r.nom)}</b>${herite ? ` <span class="petit muet">${en ? 'follows its reseller' : 'suit son revendeur'}</span>` : ''}</td>
          <td>${r.stats.actifs} <span class="petit muet">/ ${r.stats.comptes}</span></td><td>${etat}</td></tr>`;
      }).join('') || `<tr><td colspan="4"><div class="vide">${en ? 'No reseller' : 'Aucun revendeur'}</div></td></tr>`;
      const n = emmenes();
      $('#dep-n', f).textContent = n.size;
      $('[data-dep-ok]', f).disabled = n.size === 0;
      $('[data-dep-annuler]', f).disabled = ![...n].some((id) => parId.get(id).deplace);
    };
    dessiner();
    $('#dep-q', f).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); dessiner(); });
    f.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-dep]');
      if (c) { const id = Number(c.dataset.dep); if (c.checked) coches.add(id); else coches.delete(id); dessiner(); return; }
      const ok = e.target.closest('[data-dep-ok]');
      const ann = e.target.closest('[data-dep-annuler]');
      if ((!ok && !ann) || (ok || ann).disabled) return;
      const ids = [...coches].filter((id) => !suit(parId.get(id)));
      const liste = [...emmenes()].map((id) => parId.get(id));
      const noms = liste.map((r) => `<b>${esc(r.nom)}</b>`).join(', ');
      if (ann) {
        if (!(await confirmer(en ? `Bring ${noms} back to this server? They will be able to create accounts here again.` : `Ramener ${noms} sur ce serveur ? Ils pourront de nouveau y créer des comptes.`, { bouton: en ? 'Bring back' : 'Ramener', danger: false }))) return;
        const r = await essayer(() => api('revendeurs.deplacer.annuler', { ids }), ann);
        if (!r) return;
        f.fermer();
        toast(`${r.revendeurs} ${en ? 'reseller(s) back here' : 'revendeur(s) ramené(s) ici'}`);
        return;
      }
      const vers = $('#dep-vers', f).value.trim();
      ecrireLocal('corridor-deplacement-vers', vers);
      const enCours = liste.reduce((s, r) => s + r.stats.actifs, 0);
      const avecComptes = $('#dep-comptes', f).checked;
      const copie = avecComptes
        ? (en ? ' A copy of these accounts goes in the file: on the new server they will also work with the new card.' : ' Une copie de ces comptes part dans le fichier : sur le nouveau serveur, ils marcheront aussi avec la nouvelle fiche.')
        : '';
      if (!(await confirmer(en
        ? `Move ${noms}?<br><br>Their ${enCours} running account(s) stay on this server until they end, without extension.${copie} New accounts and renewals will be made on the new server. You will get a file to give to the new server (Maintenance → Receive resellers).`
        : `Déplacer ${noms} ?<br><br>Leurs ${enCours} compte(s) en cours restent sur ce serveur jusqu'à leur fin, sans prolongation.${copie} Les nouveaux comptes et les renouvellements se feront sur le nouveau serveur. Vous allez recevoir un fichier à donner au nouveau serveur (Maintenance → Recevoir des revendeurs).`, { bouton: en ? 'Move' : 'Déplacer', danger: false }))) return;
      const r = await essayer(() => api('revendeurs.deplacer', { ids, vers, avecComptes }), ok);
      if (!r) return;
      telecharger(r.nom, r.contenu);
      f.fermer();
      toast(`${r.revendeurs} ${en ? 'reseller(s) moved' : 'revendeur(s) déplacé(s)'} · ${r.enCours} ${en ? 'running account(s) stay here' : 'compte(s) en cours restent ici'}${r.avecComptes ? (en ? ' (copied in the file)' : ' (copiés dans le fichier)') : ''}`);
    });
  }

  // Sur le nouveau serveur : le fichier de déplacement (ou une sauvegarde
  // complète), les revendeurs à cocher, puis leur création ici.
  async function recevoirRevendeurs(contenu) {
    const ap = await essayer(() => api('revendeurs.recevoir.apercu', { contenu }));
    if (!ap) return;
    const en = langue === 'en';
    const liste = ap.revendeurs;
    // Un revendeur déjà ici n'est coché que pour recevoir ses comptes.
    const utile = (x) => !x.refus && (!x.existe || x.comptesPossibles > 0);
    const coches = new Set(ap.deplacement ? liste.filter(utile).map((x) => x.nom) : []);
    const f = fenetre({
      titre: en ? 'Receive resellers' : 'Recevoir des revendeurs',
      large: true,
      corps: `<p class="petit muet">${ap.source ? `${en ? 'From' : 'De'} ${esc(ap.source)} · ` : ''}${liste.length} ${en ? 'reseller(s)' : 'revendeur(s)'}${ap.comptes ? ` · ${ap.comptes} ${en ? 'running account(s)' : 'compte(s) en cours'}` : ''}${ap.deplacement ? '' : ` · ${en ? 'full backup' : 'sauvegarde complète'}`}</p>
        <div class="encart">${en
          ? 'Same names, same passwords, same limits and end dates.'
          : 'Mêmes noms, mêmes mots de passe, mêmes limites et dates de fin.'}
          ${ap.comptes
    ? (en
      ? ' Their running accounts can come too, as a copy: same name, password, end date and remaining data. They also stay on the old server: the customer works on both, and moves here with the new card (new CDN).'
      : ' Leurs comptes en cours peuvent venir aussi, en copie : même nom, mot de passe, date de fin et data restante. Ils restent aussi sur l\'ancien serveur : le client marche des deux côtés, et passe ici avec la nouvelle fiche (nouveau CDN).')
    : (en ? ' This file has no customer accounts: they stay on the old server until they end.' : ' Ce fichier ne contient pas de comptes clients : ils restent sur l\'ancien serveur jusqu\'à leur fin.')}</div>
        ${ap.comptes ? `<div class="champ"><label class="puce-choix"><input type="checkbox" id="rec-comptes" ${ap.deplacement ? 'checked' : ''}>${en ? 'Also receive their running accounts (copy)' : 'Recevoir aussi leurs comptes en cours (copie)'}</label></div>` : ''}
        <div class="puces nova-actions"><button type="button" class="btn petit" data-rec-tout>${en ? 'Tick all' : 'Tout cocher'}</button><button type="button" class="btn petit fantome" data-rec-rien>${en ? 'Untick all' : 'Tout décocher'}</button></div>
        <div class="table-enveloppe nova-liste"><table class="liste"><thead><tr><th class="case"></th><th>${t('Revendeur')}</th><th>${en ? 'Accounts max' : 'Comptes au plus'}</th><th>${t('Fin')}</th><th>${t('État')}</th></tr></thead><tbody id="rec-lignes"></tbody></table></div>`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-rec-ok disabled>${en ? 'Receive' : 'Recevoir'} <b id="rec-n">0</b></button>`,
    });
    const dessiner = () => {
      const avecComptes = !!($('#rec-comptes', f) || {}).checked;
      $('#rec-lignes', f).innerHTML = liste.map((x) => {
        const etat = x.refus
          ? `<span class="badge b-neutre">${esc(x.refus)}</span>`
          : x.existe ? `<span class="badge b-neutre">${en ? 'already here' : 'déjà ici'}</span>`
            : x.bloque ? `<span class="badge b-expire">${en ? 'blocked' : 'bloqué'}</span>` : `<span class="badge b-actif">${en ? 'ready' : 'prêt'}</span>`;
        const detail = ap.comptes
          ? `${x.comptesPossibles} ${en ? 'account(s) to copy' : 'compte(s) à copier'}${x.comptes > x.comptesPossibles ? ` · ${x.comptes - x.comptesPossibles} ${en ? 'already here' : 'déjà ici'}` : ''}${x.existe ? ` · ${en ? 'only its accounts will come' : 'seuls ses comptes viendront'}` : ''}`
          : `${x.enCours} ${en ? 'running account(s) left on the old server' : 'compte(s) en cours restés sur l\'ancien serveur'}`;
        const bloque = !!x.refus || (x.existe && (!avecComptes || !x.comptesPossibles));
        return `<tr><td class="case"><input type="checkbox" data-rec="${esc(x.nom)}" ${coches.has(x.nom) && !bloque ? 'checked' : ''} ${bloque ? 'disabled' : ''} aria-label="${esc(x.nom)}"></td>
          <td><b>${esc(x.nom)}</b>${x.parent ? ` <span class="petit muet">${en ? 'under' : 'sous'} ${esc(x.parent)}</span>` : ''}<div class="petit muet">${detail}</div></td>
          <td>${x.limiteComptes}</td><td class="petit">${fmtDate(x.expire, false)}</td><td>${etat}</td></tr>`;
      }).join('');
      const n = liste.filter((x) => coches.has(x.nom) && !x.refus && (!x.existe || (avecComptes && x.comptesPossibles))).length;
      $('#rec-n', f).textContent = n;
      $('[data-rec-ok]', f).disabled = n === 0;
    };
    dessiner();
    const caseComptes = $('#rec-comptes', f);
    if (caseComptes) caseComptes.addEventListener('change', dessiner);
    f.addEventListener('click', async (e) => {
      const c = e.target.closest('[data-rec]');
      if (c) { if (c.checked) coches.add(c.dataset.rec); else coches.delete(c.dataset.rec); dessiner(); return; }
      if (e.target.closest('[data-rec-tout]')) { for (const x of liste) if (utile(x)) coches.add(x.nom); dessiner(); return; }
      if (e.target.closest('[data-rec-rien]')) { coches.clear(); dessiner(); return; }
      const ok = e.target.closest('[data-rec-ok]');
      if (!ok || ok.disabled) return;
      const avecComptes = !!(caseComptes && caseComptes.checked);
      const noms = liste.filter((x) => coches.has(x.nom) && !x.refus && (!x.existe || (avecComptes && x.comptesPossibles))).map((x) => x.nom);
      const r = await essayer(() => api('revendeurs.recevoir', { contenu, noms, avecComptes }), ok);
      if (!r) return;
      f.fermer();
      toast(`${r.recus.length} ${en ? 'reseller(s) received' : 'revendeur(s) reçu(s)'}${avecComptes ? ` · ${r.comptes} ${en ? 'account(s) copied' : 'compte(s) copié(s)'}` : ''}${r.ignores.length ? `, ${r.ignores.length} ${en ? 'skipped' : 'ignoré(s)'}` : ''}`);
      const notes = [...r.seuls, ...r.ignores, ...(r.comptesIgnores || [])];
      if (notes.length) fenetre({ titre: en ? 'To know' : 'À savoir', corps: `<pre class="fiche">${esc(notes.join('\n'))}</pre>` });
    });
  }

  // Import de NOVA : la liste du fichier, des cases à cocher, puis l'import
  // des seuls comptes cochés.
  async function choisirNova(source) {
    const ap = await essayer(() => api('import.nova.apercu', source));
    if (!ap) return;
    if (!S.revendeurs.length) {
      try { S.revendeurs = (await api('revendeurs.liste')).revendeurs; } catch { /* sans revendeurs */ }
    }
    const comptes = ap.comptes;
    const coches = new Set();
    let filtre = 'tous';
    let q = '';
    const en = langue === 'en';
    const FILTRES_NOVA = [
      ['tous', en ? 'All' : 'Tous', () => true],
      ['actifs', en ? 'Active' : 'Actifs', (c) => !c.refus && !c.expire_deja],
      ['expires', en ? 'Expired' : 'Expirés', (c) => !c.refus && c.expire_deja],
      ['deja', en ? 'Already in CORRIDOR' : 'Déjà dans CORRIDOR', (c) => !!c.refus],
    ];
    const visibles = () => comptes.filter((c) => FILTRES_NOVA.find((x) => x[0] === filtre)[2](c) && (!q || c.nom.toLowerCase().includes(q)));
    const f = fenetre({
      titre: en ? 'Import from NOVA XTUNNEL' : 'Importer de NOVA XTUNNEL',
      large: true,
      corps: `<p class="petit muet">${esc(ap.source)} · ${comptes.length} ${en ? 'account(s)' : 'compte(s)'}</p>
        <div class="barre-outils">
          <div class="recherche">${I.loupe}<input class="entree" id="nova-q" placeholder="${t('Rechercher')}…" autocomplete="off"></div>
          <div class="filtres" id="nova-filtres">${FILTRES_NOVA.map(([id, nom, test]) => `<button type="button" class="filtre ${id === 'tous' ? 'actif' : ''}" data-nf="${id}">${nom} <b>${comptes.filter(test).length}</b></button>`).join('')}</div>
        </div>
        <div class="puces nova-actions"><button type="button" class="btn petit" data-nova-tout>${en ? 'Tick the ones shown' : 'Cocher ceux affichés'}</button><button type="button" class="btn petit fantome" data-nova-rien>${en ? 'Untick all' : 'Tout décocher'}</button></div>
        <div class="table-enveloppe nova-liste"><table class="liste"><thead><tr><th class="case"></th><th>${t('Compte')}</th><th>${t('Fin')}</th><th>${t('Appareils')}</th><th>${t('Data')}</th><th>${t('État')}</th></tr></thead><tbody id="nova-lignes"></tbody></table></div>
        ${S.revendeurs.length ? `<div class="champ"><label>${t('Confier au revendeur')}</label><select class="entree" id="nova-revendeur"><option value="">${t('— Administrateur —')}</option>${S.revendeurs.map((r) => `<option value="${r.id}">${esc(r.nom)}</option>`).join('')}</select></div>` : ''}`,
      pied: `<button class="btn" data-fermer>${t('Annuler')}</button><button class="btn primaire" data-nova-ok disabled>${en ? 'Import' : 'Importer'} <b id="nova-n">0</b></button>`,
    });
    const dessiner = () => {
      const l = visibles();
      $('#nova-lignes', f).innerHTML = l.map((c) => {
        const etat = c.refus
          ? `<span class="badge b-neutre" title="${esc(c.refus)}">${esc(c.refus)}</span>`
          : c.expire_deja ? `<span class="badge b-expire">${t('Expirés').replace(/s$/, '')}</span>` : `<span class="badge b-actif">${en ? 'Active' : 'Actif'}</span>`;
        const data = c.quotaOctets ? `${fmtOctets(c.utilise)} / ${fmtOctets(c.quotaOctets)}` : `${fmtOctets(c.utilise)} · ${t('illimitée')}`;
        return `<tr><td class="case"><input type="checkbox" data-nova="${esc(c.nom)}" ${coches.has(c.nom) ? 'checked' : ''} ${c.refus ? 'disabled' : ''} aria-label="${esc(c.nom)}"></td>
          <td><b>${esc(c.nom)}</b></td><td class="petit">${c.expire ? `${fmtDate(c.expire, false)}<div class="muet">${reste(c.expire)}</div>` : t('jamais')}</td>
          <td>${c.appareils}</td><td class="petit">${data}</td><td>${etat}</td></tr>`;
      }).join('') || `<tr><td colspan="6"><div class="vide">${t('Aucun compte')}</div></td></tr>`;
      $('#nova-n', f).textContent = coches.size;
      $('[data-nova-ok]', f).disabled = coches.size === 0;
      for (const b of $$('[data-nf]', f)) b.classList.toggle('actif', b.dataset.nf === filtre);
    };
    dessiner();
    $('#nova-q', f).addEventListener('input', (e) => { q = e.target.value.trim().toLowerCase(); dessiner(); });
    f.addEventListener('click', async (e) => {
      const nf = e.target.closest('[data-nf]');
      if (nf) { filtre = nf.dataset.nf; dessiner(); return; }
      const c = e.target.closest('[data-nova]');
      if (c) { if (c.checked) coches.add(c.dataset.nova); else coches.delete(c.dataset.nova); dessiner(); return; }
      if (e.target.closest('[data-nova-tout]')) { for (const x of visibles()) if (!x.refus) coches.add(x.nom); dessiner(); return; }
      if (e.target.closest('[data-nova-rien]')) { coches.clear(); dessiner(); return; }
      const ok = e.target.closest('[data-nova-ok]');
      if (!ok || !coches.size) return;
      const sel = $('#nova-revendeur', f);
      const params = { ...source, noms: [...coches], revendeur: sel && sel.value ? Number(sel.value) : undefined };
      const r = await essayer(() => api('import.nova', params), ok);
      if (!r) return;
      f.fermer();
      toast(`${r.importes.length} ${en ? 'imported' : 'importé(s)'}${r.expires ? ` (${r.expires} ${en ? 'expired' : 'expiré(s)'})` : ''}${r.ignores.length ? `, ${r.ignores.length} ${en ? 'skipped' : 'ignoré(s)'}` : ''}`);
      if (r.ignores.length) fenetre({ titre: en ? 'Skipped' : 'Ignorés', corps: `<pre class="fiche">${esc(r.ignores.join('\n'))}</pre>` });
    });
  }

  window.addEventListener('hashchange', () => {
    const p = location.hash.replace('#/', '');
    if (S.profil && p && p !== S.page) aller(p);
  });

  async function demarrer() {
    appliquerTheme();
    try {
      S.profil = await api('profil');
    } catch {
      return;
    }
    afficherCoquille();
    aller(location.hash.replace('#/', '') || 'tableau');
  }

  demarrer();
})();
