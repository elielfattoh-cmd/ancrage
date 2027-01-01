/* Calculatrice scientifique. Le calcul est affiché comme sur papier : on voit comment il est compris.
   Aucun code n'est exécuté : l'expression passe par un analyseur dédié. */
(function () {
  'use strict';
  const { h, mathml } = Rendu;
  const PAR_TOUR = { deg: 360, rad: 2 * Math.PI, gon: 400 };
  const erreur = (m) => { throw new Error(m); };
  const net = (x) => (Math.abs(x) < 1e-15 ? 0 : x); // sin(180°) vaut 0, pas 1,2E-16
  const entier = (x, m = 'un entier positif') => (Number.isInteger(x) && x >= 0 ? x : erreur(`Il faut ${m}.`));
  const fact = (n) => { entier(n, 'un entier positif avant « ! »'); if (n > 170) erreur('Nombre trop grand.'); let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
  const arrangements = (n, k) => { entier(n); entier(k); let r = 1; for (let i = 0; i < k; i++) r *= n - i; return r; };
  const trigo = (f) => (x, u) => { const t = PAR_TOUR[u]; return net(f((u === 'rad' ? x : (x % t) / t * 2 * Math.PI))); };
  const arc = (f) => (x, u) => f(x) / (2 * Math.PI) * PAR_TOUR[u];
  const sin = trigo(Math.sin), cos = trigo(Math.cos);
  const un = (f) => (x) => f(x);
  const FONCTIONS = {
    sin, cos, tan: (x, u) => { const c = cos(x, u); return c === 0 ? erreur('La tangente n’existe pas pour cet angle.') : net(sin(x, u) / c); },
    asin: arc(Math.asin), acos: arc(Math.acos), atan: arc(Math.atan), sinh: un(Math.sinh), cosh: un(Math.cosh), tanh: un(Math.tanh),
    ln: un(Math.log), log: un(Math.log10), exp: un(Math.exp), abs: un(Math.abs), sqrt: un(Math.sqrt), cbrt: un(Math.cbrt),
  };
  const PLUSIEURS = { min: Math.min, max: Math.max, nCr: (n, k) => (k > n ? 0 : Math.round(arrangements(n, k) / fact(k))), nPr: arrangements };
  const ALIAS = { racine: 'sqrt', '√': 'sqrt', '∛': 'cbrt', arcsin: 'asin', arccos: 'acos', arctan: 'atan' };
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', NOM = '[\\p{L}_][\\p{L}\\d_]*';

  /* Renvoie { l : LaTeX, f : () => valeur }. ctx : { unite, rep, m }. */
  function analyser(texte, ctx) {
    const t = texte.replace(/(\d)[\s\u202f\u00a0]+(?=\d{3}(?!\d))/g, '$1').replace(/,/g, '.').replace(/[×∗·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
      .replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => `^(${[...s].map((c) => (c === '⁻' ? '-' : SUP.indexOf(c))).join('')})`);
    const J = t.match(new RegExp(`(?:\\d+\\.?\\d*|\\.\\d+)(?:E[+-]?\\d+)?|[√∛]|${NOM}|\\S`, 'gu')) || [];
    let i = 0;
    const voir = () => J[i];
    const nombre = (j) => /^\.?\d/.test(j || '');
    const debut = (j) => j !== undefined && (j === '(' || /^[\p{L}_√∛]/u.test(j));
    const par = (x) => (x.dans ? x : { ...x, l: `\\left(${x.l}\\right)`, dans: x.l });
    const nu = (x) => x.dans ?? x.l;
    const fermer = () => { if (voir() === ')') i++; else if (voir() !== undefined) erreur(`« ${voir()} » inattendu.`); }; // parenthèse finale facultative
    const proche0 = (r, a, b) => (Math.abs(r) < 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : r);
    function somme() {
      let g = produit();
      while (voir() === '+' || voir() === '-') {
        const s = J[i++], a = g, b = produit();
        g = { l: `${a.l}${s}${b.l}`, f: () => { const x = a.f(), y = b.f(); return proche0(s === '+' ? x + y : x - y, x, y); } };
      }
      return g;
    }
    function produit() {
      let g = signe();
      while (voir() === '*' || voir() === '/') {
        const s = J[i++], a = g, b = signe();
        g = s === '*' ? { l: `${a.l}\\times ${b.l}`, f: () => a.f() * b.f() }
          : { l: `\\frac{${nu(a)}}{${nu(b)}}`, f: () => { const y = b.f(); return y === 0 ? erreur('Division par zéro.') : a.f() / y; } };
      }
      return g;
    }
    function signe() {
      if (voir() === '-') { i++; const a = signe(); return { l: `-${a.l}`, f: () => -a.f() }; }
      if (voir() === '+') { i++; return signe(); }
      // 1/2π se lit 1/(2π) : la multiplication sans signe passe avant la division.
      let g = puissance();
      while (debut(voir())) { const a = g, b = puissance(); g = { l: `${a.l}\\,${b.l}`, f: () => a.f() * b.f() }; }
      if (nombre(voir())) erreur(`Il manque une opération avant « ${voir().replace('.', ',')} ».`);
      return g;
    }
    function puissance() {
      const a = suffixe();
      if (voir() !== '^') return a;
      i++;
      const moins = voir() === '-' && ++i, b = puissance();
      return { l: `{${a.l}}^{${moins ? '-' : ''}${nu(b)}}`, f: () => { const x = a.f(), y = moins ? -b.f() : b.f(); if (x === 0 && y < 0) erreur('Division par zéro.'); return x ** y; } };
    }
    function suffixe() {
      let g = atome();
      for (;;) {
        const a = g;
        if (voir() === '!') { i++; g = { l: `${a.l}!`, f: () => fact(a.f()) }; } else if (voir() === '%') { i++; g = { l: `${a.l}\\%`, f: () => a.f() / 100 }; } else return g;
      }
    }
    function atome() {
      const j = J[i++];
      if (j === undefined) erreur('Calcul incomplet.');
      if (nombre(j)) {
        const [m, e] = j.split('E'), l = m.replace(/^\./, '0.').replace(/\.$/, '').replace('.', ',');
        return { l: e === undefined ? l : `${l}\\times 10^{${+e}}`, f: () => Number(j) };
      }
      if (j === '(') { const a = somme(); fermer(); return par({ l: a.l, f: a.f }); }
      const nom = Object.hasOwn(ALIAS, j) ? ALIAS[j] : j;
      if (Object.hasOwn(FONCTIONS, nom)) {
        let a;
        if (voir() === '(') { i++; a = somme(); fermer(); } else if (/^[√∛]$/.test(j)) a = suffixe(); else erreur(`Mets une parenthèse après « ${j} ».`);
        const f = () => FONCTIONS[nom](a.f(), ctx.unite), l = nu(a);
        return { f, l: nom === 'sqrt' ? `\\sqrt{${l}}` : nom === 'cbrt' ? `\\sqrt[3]{${l}}` : nom === 'abs' ? `\\left|${l}\\right|` : `\\text{${nom}}\\left(${l}\\right)` };
      }
      if (Object.hasOwn(PLUSIEURS, nom)) {
        if (J[i++] !== '(') erreur(`Mets une parenthèse après « ${j} ».`);
        const a = [somme()];
        while (voir() === ';') { i++; a.push(somme()); }
        fermer();
        if (nom[0] === 'n' && a.length !== 2) erreur(`Écris ${nom}(5;2).`);
        return { l: `\\text{${nom}}\\left(${a.map((x) => x.l).join(' ; ')}\\right)`, f: () => PLUSIEURS[nom](...a.map((x) => x.f())) };
      }
      if (j === 'π' || j === 'pi') return { l: '\\pi', f: () => Math.PI };
      if (j === 'e') return { l: 'e', f: () => Math.E };
      if (/^(Rép|Rep|Ans)$/i.test(j)) return { l: '\\text{Rép}', f: () => ctx.rep };
      if (j === 'M') return { l: '\\text{M}', f: () => ctx.m };
      return erreur(/^[\p{L}_]/u.test(j) ? `« ${j} » est inconnu.` : 'Calcul incomplet.');
    }
    const r = somme();
    if (i < J.length) erreur(J[i] === ')' ? 'Une parenthèse fermante est en trop.' : `« ${J[i]} » inattendu.`);
    return r;
  }
  function calculer(texte, ctx = {}) {
    const v = analyser(texte, { unite: 'deg', rep: 0, m: 0, ...ctx }).f();
    if (Number.isNaN(v)) erreur('Ce calcul n’a pas de résultat réel.');
    if (!Number.isFinite(v)) erreur('Nombre trop grand ou infini.');
    return v === 0 ? 0 : v;
  }

  /* ----- Affichage du résultat ----- */
  const fr = (x) => Number(x.toPrecision(10)).toLocaleString('fr-FR', { maximumFractionDigits: 14 }).replace('-', '−');
  function puissance10(x, pas) {
    let [m, e] = x.toExponential(9).split('e').map(Number);
    const r = ((e % pas) + pas) % pas; m *= 10 ** r; e -= r;
    return fr(m) + (e ? ` × 10<sup>${String(e).replace('-', '−')}</sup>` : '');
  }
  function fraction(x) {
    let [p0, q0, p1, q1, r] = [0, 1, 1, 0, Math.abs(x)];
    for (let k = 0; k < 20; k++) {
      const a = Math.floor(r); [p0, q0, p1, q1] = [p1, q1, a * p1 + p0, a * q1 + q0];
      if (q1 > 9999) return null;
      if (Math.abs(Math.abs(x) - p1 / q1) < 1e-12 * Math.max(1, Math.abs(x))) return q1 === 1 ? null : `${x < 0 ? '−' : ''}${p1}/${q1}`;
      r = 1 / (r - a);
    }
    return null;
  }
  function formater(x, format = 'dec') {
    if (x === 0) return '0';
    if (format === 'frac') { const f = fraction(x); if (f) return f; }
    if (format === 'sci') return puissance10(x, 1);
    if (format === 'ing') return puissance10(x, 3);
    return Math.abs(x) >= 1e10 || Math.abs(x) < 1e-4 ? puissance10(x, 1) : fr(x);
  }

  /* ----- Panneau ----- */
  const T = (vue, t = vue, nom = vue, c = '') => ({ vue, t, nom, c });
  const PLUS = [T('sin⁻¹', 'asin(', 'arc sinus'), T('cos⁻¹', 'acos(', 'arc cosinus'), T('tan⁻¹', 'atan(', 'arc tangente'), T('eˣ', 'e^(', 'exponentielle'), T('10ˣ', '10^(', 'puissance de dix'), T('∛', '∛(', 'racine cubique'),
    T('sinh', 'sinh('), T('cosh', 'cosh('), T('tanh', 'tanh('), T('|x|', 'abs(', 'valeur absolue'), T('n!', '!', 'factorielle'), T('e', 'e', 'nombre e'),
    T('nCr', 'nCr(', 'combinaisons'), T('nPr', 'nPr(', 'arrangements'), T('min', 'min('), T('max', 'max('), T(';', ';', 'séparateur'), T('%', '%', 'pour cent')];
  const BASE = [T('sin', 'sin('), T('cos', 'cos('), T('tan', 'tan('), T('ln', 'ln('), T('log', 'log('), T('√', '√(', 'racine carrée'),
    T('x²', '²', 'au carré'), T('xʸ', '^', 'puissance'), T('1/x', '⁻¹', 'inverse'), T('π', 'π', 'pi'), T('('), T(')'),
    T('7'), T('8'), T('9'), T('÷', '÷', 'divisé par', 'op'), T('⌫', '', 'effacer un caractère', 'eff'), T('AC', '', 'tout effacer', 'ac'),
    T('4'), T('5'), T('6'), T('×', '×', 'multiplié par', 'op'), T('×10ⁿ', 'E', 'fois dix puissance'), T('Rép', 'Rép', 'dernier résultat'),
    T('1'), T('2'), T('3'), T('−', '−', 'moins', 'op'), T('→M', '', 'mettre le résultat en mémoire', 'sto'), T('M', 'M', 'mémoire'),
    T('0'), T(',', ',', 'virgule'), T('+', '+', 'plus', 'op'), T('=', '', 'égal', 'egal')];
  const CLE = 'ancrage-calculatrice';
  const reg = { unite: 'deg', format: 'dec', plus: false, m: 0 };
  try { const r = JSON.parse(localStorage.getItem(CLE)) || {}; if (Object.hasOwn(PAR_TOUR, r.unite)) reg.unite = r.unite; if (['dec', 'frac', 'sci', 'ing'].includes(r.format)) reg.format = r.format; reg.plus = !!r.plus; if (Number.isFinite(r.m)) reg.m = r.m; } catch { /* réglages par défaut */ }
  const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(reg)); } catch { /* sans conséquence */ } };
  const historique = [];
  let rep = 0, fini = false, exo = null;

  const p = document.createElement('section');
  p.id = 'calculatrice'; p.hidden = true; p.setAttribute('aria-label', 'Calculatrice scientifique');
  const option = (v, t, c) => `<option value="${v}" ${v === c ? 'selected' : ''}>${t}</option>`;
  const touche = (x, g, i) => `<button type="button" data-t="${g}.${i}" class="${x.c || (/^[\d,]$/.test(x.t) ? 'num' : '')}" aria-label="${h(x.nom)}">${h(x.vue)}</button>`;
  p.innerHTML = `<div class="c-tete"><select id="c-unite" aria-label="Unité des angles">${option('deg', 'Degrés', reg.unite)}${option('rad', 'Radians', reg.unite)}${option('gon', 'Grades', reg.unite)}</select>
    <select id="c-format" aria-label="Format du résultat">${option('dec', 'Décimal', reg.format)}${option('frac', 'Fraction', reg.format)}${option('sci', 'Scientifique', reg.format)}${option('ing', 'Ingénieur', reg.format)}</select>
    <button type="button" id="c-plus" aria-pressed="${reg.plus}">Plus</button><button type="button" id="c-fermer" aria-label="Fermer la calculatrice">✕</button></div>
    <div class="c-passe" id="c-passe"></div><div class="c-vue" id="c-vue" aria-hidden="true"></div>
    <input id="c-saisie" inputmode="none" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Calcul" placeholder="Écris ton calcul">
    <div class="c-ligne"><button type="button" class="principal" id="c-utiliser" data-utiliser hidden>Utiliser ce résultat</button><output class="c-res" id="c-res" for="c-saisie"></output></div><div class="c-exo" id="c-exo"></div>
    <div class="c-touches" id="c-autres" ${reg.plus ? '' : 'hidden'}>${PLUS.map((x, i) => touche(x, 'p', i)).join('')}</div><div class="c-touches">${BASE.map((x, i) => touche(x, 'b', i)).join('')}</div>`;
  p.classList.toggle('plus', reg.plus);
  const $ = (id) => p.querySelector('#c-' + id), saisie = $('saisie');
  const ctx = () => ({ unite: reg.unite, rep, m: reg.m });

  function maj() {
    const t = saisie.value.trim(), res = $('res');
    res.className = 'c-res';
    try { $('vue').innerHTML = t ? mathml(analyser(t, ctx()).l, false) : ''; } catch { /* calcul en cours d'écriture : on garde le dernier affichage */ if (!t) $('vue').innerHTML = ''; }
    try { res.innerHTML = t ? '= ' + formater(calculer(t, ctx()), reg.format) : ''; } catch { res.innerHTML = ''; }
  }
  function majExo() {
    const utilisable = exo && exo.champ?.isConnected && !exo.champ.disabled;
    $('exo').innerHTML = utilisable ? `${exo.donnees.map((d, i) => `<button type="button" data-d="${i}">${h(d.nom)} = ${h(d.texte)}${d.unite ? ' ' + h(d.unite) : ''}</button>`).join('')}` : '';
    $('utiliser').hidden = !utilisable;
    place();
  }
  function majPasse() {
    $('passe').innerHTML = historique.slice(-20).map((x) => `<button type="button" data-h="${historique.indexOf(x)}" title="Reprendre ce calcul">${h(x.calcul)} = <b>${formater(x.valeur, reg.format)}</b></button>`).join('');
    $('passe').scrollTop = 1e6;
  }
  function egal() {
    const t = saisie.value.trim(); if (!t) return false;
    if (fini) return true;
    try {
      const v = calculer(t, ctx());
      // Rép et M sont remplacés dans l'historique : le calcul reste juste si on le reprend plus tard.
      const fige = (x) => `(${String(Number(x.toPrecision(12))).replace('e', 'E').replace('E+', 'E').replace('.', ',')})`;
      const calcul = (t + ')'.repeat(Math.max(0, t.split('(').length - t.split(')').length))).replace(/Rép/g, () => fige(rep)).replace(/(?<![\p{L}])M(?![\p{L}])/gu, () => fige(reg.m));
      historique.push({ calcul, valeur: v, date: Date.now() }); rep = v; fini = true; majPasse();
      $('res').className = 'c-res fixe'; $('res').innerHTML = '= ' + formater(v, reg.format);
      return true;
    } catch (e) { $('res').className = 'c-res erreur'; $('res').textContent = e.message; return false; }
  }
  /* Après « = », une opération repart du résultat ; un nombre commence un nouveau calcul. */
  const SUITE = /^[+\-−×*÷/^²³⁻!%E]/;
  function reprendre(t) { if (!fini) return; fini = false; saisie.value = SUITE.test(t) ? 'Rép' : ''; saisie.setSelectionRange(9, 9); }
  function ecrire(t) {
    if (t === 'E' && fini) t = '×10^';
    reprendre(t);
    const a = saisie.selectionStart, b = saisie.selectionEnd;
    saisie.setRangeText(t, a, b, 'end'); saisie.scrollLeft = 1e6; maj();
  }
  function actionner(c) {
    if (c === 'egal') egal();
    else if (c === 'ac') { saisie.value = ''; fini = false; maj(); }
    else if (c === 'eff') {
      fini = false; const a = saisie.selectionStart, b = saisie.selectionEnd;
      if (a !== b) saisie.setRangeText('', a, b, 'end');
      else if (a) { const mot = saisie.value.slice(0, a).match(/(?:\p{L}{2,}\(?|[√∛]\(|⁻¹|.)$/su)[0]; saisie.setRangeText('', a - mot.length, a, 'end'); }
      maj();
    } else if (c === 'sto' && egal()) { reg.m = rep; garder(); $('res').innerHTML += ' <small>→ M</small>'; }
  }

  p.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  p.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (b.id === 'c-fermer') return ouvrir(false);
    if (b.id === 'c-plus') { reg.plus = !reg.plus; garder(); b.setAttribute('aria-pressed', reg.plus); $('autres').hidden = !reg.plus; p.classList.toggle('plus', reg.plus); place(); return; }
    if (d.t) { const [g, i] = d.t.split('.'), x = (g === 'p' ? PLUS : BASE)[i]; if (x.t) ecrire(x.t); else actionner(x.c); }
    else if (d.h) { saisie.value = historique[d.h].calcul; fini = false; maj(); }
    else if (d.d) ecrire(exo.donnees[d.d].texte);
    else if ('utiliser' in d && egal()) {
      exo.champ.value = String(Number(rep.toPrecision(8))).replace('.', ','); exo.champ.dispatchEvent(new Event('input', { bubbles: true }));
      if (innerWidth <= 760) { ouvrir(false); exo.champ.scrollIntoView({ block: 'center' }); } else exo.champ.scrollIntoView({ block: 'nearest' });
      return;
    }
    saisie.focus({ preventScroll: true });
  });
  p.addEventListener('change', (e) => {
    if (e.target.id === 'c-unite') reg.unite = e.target.value; else if (e.target.id === 'c-format') reg.format = e.target.value; else return;
    garder(); majPasse();
    if (fini && e.target.id === 'c-format') $('res').innerHTML = '= ' + formater(rep, reg.format); else { fini = false; maj(); }
  });
  saisie.addEventListener('beforeinput', (e) => { if (fini) { if (e.data) reprendre(e.data); fini = false; } });
  saisie.addEventListener('input', maj);
  p.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); ouvrir(false); } else if (e.target === saisie && (e.key === 'Enter' || e.key === '=')) { e.preventDefault(); egal(); }
  });

  function place() { document.documentElement.style.setProperty('--calculatrice', p.hidden ? '0px' : p.offsetHeight + 'px'); }
  function ouvrir(oui = p.hidden) {
    p.hidden = !oui; document.body.classList.toggle('calcule', oui);
    document.querySelectorAll('[data-calculatrice]').forEach((b) => b.setAttribute('aria-pressed', oui));
    if (oui) { majExo(); majPasse(); maj(); saisie.focus({ preventScroll: true }); }
    place();
    if (oui && innerWidth <= 760 && exo?.champ?.isConnected) document.querySelector('.enonce')?.scrollIntoView({ block: 'start' });
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-calculatrice]')) ouvrir(); });
  window.addEventListener('resize', place);
  document.body.append(p);

  window.Calculatrice = {
    calculer, analyser, formater, ouvrir, ouverte: () => !p.hidden,
    /* exercice en cours : { donnees: [{ nom, texte, unite }], champ } ou null */
    contexte: (x) => { exo = x; majExo(); },
    depuis: (date) => historique.filter((x) => x.date >= date),
  };
})();
