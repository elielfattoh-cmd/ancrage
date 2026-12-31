/* Stockage local (IndexedDB), sauvegardes tournantes, transfert entre appareils, copie Markdown sur le PC. */
(function () {
  'use strict';
  const NB_SAUVEGARDES = 3;
  const REGLAGES = { nouvelles: 3, revisions: 15, theme: 'auto' };
  const etat = { notions: new Map(), revisions: [], matieres: new Map(), reglages: { ...REGLAGES }, meta: {} };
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
    const r = indexedDB.open(nom, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('notions', { keyPath: 'id' });
      r.result.createObjectStore('revisions', { keyPath: 'id' });
      r.result.createObjectStore('matieres', { keyPath: 'nom' });
      r.result.createObjectStore('meta');
    };
    bd = await req(r);
    const t = bd.transaction(['notions', 'revisions', 'matieres', 'meta']);
    const [n, v, m, cles, vals] = await Promise.all([
      req(t.objectStore('notions').getAll()), req(t.objectStore('revisions').getAll()), req(t.objectStore('matieres').getAll()),
      req(t.objectStore('meta').getAllKeys()), req(t.objectStore('meta').getAll())]);
    etat.notions = new Map(n.map((x) => [x.id, x]));
    etat.revisions = v; etat.matieres = new Map(m.map((x) => [x.nom, x]));
    etat.meta = Object.fromEntries(cles.map((c, i) => [c, vals[i]]));
    etat.reglages = { ...REGLAGES, ...etat.meta.reglages };
    dossier = etat.meta.dossier || null;
    if (dossier) { dossierInfo.nom = dossier.name; dossierInfo.statut = 'reactiver'; }
    navigator.storage?.persist?.().catch(() => {});
  }

  async function meta(cle, valeur) {
    await transaction(['meta'], (m) => m('meta').put(valeur, cle));
    etat.meta[cle] = valeur;
  }
  async function reglages(r) { const x = { ...etat.reglages, ...r }; await meta('reglages', x); etat.reglages = x; }

  /* ---------- Notions ---------- */
  const contenu = ({ nom, matiere, importance, definition, questions, images }) => ({ nom, matiere, importance, definition, questions, images });
  const empreinte = (n) => JSON.stringify(contenu(n));
  function ajouterSauvegarde(liste, ancienne) {
    const toutes = ancienne ? [{ date: ancienne.modifieLe, contenu: contenu(ancienne) }, ...liste] : liste.slice();
    const vues = new Set();
    return toutes.sort((a, b) => b.date - a.date).filter((s) => { const e = empreinte(s.contenu); return !vues.has(e) && vues.add(e); }).slice(0, NB_SAUVEGARDES);
  }

  async function enregistrerNotion(n) {
    const avant = etat.notions.get(n.id);
    const change = avant && empreinte(avant) !== empreinte(n);
    const x = structuredClone({ ...n, modifieLe: Date.now(), creeLe: avant?.creeLe ?? n.creeLe ?? Date.now(),
      sauvegardes: change ? ajouterSauvegarde(avant.sauvegardes, avant) : (avant?.sauvegardes ?? []) });
    const mat = etat.matieres.has(x.matiere) ? null : { nom: x.matiere, examen: '', modifieLe: 0 };
    await transaction(['notions', 'matieres'], (m) => { m('notions').put(x); if (mat) m('matieres').put(mat); });
    etat.notions.set(x.id, x); if (mat) etat.matieres.set(mat.nom, mat);
    planifierDossier();
    return x;
  }
  async function supprimer(id, oui = true) { return enregistrerNotion({ ...etat.notions.get(id), supprimee: oui }); }
  async function restaurer(id, i) {
    const n = etat.notions.get(id);
    return enregistrerNotion({ ...n, ...structuredClone(n.sauvegardes[i].contenu) });
  }
  async function enregistrerRevision(r) {
    await transaction(['revisions'], (m) => m('revisions').put(r));
    etat.revisions.push(r); planifierDossier();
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
  const exporter = () => JSON.stringify({ format: 'ancrage', version: 1, exporteLe: Date.now(),
    notions: [...etat.notions.values()], revisions: etat.revisions, matieres: [...etat.matieres.values()] });

  const txt = (x, d = '') => (typeof x === 'string' ? x : d);
  const nb = (x, d) => (Number.isFinite(x) ? x : d);
  const idOk = (x) => typeof x === 'string' && /^[\w-]{1,64}$/.test(x);
  function nettoyer(n) {
    return { nom: txt(n.nom, 'Sans nom'), matiere: txt(n.matiere) || 'Sans matière',
      importance: Fiches.IMPORTANCES.includes(n.importance) ? n.importance : 'normale', definition: txt(n.definition),
      questions: (Array.isArray(n.questions) ? n.questions : []).map((q) => ({ id: idOk(q.id) ? q.id : Fiches.uid(), type: q.type === 'exercice' ? 'exercice' : 'comprehension',
        question: txt(q.question), reponse: txt(q.reponse),
        exercice: { variables: txt(q.exercice?.variables), calculs: txt(q.exercice?.calculs), contraintes: txt(q.exercice?.contraintes), resultat: txt(q.exercice?.resultat) } })),
      images: (Array.isArray(n.images) ? n.images : []).filter((i) => idOk(i.id) && /^data:image\//.test(i.data)).map((i) => ({ id: i.id, nom: txt(i.nom), data: i.data })) };
  }
  const note = (x) => Math.min(5, Math.max(0, nb(x, 0)));

  async function fusionner(json) {
    let d;
    try { d = JSON.parse(json); } catch { throw new Error("Ce fichier n'est pas une sauvegarde Ancrage lisible."); }
    if (d?.format !== 'ancrage' || d.version !== 1 || !Array.isArray(d.notions) || !Array.isArray(d.revisions)) throw new Error("Ce fichier n'est pas une sauvegarde Ancrage.");
    const bilan = { ajoutees: 0, maj: 0, conflits: 0, revisions: 0 };
    const N = [], V = [], M = [];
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
    await transaction(['notions', 'revisions', 'matieres'], (g) => {
      N.forEach((x) => g('notions').put(x)); V.forEach((x) => g('revisions').put(x)); M.forEach((x) => g('matieres').put(x));
    });
    N.forEach((x) => etat.notions.set(x.id, x)); etat.revisions.push(...V); M.forEach((x) => etat.matieres.set(x.nom, x));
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
      let s = Fiches.ecrire(n), k = 0;
      const base = n.id.slice(0, 10);
      const profondeur = n.supprimee ? '../' : '../../';
      s = s.replace(/^[ \t]*(~~~|```)svg[ \t]*\n([\s\S]*?)\n[ \t]*\1[ \t]*$/gm, (_, f, svg) => { const p = `images/${base}-${++k}.svg`; F.set(p, svg.trim()); return `![Schéma](${profondeur}${p})`; });
      return s.replace(/!\[([^\]]*)\]\(img:([\w-]+)\)/g, (m, alt, id) => {
        const im = n.images.find((x) => x.id === id); if (!im) return m;
        const p = `images/${id}.${(im.data.match(/^data:image\/(\w+)/) || [])[1] === 'png' ? 'png' : 'jpg'}`;
        F.set(p, im.data); return `![${alt}](${profondeur}${p})`;
      });
    };
    for (const n of [...etat.notions.values()].sort((a, b) => a.creeLe - b.creeLe || (a.id < b.id ? -1 : 1))) {
      let nom = nomFichier(n.nom);
      const rep = n.supprimee ? 'corbeille' : `notions/${nomFichier(n.matiere)}`;
      if (pris.has(`${rep}/${nom}`.toLowerCase())) nom += ` (${n.id.slice(0, 6)})`;
      pris.add(`${rep}/${nom}`.toLowerCase());
      F.set(`${rep}/${nom}.md`, pourObsidian(n));
      n.sauvegardes.forEach((s, i) => F.set(`sauvegardes/${nom} (${n.id.slice(0, 6)}) - sauvegarde ${i + 1}.md`, Fiches.ecrire({ ...s.contenu, id: n.id, modifieLe: s.date })));
    }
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
        const e = hacher(p.endsWith('.json') ? c.replace(/"exporteLe":\d+/, '') : c);
        if (connus[p] === e) continue;
        const morceaux = p.split('/'), nom = morceaux.pop();
        const w = await (await (await rep(morceaux, true)).getFileHandle(nom, { create: true })).createWritable();
        await w.write(c.startsWith('data:') ? await (await fetch(c)).blob() : c);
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
    avecEtat, exporter, fusionner, arborescence, dossierInfo, choisirDossier, reactiverDossier, verifierDossier };
})();
