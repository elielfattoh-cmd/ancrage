(function () {
  'use strict';
  const D = Donnees, M = Memoire, { h, texte } = Rendu, { pct, jour } = Graphique;
  const vue = document.getElementById('vue'), nav = document.getElementById('nav'), dlg = document.getElementById('dialogue');
  const NOTES = ['Aucun souvenir', 'Très vague', 'Incomplet', 'Correct, avec effort', 'Bien', 'Immédiat, complet'];
  const CONFIANCE = ['Pas sûr', 'Plutôt sûr', 'Certain'];
  const ERREURS = { oubli: 'Oubli', confusion: 'Confusion', calcul: 'Calcul', incomprehension: 'Incompréhension' };
  const STATUTS = { nouvelle: ['Nouvelle', '•'], encours: ['En cours', '~'], fragile: ['Fragile', '!'], comprise: ['Comprise', '✓'] };
  const IMPORTANCE = { essentielle: 'Essentielle', normale: 'Normale', secondaire: 'Secondaire' };
  const MENU = [['aujourdhui', 'Aujourd’hui', '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>'], ['notions', 'Notions', '<path d="M7 4h13v13H7zM4 8v12h12"/>'],
    ['progres', 'Progrès', '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>'], ['reglages', 'Réglages', '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/>']];
  let seance = null, brouillon = null, propositions = null, filtre = { q: '', matiere: '' }, reprise = null, formu = { matiere: '', chapitre: '' };

  const $ = (s, r = vue) => r.querySelector(s), $$ = (s, r = vue) => [...r.querySelectorAll(s)];
  const pl = (n, mot) => `${n} ${n > 1 ? mot.split(' ').map((m) => (/[sx]$/.test(m) ? m : m + 's')).join(' ') : mot}`;
  const un = (x) => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
  const aller = (r) => { if (location.hash === '#' + r) router(); else location.hash = r; };
  let tMsg;
  function dire(m) { const e = document.getElementById('message'); e.textContent = m; e.classList.add('vu'); clearTimeout(tMsg); tMsg = setTimeout(() => e.classList.remove('vu'), 3500); }
  const titreQ = (q, i) => `${{ exercice: 'Exercice', schema: 'Schéma' }[q.type] || 'Question'} ${i + 1}`;
  const prerequisDe = (n) => n.prerequis.map((id) => D.etat.notions.get(id)).filter((x) => x && !x.supprimee);
  /* Vrai si la notion « id » s'appuie, même indirectement, sur « cible » : évite les boucles de prérequis. */
  function dependDe(id, cible, vus = new Set()) {
    if (id === cible) return true;
    if (vus.has(id)) return false;
    vus.add(id);
    return (D.etat.notions.get(id)?.prerequis || []).some((p) => dependDe(p, cible, vus));
  }
  const piege = (n) => (n.piege.trim() ? `<div class="piege"><h3>Piège à éviter</h3>${texte(n.piege, n.images)}</div>` : '');
  const source = (n) => (n.source.trim() ? `<p class="aide">Source : ${h(n.source)}</p>` : '');
  function confirmer(titre, detail, oui) {
    return new Promise((ok) => {
      dlg.innerHTML = `<h2>${h(titre)}</h2><p>${h(detail)}</p><form method="dialog" class="rang"><button value="oui" class="principal">${h(oui)}</button><button value="non">Annuler</button></form>`;
      dlg.returnValue = 'non'; dlg.onclose = () => ok(dlg.returnValue === 'oui'); dlg.showModal();
    });
  }
  const badge = (s) => `<span class="etat ${s}"><i aria-hidden="true">${STATUTS[s][1]}</i>${STATUTS[s][0]}</span>`;
  function quand(due) {
    const d = M.joursEntre(Date.now(), due);
    return d < 0 ? `En retard de ${pl(-d, 'jour')}` : d === 0 ? 'Aujourd’hui' : d === 1 ? 'Demain' : d < 30 ? `Dans ${d} jours` : `Le ${jour(due, true)}`;
  }
  const origine = (n) => h(n.matiere) + (n.chapitre ? ' › ' + h(n.chapitre) : '');
  const ligne = ({ notion: n, etat: e }) => `<li><a class="ligne" href="#fiche/${n.id}"><b>${h(n.nom)}</b><span class="droite">${badge(e.statut)}</span><small>${origine(n)} · ${IMPORTANCE[n.importance]}</small><small class="droite">${e.nb ? `${pct(e.R)} · ${quand(e.due)}` : 'À découvrir'}</small></a></li>`;
  function telecharger(nom, contenu, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([contenu], { type })); a.download = nom; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  /* Attache une action asynchrone et montre l'erreur au lieu de la taire. */
  const agir = (el, ev, fn) => el && el.addEventListener(ev, async (e) => { try { await fn(e); } catch (x) { if (x.name !== 'AbortError') { console.error(x); dire('Erreur : ' + x.message); } } });
  const clic = (s, fn) => agir($(s), 'click', fn);

  /* ================= Aujourd'hui ================= */
  function avisDossier() {
    const i = D.dossierInfo;
    if (i.statut === 'reactiver') return `<div class="avis rang entre"><span>La copie Markdown vers « ${h(i.nom)} » attend ton autorisation.</span><button id="reactiver">Réactiver</button></div>`;
    if (i.statut === 'erreur') return `<div class="avis erreur">La copie Markdown a échoué : ${h(i.erreur)}. Choisis à nouveau le dossier dans Réglages.</div>`;
    const der = D.etat.meta.dernierExport || 0, premiere = Math.min(...D.etat.revisions.map((r) => r.date));
    if (i.statut !== 'actif' && D.etat.revisions.length && Date.now() - Math.max(der, premiere) > 7 * M.JOUR) return '<div class="avis rang entre"><span>Aucune sauvegarde depuis plus d’une semaine. Vider les données du navigateur effacerait tes fiches.</span><button id="sauver">Exporter</button></div>';
    return '';
  }
  function brancherAvis() { clic('#reactiver', async () => { await D.reactiverDossier(); router(); }); clic('#sauver', exporter); }
  async function exporter() {
    const d = new Date(), p = (x) => String(x).padStart(2, '0');
    telecharger(`ancrage-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`, await D.exporterTout(), 'application/json');
    await D.meta('dernierExport', Date.now()); dire('Sauvegarde exportée dans tes téléchargements.'); router();
  }

  function pageAujourdhui() {
    const f = M.fileDuJour(D.avecEtat(), D.etat.reglages), tot = f.revisions.length + f.aDecouvrir.length;
    const reste = f.dues.length - f.revisions.length;
    const date = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    vue.innerHTML = `<h1>Aujourd’hui</h1><p class="sous">${h(date[0].toUpperCase() + date.slice(1))}</p>${avisDossier()}
      ${seance?.fiche ? '<div class="avis rang entre"><span>Une séance est en cours.</span><button id="reprendre">Reprendre</button></div>' : ''}
      ${tot ? `<div class="carte rang entre"><div><h2 style="margin:0">${[f.revisions.length && `${pl(f.revisions.length, 'fiche')} à réviser`, f.aDecouvrir.length && `${pl(f.aDecouvrir.length, 'notion')} à découvrir`].filter(Boolean).join(', ')}</h2>
        ${reste ? `<small class="aide">${reste === 1 ? 'Une autre attendra' : `${reste} autres attendront`} demain : la limite du jour est atteinte.</small>` : ''}</div><button class="principal" id="go">Commencer</button></div>`
        : `<div class="carte"><h2>Rien à réviser pour l’instant</h2><p class="vide">${f.revisionsFaites + f.nouvellesFaites ? 'Ta séance du jour est terminée.' : 'Ajoute une notion ou importe des fiches préparées avec Claude.'}</p><div class="rang"><a class="bouton" href="#editer/nouvelle">Créer une fiche</a><a class="bouton" href="#import">Importer des fiches</a></div></div>`}
      ${f.revisions.length ? `<section class="carte"><h2>À réviser</h2><ul class="liste">${f.revisions.map(ligne).join('')}</ul></section>` : ''}
      ${f.aDecouvrir.length ? `<section class="carte"><h2>À découvrir</h2><ul class="liste">${f.aDecouvrir.map(ligne).join('')}</ul></section>` : ''}`;
    brancherAvis();
    clic('#reprendre', () => aller('seance'));
    clic('#go', () => demarrer([...f.revisions, ...f.aDecouvrir].map((x) => x.notion.id)));
  }

  /* ================= Révision ================= */
  function demarrer(ids) { if (!ids.length) return; reprise = null; seance = { ids, i: 0, bilan: [], fiche: null }; aller('seance'); }
  function etapesDe(n) {
    return [{ cle: 'definition', titre: 'Définition', enonce: '<p>Définis cette notion avec tes mots.</p>', reponse: texte(n.definition, n.images) + piege(n) },
      ...n.questions.map((q, i) => {
        if (q.type === 'schema') return { cle: q.id, titre: titreQ(q, i), schema: true, enonce: texte(q.question, n.images) + Schema.vue(q, n.images, false), reponse: Schema.vue(q, n.images, true) + texte(q.reponse, n.images) };
        let t = null;
        if (q.type === 'exercice') { try { t = Exercices.tirer(q.exercice); } catch (e) { t = { erreur: e.message, textes: {} }; } }
        const r = (s) => texte(t ? Exercices.remplir(s, t) : s, n.images);
        return { cle: q.id, titre: titreQ(q, i), enonce: r(q.question), reponse: r(q.reponse), tirage: t,
          donnees: t && !t.erreur ? [...new Set([...q.question.matchAll(/\{\{\s*([\p{L}_][\p{L}\d_]*)\s*\}\}/gu)].map((m) => m[1]))].filter((x) => Object.hasOwn(t.textes, x)).map((x) => ({ nom: x, texte: t.textes[x], unite: t.unites[x] })) : [] };
      })];
  }
  function ouvrirFiche() {
    const n = D.etat.notions.get(seance.ids[seance.i]);
    seance.fiche = { n, etapes: etapesDe(n), k: 0, lecture: !D.revisionsDe(n.id).length };
  }
  async function ouvrirPhoto(id, apres) {
    const d = await D.photo(id);
    if (!d) return dire('Photo introuvable.');
    dlg.innerHTML = `<img class="feuille" src="${h(d)}" alt="Ta feuille de calcul"><form method="dialog" class="rang"><button value="non" class="principal">Fermer</button><button value="suppr" class="danger">Supprimer la photo</button></form>`;
    dlg.returnValue = 'non';
    dlg.onclose = async () => { if (dlg.returnValue === 'suppr') { await D.supprimerPhoto(id); dire('Photo supprimée.'); apres?.(); } };
    dlg.showModal();
  }
  /* Entraînement sur les questions ratées : rien n'est noté ni enregistré. */
  function pageReprise() {
    const c = reprise[0];
    if (!c) { reprise = null; vue.innerHTML = '<h1>Questions reprises</h1><p class="sous">Tu as retrouvé toutes les réponses ratées. Les notes et les dates de la séance n’ont pas changé.</p><a class="bouton principal" href="#aujourdhui">Retour à l’accueil</a>'; return; }
    c.e ??= etapesDe(c.n).find((e) => e.cle === c.cle);
    vue.innerHTML = `<div class="revision"><div class="rang entre"><small class="aide">Reprise · encore ${pl(reprise.length, 'question')}</small><button class="lien" id="quitter">Arrêter</button></div><h1 class="recto">${h(c.n.nom)}</h1>
      <div class="carte"><h3>${c.e.titre}</h3><div class="enonce">${c.e.enonce}</div>${c.vu ? `<div class="reponse"><h3>Réponse</h3>${c.e.reponse}${source(c.n)}</div>` : ''}</div>
      <div class="rang">${c.vu ? '<button class="principal" id="su">Je sais maintenant</button><button id="rate">Encore raté</button>' : '<button class="principal" id="voir">Voir la réponse</button>'}</div></div>`;
    clic('#voir', () => { c.vu = true; pageReprise(); });
    clic('#su', () => { reprise.shift(); pageReprise(); scrollTo(0, 0); });
    clic('#rate', () => { reprise.push({ n: c.n, cle: c.cle }); reprise.shift(); pageReprise(); scrollTo(0, 0); });
    clic('#quitter', () => { reprise = null; aller('aujourdhui'); });
  }
  function pageSeance() {
    Calculatrice.contexte(null);
    if (reprise) return pageReprise();
    if (!seance) return aller('aujourdhui');
    if (seance.i >= seance.ids.length) return finSeance();
    if (!seance.fiche) ouvrirFiche();
    const f = seance.fiche, { n } = f;
    const tete = `<div class="rang entre"><small class="aide">Fiche ${seance.i + 1} sur ${seance.ids.length} · ${origine(n)}</small><button class="lien" id="quitter">Quitter</button></div>`;
    if (f.lecture) {
      vue.innerHTML = `<div class="revision">${tete}<h1 class="recto">${h(n.nom)}</h1><p class="sous">Première rencontre : lis la fiche, puis teste-toi sans la regarder.</p><div class="carte">${verso(n)}</div><button class="principal" id="pret">Me tester</button></div>`;
      clic('#pret', () => { f.lecture = false; pageSeance(); scrollTo(0, 0); });
    } else if (f.resultat) {
      const { apres, note } = f.resultat;
      const bases = f.etapes.some((e) => e.note < M.NOTE_ECHEC) ? prerequisDe(n).filter((b) => !seance.ids.includes(b.id)) : [];
      vue.innerHTML = `<div class="revision">${tete}<h1 class="recto">${h(n.nom)}</h1><div class="carte"><div class="rang"><span class="chiffre">${un(note)} / 5</span>${badge(apres.statut)}</div>
        <p>Prochaine révision : <b>${quand(apres.due).toLowerCase()}</b>${apres.pourExamen ? ', la veille de ton examen' : ''}.</p>
        ${f.etapes.some((e) => e.note < M.NOTE_ECHEC) ? `<p>À retravailler : ${f.etapes.filter((e) => e.note < M.NOTE_ECHEC).map((e) => h(e.titre.toLowerCase())).join(', ')}.</p>` : ''}
        ${f.etapes.some((e) => e.note < M.NOTE_ECHEC) ? piege(n) + source(n) : ''}${bases.length ? `<h3>Revoir la base</h3><p class="aide">Cette notion s’appuie sur :</p><div class="puces">${bases.map((b) => `<button data-base="${b.id}">${h(b.nom)}</button>`).join('')}</div>` : ''}
        <div class="courbe"></div><div class="legende"><span><i class="cle avec"></i>Si tu révises ${quand(apres.due).toLowerCase()}</span><span><i class="cle sans"></i>Sans révision</span><span><i class="cle tiret"></i>Seuil de rappel</span></div></div><button class="principal" id="suite">${seance.i + 1 < seance.ids.length ? 'Fiche suivante' : 'Terminer'}</button></div>`;
      const max = Math.max(0, M.joursEntre(Date.now(), apres.due));
      Graphique.dessiner($('.courbe'), apres, n.importance, max, 4);
      $$('[data-base]').forEach((b) => agir(b, 'click', () => { seance.ids.splice(seance.i + 1, 0, b.dataset.base); pageSeance(); dire('Ajoutée juste après cette fiche.'); }));
      clic('#suite', () => { seance.i++; seance.fiche = null; pageSeance(); scrollTo(0, 0); });
    } else {
      const e = f.etapes[f.k], vu = e.confiance !== undefined, ex = e.tirage && !e.tirage.erreur;
      e.debut ??= Date.now();
      const ancienne = ex && vu && D.derniereFeuille(n.id, e.cle);
      vue.innerHTML = `<div class="revision">${tete}<div class="avance" role="img" aria-label="Étape ${f.k + 1} sur ${f.etapes.length}">${f.etapes.map((_, i) => `<i class="${i < f.k ? 'fait' : i === f.k ? 'ici' : ''}"></i>`).join('')}</div>
        <h1 class="recto">${h(n.nom)}</h1><div class="carte"><h3>${e.titre}</h3><div class="enonce">${e.enonce}</div>
        ${e.tirage?.erreur ? `<div class="avis erreur">Cet exercice est mal écrit : ${h(e.tirage.erreur)}</div>` : ''}
        ${ex ? `<label class="champ" style="margin-top:14px"><span>Ton résultat${e.tirage.unite ? ` en ${h(e.tirage.unite)}` : ''}</span><input id="saisie" inputmode="text" autocomplete="off" value="${h(e.saisie || '')}" ${vu ? 'disabled' : ''}><small>Facultatif. Fais l’exercice sur ta feuille ou avec la calculatrice avant de révéler la solution.</small></label>${vu ? '' : '<button data-calculatrice>Calculatrice</button>'}`
          : vu ? (e.saisie?.trim() ? `<h3 style="margin-top:18px">Ta réponse</h3>${texte(e.saisie)}` : '') : `<details ${e.saisie ? 'open' : ''}><summary>Écrire ma réponse (facultatif)</summary><textarea id="saisie" aria-label="Ma réponse">${h(e.saisie || '')}</textarea></details>`}
        ${vu && e.calculs?.length ? `<details><summary>Mes calculs (${e.calculs.length})</summary><ul>${e.calculs.map((c) => `<li>${Calculatrice.ecrit(c)} = <b>${Calculatrice.formater(c.valeur)}</b></li>`).join('')}</ul></details>` : ''}
        ${vu ? `<div class="reponse">${verdict(e)}<h3>Réponse</h3>${e.reponse}
          ${ex ? `<div class="rang" style="margin-top:14px"><label class="bouton">${e.photo ? 'Changer la photo' : 'Joindre la photo de ma feuille'}<input type="file" accept="image/*" id="photo" hidden></label>${ancienne ? `<button id="ancienne">Ma feuille du ${jour(ancienne.date)}${ancienne.note === undefined ? '' : `, notée ${ancienne.note}/5`}</button>` : ''}</div>${e.photo ? `<img class="feuille" src="${h(e.photo)}" alt="Ta feuille de calcul">` : ''}` : ''}</div>` : ''}</div>
        ${vu ? `<h3>Quelle note te donnes-tu ?</h3><div class="notes">${NOTES.map((t, i) => `<button data-note="${i}" class="${e.note === i ? 'choisi' : ''}"><b>${i}</b><small>${t}</small></button>`).join('')}</div>
          ${e.note < M.NOTE_ECHEC ? `<h3 style="margin-top:18px">Qu’est-ce qui a bloqué ?</h3><div class="rang">${Object.entries(ERREURS).map(([k, t]) => `<button data-erreur="${k}" class="${e.erreur === k ? 'choisi' : ''}">${t}</button>`).join('')}<button class="principal" id="suivant">Continuer</button></div>` : ''}`
          : `<h3>Révéler la réponse : es-tu sûr de toi ?</h3><div class="confiance">${CONFIANCE.map((t, i) => `<button data-conf="${i + 1}">${t}</button>`).join('')}</div>`}
        ${f.k ? '<p><button class="lien" id="retour">Étape précédente</button></p>' : ''}</div>`;
      $$('[data-conf]').forEach((b) => agir(b, 'click', () => { e.saisie = $('#saisie').value; if (ex) { e.calculs = Calculatrice.depuis(e.debut); Calculatrice.ouvrir(false); } e.confiance = +b.dataset.conf; pageSeance(); $('.reponse').scrollIntoView({ block: 'nearest' }); }));
      $$('[data-note]').forEach((b) => agir(b, 'click', () => { e.note = +b.dataset.note; if (e.note >= M.NOTE_ECHEC) { e.erreur = ''; return suivant(); } const y = scrollY; pageSeance(); scrollTo(0, y); $('#suivant').scrollIntoView({ block: 'nearest' }); }));
      $$('[data-erreur]').forEach((b) => agir(b, 'click', () => { e.erreur = b.dataset.erreur; return suivant(); }));
      if (ex && !vu) Calculatrice.contexte({ donnees: e.donnees, enonce: e.enonce, champ: $('#saisie') });
      agir($('#photo'), 'change', async (x) => { const p = x.target.files[0]; if (!p) return; e.photo = await reduire(p, 1200, true); const y = scrollY; pageSeance(); scrollTo(0, y); });
      clic('#ancienne', () => ouvrirPhoto(ancienne.id, pageSeance));
      clic('#suivant', suivant);
      clic('#retour', () => { f.k--; pageSeance(); });
    }
    clic('#quitter', async () => { if (f.k && !f.resultat && !await confirmer('Quitter la séance ?', 'Les notes de la fiche en cours ne seront pas enregistrées.', 'Quitter')) return; seance = null; aller('aujourdhui'); });
  }
  function verdict(e) {
    if (!e.tirage || e.tirage.erreur || !e.saisie?.trim()) return '';
    const x = Exercices.lireNombre(e.saisie);
    if (x === null) return '<p class="verdict">Résultat saisi illisible : écris seulement un nombre, sans l’unité.</p>';
    return Exercices.estJuste(x, e.tirage.valeur) ? '<p class="verdict">✓ Ton résultat est juste, à 2 % près.</p>' : `<p class="verdict">✗ Ton résultat diffère de la solution : ${h(e.tirage.textes[e.tirage.resultat])} ${h(e.tirage.unite)}.</p>`;
  }
  async function suivant() {
    const f = seance.fiche;
    if (f.enregistre) return;
    if (f.k < f.etapes.length - 1) { f.k++; pageSeance(); scrollTo(0, 0); return; }
    f.enregistre = true; // évite un double enregistrement par double-clic
    const note = f.etapes.reduce((s, e) => s + e.note, 0) / f.etapes.length;
    try {
      await D.enregistrerRevision({ id: Fiches.uid(), notionId: f.n.id, date: Date.now(), note, parties: f.etapes.map((e) => ({ cle: e.cle, note: e.note, confiance: e.confiance, erreur: e.erreur || '' })) }, f.etapes.filter((e) => e.photo).map((e) => ({ cle: e.cle, data: e.photo })));
    } catch (e) { f.enregistre = false; throw e; }
    f.resultat = { note, apres: D.etatDe(f.n) };
    seance.bilan.push({ n: f.n, note, rates: f.etapes.filter((e) => e.note < M.NOTE_ECHEC).map((e) => e.cle) });
    pageSeance(); scrollTo(0, 0);
  }
  function finSeance() {
    const b = seance.bilan, rates = b.flatMap((x) => x.rates.map((cle) => ({ n: x.n, cle }))); seance = null;
    vue.innerHTML = `<h1>Séance terminée</h1><p class="sous">${pl(b.length, 'fiche')} : ${un(b.reduce((s, x) => s + x.note, 0) / b.length)} / 5 en moyenne.</p><div class="carte"><ul class="liste">${b.map(({ n }) => ligne({ notion: n, etat: D.etatDe(n) })).join('')}</ul></div>${rates.length ? `<div class="carte"><h2>${pl(rates.length, 'question')} à reprendre</h2><p>Revois tout de suite ce que tu as noté sous 3/5. Tes notes et tes dates ne changeront pas.</p><button class="principal" id="reprendre">Reprendre</button></div>` : ''}<a class="bouton ${rates.length ? '' : 'principal'}" href="#aujourdhui">Retour à l’accueil</a>`;
    clic('#reprendre', () => { reprise = rates; pageReprise(); scrollTo(0, 0); });
  }
  document.addEventListener('keydown', (e) => {
    if (location.hash !== '#seance' || dlg.open || Calculatrice.ouverte() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    const b = $(`[data-note="${e.key}"]`) || $(`[data-conf="${e.key}"]`); if (b && /^\d$/.test(e.key)) { e.preventDefault(); b.click(); }
  });

  /* ================= Notions ================= */
  const matieres = () => [...new Set(D.notions().map((n) => n.matiere))].sort((a, b) => a.localeCompare(b, 'fr'));
  const ordre = (a, b) => a.localeCompare(b, 'fr', { numeric: true }); // « Chapitre 2 » avant « Chapitre 10 »
  const chapitres = (matiere) => [...new Set(D.notions().filter((n) => n.matiere === matiere && n.chapitre).map((n) => n.chapitre))].sort(ordre);
  /* Reprend l'écriture déjà utilisée : « flexion simple » rejoint « Flexion simple ». */
  const memeChapitre = (matiere, c) => chapitres(matiere).find((x) => Fiches.sansAccent(x) === Fiches.sansAccent(c)) || c.trim();
  function parChapitre(liste) {
    const noms = [...new Set(liste.map((x) => x.notion.chapitre))].sort((a, b) => !a - !b || ordre(a, b));
    return noms.map((c) => `${c || noms.length > 1 ? `<div class="tete"><h3 class="chapitre">${h(c || 'Sans chapitre')}</h3>${c ? `<button data-chap="${h(c)}" data-mat="${h(liste[0].notion.matiere)}" aria-label="Réviser le chapitre ${h(c)}">Réviser</button>` : ''}</div>` : ''}<ul class="liste">${liste.filter((x) => x.notion.chapitre === c).map(ligne).join('')}</ul>`).join('');
  }
  function pageNotions() {
    const mats = matieres();
    if (!mats.includes(filtre.matiere)) filtre.matiere = '';
    vue.innerHTML = `<div class="rang entre"><h1>Notions</h1><div class="rang"><a class="bouton" href="#formulaire">Formulaire</a><a class="bouton" href="#import">Importer</a><a class="bouton principal" href="#editer/nouvelle">Créer une fiche</a></div></div>
      <div class="grille2" style="margin-top:16px"><label class="champ"><span>Rechercher</span><input id="q" type="search" value="${h(filtre.q)}"></label><label class="champ"><span>Matière</span><select id="m"><option value="">Toutes</option>${mats.map((m) => `<option ${m === filtre.matiere ? 'selected' : ''}>${h(m)}</option>`).join('')}</select></label></div><div id="res"></div>`;
    const maj = () => {
      const q = Fiches.sansAccent(filtre.q);
      const l = D.avecEtat().filter(({ notion: n }) => (!filtre.matiere || n.matiere === filtre.matiere) && (!q || Fiches.sansAccent(n.nom + ' ' + n.chapitre + ' ' + n.definition + ' ' + n.questions.map((x) => x.question).join(' ')).includes(q)));
      $('#res').innerHTML = mats.map((m) => { const x = l.filter((y) => y.notion.matiere === m).sort((a, b) => a.notion.nom.localeCompare(b.notion.nom, 'fr')); return x.length ? `<section class="carte"><h2>${h(m)}</h2>${parChapitre(x)}</section>` : ''; }).join('') || '<p class="vide">Aucune notion ne correspond.</p>';
      $$('[data-chap]').forEach((b) => agir(b, 'click', async () => {
        const l = M.prerequisDAbord(D.avecEtat().filter((x) => x.notion.matiere === b.dataset.mat && x.notion.chapitre === b.dataset.chap).sort((x, y) => (x.etat.R ?? 2) - (y.etat.R ?? 2)));
        if (await confirmer('Réviser tout le chapitre ?', `${pl(l.length, 'fiche')}, sans tenir compte de la limite du jour. Les notes comptent comme d’habitude.`, 'Réviser')) demarrer(l.map((x) => x.notion.id));
      }));
    };
    agir($('#q'), 'input', (e) => { filtre.q = e.target.value; maj(); }); agir($('#m'), 'change', (e) => { filtre.matiere = e.target.value; maj(); }); maj();
  }

  /* ================= Fiche ================= */
  function verso(n) {
    return `<h2>Définition</h2>${texte(n.definition, n.images)}${n.formules.trim() ? `<div class="question"><h3>Formules</h3>${texte(n.formules, n.images)}</div>` : ''}${piege(n)}${source(n)}` + n.questions.map((q, i) => {
      let t = null, err = '';
      if (q.type === 'exercice') { try { t = Exercices.tirer(q.exercice); } catch (e) { err = e.message; } }
      const r = (s) => texte(t ? Exercices.remplir(s, t) : s, n.images), sch = q.type === 'schema';
      return `<div class="question"><h3>${titreQ(q, i)}</h3>${err ? `<div class="avis erreur">${h(err)}</div>` : ''}${r(q.question)}${sch ? Schema.vue(q, n.images, false) : ''}<details><summary>Voir la réponse</summary>${sch ? Schema.vue(q, n.images, true) : ''}${r(q.reponse)}</details></div>`;
    }).join('');
  }

  /* ================= Formulaire ================= */
  /* À défaut de champ « Formules », on reprend les égalités écrites dans la définition. */
  function formulesDe(n) {
    if (n.formules.trim()) return n.formules;
    const blocs = [...n.definition.matchAll(/\$\$([^$]+)\$\$/g)].map((m) => `$$${m[1]}$$`);
    const lignes = [...n.definition.replace(/\$\$[^$]+\$\$/g, '').matchAll(/\$([^$\n]*=[^$\n]*)\$/g)].map((m) => `- $${m[1]}$`);
    return [...blocs, lignes.join('\n')].filter(Boolean).join('\n\n');
  }
  function pageFormulaire() {
    const mats = matieres();
    if (!mats.includes(formu.matiere)) formu = { matiere: filtre.matiere || mats[0] || '', chapitre: '' };
    const chaps = chapitres(formu.matiere);
    if (!chaps.includes(formu.chapitre)) formu.chapitre = '';
    const L = D.notions().filter((n) => n.matiere === formu.matiere && (!formu.chapitre || n.chapitre === formu.chapitre)).map((n) => ({ n, f: formulesDe(n) })).filter((x) => x.f).sort((a, b) => ordre(a.n.nom, b.n.nom));
    const noms = [...new Set(L.map((x) => x.n.chapitre))].sort((a, b) => !a - !b || ordre(a, b));
    vue.innerHTML = `<p class="nonimp"><a href="#notions">← Notions</a></p><div class="rang entre"><h1>Formulaire ${h(formu.matiere)}</h1><button class="nonimp" id="imp">Imprimer</button></div>
      <p class="sous nonimp">Les formules de tes fiches. Précise les unités dans le champ « Formules » de chaque fiche.</p>
      <div class="grille2 nonimp"><label class="champ"><span>Matière</span><select id="fm">${mats.map((m) => `<option ${m === formu.matiere ? 'selected' : ''}>${h(m)}</option>`).join('')}</select></label><label class="champ"><span>Chapitre</span><select id="fc"><option value="">Tous</option>${chaps.map((c) => `<option ${c === formu.chapitre ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></label></div>
      ${noms.map((c) => `<section class="carte">${c || noms.length > 1 ? `<h2>${h(c || 'Sans chapitre')}</h2>` : ''}${L.filter((x) => x.n.chapitre === c).map(({ n, f }, i) => `<div class="bloc ${i ? 'question' : ''}"><h3><a href="#fiche/${n.id}">${h(n.nom)}</a></h3>${texte(f, n.images)}</div>`).join('')}</section>`).join('') || '<p class="vide">Aucune formule ici pour l’instant.</p>'}`;
    agir($('#fm'), 'change', (e) => { formu = { matiere: e.target.value, chapitre: '' }; pageFormulaire(); });
    agir($('#fc'), 'change', (e) => { formu.chapitre = e.target.value; pageFormulaire(); });
    clic('#imp', () => print());
  }
  function pageFiche(id) {
    const n = D.etat.notions.get(id);
    if (!n || n.supprimee) { vue.innerHTML = '<h1>Fiche introuvable</h1><p><a href="#notions">Voir toutes les notions</a></p>'; return; }
    const e = D.etatDe(n), max = Graphique.curseurMax(e);
    const conseille = e.nb ? Math.min(max, Math.max(0, M.joursEntre(Date.now(), e.due))) : 1;
    const avant = prerequisDe(n), apres = D.notions().filter((x) => x.prerequis.includes(id));
    const revs = D.revisionsDe(id).sort((a, b) => b.date - a.date);
    vue.innerHTML = `<p><a href="#notions">← Notions</a></p><div class="rang entre"><h1>${h(n.nom)}</h1><div class="rang"><button class="principal" id="rev">${e.nb ? 'Réviser maintenant' : 'Découvrir'}</button><a class="bouton" href="#editer/${n.id}">Modifier</a></div></div>
      <p class="sous rang">${badge(e.statut)}<span>${origine(n)} · ${IMPORTANCE[n.importance]}</span>${e.nb ? `<span>Prochaine révision : ${quand(e.due).toLowerCase()}${e.pourExamen ? ' (veille d’examen)' : ''}</span>` : ''}</p>
      <section class="carte"><h2>Courbe de l’oubli</h2>${e.nb ? '' : '<p class="aide">Projection : cette notion n’a pas encore été étudiée. La courbe suppose une première étude aujourd’hui, notée 4/5.</p>'}
        <div class="courbe"></div>
        <div class="legende">${e.nb ? '<span><i class="cle"></i>Passé estimé</span>' : ''}<span><i class="cle avec"></i>Avec la révision simulée</span><span><i class="cle sans"></i>Sans révision</span><span><i class="cle tiret"></i>Seuil de rappel : ${pct(M.SEUILS[n.importance])}</span></div>
        <div class="grille2"><label class="champ"><span id="lib"></span><input type="range" id="delai" min="0" max="${max}" value="${conseille}"></label><label class="champ"><span>Note obtenue ce jour-là</span><select id="ns">${[5, 4, 3, 2, 1, 0].map((x) => `<option value="${x}" ${x === 4 ? 'selected' : ''}>${x} : ${NOTES[x]}</option>`).join('')}</select></label></div>
        <p id="phrase" aria-live="polite"></p>
        <details><summary>Voir les valeurs en tableau</summary><div class="defile" id="tab"></div></details>
        <p class="aide">Estimation d’après tes notes et les délais, pas une mesure de ta mémoire.</p></section>
      ${e.nb ? `<section class="carte"><h2>Maîtrise</h2><p>Moyenne des ${Math.min(10, e.nb)} dernières révisions : <b>${un(e.moyenne)} / 5</b>. Jours de révision différents : <b>${e.joursDistincts}</b>.</p><p class="aide">Une notion est « comprise » avec au moins 4/5 de moyenne, 5 jours de révision différents et une dernière note d’au moins 3/5.</p>
        <details><summary>Historique (${e.nb})</summary><div class="defile"><table><tr><th>Date</th><th>Note</th><th>Points faibles</th><th>Feuilles</th></tr>${revs.map((r) => `<tr><td>${jour(r.date, true)}</td><td>${un(r.note)}</td><td>${r.parties.filter((p) => p.note < 3).map((p) => { const i = n.questions.findIndex((q) => q.id === p.cle); return h((p.cle === 'definition' ? 'Définition' : i < 0 ? 'Question retirée' : titreQ(n.questions[i], i)) + (ERREURS[p.erreur] ? ` (${ERREURS[p.erreur].toLowerCase()})` : '')); }).join(', ') || '–'}</td><td>${D.photosDe(r).map((p) => `<button class="lien" data-photo="${h(p)}">Voir</button>`).join('') || '–'}</td></tr>`).join('')}</table></div></details></section>` : ''}
      ${avant.length || apres.length ? `<section class="carte"><h2>Liens avec d’autres notions</h2>${avant.length ? `<h3>À connaître avant</h3><ul class="liste">${avant.map((x) => ligne({ notion: x, etat: D.etatDe(x) })).join('')}</ul>` : ''}${apres.length ? `<h3 style="margin-top:14px">Sert de base à</h3><ul class="liste">${apres.map((x) => ligne({ notion: x, etat: D.etatDe(x) })).join('')}</ul>` : ''}</section>` : ''}
      <section class="carte" id="verso">${verso(n)}</section>
      <section class="carte"><h2>Versions précédentes</h2>${n.sauvegardes.length ? `<ul class="liste">${n.sauvegardes.map((s, i) => `<li class="rang entre" style="padding:8px 0"><span>${new Date(s.date).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })} · ${h(s.contenu.nom)}</span><button data-r="${i}">Restaurer</button></li>`).join('')}</ul>` : '<p class="vide">Les 3 dernières versions apparaîtront ici après une modification.</p>'}
        <p><button class="danger" id="suppr">Mettre à la corbeille</button></p></section>`;
    const maj = () => {
      const d = +$('#delai').value, note = +$('#ns').value, c = Graphique.dessiner($('.courbe'), e, n.importance, d, note);
      $('#lib').textContent = `Je révise ${d === 0 ? 'aujourd’hui' : d === 1 ? 'demain' : `dans ${d} jours`}`;
      const t30 = c.tr + 30 * M.JOUR;
      $('#phrase').innerHTML = `Ta mémoire serait alors à <b>${pct(c.Rr)}</b>. Trente jours plus tard : <b>${pct(M.retention(c.S2, 30))}</b> avec cette révision, <b>${pct(c.sansR(t30))}</b> sans. Révision suivante ${c.prochain === 1 ? 'le lendemain' : `${c.prochain} jours après`}.`;
      $('#tab').innerHTML = `<table><tr><th>Date</th><th>Avec révision</th><th>Sans révision</th></tr>${Array.from({ length: 9 }, (_, i) => c.maintenant + (c.fin - c.maintenant) * i / 8).map((t) => `<tr><td>${jour(t, true)}</td><td>${pct(c.avecR(t))}</td><td>${pct(c.sansR(t))}</td></tr>`).join('')}</table>`;
    };
    maj(); redessiner = maj;
    agir($('#delai'), 'input', maj); agir($('#ns'), 'change', maj);
    clic('#rev', () => demarrer([id]));
    $$('[data-photo]').forEach((b) => agir(b, 'click', () => ouvrirPhoto(b.dataset.photo, router)));
    $$('[data-r]').forEach((b) => agir(b, 'click', async () => { if (await confirmer('Restaurer cette version ?', 'La version actuelle sera conservée dans les versions précédentes.', 'Restaurer')) { await D.restaurer(id, +b.dataset.r); dire('Version restaurée.'); router(); } }));
    clic('#suppr', async () => { if (await confirmer('Mettre cette fiche à la corbeille ?', 'Tu pourras la restaurer depuis Réglages, avec son historique.', 'Mettre à la corbeille')) { await D.supprimer(id); dire('Fiche mise à la corbeille.'); aller('notions'); } });
  }

  /* ================= Édition ================= */
  const questionVide = (type = 'comprehension') => ({ id: Fiches.uid(), type, question: '', reponse: '', exercice: { variables: '', calculs: '', contraintes: '', resultat: '' } });
  function pageEditer(id) {
    if (!brouillon || brouillon.cle !== id) {
      const n = D.etat.notions.get(id);
      if (id !== 'nouvelle' && !n) return aller('notions');
      brouillon = { cle: id, modifie: false, n: n ? structuredClone(n) : { id: Fiches.uid(), nom: '', matiere: filtre.matiere || matieres()[0] || '', chapitre: '', source: '', formules: '', piege: '', prerequis: [], importance: 'normale', definition: '', questions: Array.from({ length: 5 }, () => questionVide()), images: [], sauvegardes: [] } };
    }
    const n = brouillon.n;
    const zone = (chemin, titre, v, aide = '', code = '') => `<label class="champ"><span>${titre}</span><textarea data-c="${chemin}" class="${code}" rows="${code ? 3 : 4}">${h(v)}</textarea>${aide ? `<small>${aide}</small>` : ''}</label>`;
    const image = (c) => `<label class="lien" style="display:inline-block;cursor:pointer">Ajouter une image<input type="file" accept="image/*" data-img="${c}" hidden></label>`;
    vue.innerHTML = `<h1>${id === 'nouvelle' ? 'Nouvelle fiche' : 'Modifier la fiche'}</h1><p class="sous">Touche un champ : les symboles scientifiques s’ouvrent en bas de l’écran. Texte en gras entre **…**.</p>
      <form id="f"><section class="carte"><h2>Recto et définition</h2><label class="champ"><span>Nom de la notion</span><input data-c="nom" value="${h(n.nom)}" required></label>
      <div class="grille2"><label class="champ"><span>Matière</span><input data-c="matiere" list="mats" value="${h(n.matiere)}" required><datalist id="mats">${matieres().map((m) => `<option value="${h(m)}">`).join('')}</datalist></label><label class="champ"><span>Chapitre (facultatif)</span><input data-c="chapitre" list="chaps" value="${h(n.chapitre)}"><datalist id="chaps"></datalist></label><label class="champ"><span>Importance</span><select data-c="importance">${Object.entries(IMPORTANCE).map(([k, t]) => `<option value="${k}" ${k === n.importance ? 'selected' : ''}>${t} : rappel à ${pct(M.SEUILS[k])}</option>`).join('')}</select></label></div>
      ${zone('definition', 'Définition', n.definition)}${image('definition')}
      ${zone('formules', 'Formules (facultatif)', n.formules, 'Une par ligne, avec les unités : - $M = qL^2/8$ : M en kN·m, q en kN/m, L en m')}
      ${zone('piege', 'Piège à éviter (facultatif)', n.piege)}
      <label class="champ"><span>Source (facultatif)</span><input data-c="source" value="${h(n.source)}"><small>Document et page, par exemple : Cours RDM, p. 12</small></label>
      <div class="champ"><label class="champ" style="margin-bottom:8px"><span>Prérequis (facultatif)</span><select id="pre"></select></label><div class="puces" id="pres"></div></div></section>
      ${n.questions.map((q, i) => `<section class="carte"><div class="rang entre"><h2>${titreQ(q, i)}</h2><div class="rang"><select data-type="${i}" style="width:auto" aria-label="Type"><option value="comprehension">Compréhension</option><option value="exercice" ${q.type === 'exercice' ? 'selected' : ''}>Exercice à chiffres variables</option><option value="schema" ${q.type === 'schema' ? 'selected' : ''}>Schéma à compléter</option></select><button type="button" class="danger" data-moins="${i}">Retirer</button></div></div>
        ${zone(`q.${i}.question`, 'Énoncé', q.question, q.type === 'exercice' ? 'Écris {{L}} là où la valeur de L doit apparaître.' : '')}${image(`q.${i}.question`)}
        ${q.type === 'schema' ? `<div data-schema="${i}" style="margin:8px 0 16px"></div>` : ''}
        ${q.type === 'exercice' ? `<div class="grille2">${zone(`e.${i}.variables`, 'Variables', q.exercice.variables, 'Une par ligne : L = 3 à 8, pas 0.5, unité m', 'code')}${zone(`e.${i}.calculs`, 'Calculs', q.exercice.calculs, 'Une par ligne : M = q*L^2/8, unité kN·m, décimales 2', 'code')}${zone(`e.${i}.contraintes`, 'Contraintes (facultatif)', q.exercice.contraintes, 'Exemple : a < L', 'code')}<label class="champ"><span>Résultat à trouver</span><input class="code" data-c="e.${i}.resultat" value="${h(q.exercice.resultat)}"><small>Nom d’un calcul. Vide : le dernier.</small></label></div>` : ''}
        ${zone(`q.${i}.reponse`, { exercice: 'Solution détaillée', schema: 'Explication (facultatif)' }[q.type] || 'Réponse', q.reponse)}${image(`q.${i}.reponse`)}</section>`).join('')}
      <div class="rang"><button type="button" id="plus">Ajouter une question</button><button type="button" id="apercu">Aperçu</button><button class="principal pousse">Enregistrer</button><button type="button" id="annuler">Annuler</button></div></form><div id="err"></div><div id="ap"></div>`;
    const ecrire = (c, v) => { brouillon.modifie = true; const [t, i, k] = c.split('.'); if (t === 'q') n.questions[i][k] = v; else if (t === 'e') n.questions[i].exercice[k] = v; else n[c] = v; };
    $$('[data-c]').forEach((x) => agir(x, 'input', () => ecrire(x.dataset.c, x.value)));
    const majChapitres = () => { $('#chaps').innerHTML = chapitres(n.matiere.trim()).map((c) => `<option value="${h(c)}">`).join(''); };
    majChapitres(); agir($('[data-c="matiere"]'), 'input', majChapitres);
    const majPrerequis = () => {
      const possibles = D.notions().filter((x) => x.id !== n.id && !n.prerequis.includes(x.id) && !dependDe(x.id, n.id)).sort((a, b) => ordre(a.matiere, b.matiere) || ordre(a.nom, b.nom));
      $('#pre').innerHTML = `<option value="">${possibles.length ? 'Ajouter une notion à connaître avant…' : 'Aucune autre notion disponible'}</option>` + possibles.map((x) => `<option value="${x.id}">${h(x.matiere)} › ${h(x.nom)}</option>`).join('');
      $('#pres').innerHTML = prerequisDe(n).map((x) => `<button type="button" data-pre="${x.id}" aria-label="Retirer ${h(x.nom)}">${h(x.nom)} ✕</button>`).join('');
      $$('[data-pre]').forEach((b) => agir(b, 'click', () => { brouillon.modifie = true; n.prerequis = n.prerequis.filter((x) => x !== b.dataset.pre); majPrerequis(); }));
    };
    majPrerequis();
    agir($('#pre'), 'change', (e) => { if (!e.target.value) return; brouillon.modifie = true; n.prerequis = [...n.prerequis, e.target.value]; majPrerequis(); });
    $$('[data-schema]').forEach((el) => {
      const q = n.questions[el.dataset.schema];
      Schema.editer(el, q, n.images, {
        modifie: () => { brouillon.modifie = true; },
        choisir: async (f) => { if (q.schema.zones.length && !await confirmer('Changer l’image ?', 'Les zones tracées seront effacées.', 'Changer')) return false; const im = { id: Fiches.uid(), nom: f.name, data: await reduire(f) }; n.images.push(im); q.schema.image = im.id; return true; },
      });
    });
    const refaire = () => { const y = scrollY; brouillon.modifie = true; pageEditer(id); scrollTo(0, y); };
    $$('[data-type]').forEach((x) => agir(x, 'change', () => { const q = n.questions[x.dataset.type]; q.type = x.value; if (q.type === 'schema') { q.schema ??= { image: '', zones: [] }; q.question ||= 'Nomme les zones masquées.'; } refaire(); }));
    $$('[data-moins]').forEach((x) => agir(x, 'click', async () => { const q = n.questions[x.dataset.moins]; if ((q.question || q.reponse) && !await confirmer('Retirer cette question ?', 'Son contenu disparaîtra de la fiche.', 'Retirer')) return; n.questions.splice(+x.dataset.moins, 1); refaire(); }));
    $$('[data-img]').forEach((x) => agir(x, 'change', async () => {
      const f = x.files[0]; if (!f) return;
      const im = { id: Fiches.uid(), nom: f.name, data: await reduire(f) }; n.images.push(im);
      const z = $(`[data-c="${x.dataset.img}"]`); ecrire(x.dataset.img, `${z.value.trimEnd()}\n\n![${f.name.replace(/\.\w+$/, '').replace(/[[\]]/g, '')}](img:${im.id})`.trim()); refaire();
    }));
    clic('#plus', () => { n.questions.push(questionVide()); refaire(); });
    clic('#apercu', () => { $('#ap').innerHTML = `<section class="carte" style="margin-top:16px"><h1>${h(n.nom)}</h1>${verso(n)}</section>`; $$('#ap details').forEach((d) => { d.open = true; }); $('#ap').scrollIntoView(); });
    clic('#annuler', async () => { if (brouillon.modifie && !await confirmer('Abandonner les modifications ?', 'La fiche restera comme avant.', 'Abandonner')) return; brouillon = null; aller(id === 'nouvelle' ? 'notions' : 'fiche/' + id); });
    agir($('#f'), 'submit', async (ev) => {
      ev.preventDefault();
      const x = { ...n, nom: n.nom.trim(), matiere: n.matiere.trim(), chapitre: memeChapitre(n.matiere.trim(), n.chapitre), questions: n.questions.filter((q) => q.question.trim() || q.reponse.trim()).map((q) => { const { schema, ...reste } = q; return q.type === 'schema' ? { ...reste, schema } : reste; }) };
      const tout = x.definition + x.formules + x.piege + x.questions.map((q) => q.question + q.reponse).join('');
      x.images = x.images.filter((i) => tout.includes('img:' + i.id) || x.questions.some((q) => q.schema?.image === i.id));
      const p = Fiches.problemes(x);
      if (tout.includes('□')) p.push('Une formule contient encore une case vide (□).');
      if (p.length) { $('#err').innerHTML = `<div class="avis erreur" role="alert" style="margin-top:16px"><b>À corriger avant d’enregistrer :</b><ul>${p.map((m) => `<li>${h(m)}</li>`).join('')}</ul></div>`; $('#err').scrollIntoView({ block: 'center' }); return; }
      await D.enregistrerNotion(x); brouillon = null; dire('Fiche enregistrée.'); aller('fiche/' + x.id);
    });
  }
  async function reduire(f, cote = 1400, photo = false) {
    const b = await createImageBitmap(f), k = Math.min(1, cote / Math.max(b.width, b.height));
    const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height);
    if (photo) return c.toDataURL('image/jpeg', .65);
    const png = c.toDataURL('image/png'), jpg = c.toDataURL('image/jpeg', .85);
    return png.length < jpg.length ? png : jpg;
  }

  /* ================= Import depuis Claude ================= */
  function pageImport() {
    vue.innerHTML = `<p><a href="#notions">← Notions</a></p><h1>Importer des fiches</h1><p class="sous">Claude prépare les fiches à partir de ton cours, tu les relis ici avant de les ajouter.</p>
      <section class="carte"><h2>1. Donner la consigne à Claude</h2><p>Copie la consigne, colle-la dans Claude, puis ajoute ton cours à la suite ou en pièce jointe.</p><button id="copier">Copier la consigne</button><details><summary>Lire la consigne</summary><pre>${h(Fiches.CONSIGNE)}</pre></details></section>
      <section class="carte"><h2>2. Coller sa réponse</h2><label class="champ"><span>Fiches au format Markdown</span><textarea id="md" class="code" rows="7"></textarea></label><div class="rang"><button class="principal" id="lire">Lire les fiches</button><label class="bouton">Ouvrir un fichier .md<input type="file" id="fic" accept=".md,.markdown,.txt" multiple hidden></label></div></section><div id="props"></div>`;
    clic('#copier', async () => { await navigator.clipboard.writeText(Fiches.CONSIGNE); dire('Consigne copiée.'); });
    const lire = (t) => { propositions = Fiches.lire(t).map((n) => ({ n, p: Fiches.problemes(n), deja: D.notions().find((x) => Fiches.sansAccent(x.nom) === Fiches.sansAccent(n.nom) && x.matiere === n.matiere) })); lierPrerequis(); if (!propositions.length) { propositions = null; $('#props').innerHTML = '<div class="avis erreur" role="alert">Aucune fiche reconnue. Chaque fiche doit commencer par un bloc « --- » contenant « notion: ».</div>'; } else montrer(); $('#props').scrollIntoView(); };
    /* Un prérequis est cherché dans les fiches collées, puis dans celles de l'appli. */
    const lierPrerequis = () => propositions.forEach((p) => {
      p.inconnus = [];
      for (const nom of p.n.prerequisNoms) {
        const c = Fiches.sansAccent(nom), v = propositions.find((x) => x !== p && Fiches.sansAccent(x.n.nom) === c);
        const id = v ? v.deja?.id ?? v.n.id : D.notions().find((x) => Fiches.sansAccent(x.nom) === c)?.id;
        if (id && id !== p.deja?.id) p.n.prerequis.push(id); else if (!id) p.inconnus.push(nom);
      }
    });
    clic('#lire', () => lire($('#md').value));
    agir($('#fic'), 'change', async (e) => lire((await Promise.all([...e.target.files].map((f) => f.text()))).join('\n\n')));
    const montrer = () => {
      $('#props').innerHTML = `<h2>3. Relire (${propositions.length})</h2>` + propositions.map(({ n, p, deja, inconnus }, i) => `<section class="carte"><h1>${h(n.nom || 'Sans nom')}</h1><p class="aide">${origine(n)} · ${IMPORTANCE[n.importance]} · ${pl(n.questions.length, 'question')}</p>
        ${p.length ? `<div class="avis erreur"><b>À corriger dans le texte collé, puis à relire :</b><ul>${p.map((m) => `<li>${h(m)}</li>`).join('')}</ul></div>` : ''}${deja ? '<div class="avis">Une fiche du même nom existe : l’accepter la remplace. L’ancienne version et l’historique sont conservés.</div>' : ''}
        ${n.prerequisNoms.length ? `<p class="aide">Prérequis : ${h(n.prerequisNoms.join(', '))}.${inconnus.length ? ` Pas encore de fiche pour : ${h(inconnus.join(', '))}. Ce lien sera ignoré.` : ''}</p>` : ''}${verso(n)}${n.questions.some((q) => q.type === 'exercice') ? '<p class="aide" style="margin-top:14px">Vérifie la solution de chaque exercice avec ton cours : une formule fausse donnerait toujours des résultats faux.</p>' : ''}
        <div class="rang" style="margin-top:16px"><button class="principal" data-oui="${i}" ${p.length ? 'disabled' : ''}>${deja ? 'Remplacer la fiche' : 'Accepter'}</button><button data-non="${i}">Ignorer</button></div></section>`).join('');
      $$('#props details').forEach((d) => { d.open = true; });
      const retirer = (i) => { propositions.splice(i, 1); if (propositions.length) montrer(); else { propositions = null; aller('notions'); } };
      $$('[data-oui]').forEach((b) => agir(b, 'click', async () => { b.disabled = true; const { n, deja } = propositions[+b.dataset.oui]; await D.enregistrerNotion({ ...n, chapitre: memeChapitre(n.matiere, n.chapitre || deja?.chapitre || ''), id: deja?.id ?? n.id }); dire('Fiche ajoutée.'); retirer(+b.dataset.oui); }));
      $$('[data-non]').forEach((b) => agir(b, 'click', () => retirer(+b.dataset.non)));
    };
    if (propositions) montrer();
  }

  /* ================= Progrès ================= */
  function calibrage() {
    const c = D.etat.calibrage;
    if (!c.pret) return `<p>${c.n} sur ${c.min} révisions utiles. Ensuite, l’appli comparera ses prévisions à tes résultats et ajustera le rythme.</p><p class="aide">Une révision est utile si elle a lieu au moins 12 heures après la précédente.</p>`;
    const ecart = Math.round((c.facteur - 1) * 100), actif = D.etat.reglages.adapter;
    return `<p>Au moment de réviser, l’appli prévoyait <b>${pct(c.prevu)}</b> de réponses sues. Tu en as eu <b>${pct(c.observe)}</b>, sur ${c.n} révisions.</p><p>${!actif ? 'L’adaptation est désactivée dans Réglages.' : Math.abs(ecart) < 3 ? 'Le rythme de départ te convient : aucun changement.' : ecart > 0 ? `Tu retiens mieux que prévu : tes souvenirs sont estimés ${ecart} % plus durables, et les révisions s’espacent.` : `Tu oublies plus vite que prévu : tes souvenirs sont estimés ${-ecart} % moins durables, et les révisions se rapprochent.`}</p>`;
  }
  function pageProgres() {
    const L = D.avecEtat(), actifs = new Set(L.map((x) => x.notion.id)), R = D.etat.revisions.filter((r) => actifs.has(r.notionId));
    if (!R.length) { vue.innerHTML = '<h1>Progrès</h1><p class="sous">Tes statistiques apparaîtront après ta première révision.</p><a class="bouton principal" href="#aujourdhui">Voir les fiches du jour</a>'; return; }
    const P = R.flatMap((r) => r.parties), comprises = L.filter((x) => x.etat.statut === 'comprise').length;
    const err = Object.entries(ERREURS).map(([k, t]) => [t, P.filter((p) => p.erreur === k).length]), maxE = Math.max(1, ...err.map((x) => x[1]));
    const sur = P.filter((p) => p.confiance === 3), faux = sur.filter((p) => p.note < 3);
    const auj = M.debutJour(Date.now());
    const jours = Array.from({ length: 7 }, (_, i) => { const t = M.ajouterJours(auj, i); return [t, L.filter((x) => x.etat.nb && (i ? x.etat.due === t : x.etat.due <= auj)).length]; }), maxJ = Math.max(1, ...jours.map((x) => x[1]));
    const etudiees = L.filter((x) => x.etat.nb);
    vue.innerHTML = `<h1>Progrès</h1><p class="sous">Ce que tes notes disent de ta maîtrise.</p>
      <div class="tuiles">${[[`${comprises} / ${L.length}`, 'notions comprises'], [etudiees.length ? pct(etudiees.reduce((s, x) => s + x.etat.R, 0) / etudiees.length) : '–', 'mémoire estimée, notions étudiées'], [R.filter((r) => r.date > Date.now() - 7 * M.JOUR).length, 'révision(s) en 7 jours']].map(([a, b]) => `<div class="carte"><div class="chiffre">${a}</div><small>${b}</small></div>`).join('')}</div>
      <section class="carte"><h2>Notions comprises par matière et chapitre</h2><div class="barres">${matieres().map((m) => { const x = L.filter((y) => y.notion.matiere === m), c = x.filter((y) => y.etat.statut === 'comprise').length; return `<span>${h(m)}</span><span class="piste"><i style="width:${c / x.length * 100}%"></i></span><span>${c} / ${x.length}</span>` + chapitres(m).map((ch) => { const y = x.filter((z) => z.notion.chapitre === ch), k = y.filter((z) => z.etat.statut === 'comprise').length; return `<span class="sousbarre">${h(ch)}</span><span class="piste"><i style="width:${k / y.length * 100}%"></i></span><span>${k} / ${y.length}</span>`; }).join(''); }).join('')}</div></section>
      <section class="carte"><h2>Révisions des 7 prochains jours</h2><div class="colonnes">${jours.map(([t, n], i) => `<div title="${jour(t)} : ${n}"><span>${n}</span><i style="height:${n / maxJ * 90}px"></i><small>${i ? new Date(t).toLocaleDateString('fr-FR', { weekday: 'short' }) : 'Auj.'}</small></div>`).join('')}</div></section>
      <section class="carte"><h2>Courbe adaptée à ta mémoire</h2>${calibrage()}</section>
      <section class="carte"><h2>Erreurs fréquentes</h2>${err.some((x) => x[1]) ? `<div class="barres">${err.map(([t, n]) => `<span>${t}</span><span class="piste"><i style="width:${n / maxE * 100}%"></i></span><span>${n}</span>`).join('')}</div>` : '<p class="vide">Aucune erreur classée pour l’instant.</p>'}</section>
      <section class="carte"><h2>Excès de confiance</h2><p>${sur.length ? `Tu t’es dit certain ${sur.length} fois. ${faux.length ? `Tu avais tort <b>${faux.length} fois</b>, avec une note sous 3/5.` : 'Tu n’as jamais eu de note sous 3/5 dans ce cas.'}` : 'Tu ne t’es pas encore dit certain d’une réponse.'}</p>
      <div class="defile"><table><tr><th>Avant la réponse</th><th>Réponses</th><th>Note moyenne</th></tr>${CONFIANCE.map((t, i) => { const x = P.filter((p) => p.confiance === i + 1); return `<tr><td>${t}</td><td>${x.length}</td><td>${x.length ? un(x.reduce((s, p) => s + p.note, 0) / x.length) : '–'}</td></tr>`; }).join('')}</table></div></section>`;
  }

  /* ================= Réglages ================= */
  function pageReglages() {
    const r = D.etat.reglages, i = D.dossierInfo, corbeille = [...D.etat.notions.values()].filter((n) => n.supprimee);
    vue.innerHTML = `<h1>Réglages</h1><p class="sous">Tes fiches restent sur cet appareil. Rien n’est envoyé en ligne.</p>${avisDossier()}
      <section class="carte"><h2>Séance du jour</h2><div class="grille2"><label class="champ"><span>Nouvelles notions par jour</span><input type="number" min="0" max="50" data-r="nouvelles" value="${r.nouvelles}"></label><label class="champ"><span>Révisions par jour</span><input type="number" min="0" max="500" data-r="revisions" value="${r.revisions}"></label><label class="champ"><span>Apparence</span><select id="theme">${[['auto', 'Comme l’appareil'], ['light', 'Clair'], ['dark', 'Sombre']].map(([k, t]) => `<option value="${k}" ${r.theme === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div><label class="coche"><input type="checkbox" id="adapter" ${r.adapter ? 'checked' : ''}><span>Adapter la courbe à mes résultats<br><small class="aide">À partir de ${D.etat.calibrage.min} révisions utiles. Détail dans Progrès.</small></span></label></section>
      <section class="carte"><h2>Dates d’examen</h2><p class="aide">Facultatif. Une fiche prévue après l’examen est ramenée à la veille.</p>${matieres().length ? `<div class="grille2">${matieres().map((m) => `<label class="champ"><span>${h(m)}</span><input type="date" data-ex="${h(m)}" value="${h(D.etat.matieres.get(m)?.examen || '')}"></label>`).join('')}</div>` : '<p class="vide">Aucune matière.</p>'}</section>
      <section class="carte"><h2>Transfert et sauvegarde</h2><p>Exporte ici, envoie le fichier à l’autre appareil par câble ou Quick Share, puis importe-le là-bas. Pour que les deux soient identiques, fais ensuite le trajet inverse.</p><div class="rang"><button class="principal" id="exp">Exporter</button><label class="bouton">Importer et fusionner<input type="file" id="imp" accept=".json,application/json" hidden></label></div><p class="aide">${D.etat.photos.length ? `Le fichier contient aussi ${pl(D.etat.photos.length, 'photo')} de tes feuilles. ` : ''}Dernière sauvegarde : ${D.etat.meta.dernierExport ? new Date(D.etat.meta.dernierExport).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : 'jamais'}</p></section>
      <section class="carte"><h2>Copie Markdown pour Obsidian</h2>${i.possible ? `<p>${{ aucun: 'L’appli crée un dossier « Ancrage » à l’endroit choisi et y copie chaque fiche en .md, à chaque modification.', actif: `Active dans « ${h(i.nom)} ».`, reactiver: `En attente d’autorisation pour « ${h(i.nom)} ».`, erreur: `Échec : ${h(i.erreur)}` }[i.statut]}</p><button id="dos">${i.statut === 'aucun' ? 'Choisir un dossier' : 'Changer de dossier'}</button><p class="aide">Obsidian sert à lire : modifie les fiches dans l’appli, sinon tes changements seront écrasés.</p>` : '<p class="vide">Ce navigateur ne permet pas d’écrire dans un dossier. Utilise Edge sur ton PC.</p>'}</section>
      <section class="carte"><h2>Corbeille</h2>${corbeille.length ? `<ul class="liste">${corbeille.map((n) => `<li class="rang entre" style="padding:8px 0"><span>${h(n.nom)} <small class="aide">${h(n.matiere)}</small></span><button data-rest="${n.id}">Restaurer</button></li>`).join('')}</ul>` : '<p class="vide">La corbeille est vide.</p>'}</section>`;
    brancherAvis();
    $$('[data-r]').forEach((x) => agir(x, 'change', async () => { const v = Math.min(+x.max, Math.max(0, Math.round(+x.value || 0))); x.value = v; await D.reglages({ [x.dataset.r]: v }); dire('Réglage enregistré.'); }));
    agir($('#adapter'), 'change', async (e) => { await D.reglages({ adapter: e.target.checked }); dire('Réglage enregistré.'); });
    agir($('#theme'), 'change', async (e) => { await D.reglages({ theme: e.target.value }); theme(); });
    $$('[data-ex]').forEach((x) => agir(x, 'change', async () => { await D.examen(x.dataset.ex, x.value); dire(x.value ? 'Date d’examen enregistrée.' : 'Date d’examen retirée.'); }));
    clic('#exp', exporter);
    agir($('#imp'), 'change', async (e) => { const f = e.target.files[0]; if (!f) return; const b = await D.fusionner(await f.text()); router(); dire(`Fusion terminée : ${pl(b.ajoutees, 'fiche ajoutée')}, ${pl(b.maj, 'fiche')} mise${b.maj > 1 ? 's' : ''} à jour, ${pl(b.revisions, 'révision ajoutée')}${b.photos ? `, ${pl(b.photos, 'photo ajoutée')}` : ''}.`); });
    clic('#dos', async () => { await D.choisirDossier(); router(); if (i.statut === 'actif') dire('Copie Markdown créée.'); });
    $$('[data-rest]').forEach((b) => agir(b, 'click', async () => { await D.supprimer(b.dataset.rest, false); dire('Fiche restaurée.'); router(); }));
  }

  /* ================= Démarrage ================= */
  let redessiner = null;
  const sombre = matchMedia('(prefers-color-scheme: dark)');
  function theme() { const t = D.etat.reglages.theme; document.documentElement.dataset.theme = t === 'auto' ? (sombre.matches ? 'dark' : 'light') : t; }
  const PAGES = { aujourdhui: pageAujourdhui, seance: pageSeance, notions: pageNotions, fiche: pageFiche, editer: pageEditer, import: pageImport, formulaire: pageFormulaire, progres: pageProgres, reglages: pageReglages };
  let routeAvant = '';
  function router() {
    const [p, id] = location.hash.slice(1).split('/'), page = PAGES[p] ? p : 'aujourdhui';
    redessiner = null;
    const actif = { fiche: 'notions', editer: 'notions', import: 'notions', formulaire: 'notions', seance: 'aujourdhui' }[page] || page;
    nav.innerHTML = '<div class="marque">Ancrage</div>' + MENU.map(([k, t, s]) => `<a href="#${k}" ${k === actif ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${s}</svg>${t}</a>`).join('') + `<button data-calculatrice aria-pressed="${Calculatrice.ouverte()}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14v18H5zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16.5h.01M12 16.5h.01M16 16.5h.01"/></svg>Calculatrice</button>`;
    Calculatrice.contexte(null);
    PAGES[page](id);
    if (routeAvant !== location.hash) { scrollTo(0, 0); if (routeAvant) vue.focus({ preventScroll: true }); }
    routeAvant = location.hash;
  }
  window.addEventListener('beforeunload', (e) => { if (brouillon?.modifie || (seance?.fiche && seance.fiche.k && !seance.fiche.resultat)) e.preventDefault(); });
  window.addEventListener('dossier', () => { if (/^#?(aujourdhui|reglages)?$/.test(location.hash) && !vue.contains(document.activeElement)) router(); });
  let tR; window.addEventListener('resize', () => { clearTimeout(tR); tR = setTimeout(() => redessiner?.(), 150); });
  sombre.addEventListener('change', theme);

  window.addEventListener('base-bloquee', () => { vue.innerHTML = '<h1>Mise à jour en attente</h1><p>Ferme les autres onglets ou fenêtres d’Ancrage : l’appli démarrera ensuite toute seule.</p>'; });
  (async () => {
    try {
      await D.ouvrir();
      if (!D.etat.meta.exemples) { await D.fusionner(JSON.stringify({ format: 'ancrage', version: 1, notions: Exemples(), revisions: [], matieres: [] })); await D.meta('exemples', true); }
      theme();
      window.addEventListener('hashchange', router); router();
      D.verifierDossier();
      if (/^https?:$/.test(location.protocol)) {
        const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
        navigator.serviceWorker?.register('sw.js').catch((e) => console.warn('Mode hors ligne indisponible', e));
      }
    } catch (e) { console.error(e); vue.innerHTML = `<h1>L’appli n’a pas pu démarrer</h1><p>${h(e.message)}</p><p>Vérifie que le navigateur autorise le stockage et que tu n’es pas en navigation privée.</p>`; }
  })();
})();
