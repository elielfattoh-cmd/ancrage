(async () => {
  const out = []; let ko = 0;
  const T = async (nom, f) => { try { await f(); out.push('OK  ' + nom); } catch (e) { ko++; out.push('KO  ' + nom + ' : ' + e.message); } };
  const eg = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`obtenu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)}`); };
  const vrai = (x, m = 'condition fausse') => { if (!x) throw new Error(m); };
  const proche = (a, b, t = 1e-6) => vrai(Math.abs(a - b) <= t, `${a} ≠ ${b}`);
  const J = 864e5, t0 = new Date(2026, 0, 5, 18).getTime();
  const rev = (j, note, parties = []) => ({ id: 'r' + j + '-' + note, notionId: 'x', date: t0 + j * J, note, parties });
  const M = Memoire, X = Exercices, D = Donnees;

  await T('Première révision le lendemain, pour toute importance', () => { for (const i in M.SEUILS) eg(M.joursEntre(t0, M.etat([rev(0, 5)], i, '', t0).due), 1); });
  await T('Les intervalles s’allongent quand tout est réussi', () => {
    const r = [rev(0, 5)], iv = []; let j = 0;
    for (let k = 0; k < 7; k++) { const e = M.etat(r, 'normale', '', t0); iv.push(e.jours); j += e.jours; r.push(rev(j, 5)); }
    out.push('    intervalles (5/5, normale) : ' + iv.join(', ')); vrai(iv.every((x, i) => !i || x > iv[i - 1]));
  });
  await T('Importance : essentielle revient avant secondaire', () => { const r = [rev(0, 5), rev(1, 5), rev(4, 5)]; const f = (i) => M.etat(r, i, '', t0).jours; vrai(f('essentielle') < f('normale') && f('normale') < f('secondaire')); });
  await T('Bachoter le même jour ne renforce presque pas', () => { const a = M.solidite(20, M.retention(20, 0.01), 5, 0), b = M.solidite(20, M.retention(20, 2), 5, 0); vrai(a < 21.5 && b > 40, `${a} ${b}`); });
  await T('Neuf 5/5 puis 0 : retour rapide malgré la moyenne', () => { const r = []; let j = 0; for (let k = 0; k < 9; k++) { r.push(rev(j, 5)); j += k + 1; } const av = M.etat(r, 'normale', '', t0).jours; r.push(rev(j, 0)); const e = M.etat(r, 'normale', '', t0); eg(e.moyenne, 4.5); eg(e.statut, 'fragile'); vrai(e.jours < av / 3, `${e.jours}/${av}`); });
  await T('Une partie ratée fait revenir la fiche plus tôt', () => vrai(M.solidite(20, .9, 4, .2) < M.solidite(20, .9, 4, 0)));
  await T('Comprise : 5 jours différents exigés', () => { eg(M.etat([0, .01, .02, .03, .04].map((x) => rev(x, 5)), 'normale', '', t0).statut, 'encours'); eg(M.etat([0, 1, 2, 3, 4].map((x) => rev(x, 4)), 'normale', '', t0).statut, 'comprise'); eg(M.etat([0, 1, 2, 3, 4].map((x) => rev(x, 3.5)), 'normale', '', t0).statut, 'encours'); });
  await T('Examen : ramenée à la veille', () => { const e = M.etat([rev(0, 5), rev(3, 5), rev(10, 5)], 'secondaire', '2026-01-20', t0 + 10 * J); vrai(e.pourExamen); eg(new Date(e.due).getDate(), 19); });
  await T('File du jour : limites et priorité', () => { const mk = (id, imp, R) => ({ notion: { id, importance: imp, creeLe: 0 }, etat: { nb: 2, R, due: 0, etapes: [{ date: 0 }], derniere: { date: 0 } } }); const f = M.fileDuJour([mk('a', 'secondaire', .1), mk('b', 'essentielle', .9), mk('c', 'essentielle', .5)], { revisions: 2, nouvelles: 3 }); eg(f.revisions.map((x) => x.notion.id), ['c', 'b']); });

  await T('Calcul : priorités, puissances, fonctions', () => { proche(X.evaluer('q*L^2/8', { q: 10, L: 4 }), 20); proche(X.evaluer('-2^2', {}), -4); proche(X.evaluer('2^-1+min(3,1)', {}), 1.5); proche(X.evaluer('sin(rad(30))*2', {}), 1); proche(X.evaluer('8/2/2', {}), 2); });
  await T('Calcul : rien d’autre qu’une formule n’est accepté', () => { for (const s of ['alert(1)', 'constructor', 'a.b', '2+', '__proto__']) { let e; try { X.evaluer(s, {}); } catch (x) { e = x; } vrai(e, s); } });
  await T('Exercice : plages, contraintes, 500 tirages', () => { const ex = { variables: '- L = 4 à 10, pas 0.5, unité m\n- a = 1 à 8, pas 0.5, unité m', calculs: '- d = L - a, unité m, décimales 1', contraintes: '- a < L', resultat: 'd' }; const vus = new Set(); for (let i = 0; i < 500; i++) { const t = X.tirer(ex); vus.add(t.vals.L); vrai(t.vals.a < t.vals.L && t.vals.L >= 4 && t.vals.L <= 10); eg(t.unite, 'm'); } eg(vus.size, 13); });
  await T('Exercice : nombres à la française', () => { const t = X.tirer({ variables: 'a = 100', calculs: 'b = a/8, décimales 2\nc = a*10, décimales 0', contraintes: '', resultat: '' }); eg([t.textes.a, t.textes.b, t.textes.c], ['100', '12,5', '1000']); eg(X.lireNombre('1 250,5'), 1250.5); eg(X.lireNombre('abc'), null); });
  await T('Tolérance de 2 %', () => { vrai(X.estJuste(98.1, 100) && !X.estJuste(97.9, 100) && X.estJuste(-101, -100)); });

  await T('Exemples : 3 fiches valides, sans formule inconnue', () => { const e = Exemples(); eg(e.length, 3); for (const n of e) { eg(Fiches.problemes(n), []); eg(n.questions.length, 5); for (const q of n.questions) for (const s of [n.definition, q.question, q.reponse]) vrai(!Rendu.texte(s).includes('class="inconnu"'), n.nom); } });
  await T('Markdown : aller-retour identique', () => { for (const n of Exemples()) { const m = Fiches.lire(Fiches.ecrire(n))[0], f = (x) => [x.nom, x.matiere, x.importance, x.definition, x.questions.map((q) => [q.type, q.question, q.reponse, q.type === 'exercice' ? q.exercice : 0])]; eg(f(m), f(n)); } });
  await T('Consigne : l’exemple donné à Claude est importable', () => { const s = Fiches.CONSIGNE, l = Fiches.lire('Voici :\n````markdown\n' + s.slice(s.indexOf('---\nnotion'), s.indexOf('MON COURS')) + '````\nBonne révision'); eg(l.length, 1); eg(Fiches.problemes(l[0]), []); });
  await T('Formules : structure MathML', () => { const p = new DOMParser(); for (const s of ['\\frac{a}{b}', '\\sqrt[3]{x^2}', '\\sum_{i=1}^{n} x_i', '\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}', '\\begin{cases}x=1\\\\y=2\\end{cases}', "f'(x)", '\\left(\\frac{1}{2}\\right)^2', '\\int_0^L M\\,dx', '\\frac12', '}{', '\\frac']) vrai(!p.parseFromString(Rendu.mathml(s, true), 'application/xml').querySelector('parsererror'), s); });
  await T('Texte importé : aucun HTML exécuté', () => { const d = document.createElement('div'); d.innerHTML = Rendu.texte('<img src=x onerror=alert(1)> [x](javascript:1) $<script>$ ![a](http://x.fr/a.png)\n~~~svg\n<svg onload="alert(1)"></svg>\n~~~'); eg(d.querySelectorAll('script,svg,[onerror]').length, 0); vrai([...d.querySelectorAll('img')].every((i) => i.src.startsWith('data:'))); });

  indexedDB.deleteDatabase('ancrage-tests'); await D.ouvrir('ancrage-tests');
  await T('Sauvegardes : 3 au plus, la plus ancienne écrasée', async () => { let n = await D.enregistrerNotion({ ...Exemples()[0], id: 'n1', definition: 'v0' }); for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, 3)); n = await D.enregistrerNotion({ ...n, definition: 'v' + i }); } eg(n.sauvegardes.map((s) => s.contenu.definition), ['v4', 'v3', 'v2']); n = await D.enregistrerNotion(n); eg(n.sauvegardes.length, 3); n = await D.restaurer('n1', 2); eg(n.definition, 'v2'); eg(n.sauvegardes[0].contenu.definition, 'v5'); });
  await T('Fusion : conflit, révisions réunies, sans doublon', async () => {
    await D.enregistrerRevision({ id: 'pc1', notionId: 'n1', date: t0, note: 4, parties: [] });
    const d = JSON.parse(D.exporter()), tel = d.notions.find((n) => n.id === 'n1'); tel.definition = 'telephone'; tel.modifieLe = Date.now() + 1000; d.revisions = [d.revisions[0], { id: 'tel1', notionId: 'n1', date: t0 + J, note: 5, parties: [] }];
    let b = await D.fusionner(JSON.stringify(d)); eg([b.revisions, b.maj, b.conflits], [1, 1, 1]);
    const n = D.etat.notions.get('n1'); eg(n.definition, 'telephone'); eg(n.sauvegardes[0].contenu.definition, 'v2'); eg(n.sauvegardes.length, 3); eg(D.revisionsDe('n1').length, 2);
    b = await D.fusionner(JSON.stringify(d)); eg([b.revisions, b.maj, b.ajoutees], [0, 0, 0]);
    const vieux = structuredClone(d); vieux.notions[0].definition = 'ancien'; vieux.notions[0].modifieLe = 5; await D.fusionner(JSON.stringify(vieux)); eg(D.etat.notions.get('n1').definition, 'telephone');
  });
  await T('Fusion : fichier étranger refusé sans dégât', async () => { for (const s of ['{', '{}', '[]', 'null']) { let e; try { await D.fusionner(s); } catch (x) { e = x; } vrai(e, s); } eg(D.notions().length, 1); });
  await T('Corbeille : contenu et historique conservés', async () => { await D.supprimer('n1'); eg(D.notions().length, 0); vrai([...D.arborescence().keys()].some((p) => p.startsWith('corbeille/'))); await D.supprimer('n1', false); eg([D.notions().length, D.revisionsDe('n1').length], [1, 2]); });
  await T('Dossier : noms de fichiers sûrs et schémas séparés', async () => { await D.enregistrerNotion({ ...Exemples()[2], id: 'n2', nom: '../a:b?*', matiere: '..' }); const F = D.arborescence(); const p = [...F.keys()]; vrai(p.every((x) => !/[:*?"<>|]|\.\.\//.test(x) && !x.split('/').includes('..')), p.join()); vrai(p.some((x) => x.endsWith('.svg'))); });
  await T('Tout est relu après réouverture', async () => { await D.ouvrir('ancrage-tests'); eg([D.etat.notions.size, D.etat.revisions.length], [2, 2]); });

  out.push('', ko ? `${ko} ÉCHEC(S)` : 'TOUT EST BON'); document.getElementById('r').textContent = out.join('\n');
})();
