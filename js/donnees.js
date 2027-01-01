/* Stockage local (IndexedDB), sauvegardes tournantes, transfert entre appareils, copie Markdown sur le PC. */
(function () {
  'use strict';
  const NB_SAUVEGARDES = 3;
  const REGLAGES = { nouvelles: 3, revisions: 15, theme: 'auto', adapter: true };
  const etat = { notions: new Map(), revisions: [], matieres: new Map(), reglages: { ...REGLAGES }, meta: {}, photos: [], calibrage: null };
  let bd, dossier = null;
  const dossierInfo = { possible: 'showDirectoryPicker' in window, statut: 'aucun', nom: '', erreur: '' };

  const req = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  /* Une seule transaction par action : tout est écrit, ou rien. */
  function transaction(magasins, fn) {
    return new Promise((ok, ko) => {
      const t = bd.transaction(magasins, 'readwrite');
      t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('Écriture annulée'));
      fn((m) => t.objectStore(m));
    });
  }

  async function ouvrir(nom = 'ancrage') {
    const r = indexedDB.open(nom, 2);
    r.onupgradeneeded = () => {
      const b = r.result, creer = (n, o) => { if (!b.objectStoreNames.contains(n)) b.createObjectStore(n, o); };
      creer('notions', { keyPath: 'id' }); creer('revisions', { keyPath: 'id' }); creer('matieres', { keyPath: 'nom' }); creer('meta');
      creer('photos', { keyPath: 'id' }); // version 2
    };
    r.onblocked = () => window.dispatchEvent(new Event('base-bloquee'));
    bd = await req(r);
    bd.onversionchange = () => bd.close(); // laisse un autre onglet mettre la base à jour
    const t = bd.transaction(['notions', 'revisions', 'matieres', 'meta', 'photos']);
    const [n, v, m, cles, vals, photos] = await Promise.all([
      req(t.objectStore('notions').getAll()), req(t.objectStore('revisions').getAll()), req(t.objectStore('matieres').getAll()),
      req(t.objectStore('meta').getAllKeys()), req(t.objectStore('meta').getAll()),
      req(t.objectStore('photos').getAllKeys())]); // les images elles-mêmes ne sont lues qu'à la demande
    etat.notions = new Map(n.map((x) => [x.id, completer(x)])); // fiches créées avec une version précédente
    etat.revisions = v; etat.matieres = new Map(m.map((x) => [x.nom, x]));
    etat.meta = Object.fromEntries(cles.map((c, i) => [c, vals[i]]));
    etat.reglages = { ...REGLAGES, ...etat.meta.reglages };
    etat.photos = photos; recalibrer();
    dossier = etat.meta.dossier || null;
    if (dossier) { dossierInfo.nom = dossier.name; dossierInfo.statut = 'reactiver'; }
    navigator.storage?.persist?.().catch(() => {});
  }

  async function meta(cle, valeur) {
    await transaction(['meta'], (m) => m('meta').put(valeur, cle));
    etat.meta[cle] = valeur;
  }
  async function reglages(r) { const x = { ...etat.reglages, ...r }; await meta('reglages', x); etat.reglages = x; recalibrer(); }

  /* ---------- Notions ---------- */
  const completer = (n) => ({ ...n, chapitre: n.chapitre || '', source: n.source || '', formules: n.formules || '', piege: n.piege || '', prerequis: n.prerequis || [] });
  const contenu = (brut) => {
    const { nom, matiere, chapitre, source, importance, definition, formules, piege, prerequis, questions, images } = completer(brut);
    return { nom, matiere, chapitre, source, importance, definition, formules, piege, prerequis, questions, images };
  };
  const empreinte = (n) => JSON.stringify(contenu(n));
  function ajouterSauvegarde(liste, ancienne) {
    const toutes = ancienne ? [{ date: ancienne.modifieLe, contenu: contenu(ancienne) }, ...liste] : liste.slice();
    const vues = new Set();
    return toutes.sort((a, b) => b.date - a.date).filter((s) => { const e = empreinte(s.contenu); return !vues.has(e) && vues.add(e); }).slice(0, NB_SAUVEGARDES);
  }

  async function enregistrerNotion(n) {
    const avant = etat.notions.get(n.id);
    const change = avant && empreinte(avant) !== empreinte(n);
    const x = structuredClone({ ...completer(n), modifieLe: Date.now(), creeLe: avant?.creeLe ?? n.creeLe ?? Date.now(),
      sauvegardes: change ? ajouterSauvegarde(avant.sauvegardes, avant) : (avant?.sauvegardes ?? []) });
    const mat = etat.matieres.has(x.matiere) ? null : { nom: x.matiere, examen: '', modifieLe: 0 };
    await transaction(['notions', 'matieres'], (m) => { m('notions').put(x); if (mat) m('matieres').put(mat); });
    delete x.prerequisNoms;
    etat.notions.set(x.id, x); if (mat) etat.matieres.set(mat.nom, mat);
    planifierDossier();
    return x;
  }
  async function supprimer(id, oui = true) { return enregistrerNotion({ ...etat.notions.get(id), supprimee: oui }); }
  async function restaurer(id, i) {
    const n = etat.notions.get(id);
    return enregistrerNotion({ ...n, ...structuredClone(contenu(n.sauvegardes[i].contenu)) });
  }
  /* photos : [{ cle, data }], enregistrées avec la révision ou pas du tout. */
  async function enregistrerRevision(r, photos = []) {
    const P = photos.map((p) => ({ id: `${r.id}_${p.cle}`, data: p.data }));
    await transaction(['revisions', 'photos'], (m) => { m('revisions').put(r); P.forEach((p) => m('photos').put(p)); });
    etat.revisions.push(r); etat.photos.push(...P.map((p) => p.id)); recalibrer(); planifierDossier();
  }
  const photo = async (id) => (await req(bd.transaction(['photos']).objectStore('photos').get(id)))?.data;
  async function supprimerPhoto(id) {
    await transaction(['photos'], (m) => m('photos').delete(id));
    etat.photos = etat.photos.filter((x) => x !== id); planifierDossier();
  }
  const photosDe = (revision) => etat.photos.filter((x) => x.startsWith(revision.id + '_'));
  function derniereFeuille(notionId, cle) {
    const r = revisionsDe(notionId).sort((a, b) => b.date - a.date).find((x) => etat.photos.includes(`${x.id}_${cle}`));
    return r && { id: `${r.id}_${cle}`, date: r.date, note: r.parties.find((p) => p.cle === cle)?.note };
  }
  function recalibrer() {
    const par = new Map();
    for (const r of etat.revisions) { if (!par.has(r.notionId)) par.set(r.notionId, []); par.get(r.notionId).push(r); }
    etat.calibrage = Memoire.calibrer([...par.values()]);
    Memoire.regler(etat.reglages.adapter ? etat.calibrage.facteur : 1);
  }
  async function examen(nom, date) {
    const m = { nom, examen: date, modifieLe: Date.now() };
    await transaction(['matieres'], (g) => g('matieres').put(m));
    etat.matieres.set(nom, m); planifierDossier();
  }

  const notions = () => [...etat.notions.values()].filter((n) => !n.supprimee);
  const revisionsDe = (id) => etat.revisions.filter((r) => r.notionId === id);
  const etatDe = (n, t) => Memoire.etat(revisionsDe(n.id), n.importance, etat.matieres.get(n.matiere)?.examen, t);
  const avecEtat = () => {
    const par = new Map();
    for (const r of etat.revisions) { if (!par.has(r.notionId)) par.set(r.notionId, []); par.get(r.notionId).push(r); }
    return notions().map((notion) => ({ notion, etat: Memoire.etat(par.get(notion.id) || [], notion.importance, etat.matieres.get(notion.matiere)?.examen) }));
  };

  /* ---------- Transfert ---------- */
  const exporter = (photos) => JSON.stringify({ format: 'ancrage', version: 1, exporteLe: Date.now(), ...(photos ? { photos } : {}),
    notions: [...etat.notions.values()], revisions: etat.revisions, matieres: [...etat.matieres.values()] });

  const exporterTout = async () => exporter(await req(bd.transaction(['photos']).objectStore('photos').getAll()));

  const txt = (x, d = '') => (typeof x === 'string' ? x : d);
  const nb = (x, d) => (Number.isFinite(x) ? x : d);
  const idOk = (x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x);
  const pourcent = (x) => Math.min(100, Math.max(0, nb(x, 0)));
  const TYPES = ['comprehension', 'exercice', 'schema'];
  function nettoyer(n) {
    return { nom: txt(n.nom, 'Sans nom'), matiere: txt(n.matiere) || 'Sans matière', chapitre: txt(n.chapitre), source: txt(n.source),
      importance: Fiches.IMPORTANCES.includes(n.importance) ? n.importance : 'normale', definition: txt(n.definition),
      formules: txt(n.formules), piege: txt(n.piege), prerequis: (Array.isArray(n.prerequis) ? n.prerequis : []).filter(idOk),
      questions: (Array.isArray(n.questions) ? n.questions : []).map((q) => ({ id: idOk(q.id) ? q.id : Fiches.uid(), type: TYPES.includes(q.type) ? q.type : 'comprehension',
        question: txt(q.question), reponse: txt(q.reponse),
        exercice: { variables: txt(q.exercice?.variables), calculs: txt(q.exercice?.calculs), contraintes: txt(q.exercice?.contraintes), resultat: txt(q.exercice?.resultat) },
        ...(q.type === 'schema' ? { schema: { image: idOk(q.schema?.image) ? q.schema.image : '', zones: (Array.isArray(q.schema?.zones) ? q.schema.zones : []).map((z) => ({ x: pourcent(z.x), y: pourcent(z.y), l: pourcent(z.l), h: pourcent(z.h), nom: txt(z.nom) })) } } : {}) })),
      images: (Array.isArray(n.images) ? n.images : []).filter((i) => idOk(i.id) && /^data:image\//.test(i.data)).map((i) => ({ id: i.id, nom: txt(i.nom), data: i.data })) };
  }
  const note = (x) => Math.min(5, Math.max(0, nb(x, 0)));

  async function fusionner(json) {
    let d;
    try { d = JSON.parse(json); } catch { throw new Error("Ce fichier n'est pas une sauvegarde Ancrage lisible."); }
    if (d?.format !== 'ancrage' || d.version !== 1 || !Array.isArray(d.notions) || !Array.isArray(d.revisions)) throw new Error("Ce fichier n'est pas une sauvegarde Ancrage.");
    const bilan = { ajoutees: 0, maj: 0, conflits: 0, revisions: 0, photos: 0 };
    const N = [], V = [], M = [];
    const P = (Array.isArray(d.photos) ? d.photos : []).filter((p) => typeof p?.id === 'string' && typeof p.data === 'string' && /^[\w-]{1,130}$/.test(p.id) && !etat.photos.includes(p.id) && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(p.data)).map((p) => ({ id: p.id, data: p.data }));
    bilan.photos = P.length;
    for (const brut of d.notions) {
      if (!brut || !idOk(brut.id)) continue;
      const r = { id: brut.id, ...nettoyer(brut), creeLe: nb(brut.creeLe, 0), modifieLe: nb(brut.modifieLe, 0), supprimee: !!brut.supprimee,
        sauvegardes: (Array.isArray(brut.sauvegardes) ? brut.sauvegardes : []).filter((s) => s?.contenu).map((s) => ({ date: nb(s.date, 0), contenu: nettoyer(s.contenu) })) };
      const l = etat.notions.get(r.id);
      if (!l) { N.push(r); if (!r.supprimee) bilan.ajoutees++; continue; }
      const gagne = r.modifieLe > l.modifieLe ? r : l, perd = gagne === r ? l : r;
      const pareil = empreinte(l) === empreinte(r);
      const connue = gagne.sauvegardes.some((s) => empreinte(s.contenu) === empreinte(perd));
      const x = { ...gagne, creeLe: Math.min(l.creeLe, r.creeLe),
        sauvegardes: ajouterSauvegarde([...l.sauvegardes, ...r.sauvegardes].filter((s) => empreinte(s.contenu) !== empreinte(gagne)), pareil ? null : perd) };
      if (!pareil && !connue) bilan.conflits++;
      if (gagne === r && (!pareil || !!l.supprimee !== r.supprimee)) bilan.maj++;
      N.push(x);
    }
    const connus = new Set(etat.revisions.map((r) => r.id));
    for (const r of d.revisions) {
      if (!r || !idOk(r.id) || !idOk(r.notionId) || connus.has(r.id) || !Number.isFinite(r.date)) continue;
      connus.add(r.id);
      V.push({ id: r.id, notionId: r.notionId, date: r.date, note: note(r.note),
        parties: (Array.isArray(r.parties) ? r.parties : []).map((p) => ({ cle: txt(p.cle), note: note(p.note), confiance: nb(p.confiance, 0), erreur: txt(p.erreur) })) });
    }
    bilan.revisions = V.length;
    for (const m of Array.isArray(d.matieres) ? d.matieres : []) {
      if (!m || !txt(m.nom)) continue;
      const l = etat.matieres.get(m.nom);
      if (!l || nb(m.modifieLe, 0) > l.modifieLe) M.push({ nom: m.nom, examen: /^\d{4}-\d\d-\d\d$/.test(m.examen) ? m.examen : '', modifieLe: nb(m.modifieLe, 0) });
    }
    for (const n of N) if (!etat.matieres.has(n.matiere) && !M.some((m) => m.nom === n.matiere)) M.push({ nom: n.matiere, examen: '', modifieLe: 0 });
    await transaction(['notions', 'revisions', 'matieres', 'photos'], (g) => {
      P.forEach((x) => g('photos').put(x));
      N.forEach((x) => g('notions').put(x)); V.forEach((x) => g('revisions').put(x)); M.forEach((x) => g('matieres').put(x));
    });
    N.forEach((x) => etat.notions.set(x.id, x)); etat.revisions.push(...V); M.forEach((x) => etat.matieres.set(x.nom, x));
    etat.photos.push(...P.map((x) => x.id)); recalibrer();
    planifierDossier();
    return bilan;
  }

  /* ---------- Copie Markdown dans un dossier du PC ---------- */
  const nomFichier = (s) => s.replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '').slice(0, 80) || 'Sans nom';
  const hacher = (s) => { let a = 5381; for (let i = 0; i < s.length; i++) a = ((a * 33) ^ s.charCodeAt(i)) >>> 0; return s.length + ':' + a; };

  /* Construit la liste complète des fichiers voulus : chemin -> texte ou image. */
  function arborescence() {
    const F = new Map(), pris = new Set();
    const pourObsidian = (n) => {
      let s = Fiches.ecrire(n, liens(n)), k = 0;
      const base = n.id.slice(0, 10);
      const profondeur = n.supprimee ? '../' : n.chapitre ? '../../../' : '../../';
      s = s.replace(/^[ \t]*(~~~|```)svg[ \t]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/gm, (_, f, svg) => { const p = `images/${base}-${++k}.svg`; F.set(p, svg.trim()); return `![Schéma](${profondeur}${p})`; });
      return s.replace(/!\[([^\]]*)\]\(img:([\w-]+)\)/g, (m, alt, id) => {
        const im = n.images.find((x) => x.id === id); if (!im) return m;
        const p = `images/${id}.${(im.data.match(/^data:image\/(\w+)/) || [])[1] === 'png' ? 'png' : 'jpg'}`;
        F.set(p, im.data); return `![${alt}](${profondeur}${p})`;
      });
    };
    // Les noms de fichiers d'abord : les liens entre prérequis en dépendent.
    const places = new Map();
    for (const n of [...etat.notions.values()].sort((a, b) => a.creeLe - b.creeLe || (a.id < b.id ? -1 : 1))) {
      let nom = nomFichier(n.nom);
      const rep = n.supprimee ? 'corbeille' : `notions/${nomFichier(n.matiere)}${n.chapitre ? '/' + nomFichier(n.chapitre) : ''}`;
      if (pris.has(`${rep}/${nom}`.toLowerCase())) nom += ` (${n.id.slice(0, 6)})`;
      pris.add(`${rep}/${nom}`.toLowerCase());
      places.set(n.id, { rep, nom });
    }
    const liens = (n) => (n.prerequis || []).filter((id) => places.has(id)).map((id) => ({ fichier: places.get(id).nom, nom: etat.notions.get(id).nom }));
    for (const n of etat.notions.values()) {
      const { rep, nom } = places.get(n.id);
      F.set(`${rep}/${nom}.md`, pourObsidian(n));
      n.sauvegardes.forEach((s, i) => F.set(`sauvegardes/${nom} (${n.id.slice(0, 6)}) - sauvegarde ${i + 1}.md`, Fiches.ecrire({ ...s.contenu, id: n.id, modifieLe: s.date }, liens(s.contenu))));
    }
    for (const id of etat.photos) F.set(`photos/${id}.jpg`, { photo: id });
    F.set('ancrage-sauvegarde.json', exporter());
    return F;
  }

  let minuterie, enCours = Promise.resolve();
  function planifierDossier() {
    if (!dossier) return;
    clearTimeout(minuterie);
    minuterie = setTimeout(() => copier(), 1200);
  }
  const copier = () => (enCours = enCours.then(copierMaintenant));
  function statut(s, erreur = '') { dossierInfo.statut = s; dossierInfo.erreur = erreur; window.dispatchEvent(new Event('dossier')); }

  async function copierMaintenant() {
    if (!dossier) return;
    try {
      if (await dossier.queryPermission({ mode: 'readwrite' }) !== 'granted') return statut('reactiver');
      const racine = await dossier.getDirectoryHandle('Ancrage', { create: true });
      const rep = async (chemin, create) => { let d = racine; for (const p of chemin) d = await d.getDirectoryHandle(p, { create }); return d; };
      const connus = { ...(etat.meta.fichiers || {}) }, voulus = arborescence();
      for (const [p, c] of voulus) {
        // La date d'export change toujours : on l'ignore pour savoir s'il faut réécrire.
        const e = c.photo ? 'photo' : hacher(p.endsWith('.json') ? c.replace(/"exporteLe":\d+/, '') : c);
        if (connus[p] === e) continue;
        const morceaux = p.split('/'), nom = morceaux.pop();
        const w = await (await (await rep(morceaux, true)).getFileHandle(nom, { create: true })).createWritable();
        const d = c.photo ? await photo(c.photo) : c;
        await w.write(d.startsWith('data:') ? await (await fetch(d)).blob() : d);
        await w.close();
        connus[p] = e;
      }
      // Seuls les fichiers que l'appli a elle-même écrits peuvent être retirés.
      for (const p of Object.keys(connus)) {
        if (voulus.has(p)) continue;
        const morceaux = p.split('/'), nom = morceaux.pop();
        try { await (await rep(morceaux, false)).removeEntry(nom); } catch (e) { if (e.name !== 'NotFoundError') throw e; }
        delete connus[p];
      }
      await meta('fichiers', connus);
      await meta('dernierExport', Date.now());
      statut('actif');
    } catch (e) { statut('erreur', e.message); }
  }
  async function choisirDossier() {
    const d = await window.showDirectoryPicker({ mode: 'readwrite', id: 'ancrage' });
    await meta('dossier', d); await meta('fichiers', {});
    dossier = d; dossierInfo.nom = d.name;
    await copier();
  }
  async function reactiverDossier() {
    if (dossier && await dossier.requestPermission({ mode: 'readwrite' }) === 'granted') { await meta('fichiers', {}); await copier(); }
  }
  async function verifierDossier() { if (dossier) await copier(); }

  window.Donnees = { etat, ouvrir, meta, reglages, enregistrerNotion, supprimer, restaurer, enregistrerRevision, examen, notions, revisionsDe, etatDe,
    avecEtat, exporter, exporterTout, photo, photosDe, supprimerPhoto, derniereFeuille, fusionner, arborescence, dossierInfo, choisirDossier, reactiverDossier, verifierDossier };
})();
