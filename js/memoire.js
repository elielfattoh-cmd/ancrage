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

  function solidite(S, R, note, partRatee) {
    if (S == null) return Math.max(S_MIN, S_DEPART * (0.4 + 0.6 * note / 5));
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
    const nouvelles = notions.filter((x) => !x.etat.nb).sort(tri);
    return {
      dues, nouvelles, nouvellesFaites, revisionsFaites,
      revisions: dues.slice(0, Math.max(0, limites.revisions - revisionsFaites)),
      aDecouvrir: nouvelles.slice(0, Math.max(0, limites.nouvelles - nouvellesFaites)),
    };
  }

  window.Memoire = { JOUR, SEUILS, NOTE_ECHEC, debutJour, ajouterJours, joursEntre, retention, solidite, intervalle, etat, fileDuJour };
})();
