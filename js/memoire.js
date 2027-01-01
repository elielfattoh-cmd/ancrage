/* Modèle de mémoire : courbe de l'oubli R(t) = e^(-t/S), une par notion.
   S (« solidité ») est en jours. Tout l'état est recalculé en rejouant l'historique,
   ce qui permet de fusionner deux appareils sans perdre de révision. */
(function () {
  'use strict';
  const JOUR = 864e5;
  const SEUILS = { essentielle: 0.95, normale: 0.9, secondaire: 0.8 };
  const RANG = { essentielle: 0, normale: 1, secondaire: 2 };
  const NOTE_ECHEC = 3;          // une note strictement inférieure est un échec
  const S_DEPART = 9.5;          // donne 90 % de mémoire estimée après 1 jour pour un 5/5
  const S_MIN = 2, S_MAX = 3650, INTERVALLE_MAX = 365;

  const debutJour = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  // Passe par le calendrier : un jour de changement d'heure ne dure pas 24 h.
  const ajouterJours = (t, n) => { const d = new Date(debutJour(t)); d.setDate(d.getDate() + n); return d.getTime(); };
  const joursEntre = (a, b) => Math.round((debutJour(b) - debutJour(a)) / JOUR);
  const retention = (S, jours) => Math.exp(-Math.max(0, jours) / S);

  /* Facteur personnel : 1 au départ, puis ajusté d'après tes résultats réels (voir calibrer).
     L'appliquer à la première étude suffit : toute la suite en est proportionnelle. */
  let facteur = 1;
  const MIN_CALIBRAGE = 50;

  function solidite(S, R, note, partRatee, k = facteur) {
    if (S == null) return Math.max(S_MIN, S_DEPART * k * (0.4 + 0.6 * note / 5));
    if (note < NOTE_ECHEC) return Math.min(S, Math.max(S_MIN, S * (0.2 + 0.1 * note)));
    // Effet d'espacement : réviser juste après n'apporte presque rien,
    // réviser au moment où l'on commence à oublier renforce beaucoup.
    const espacement = Math.min(2, Math.pow((1 - R) / 0.1, 0.6));
    let gain = (0.4 + 0.45 * (note - 3)) * espacement;
    if (partRatee > 0) gain *= 0.5 * (1 - partRatee);
    return Math.min(S_MAX, S * (1 + gain));
  }

  const partRatee = (r) => {
    const p = r.parties || [];
    return p.length ? p.filter((x) => x.note < NOTE_ECHEC).length / p.length : 0;
  };

  function intervalle(S, importance, nb) {
    if (nb <= 1) return 1; // la première révision a toujours lieu le lendemain
    const seuil = SEUILS[importance] || SEUILS.normale;
    return Math.min(INTERVALLE_MAX, Math.max(1, Math.round(-S * Math.log(seuil))));
  }

  function etat(revisions, importance, examen, maintenant = Date.now()) {
    const revs = revisions.slice().sort((a, b) => a.date - b.date);
    if (!revs.length) return { statut: 'nouvelle', nb: 0, etapes: [], S: null, R: null, due: null };
    let S = null, avant = null;
    const etapes = [];
    for (const r of revs) {
      const R = S == null ? null : retention(S, (r.date - avant) / JOUR);
      S = solidite(S, R, r.note, partRatee(r));
      etapes.push({ date: r.date, note: r.note, Ravant: R, S });
      avant = r.date;
    }
    const derniere = revs[revs.length - 1];
    const jours = intervalle(S, importance, revs.length);
    let due = ajouterJours(derniere.date, jours), pourExamen = false;
    if (examen) {
      const veille = ajouterJours(new Date(examen + 'T12:00').getTime(), -1);
      if (veille >= debutJour(maintenant) && due > veille && veille > debutJour(derniere.date)) { due = veille; pourExamen = true; }
    }
    const dix = revs.slice(-10);
    const moyenne = dix.reduce((s, r) => s + r.note, 0) / dix.length;
    const joursDistincts = new Set(dix.map((r) => debutJour(r.date))).size;
    const statut = derniere.note < NOTE_ECHEC ? 'fragile'
      : (moyenne >= 4 && joursDistincts >= 5) ? 'comprise' : 'encours';
    return { statut, nb: revs.length, etapes, S, due, pourExamen, jours, moyenne, joursDistincts,
      derniere, R: retention(S, (maintenant - derniere.date) / JOUR) };
  }

  /* Compare la mémoire prévue au résultat obtenu, pour chaque révision faite au moins 12 h après la précédente. */
  function observations(listes, k) {
    const P = [];
    for (const l of listes) {
      let S = null, avant = 0;
      for (const r of l.slice().sort((a, b) => a.date - b.date)) {
        const j = (r.date - avant) / JOUR, R = S == null ? null : retention(S, j);
        if (S != null && j >= 0.5) P.push([R, (r.parties || []).length ? 1 - partRatee(r) : +(r.note >= NOTE_ECHEC)]);
        S = solidite(S, R, r.note, partRatee(r), k); avant = r.date;
      }
    }
    return P;
  }
  function calibrer(listes) {
    const P = observations(listes, 1), n = P.length, moy = (i) => (n ? P.reduce((s, x) => s + x[i], 0) / n : null);
    const res = { n, min: MIN_CALIBRAGE, prevu: moy(0), observe: moy(1), facteur: 1, pret: n >= MIN_CALIBRAGE };
    if (!res.pret) return res;
    let mieux = Infinity;
    for (let i = -20; i <= 20; i++) {
      const k = Math.exp(i * 0.05);
      // Le second terme retient l'ajustement près de 1 tant que les données ne l'imposent pas.
      let cout = (i * 0.05) ** 2 / (2 * 0.35 ** 2);
      for (const [R, y] of observations(listes, k)) { const p = Math.min(0.99, Math.max(0.01, R)); cout -= y * Math.log(p) + (1 - y) * Math.log(1 - p); }
      if (cout < mieux) { mieux = cout; res.facteur = Math.round(k * 100) / 100; }
    }
    return res;
  }

  /* Place chaque prérequis avant la notion qui en dépend, sans boucler si deux notions se citent. */
  function prerequisDAbord(items) {
    const par = new Map(items.map((x) => [x.notion.id, x])), out = [], vus = new Set();
    const visiter = (x) => {
      if (vus.has(x.notion.id)) return;
      vus.add(x.notion.id);
      for (const p of x.notion.prerequis || []) if (par.has(p)) visiter(par.get(p));
      out.push(x);
    };
    items.forEach(visiter);
    return out;
  }

  /* File du jour : limites quotidiennes, puis importance, puis mémoire la plus basse. */
  function fileDuJour(notions, limites, maintenant = Date.now()) {
    const auj = debutJour(maintenant);
    let nouvellesFaites = 0, revisionsFaites = 0;
    for (const { etat: e } of notions) {
      if (!e.nb || debutJour(e.derniere.date) !== auj) continue;
      if (debutJour(e.etapes[0].date) === auj) nouvellesFaites++; else revisionsFaites++;
    }
    const tri = (a, b) => RANG[a.notion.importance] - RANG[b.notion.importance]
      || (a.etat.R ?? 0) - (b.etat.R ?? 0) || a.notion.creeLe - b.notion.creeLe;
    const dues = notions.filter((x) => x.etat.nb && x.etat.due <= auj).sort(tri);
    const nouvelles = prerequisDAbord(notions.filter((x) => !x.etat.nb).sort(tri));
    return {
      dues, nouvelles, nouvellesFaites, revisionsFaites,
      revisions: dues.slice(0, Math.max(0, limites.revisions - revisionsFaites)),
      aDecouvrir: nouvelles.slice(0, Math.max(0, limites.nouvelles - nouvellesFaites)),
    };
  }

  window.Memoire = { JOUR, SEUILS, NOTE_ECHEC, debutJour, ajouterJours, joursEntre, retention, solidite, intervalle, etat, fileDuJour, calibrer, prerequisDAbord, regler: (k) => { facteur = k; } };
})();
