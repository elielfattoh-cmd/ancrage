/* Calculatrice : clavier, écran et applications. Les calculs sont dans moteur.js, l'écriture dans editeur.js. */
(function () {
  'use strict';
  const { h } = Rendu, { calculer, analyser, formater } = Moteur, { Editeur } = Ecriture;
  const VARS = ['x', 'A', 'B', 'C', 'D', 'F', 'M'], ANGLES = { deg: 'Degrés', rad: 'Radians', gon: 'Grades' };
  const FORMATS = { dec: 'Décimal', frac: 'Fraction', sci: 'Scientifique', ing: 'Ingénieur', dms: '° ′ ″' };

  /* ----- Réglages gardés sur l'appareil ----- */
  const CLE = 'ancrage-calculatrice';
  const reg = { unite: 'deg', format: 'dec', reduite: false, vars: Object.fromEntries(VARS.map((v) => [v, 0])) };
  try {
    const r = JSON.parse(localStorage.getItem(CLE)) || {};
    if (Object.hasOwn(ANGLES, r.unite)) reg.unite = r.unite;
    if (Object.hasOwn(FORMATS, r.format)) reg.format = r.format;
    reg.reduite = !!r.reduite;
    if (Number.isFinite(r.m)) reg.vars.M = r.m; // ancienne version
    for (const v of VARS) if (Number.isFinite(r.vars?.[v])) reg.vars[v] = r.vars[v];
  } catch { /* réglages par défaut */ }
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(reg)); } catch { /* sans conséquence */ } };

  /* ----- État ----- */
  const historique = [], eds = new Map(), onglet = {};
  let rep = 0, fini = false, erreur = '', approche = false, rappel = -1, exo = null;
  let app = 'calculs', menu = null, sel = 0, seconde = false, actif = null, champs = [];
  let eqType = 'd2', stType = 'un', stN = 5, trace = { f: 'f', x: null }, zoom = null;
  const ed = (id, defaut = '') => { if (!eds.has(id)) eds.set(id, new Editeur(defaut)); return eds.get(id); };
  const calc = ed('calc');
  const ctx = (plus) => ({ unite: reg.unite, rep, m: reg.vars.M, vars: { ...reg.vars, ...plus } });
  const nb = (x, f = reg.format) => formater(x, f);
  function lire(id, defaut, nom) {
    const e = ed(id); if (e.vide) { if (defaut !== undefined) return defaut; throw new Error(`Remplis ${nom}.`); }
    try { return calculer(e.texte(), ctx()); } catch (x) { throw new Error(`${nom} : ${x.message}`); }
  }
  function fonction(id) { // null si le champ est vide
    const e = ed(id); if (e.vide) return null;
    const c = ctx(), a = analyser(e.texte(), c);
    return (x) => { c.vars.x = x; return a.f(); };
  }

  /* ----- Touches : [dessus, note, action, classe, action avec 2nde] ----- */
  const TOUCHES = [
    [['✕', 'fermer', 'c:fermer', 'nav'], ['⌂', 'accueil', 'c:accueil', 'nav'], ['⇤', 'début', 'c:debut', 'nav'], ['↑', '', 'c:haut', 'nav', '', 'haut'], ['⇥', 'fin', 'c:fin', 'nav'], ['Pg↑', '', 'c:pgh', 'nav', '', 'page précédente ou agrandir']],
    [['☰', 'réglages', 'c:reglages', 'nav'], ['↶', 'retour', 'c:retour', 'nav'], ['←', '', 'c:gauche', 'nav', '', 'gauche'], ['OK', '', 'c:ok', 'egal'], ['→', '', 'c:droite', 'nav', '', 'droite'], ['Pg↓', '', 'c:pgb', 'nav', '', 'page suivante ou réduire']],
    [['2nde', '', 'c:seconde', 'sec'], ['EXO', 'exercice', 'c:exo', 'exo'], ['x =', 'variables', 'c:variables', 'nav'], ['↓', '', 'c:bas', 'nav', '', 'bas'], ['▤', 'catalogue', 'c:catalogue', 'nav'], ['•••', 'outils', 'c:outils', 'nav']],
    [['x', '→', 't:x', '', 'c:ranger'], ['a/b', 'mixte', 's:frac', '', 's:mixte', 'fraction'], ['√', '∛', 's:sqrt', '', 's:cbrt', 'racine carrée'], ['xⁿ', 'logₐ', 's:pow', '', 's:logb', 'puissance'], ['x²', 'log', 's:pow:2', '', 't:log(', 'au carré'], ['eˣ', 'ln', 'e:', '', 't:ln(', 'exponentielle']],
    [[';', 'ⁿ√', 't:;', '', 's:rac', 'séparateur'], ['sin', 'sin⁻¹', 't:sin(', '', 't:asin('], ['cos', 'cos⁻¹', 't:cos(', '', 't:acos('], ['tan', 'tan⁻¹', 't:tan(', '', 't:atan('], ['(', '|x|', 't:(', '', 't:abs(', 'parenthèse ouvrante'], [')', '', 't:)', '', '', 'parenthèse fermante']],
    [['7', 'π', 't:7', 'num', 't:π'], ['8', 'n!', 't:8', 'num', 't:!'], ['9', '%', 't:9', 'num', 't:%'], ['⌫', '', 'c:effacer', 'eff', '', 'effacer'], ['AC', '', 'c:ac', 'eff', '', 'tout effacer']],
    [['4', 'nCr', 't:4', 'num', 't:nCr('], ['5', 'nPr', 't:5', 'num', 't:nPr('], ['6', '', 't:6', 'num'], ['×', '', 't:×', 'op', '', 'multiplié par'], ['÷', '', 't:÷', 'op', '', 'divisé par']],
    [['1', '', 't:1', 'num'], ['2', 'e', 't:2', 'num', 't:e'], ['3', '', 't:3', 'num'], ['+', '° ′ ″', 't:+', 'op', 'c:dms', 'plus'], ['−', '(−)', 't:−', 'op', 't:−', 'moins']],
    [['0', '', 't:0', 'num'], [',', '', 't:,', 'num', '', 'virgule'], ['×10ⁿ', 'Rép', 's:exp', '', 't:Rép', 'fois dix puissance'], ['⇄', 'format', 'c:format', 'nav', '', 'format du résultat'], ['=', '≈', 'c:egal', 'egal', 'c:approx', 'égal']],
  ];
  const SECONDES = new Set(TOUCHES.flat().filter((t) => t[4]));
  const CATALOGUE = [['|x|', 'Valeur absolue', 't:abs('], ['n!', 'Factorielle', 't:!'], ['nCr', 'Combinaisons : nCr(5;2)', 't:nCr('], ['nPr', 'Arrangements : nPr(5;2)', 't:nPr('], ['min', 'Plus petit : min(3;5)', 't:min('], ['max', 'Plus grand : max(3;5)', 't:max('],
    ['sinh', 'Sinus hyperbolique', 't:sinh('], ['cosh', 'Cosinus hyperbolique', 't:cosh('], ['tanh', 'Tangente hyperbolique', 't:tanh('], ['10ˣ', 'Puissance de dix', 'd:'], ['1/x', 'Inverse', 's:pow:−1'], ['x³', 'Cube', 's:pow:3'], ['ⁿ√', 'Racine n-ième', 's:rac'], ['∛', 'Racine cubique', 's:cbrt'], ['logₐ', 'Logarithme de base a', 's:logb'],
    ['ln', 'Logarithme népérien', 't:ln('], ['log', 'Logarithme décimal', 't:log('], ['%', 'Pour cent', 't:%'], ['° ′ ″', 'Degrés, minutes, secondes', 'c:dms'], ['π', 'Pi', 't:π'], ['e', 'Nombre e', 't:e'], ['mixte', 'Nombre et fraction', 's:mixte'], ['Rép', 'Dernier résultat', 't:Rép']];

  /* ----- Petits éléments d'écran ----- */
  const champ = (id, avant = '', vide = '') => `<div class="c-champ${actif === ed(id) ? ' ici' : ''}" data-ed="${id}">${avant ? `<span>${avant}</span>` : ''}<div class="c-math">${ed(id).html(actif === ed(id))}${ed(id).vide && actif !== ed(id) ? `<small>${vide}</small>` : ''}</div></div>`;
  const choix = (nom, L, v) => `<div class="c-choix" role="group">${Object.entries(L).map(([k, t]) => `<button type="button" data-choix="${nom}:${k}" aria-pressed="${k === v}">${t}</button>`).join('')}</div>`;
  const res = (t, v, html) => `<button type="button" class="c-ligne" data-val="${v}" title="Insérer dans le calcul"><span>${t}</span><b>${html ?? nb(v)}</b></button>`;
  const souci = (m) => `<p class="c-erreur">${h(m)}</p>`;
  const essayer = (f) => { try { return f(); } catch (e) { return souci(e.message); } };
  const passe = (i) => `<button type="button" class="c-passe" data-h="${i}" title="Reprendre ce calcul"><span>${Ecriture.mathml(historique[i].ligne)}</span><b>${nb(historique[i].valeur)}</b></button>`;
  const vueDonnees = () => (exo ? `<div class="c-enonce">${exo.enonce || ''}</div>${exo.donnees.length ? `<p class="c-aide">Touche une valeur pour l’insérer.</p><div class="c-choix">${exo.donnees.map((d, i) => `<button type="button" data-d="${i}">${h(d.nom)} = ${h(d.texte)}${d.unite ? ' ' + h(d.unite) : ''}</button>`).join('')}</div>` : ''}`
    : '<p class="c-aide">Aucun exercice en cours. Pendant une séance, l’énoncé et ses valeurs apparaissent ici.</p>');

  /* ----- Applications ----- */
  const EQ = { d2: 'Degré 2', d3: 'Degré 3', s2: '2 inconnues', s3: '3 inconnues' };
  const LIG = ['x', 'y', 'z'];
  function vueEquation() {
    let s = choix('eq', EQ, eqType);
    if (eqType[0] === 'd') {
      const n = +eqType[1], L = 'abcd'.slice(0, n + 1).split('');
      return s + `<p class="c-aide">${n === 2 ? 'ax² + bx + c = 0' : 'ax³ + bx² + cx + d = 0'}</p><div class="c-coefs">${L.map((l) => champ(`${eqType}${l}`, `${l} =`, '0')).join('')}</div>`;
    }
    const n = +eqType[1];
    for (let l = 0; l < n; l++) s += `<div class="c-systeme" style="--n:${n + 1}">${Array.from({ length: n + 1 }, (_, c) => champ(`${eqType}${l}${c}`, c === n ? '=' : '', c === n ? '0' : LIG[c]) + (c < n ? `<i>${LIG[c]}${c < n - 1 ? ' +' : ''}</i>` : '')).join('')}</div>`;
    return s;
  }
  const vueSolutions = () => essayer(() => {
    if (eqType[0] === 'd') {
      const L = 'abcd'.slice(0, +eqType[1] + 1).split('').map((l) => lire(eqType + l, 0, l)), R = Moteur[eqType === 'd2' ? 'degre2' : 'degre3'](...L), reels = R.filter((r) => !r.im);
      const ind = '₁₂₃';
      return (reels.length ? '' : '<p class="c-aide">Aucune solution réelle. Solutions complexes :</p>') + (eqType === 'd2' && L[0] ? `<p class="c-aide">Δ = ${nb(L[1] ** 2 - 4 * L[0] * L[2], 'dec')}${R.length === 1 ? ', solution double' : ''}</p>` : '')
        + R.map((r, i) => (r.im ? `<div class="c-ligne"><span>x${ind[i]}</span><b>${r.re ? nb(r.re) + ' ' : ''}${r.im > 0 ? (r.re ? '+ ' : '') : '− '}${Math.abs(r.im) === 1 ? '' : nb(Math.abs(r.im))}i</b></div>` : res(R.length > 1 ? `x${ind[i]}` : 'x', r.re))).join('');
    }
    const n = +eqType[1], M = Array.from({ length: n }, (_, l) => Array.from({ length: n + 1 }, (_, c) => lire(`${eqType}${l}${c}`, 0, `Ligne ${l + 1}`)));
    return Moteur.systeme(M).map((v, i) => res(LIG[i], v)).join('');
  });
  function vueListe() {
    let s = choix('st', { un: 'Une série', deux: 'Série x, y' }, stType) + `<div class="c-liste"><b></b><b>x</b><b>${stType === 'un' ? 'effectif' : 'y'}</b>`;
    for (let i = 0; i < stN; i++) s += `<i>${i + 1}</i>${champ(`x${i}`)}${champ(`${stType === 'un' ? 'n' : 'y'}${i}`, '', stType === 'un' ? '1' : '')}`;
    return s + '</div><div class="c-choix"><button type="button" data-choix="st+:">Ajouter une ligne</button><button type="button" data-choix="st0:">Effacer les données</button></div>';
  }
  const vueStats = () => essayer(() => {
    const I = Array.from({ length: stN }, (_, i) => i).filter((i) => !ed('x' + i).vide), X = I.map((i) => lire('x' + i, undefined, `x ligne ${i + 1}`));
    if (!I.length) return '<p class="c-aide">Écris tes valeurs dans l’onglet Données.</p>';
    if (stType === 'deux') {
      const r = Moteur.regression(X, I.map((i) => lire('y' + i, undefined, `y ligne ${i + 1}`)));
      return `<p class="c-aide">Droite de tendance : y = ax + b</p>${res('a', r.a)}${res('b', r.b)}${r.r === null ? '' : res('r', r.r) + res('r²', r.r ** 2)}${res('Moyenne x', r.mx)}${res('Moyenne y', r.my)}${res('Nombre de points', r.n)}`;
    }
    const s = Moteur.stats(X, I.map((i) => lire('n' + i, 1, `effectif ligne ${i + 1}`)));
    return res('Moyenne', s.moyenne) + res('Écart-type σ', s.sigma) + (s.s === null ? '' : res('Écart-type s (échantillon)', s.s)) + res('Médiane', s.mediane) + res('1er quartile', s.q1) + res('3e quartile', s.q3) + res('Minimum', s.min) + res('Maximum', s.max) + res('Somme', s.somme) + res('Effectif total', s.n);
  });
  const FG = { f: 'var(--s1)', g: 'var(--s2)' };
  const vueFonctions = (suite) => Object.keys(FG).map((n) => champ(n, `<i class="c-cle" style="background:${FG[n]}"></i>${n}(x) =`, n === 'g' ? 'facultatif' : 'par exemple 10x(6−x)÷2')).join('') + `<div class="c-coefs">${suite}</div>`;
  function bornes() {
    const a = lire('xmin', 0, 'x min'), b = lire('xmax', 10, 'x max'); if (!(b > a)) throw new Error('x max doit être plus grand que x min.');
    return zoom || [a, b];
  }
  /* Graduations rondes : 1, 2 ou 5 fois une puissance de dix. */
  function graduer(a, b, n) { const p = 10 ** Math.floor(Math.log10((b - a) / n)), s = [1, 2, 5, 10].map((k) => k * p).find((k) => (b - a) / k <= n), L = []; for (let i = Math.ceil(a / s - 1e-9); i * s <= b + s * 1e-9; i++) L.push(Number((i * s).toPrecision(12))); return L; }
  let graphe = null;
  const vueGraphe = () => essayer(() => {
    graphe = null;
    const [a, b] = bornes(), F = Object.keys(FG).map((n) => ({ n, f: fonction(n) })).filter((x) => x.f).map((x) => ({ ...x, f: Moteur.sur(x.f) }));
    if (!F.length) return '<p class="c-aide">Écris une fonction dans l’onglet Fonction.</p>';
    const W = Math.max(280, p.clientWidth - 24), H = Math.max(140, Math.min(280, ecran.clientHeight - 62)), N = 360, pts = F.map((x) => Array.from({ length: N + 1 }, (_, i) => x.f(a + (b - a) * i / N)));
    const Y = pts.flat().filter((y) => !Number.isNaN(y)).sort((u, v) => u - v); if (!Y.length) throw new Error('La fonction n’existe pas sur cet intervalle.');
    let [lo, hi] = [Y[Math.floor(Y.length * .03)], Y[Math.ceil(Y.length * .97) - 1]]; const e = hi - lo;
    if (Y[0] > lo - 2 * e - 1e-12) lo = Y[0]; if (Y[Y.length - 1] < hi + 2 * e + 1e-12) hi = Y[Y.length - 1]; // sinon : asymptote, on coupe
    if (lo > 0 && lo < hi * .6) lo = 0; if (hi < 0 && hi > lo * .6) hi = 0;
    if (hi === lo) { const d = Math.abs(hi) || 1; lo -= d; hi += d; }
    const m = (hi - lo) * .07; lo -= m; hi += m;
    const gy = graduer(lo, hi, 5), gx = graduer(a, b, 6), txt = (v) => nb(v, 'dec').replace(/<sup>(.*?)<\/sup>/, '^$1'), g = Math.min(74, 12 + 7 * Math.max(...gy.map((v) => txt(v).length)));
    const X = (x) => g + (x - a) / (b - a) * (W - g - 10), Yp = (y) => 8 + (hi - y) / (hi - lo) * (H - 30);
    if (!F.some((x) => x.n === trace.f)) trace.f = F[0].n;
    if (trace.x === null || trace.x < a || trace.x > b) trace.x = a + (b - a) / 2;
    const courbe = (P) => { let d = '', leve = true; P.forEach((y, i) => { const hors = Number.isNaN(y) || y < lo - (hi - lo) * 3 || y > hi + (hi - lo) * 3; if (hors) { leve = true; return; } d += `${leve ? 'M' : 'L'}${X(a + (b - a) * i / N).toFixed(1)} ${Yp(y).toFixed(1)}`; leve = false; }); return d; };
    graphe = { a, b, X, inv: (px) => a + (px - g) / (W - g - 10) * (b - a), F };
    const t = F.find((x) => x.n === trace.f), ty = t.f(trace.x), E = Moteur.etudier(t.f, a, b), pt = (o) => `x = ${nb(o.x, 'dec')} ; y = ${nb(o.y, 'dec')}`;
    const aller = (nom, o) => `<button type="button" class="c-ligne" data-vers="${o.x}"><span>${nom}</span><b>${pt(o)}</b></button>`;
    const croise = F.length === 2 ? Moteur.etudier((x) => F[0].f(x) - F[1].f(x), a, b)?.zeros || [] : [];
    return `<svg class="c-graphe" viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe de ${F.map((x) => x.n).join(' et ')} entre ${txt(a)} et ${txt(b)}"><clipPath id="c-clip"><rect x="${g}" y="8" width="${W - g - 10}" height="${H - 30}"/></clipPath>
      ${gy.map((v) => `<line class="grille" x1="${g}" x2="${W - 10}" y1="${Yp(v)}" y2="${Yp(v)}"/><text class="axe" x="${g - 5}" y="${Yp(v) + 4}" text-anchor="end">${txt(v)}</text>`).join('')}${gx.map((v) => `<line class="grille" x1="${X(v)}" x2="${X(v)}" y1="8" y2="${H - 22}"/><text class="axe" x="${X(v)}" y="${H - 6}" text-anchor="middle">${txt(v)}</text>`).join('')}
      ${lo < 0 && hi > 0 ? `<line class="c-axe" x1="${g}" x2="${W - 10}" y1="${Yp(0)}" y2="${Yp(0)}"/>` : ''}${a < 0 && b > 0 ? `<line class="c-axe" x1="${X(0)}" x2="${X(0)}" y1="8" y2="${H - 22}"/>` : ''}
      <g clip-path="url(#c-clip)">${F.map((x) => `<path d="${courbe(pts[F.indexOf(x)])}" fill="none" stroke="${FG[x.n]}" stroke-width="2" stroke-linejoin="round"/>`).join('')}<line class="c-trace" x1="${X(trace.x)}" x2="${X(trace.x)}" y1="8" y2="${H - 22}"/>${Number.isNaN(ty) ? '' : `<circle cx="${X(trace.x)}" cy="${Yp(ty)}" r="5" fill="${FG[t.n]}" stroke="var(--carte)" stroke-width="2"/>`}</g></svg>
      <div class="c-choix">${F.map((x) => `<button type="button" data-choix="tr:${x.n}" aria-pressed="${x.n === trace.f}"><i class="c-cle" style="background:${FG[x.n]}"></i>${x.n}</button>`).join('')}<output>x = ${nb(Number(trace.x.toPrecision(6)), 'dec')} ; ${t.n}(x) = ${Number.isNaN(ty) ? 'non défini' : nb(Number(ty.toPrecision(7)), 'dec')}</output></div>
      ${E ? `${aller('Maximum', E.max)}${aller('Minimum', E.min)}${E.zeros.slice(0, 8).map((z) => `<button type="button" class="c-ligne" data-vers="${z}"><span>Zéro</span><b>x = ${nb(z, 'dec')}</b></button>`).join('')}${croise.slice(0, 6).map((z) => aller('f = g', { x: z, y: Number(F[0].f(z).toPrecision(9)) })).join('')}${E.aire === null ? '' : res(`Intégrale de ${txt(a)} à ${txt(b)}`, Number(E.aire.toPrecision(9)))}` : ''}`;
  });
  const vueTable = () => essayer(() => {
    const a = lire('tdeb', 0, 'Début'), b = lire('tfin', 10, 'Fin'), s = lire('tpas', 1, 'Pas');
    if (!(s > 0)) throw new Error('Le pas doit être positif.'); if (b < a) throw new Error('La fin doit être après le début.');
    const n = Math.floor((b - a) / s + 1e-9); if (n > 500) throw new Error('Plus de 500 lignes : augmente le pas.');
    const F = Object.keys(FG).map((k) => ({ k, f: fonction(k) })).filter((x) => x.f); if (!F.length) return '<p class="c-aide">Écris une fonction dans l’onglet Fonction.</p>';
    return `<table class="c-table"><tr><th>x</th>${F.map((x) => `<th>${x.k}(x)</th>`).join('')}</tr>${Array.from({ length: n + 1 }, (_, i) => { const x = Number((a + i * s).toPrecision(12)); return `<tr><td>${nb(x)}</td>${F.map((y) => { const v = Moteur.sur(y.f)(x); return `<td>${Number.isNaN(v) ? '–' : nb(v)}</td>`; }).join('')}</tr>`; }).join('')}</table>`;
  });
  const APPS = {
    calculs: { nom: 'Calculs', icone: '+ −', tabs: ['Calcul', 'Données', 'Utiliser'], vue: [() => {
      const v = !fini && !calc.vide ? (() => { try { return nb(calculer(calc.texte(), ctx())); } catch { return ''; } })() : '';
      return `${historique.slice(-20).map((_, k, L) => passe(historique.length - L.length + k)).slice(0, fini ? -1 : undefined).join('')}<div class="c-champ c-calc" data-ed="calc"><div class="c-math">${calc.html(!fini)}</div></div>
        <output class="c-res${fini ? ' fixe' : ''}">${erreur ? `<span class="c-erreur">${h(erreur)}</span>` : fini ? `${approche ? '≈' : '='} ${nb(rep, approche ? 'dec' : reg.format)}` : v && `= ${v}`}</output>`;
    }, vueDonnees, () => ''] },
    graphique: { nom: 'Graphique', icone: '∿', tabs: ['Fonction', 'Graphe', 'Tableau'], vue: [() => vueFonctions(champ('xmin', 'x min', '0') + champ('xmax', 'x max', '10')), vueGraphe, () => vueTable()] },
    tableau: { nom: 'Tableau', icone: '▦', tabs: ['Fonction', 'Tableau'], vue: [() => vueFonctions(champ('tdeb', 'Début', '0') + champ('tfin', 'Fin', '10') + champ('tpas', 'Pas', '1')), vueTable] },
    equations: { nom: 'Équations', icone: 'x =', tabs: ['Équation', 'Solutions'], vue: [vueEquation, vueSolutions] },
    stats: { nom: 'Statistiques', icone: '▥', tabs: ['Données', 'Résultats'], vue: [vueListe, vueStats] },
    exercice: { nom: 'Exercice', icone: 'EXO', tabs: ['Énoncé', 'Mes calculs'], vue: [vueDonnees, () => historique.map((_, i) => passe(i)).join('') || '<p class="c-aide">Aucun calcul pour le moment.</p>'] },
  };
  const LISTE = Object.keys(APPS);

  /* ----- Panneau ----- */
  const p = document.createElement('section');
  p.id = 'calculatrice'; p.hidden = true; p.setAttribute('aria-label', 'Calculatrice scientifique');
  p.innerHTML = `<div class="c-barre"><button type="button" data-a="c:reglages" id="c-etat"></button><button type="button" data-a="c:reduire" id="c-reduire"></button><button type="button" data-a="c:fermer" aria-label="Fermer la calculatrice">✕</button></div>
    <div id="c-ecran" tabindex="0" role="group" aria-label="Écran de la calculatrice"></div><div class="c-onglets" id="c-onglets"></div>
    <div class="c-clavier">${TOUCHES.map((l, i) => `<div class="c-rang r${i}">${l.map((t, j) => `<div><small class="${t[4] ? 'v' : ''}" aria-hidden="true">${t[1]}</small><button type="button" class="${t[3]}" data-t="${i}.${j}" aria-label="${h(t[5] || (t[4] ? t[0] : t[1] || t[0]))}">${h(t[0])}</button></div>`).join('')}</div>`).join('')}</div>`;
  const ecran = p.querySelector('#c-ecran'), $ = (s) => p.querySelector(s);
  const ong = () => onglet[app] || 0;

  function dessiner(garderDefilement) {
    const y = ecran.scrollTop, a = APPS[app];
    champs = [];
    $('#c-etat').textContent = `${ANGLES[reg.unite]} · ${FORMATS[reg.format]}${seconde ? ' · 2nde' : ''}`; $('#c-etat').setAttribute('aria-label', `Réglages : ${$('#c-etat').textContent}`);
    $('#c-reduire').textContent = reg.reduite ? 'Agrandir' : 'Réduire';
    p.classList.toggle('seconde', seconde); p.classList.toggle('reduite', reg.reduite);
    $('[data-t="2.0"]').setAttribute('aria-pressed', seconde);
    let html;
    if (menu) html = `<h3>${menu.titre}</h3><div class="c-menu">${menu.items.map((x, i) => `<button type="button" data-m="${i}" class="${i === sel ? 'ici' : ''}"><b>${x[0]}</b><span>${x[1]}</span></button>`).join('')}</div>`;
    else if (app === 'accueil') html = `<h3>Accueil</h3><div class="c-apps">${LISTE.map((k, i) => `<button type="button" data-app="${k}" class="${i === sel ? 'ici' : ''}"><b>${APPS[k].icone}</b>${APPS[k].nom}</button>`).join('')}</div>`;
    else {
      html = a.vue[ong()]();
      champs = [...html.matchAll(/data-ed="([^"]+)"/g)].map((m) => m[1]); // dans l'ordre affiché
      if (!champs.length) actif = null; else if (!champs.some((id) => ed(id) === actif)) { actif = ed(champs[0]); html = a.vue[ong()](); }
    }
    ecran.innerHTML = html;
    $('#c-onglets').innerHTML = !menu && a ? a.tabs.map((t, i) => `<button type="button" data-o="${i}" aria-pressed="${i === ong()}">${t}</button>`).join('') : '';
    ecran.scrollTop = garderDefilement ? y : 0;
    if (app === 'calculs' && !ong() && !menu) ecran.scrollTop = 1e6;
    (ecran.querySelector('.curseur, .case.ici') || ecran.querySelector('.ici'))?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    place();
  }
  function place() { document.documentElement.style.setProperty('--calculatrice', p.hidden || !reg.reduite ? '0px' : p.offsetHeight + 'px'); }
  const ouvrirMenu = (titre, items) => { menu = { titre, items }; sel = 0; };
  const allerA = (nom, t) => { app = nom; menu = null; sel = 0; if (t !== undefined) onglet[nom] = t; };

  /* ----- Calcul ----- */
  function egal(approx = false) {
    if (calc.vide) return fini;
    if (!fini) {
      try {
        const v = calculer(calc.texte(), ctx());
        historique.push({ ligne: calc.figer({ Rép: rep, ...reg.vars }), valeur: v, date: Date.now() }); rep = v; fini = true;
      } catch (e) { erreur = e.message; return false; }
    }
    approche = approx; rappel = -1; return true;
  }
  function utiliser() {
    allerA('calculs', 0);
    if (!exo?.champ?.isConnected || exo.champ.disabled) { erreur = 'Aucun exercice n’attend de résultat.'; return; }
    if (!egal()) { if (!erreur) erreur = 'Fais d’abord un calcul.'; return; }
    exo.champ.value = String(Number(rep.toPrecision(8))).replace('.', ','); exo.champ.dispatchEvent(new Event('input', { bubbles: true }));
    const c = exo.champ; if (innerWidth <= 760) ouvrir(false); c.scrollIntoView({ block: 'center' });
  }
  /* Prépare le champ avant d'écrire. Après « = », une opération repart du résultat. */
  function avant(suite) {
    if (!actif) { if (app === 'accueil' || champs.length === 0) allerA('calculs', 0); actif = calc; }
    erreur = '';
    if (actif !== calc) return;
    if (fini) { fini = false; calc.vider(); if (suite) calc.ecrire('Rép'); }
    rappel = -1;
  }
  const SUITE = /^([+−×÷!%]|pow|frac|exp)$/;
  function signe(t) { avant(SUITE.test(t)); if (/^[fg]$|^x|^t/.test(champs.find((id) => ed(id) === actif) || '')) zoom = null;
    if (t === ')' && actif.l.p && actif.l.it.every((x) => !/[()]/.test(x.t || ''))) return actif.droite(); // « ) » fait sortir d'une racine ou d'une fraction
    actif.ecrire(t);
  }
  function structure(k, c) { avant(SUITE.test(k)); actif.structure(k, c); }
  function nombre(v) { // insère une valeur, entre parenthèses si elle est négative
    const s = String(Number(v.toPrecision(12))), [m, e] = s.split('e');
    avant(false);
    const it = actif.l.it[actif.i - 1]; if (it && (/^[\d,)!%]$/.test(it.t) || it.k)) actif.ecrire('×');
    const neg = m[0] === '-'; if (neg || e) actif.ecrire('(');
    for (const c of m) actif.ecrire(c === '.' ? ',' : c === '-' ? '−' : c);
    if (e) { actif.structure('exp', e.replace('+', '').replace('-', '−')); }
    if (neg || e) actif.ecrire(')');
  }
  function dms() {
    avant(false); const L = actif.l.it.slice(0, actif.i).map((x) => x.t), d = Math.max(L.lastIndexOf('°'), L.lastIndexOf('′'), L.lastIndexOf('″'));
    const entre = L.slice(d + 1).every((t) => /^[\d,]$/.test(t || '')); actif.ecrire(d < 0 || !entre || L[d] === '″' ? '°' : L[d] === '°' ? '′' : '″');
  }
  function voisin(s) { const i = champs.findIndex((id) => ed(id) === actif); if (i < 0) return false; const n = champs[i + s]; if (!n) return false; actif = ed(n); actif.fin(); return true; }
  function valider() {
    if (actif === calc || (app === 'calculs' && !ong())) return egal();
    if (champs.length) { if (!voisin(1)) { if (app === 'stats') { stN = Math.min(200, stN + 1); dessiner(); voisin(1); } else onglet[app] = 1; } return true; }
    return true;
  }
  const choisirSel = () => { if (menu) { const f = menu.items[sel][2]; menu = null; f(); } else if (app === 'accueil') allerA(LISTE[sel]); };
  function tracer(pas) { const L = graphe; trace.x = Math.min(L.b, Math.max(L.a, trace.x + pas * (L.b - L.a) / 100)); }
  function zoomer(k) {
    const { a, b } = graphe, c = trace.x, l = (b - a) * k; if (l < 1e-6 || l > 1e9) return;
    zoom = [c - l / 2, c + l / 2].map((v) => Number(v.toPrecision(8)));
  }
  const surGraphe = () => !menu && app === 'graphique' && ong() === 1 && graphe;

  const CMD = {
    fermer: () => ouvrir(false), accueil: () => { app = 'accueil'; menu = null; sel = 0; },
    debut: () => (actif ? (fini = false, actif.debut()) : changerOnglet(-1)), fin: () => (actif ? (fini = false, actif.fin()) : changerOnglet(1)),
    gauche: () => fleche(-1, 0), droite: () => fleche(1, 0), haut: () => fleche(0, -1), bas: () => fleche(0, 1),
    pgh: () => (surGraphe() ? zoomer(.5) : defiler(-1)), pgb: () => (surGraphe() ? zoomer(2) : defiler(1)),
    ok: () => (menu || app === 'accueil' ? choisirSel() : valider()), egal: () => (menu || app === 'accueil' ? choisirSel() : valider()),
    approx: () => { if (app === 'calculs') egal(true); else valider(); },
    retour: () => { if (menu) menu = null; else if (app === 'accueil') allerA('calculs', 0); else if (ong()) onglet[app] = 0; else { app = 'accueil'; sel = 0; } },
    seconde: () => { seconde = !seconde; },
    exo: () => allerA('calculs', 1),
    effacer: () => { if (!actif) return; erreur = ''; fini = false; zoom = null; actif.effacer(); },
    ac: () => { if (menu) { menu = null; return; } if (!actif) { if (app !== 'accueil') onglet[app] = 0; return; } erreur = ''; fini = false; rappel = -1; zoom = null; actif.vider(); },
    dms,
    reduire: () => { reg.reduite = !reg.reduite; garder(); },
    reglages: () => ouvrirMenu('Réglages', [...Object.entries(ANGLES).map(([k, t]) => [k === reg.unite ? '●' : '○', `Angles en ${t.toLowerCase()}`, () => { reg.unite = k; garder(); }]), ['⇄', `Format : ${FORMATS[reg.format].toLowerCase()}`, () => CMD.format()], ['⇕', reg.reduite ? 'Afficher le grand clavier' : 'Réduire le clavier', () => CMD.reduire()]]),
    format: () => ouvrirMenu('Format du résultat', Object.entries(FORMATS).map(([k, t]) => [k === reg.format ? '●' : '○', `${t} : ${formater(rep || 1234.5, k)}`, () => { reg.format = k; approche = false; garder(); }])),
    variables: () => ouvrirMenu('Variables', [...VARS.map((v) => [v, `= ${nb(reg.vars[v])}`, () => signe(v)]), ['→', 'Ranger le dernier résultat', () => CMD.ranger()]]),
    ranger: () => { if (app === 'calculs' && !ong() && !fini && !calc.vide && !egal()) return; ouvrirMenu(`Ranger ${nb(rep)} dans…`, VARS.map((v) => [v, `vaut ${nb(reg.vars[v])}`, () => { reg.vars[v] = rep; garder(); }])); },
    catalogue: () => ouvrirMenu('Catalogue', CATALOGUE.map(([a, b, c]) => [a, b, () => agir(c)])),
    outils: () => ouvrirMenu('Outils', [['⧉', 'Copier le dernier résultat', () => navigator.clipboard?.writeText(String(rep).replace('.', ',')).catch(() => { erreur = 'La copie a été refusée.'; })],
      ['⌫', 'Effacer l’historique des calculs', () => { historique.length = 0; rappel = -1; if (fini) { fini = false; calc.vider(); } }], ['0', 'Remettre les variables à zéro', () => { VARS.forEach((v) => { reg.vars[v] = 0; }); garder(); }], ['⌕', 'Annuler le zoom du graphe', () => { zoom = null; }]]),
  };
  function changerOnglet(s) { const a = APPS[app]; if (a && !menu) choisirOnglet((ong() + s + a.tabs.length) % a.tabs.length); }
  function choisirOnglet(i) { if (app === 'calculs' && i === 2) return utiliser(); onglet[app] = i; actif = null; }
  function defiler(s) { if (menu) { sel = Math.max(0, Math.min(menu.items.length - 1, sel + 5 * s)); return; } const y = ecran.scrollTop + s * ecran.clientHeight * .8; setTimeout(() => { ecran.scrollTop = y; }); }
  function fleche(dx, dy) {
    if (menu) { sel = (sel + dx + dy + menu.items.length) % menu.items.length; return; }
    if (app === 'accueil') { sel = (sel + dx + 3 * dy + 6) % 6; return; }
    if (surGraphe()) { if (dx) tracer(dx); else { const N = graphe.F.map((x) => x.n); trace.f = N[(N.indexOf(trace.f) + 1) % N.length]; } return; }
    if (!actif) { if (dx) changerOnglet(dx); else ecran.scrollBy(0, 60 * dy); return; }
    if (dx) { if (actif === calc && fini) { fini = false; if (dx < 0) calc.fin(); else calc.debut(); return; } if (!(dx < 0 ? actif.gauche() : actif.droite()) && actif !== calc) voisin(dx); return; }
    if (!(actif === calc && fini) && actif.vertical(dy)) return;
    if (actif !== calc) return voisin(dy * (app === 'stats' ? 2 : app === 'equations' && eqType[0] === 's' ? +eqType[1] + 1 : 1)); // même colonne
    const n = (rappel < 0 ? historique.length : rappel) + dy; // rappel d'un ancien calcul
    if (n >= 0 && n < historique.length) { rappel = n; calc.charger(historique[n].ligne); fini = false; erreur = ''; } else if (n >= historique.length) { rappel = -1; fini = false; calc.vider(); }
  }
  function agir(a) {
    const [genre, x, y] = [a[0], ...a.slice(2).split(':')];
    if (genre === 'c') CMD[x]();
    else if (genre === 't') signe(x);
    else if (genre === 's') structure(x, y);
    else if (genre === 'e') { signe('e'); actif.structure('pow'); }
    else if (genre === 'd') { signe('1'); signe('0'); actif.structure('pow'); }
  }
  function appuyer(a, fixe) { if (menu && !/^c:/.test(a)) menu = null; const y = a; agir(y); if (!fixe) seconde = false; if (!p.hidden) dessiner(/^c:(pg|haut|bas)/.test(a) || surGraphe()); }

  p.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  p.addEventListener('click', (e) => {
    const b = e.target.closest('button'), d = b?.dataset, zone = e.target.closest('[data-ed]');
    if (!b) {
      if (zone) { // place le curseur à l'endroit touché
        actif = ed(zone.dataset.ed); if (actif === calc) { fini = false; erreur = ''; }
        const q = e.target.closest('[data-n]'); if (q) { const r = q.getBoundingClientRect(); actif.html(true); actif.placer(+q.dataset.n, e.clientX > r.left + r.width / 2); } else actif.fin();
        dessiner(true);
      }
      ecran.focus({ preventScroll: true }); return;
    }
    if (d.t) { const t = TOUCHES[d.t.split('.')[0]][d.t.split('.')[1]]; appuyer(seconde && t[4] ? t[4] : t[2], t[2] === 'c:seconde'); }
    else if (d.a) appuyer(d.a);
    else {
      if (d.o) choisirOnglet(+d.o);
      else if (d.app) allerA(d.app);
      else if (d.m) { sel = +d.m; choisirSel(); }
      else if (d.h) { allerA('calculs', 0); actif = calc; calc.charger(historique[d.h].ligne); fini = false; erreur = ''; rappel = -1; }
      else if (d.d) { const x = Exercices.lireNombre(exo.donnees[d.d].texte); allerA('calculs', 0); actif = calc; if (x !== null) nombre(x); }
      else if (d.val) { allerA('calculs', 0); actif = calc; nombre(Number(d.val)); }
      else if (d.vers) trace.x = Number(d.vers);
      else if (d.choix) {
        const [k, v] = d.choix.split(':');
        if (k === 'eq') eqType = v; else if (k === 'st') stType = v; else if (k === 'tr') trace.f = v; else if (k === 'st+') stN = Math.min(200, stN + 1); else if (k === 'st0') { for (const id of [...eds.keys()]) if (/^[xyn]\d+$/.test(id)) eds.delete(id); stN = 5; actif = null; }
      }
      if (!p.hidden) dessiner(!!(d.vers || /^(tr|st\+)/.test(d.choix || '')));
    }
    if (!p.hidden) ecran.focus({ preventScroll: true });
  });
  /* Suivre la courbe au doigt ou à la souris. */
  let glisse = false; // la courbe est redessinée pendant le geste : c'est l'écran qui suit le doigt
  const suivre = (e) => {
    if (e.type === 'pointerdown') { glisse = !!e.target.closest('.c-graphe'); if (glisse) ecran.setPointerCapture(e.pointerId); }
    const s = ecran.querySelector('.c-graphe'); if (!glisse || !s || !graphe) return;
    const r = s.getBoundingClientRect(); trace.x = Math.min(graphe.b, Math.max(graphe.a, graphe.inv((e.clientX - r.left) * s.viewBox.baseVal.width / r.width))); dessiner(true); };
  ecran.addEventListener('pointerdown', suivre); ecran.addEventListener('pointermove', suivre);
  for (const t of ['pointerup', 'pointercancel']) ecran.addEventListener(t, () => { glisse = false; });

  /* ----- Clavier de l'ordinateur ----- */
  const DIRECT = { '*': 't:×', '/': 's:frac', '+': 't:+', '-': 't:−', '.': 't:,', ',': 't:,', ';': 't:;', '(': 't:(', ')': 't:)', '!': 't:!', '%': 't:%', '^': 's:pow', '²': 's:pow:2', '°': 'c:dms', Enter: 'c:egal', '=': 'c:egal', Backspace: 'c:effacer', Delete: 'c:ac', ArrowLeft: 'c:gauche', ArrowRight: 'c:droite', ArrowUp: 'c:haut', ArrowDown: 'c:bas', Home: 'c:debut', End: 'c:fin', PageUp: 'c:pgh', PageDown: 'c:pgb' };
  const NOMS = { asin: 't:asin(', acos: 't:acos(', atan: 't:atan(', sin: 't:sin(', cos: 't:cos(', tan: 't:tan(', ln: 't:ln(', log: 't:log(', abs: 't:abs(', sqrt: 's:sqrt', rac: 's:sqrt', pi: 't:π' };
  let avaler = false; // « sin » ouvre déjà la parenthèse : on ignore celle qui est tapée ensuite
  p.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey && !/[²^]/.test(e.key)) return;
    if (e.key === 'Escape') { e.preventDefault(); if (menu) { menu = null; dessiner(true); } else ouvrir(false); return; }
    if (e.target !== ecran) return; // un bouton a le focus : Entrée et Espace l'actionnent
    if (e.key === 'Dead') { e.preventDefault(); return appuyer('s:pow'); } // touche ^ d'un clavier français
    const a = DIRECT[e.key] || (/^\d$/.test(e.key) ? 't:' + e.key : /^[a-zA-Zπ]$/.test(e.key) ? 't:' + e.key : '');
    if (!a) return;
    e.preventDefault();
    const double = avaler && e.key === '('; avaler = false; if (double) return;
    appuyer(a);
    if (/^[a-z]$/.test(e.key) && actif) { // « sin » tapé lettre par lettre devient la fonction
      const L = actif.l.it.slice(0, actif.i).map((x) => x.t || ' '), m = L.join('\u0001').replace(/\u0001/g, '').match(/(asin|acos|atan|sin|cos|tan|ln|log|abs|sqrt|rac|pi)$/);
      if (m && L.slice(-m[0].length).every((t) => t.length === 1)) { for (let i = 0; i < m[0].length; i++) actif.effacer(); appuyer(NOMS[m[0]]); avaler = m[0] !== 'pi'; }
    }
  });

  /* En plein écran sur téléphone, le bouton Retour ferme la calculatrice au lieu de quitter la page. */
  let etape = false;
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => { if (etape) { etape = false; if (!p.hidden) ouvrir(false); } });
  window.addEventListener('hashchange', () => { etape = false; });
  function ouvrir(oui = p.hidden) {
    if (oui && p.hidden && innerWidth <= 760 && !reg.reduite) { history.pushState(null, '', location.href); etape = true; }
    else if (!oui && etape) { etape = false; history.back(); }
    p.hidden = !oui; document.body.classList.toggle('calcule', oui);
    document.querySelectorAll('[data-calculatrice]').forEach((b) => b.setAttribute('aria-pressed', oui));
    if (oui) { menu = null; seconde = false; dessiner(); ecran.focus({ preventScroll: true }); if (reg.reduite && innerWidth <= 760 && exo?.champ?.isConnected) document.querySelector('.enonce')?.scrollIntoView({ block: 'start' }); }
    place();
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-calculatrice]')) ouvrir(); });
  window.addEventListener('resize', () => { if (!p.hidden) dessiner(true); });
  document.body.append(p);

  window.Calculatrice = {
    calculer, analyser, formater, ouvrir, ouverte: () => !p.hidden,
    /* exercice en cours : { donnees: [{ nom, texte, unite }], enonce, champ } ou null */
    contexte: (x) => { exo = x; if (!p.hidden) dessiner(true); },
    depuis: (date) => historique.filter((x) => x.date >= date),
    ecrit: (x) => Ecriture.mathml(x.ligne),
  };
})();
