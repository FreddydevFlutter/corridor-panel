'use strict';
// CORRIDOR : graphique de la data d'un compte, par heure (48 h) ou par jour
// (30 j), pour la fiche du panel et la page de suivi du client. Une seule
// série : des barres fines, une info-bulle au survol et au clavier, et le
// détail en tableau pour qui ne peut pas survoler.

window.CorridorGraphe = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const HEURE = 3600000;
  const MARGE = { g: 50, d: 4, h: 10, b: 22 };
  const HAUTEUR = 150;

  function svg(nom, attrs, parent) {
    const e = document.createElementNS(NS, nom);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }

  function html(nom, classe, texte, parent) {
    const e = document.createElement(nom);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    if (parent) parent.appendChild(e);
    return e;
  }

  // Graduations rondes dans l'unité qui convient (o, Ko, Mo, Go).
  function graduations(max, en) {
    const unites = en ? ['B', 'KB', 'MB', 'GB'] : ['o', 'Ko', 'Mo', 'Go'];
    let u = 0;
    while (u < 3 && max / 1024 ** (u + 1) >= 1) u++;
    const base = 1024 ** u;
    const v = max / base;
    const brut = v / 3;
    const p = 10 ** Math.floor(Math.log10(brut || 1));
    const pas = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= brut) || 10 * p;
    const ticks = [];
    for (let k = 0; k * pas <= v + pas * 0.999; k++) ticks.push(Math.round(k * pas * 1000) / 1000);
    if (ticks.length < 2) ticks.push(pas);
    const texte = (x) => `${Number.isInteger(x) ? x : x.toFixed(1)} ${unites[u]}`;
    return { valeurs: ticks.map((x) => x * base), textes: ticks.map(texte) };
  }

  const z = (n) => String(n).padStart(2, '0');
  const JOURS_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const JOURS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // Les points d'une vue : { v, court (axe), long (bulle et tableau), coupe (nouveau jour) }.
  function points(historique, vue, en) {
    if (vue === 'heures') {
      return historique.heures.map(([t, v]) => {
        const d = new Date(t);
        const f = new Date(t + HEURE);
        return {
          v,
          heure: d.getHours(),
          court: d.getHours() === 0 ? `${z(d.getDate())}/${z(d.getMonth() + 1)}` : `${z(d.getHours())}h`,
          long: `${z(d.getDate())}/${z(d.getMonth() + 1)} · ${z(d.getHours())}:00 – ${z(f.getHours())}:00`,
          coupe: d.getHours() === 0,
        };
      });
    }
    return historique.jours.map(([j, v]) => {
      const d = new Date(`${j}T12:00:00Z`);
      const dm = `${j.slice(8, 10)}/${j.slice(5, 7)}`;
      return { v, court: dm, long: `${(en ? JOURS_EN : JOURS_FR)[d.getUTCDay()]} ${dm}`, coupe: false };
    });
  }

  function dessinerBarres(zone, pts, en, octets, enCours) {
    zone.textContent = '';
    const max = Math.max(...pts.map((p) => p.v));
    if (!max) {
      html('div', 'graphe-vide', en ? 'No data used in this period.' : 'Aucune data utilisée sur cette période.', zone);
      return;
    }
    const largeur = Math.max(260, zone.clientWidth || 320);
    const lp = largeur - MARGE.g - MARGE.d;
    const hp = HAUTEUR - MARGE.h - MARGE.b;
    const g = graduations(max, en);
    const haut = g.valeurs[g.valeurs.length - 1];
    const yDe = (v) => MARGE.h + hp - (v / haut) * hp;
    const n = pts.length;
    const case_ = lp / n;
    const lb = Math.max(1, Math.min(24, case_ - 2)); // 2 px d'air entre deux barres
    const titre = en ? 'Data used per period' : 'Data utilisée par période';
    const s = svg('svg', { width: largeur, height: HAUTEUR, viewBox: `0 0 ${largeur} ${HAUTEUR}`, role: 'img', tabindex: '0', 'aria-label': titre }, zone);

    // Grille et graduations (discrètes).
    g.valeurs.forEach((v, i) => {
      const y = Math.round(yDe(v)) + 0.5;
      svg('line', { x1: MARGE.g, x2: largeur - MARGE.d, y1: y, y2: y, class: 'graphe-grille' }, s);
      svg('text', { x: MARGE.g - 6, y: y + 3.5, 'text-anchor': 'end', class: 'graphe-texte' }, s).textContent = g.textes[i];
    });

    // Repères de l'axe du bas : assez espacés pour ne pas se chevaucher.
    const pasLibelle = pts[0].heure !== undefined ? (case_ * 6 >= 34 ? 6 : 12) : (case_ * 5 >= 36 ? 5 : 10);
    pts.forEach((p, i) => {
      const x = MARGE.g + i * case_;
      if (p.coupe) svg('line', { x1: Math.round(x) + 0.5, x2: Math.round(x) + 0.5, y1: MARGE.h, y2: MARGE.h + hp, class: 'graphe-jour' }, s);
      const marque = p.heure !== undefined ? p.heure % pasLibelle === 0 : (n - 1 - i) % pasLibelle === 0;
      if (marque) {
        const texte = svg('text', { x: x + case_ / 2, y: HAUTEUR - 6, 'text-anchor': 'middle', class: 'graphe-texte' }, s);
        texte.textContent = p.court;
        // Le dernier repère ne déborde pas à droite : il s'aligne sur le bord.
        const l = texte.getComputedTextLength ? texte.getComputedTextLength() : 0;
        if (x + case_ / 2 + l / 2 > largeur - 1) {
          texte.setAttribute('text-anchor', 'end');
          texte.setAttribute('x', largeur - 1);
        }
      }
    });

    // Les barres : sommet arrondi de 4 px, pied carré sur la ligne de base.
    const barres = pts.map((p, i) => {
      if (!p.v) return null;
      const x = MARGE.g + i * case_ + (case_ - lb) / 2;
      const y0 = MARGE.h + hp;
      const h = Math.max(1, y0 - yDe(p.v));
      const r = Math.min(4, lb / 2, h);
      const d = `M${x},${y0}V${y0 - h + r}Q${x},${y0 - h} ${x + r},${y0 - h}H${x + lb - r}Q${x + lb},${y0 - h} ${x + lb},${y0 - h + r}V${y0}Z`;
      return svg('path', { d, class: 'graphe-barre' }, s);
    });

    // Info-bulle : la valeur d'abord, la période ensuite.
    const bulle = html('div', 'graphe-bulle', undefined, zone);
    bulle.hidden = true;
    const bv = html('b', '', '', bulle);
    const bl = html('span', '', '', bulle);
    let actif = -1;
    const montrer = (i) => {
      if (actif >= 0 && barres[actif]) barres[actif].classList.remove('actif');
      actif = i;
      if (barres[i]) barres[i].classList.add('actif');
      const p = pts[i];
      bv.textContent = octets(p.v);
      bl.textContent = `${p.long}${i === n - 1 && enCours ? (en ? ' (in progress)' : ' (en cours)') : ''}`;
      bulle.hidden = false;
      const cx = MARGE.g + i * case_ + case_ / 2;
      const demi = bulle.offsetWidth / 2;
      bulle.style.left = `${Math.min(largeur - demi, Math.max(demi, cx))}px`;
      bulle.style.top = `${Math.max(0, yDe(p.v) - 8)}px`;
    };
    const cacher = () => {
      if (actif >= 0 && barres[actif]) barres[actif].classList.remove('actif');
      actif = -1;
      bulle.hidden = true;
    };
    // Zone de survol : toute la colonne, pas seulement la barre.
    pts.forEach((p, i) => {
      const cible = svg('rect', { x: MARGE.g + i * case_, y: MARGE.h, width: case_, height: hp, fill: 'transparent' }, s);
      cible.addEventListener('pointerenter', () => montrer(i));
    });
    s.addEventListener('pointerleave', cacher);
    s.addEventListener('focus', () => {
      let i = n - 1;
      while (i > 0 && !pts[i].v) i--;
      montrer(i);
    });
    s.addEventListener('blur', cacher);
    s.addEventListener('keydown', (e) => {
      const suivant = { ArrowLeft: actif - 1, ArrowRight: actif + 1, Home: 0, End: n - 1 }[e.key];
      if (suivant === undefined) return;
      e.preventDefault();
      montrer(Math.max(0, Math.min(n - 1, suivant)));
    });
  }

  function dessinerTableau(details, pts, en, octets) {
    const corps = details.querySelector('tbody');
    corps.textContent = '';
    const lignes = pts.filter((p) => p.v).reverse();
    if (!lignes.length) {
      const tr = html('tr', '', undefined, corps);
      html('td', 'muet', en ? 'Nothing in this period.' : 'Rien sur cette période.', tr).colSpan = 2;
      return;
    }
    for (const p of lignes) {
      const tr = html('tr', '', undefined, corps);
      html('td', '', p.long, tr);
      html('td', '', octets(p.v), tr);
    }
  }

  // historique : { heures: [[début ms, octets]…], jours: [['AAAA-MM-JJ', octets]…], debut }.
  function dessiner(conteneur, historique, { en = false, octets }) {
    conteneur.textContent = '';
    const racine = html('div', 'graphe', undefined, conteneur);
    const tete = html('div', 'graphe-tete', undefined, racine);
    const choix = html('div', 'filtres', undefined, tete);
    const total = html('span', 'graphe-total', undefined, tete);
    const legende = html('div', 'graphe-note', undefined, racine);
    const zone = html('div', 'graphe-zone', undefined, racine);
    const note = html('div', 'graphe-note', undefined, racine);
    const details = html('details', 'graphe-detail', undefined, racine);
    html('summary', '', en ? 'See the detail' : 'Voir le détail', details);
    const defile = html('div', 'graphe-table', undefined, details);
    const table = html('table', '', undefined, defile);
    html('tbody', '', undefined, table);

    const vues = [['heures', en ? '48 hours' : '48 heures'], ['jours', en ? '30 days' : '30 jours']];
    let vue = 'heures';
    const boutons = vues.map(([id, nom]) => {
      const b = html('button', 'filtre', nom, choix);
      b.type = 'button';
      b.addEventListener('click', () => { vue = id; rendre(); });
      return [id, b];
    });

    let dernier = 0;
    let empreinte = '';
    function rendre() {
      for (const [id, b] of boutons) {
        b.classList.toggle('actif', id === vue);
        b.setAttribute('aria-pressed', String(id === vue));
      }
      const pts = points(historique, vue, en);
      const somme = pts.reduce((s, p) => s + p.v, 0);
      total.textContent = '';
      total.append(vue === 'heures' ? (en ? 'Last 48 h: ' : 'Sur 48 h : ') : (en ? 'Last 30 days: ' : 'Sur 30 jours : '));
      html('b', '', octets(somme), total);
      legende.textContent = vue === 'heures'
        ? (en ? 'Data used per hour, in this device\'s time' : 'Data utilisée par heure, à l\'heure de cet appareil')
        : (en ? 'Data used per day' : 'Data utilisée par jour');
      if (historique.debut && historique.debut > Date.now() - 30 * 24 * HEURE) {
        const d = new Date(historique.debut);
        const quand = `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${en ? '' : 'à '}${z(d.getHours())}:${z(d.getMinutes())}`;
        note.textContent = en
          ? `History kept since ${quand}: data used before that is only in the account's total.`
          : `Historique tenu depuis le ${quand} : la data utilisée avant n'est que dans le total du compte.`;
        note.hidden = false;
      } else note.hidden = true;
      dessinerBarres(zone, pts, en, octets, true);
      dessinerTableau(details, pts, en, octets);
      dernier = zone.clientWidth;
    }
    rendre();
    empreinte = JSON.stringify(historique);
    if (window.ResizeObserver) {
      new ResizeObserver(() => {
        if (Math.abs(zone.clientWidth - dernier) > 8) rendre();
      }).observe(zone);
    }
    // Nouvelles données (page de suivi rafraîchie) : même vue, détail laissé ouvert.
    return {
      maj(h) {
        const e = JSON.stringify(h);
        if (e === empreinte) return;
        empreinte = e;
        historique = h;
        rendre();
      },
    };
  }

  return { dessiner };
})();
