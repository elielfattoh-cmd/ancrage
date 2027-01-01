/* Moteur de la calculatrice : calculs, équations, statistiques et étude de fonctions.
   Aucun code n'est exécuté : l'expression passe par un analyseur dédié. */
(function () {
  'use strict';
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
  const PLUSIEURS = { min: Math.min, max: Math.max, nCr: (n, k) => (k > n ? 0 : Math.round(arrangements(n, k) / fact(k))), nPr: arrangements,
    racn: (n, x) => (n === 0 ? erreur('La racine 0 n’existe pas.') : x < 0 && Math.abs(n % 2) === 1 ? -((-x) ** (1 / n)) : x ** (1 / n)),
    logb: (b, x) => (b <= 0 || b === 1 ? erreur('La base du logarithme doit être positive et différente de 1.') : Math.log(x) / Math.log(b)) };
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
      if (nombre(j) && voir() === '°') { // angle en degrés, minutes, secondes
        i++; let v = Number(j), l = `${j.replace('.', ',')}°`;
        for (const [s, d] of [['′', 60], ['″', 3600]]) if (nombre(voir()) && J[i + 1] === s) { v += Number(J[i]) / d; l += J[i].replace('.', ',') + s; i += 2; }
        return { l, f: () => v };
      }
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
        if (!/^m/.test(nom) && a.length !== 2) erreur(`Écris ${nom}(5;2).`);
        return { l: `\\text{${nom}}\\left(${a.map((x) => x.l).join(' ; ')}\\right)`, f: () => PLUSIEURS[nom](...a.map((x) => x.f())) };
      }
      if (j === 'π' || j === 'pi') return { l: '\\pi', f: () => Math.PI };
      if (j === 'e') return { l: 'e', f: () => Math.E };
      if (/^(Rép|Rep|Ans)$/i.test(j)) return { l: '\\text{Rép}', f: () => ctx.rep };
      if (ctx.vars && Object.hasOwn(ctx.vars, j)) return { l: j, f: () => ctx.vars[j] };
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
    if (format === 'dms' && Math.abs(x) < 1e7) {
      const s = Math.round(Math.abs(x) * 36e5) / 1e3, d = Math.floor(s / 3600), m = Math.floor((s - d * 3600) / 60);
      return `${x < 0 ? '−' : ''}${d}° ${m}′ ${fr(s - d * 3600 - m * 60)}″`;
    }
    if (format === 'frac') { const f = fraction(x); if (f) return f; }
    if (format === 'sci') return puissance10(x, 1);
    if (format === 'ing') return puissance10(x, 3);
    return Math.abs(x) >= 1e10 || Math.abs(x) < 1e-4 ? puissance10(x, 1) : fr(x);
  }

  /* ----- Équations ----- */
  const propre = (x) => (Math.abs(x - Math.round(x)) < 1e-9 * Math.max(1, Math.abs(x)) ? Math.round(x) + 0 : x);
  /* Racines de degré 2 : [{ re, im }]. */
  function degre2(a, b, c) {
    if (a === 0) return b === 0 ? erreur(c === 0 ? 'Tous les nombres sont solutions.' : 'Aucune solution.') : [{ re: propre(-c / b), im: 0 }];
    let d = b * b - 4 * a * c;
    if (Math.abs(d) < 1e-14 * Math.max(b * b, Math.abs(4 * a * c))) d = 0;
    if (d < 0) { const re = propre(-b / (2 * a)), im = propre(Math.sqrt(-d) / Math.abs(2 * a)); return [{ re, im }, { re, im: -im }]; }
    if (d === 0) return [{ re: propre(-b / (2 * a)), im: 0 }];
    const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2;
    return [q / a, c / q].map(propre).sort((x, y) => x - y).map((re) => ({ re, im: 0 }));
  }
  function degre3(a, b, c, d) {
    if (a === 0) return degre2(b, c, d);
    const [B, C, D] = [b / a, c / a, d / a], p = C - B * B / 3, q = 2 * B ** 3 / 27 - B * C / 3 + D, s = -B / 3;
    const delta = q * q / 4 + p ** 3 / 27, petit = Math.abs(delta) < 1e-12 * Math.max(q * q, Math.abs(p) ** 3, 1e-300);
    let R;
    if (petit) R = Math.abs(p) < 1e-12 && Math.abs(q) < 1e-12 ? [s] : [3 * q / p + s, -3 * q / (2 * p) + s];
    else if (delta < 0) { const m = 2 * Math.sqrt(-p / 3), t = Math.acos(Math.max(-1, Math.min(1, 3 * q / (p * m)))) / 3; R = [0, 1, 2].map((k) => m * Math.cos(t - 2 * Math.PI * k / 3) + s); }
    else {
      let x = Math.cbrt(-q / 2 - (q < 0 ? -1 : 1) * Math.sqrt(delta)); x = (x === 0 ? 0 : x - p / (3 * x)) + s;
      for (let i = 0; i < 4; i++) { const g = (3 * x + 2 * B) * x + C; if (g) x -= (((x + B) * x + C) * x + D) / g; }
      x = propre(x);
      return [{ re: x, im: 0 }, ...degre2(1, B + x, C + x * (B + x))];
    }
    return R.map(propre).sort((x, y) => x - y).map((re) => ({ re, im: 0 }));
  }
  /* Système linéaire : M est la matrice complétée par le second membre. */
  function systeme(M) {
    const n = M.length, A = M.map((l) => [...l]), ech = Math.max(...A.flat().map(Math.abs), 1e-300);
    for (let c = 0; c < n; c++) {
      let p = c; for (let l = c; l < n; l++) if (Math.abs(A[l][c]) > Math.abs(A[p][c])) p = l;
      if (Math.abs(A[p][c]) < 1e-12 * ech) erreur('Pas de solution unique : les équations sont liées ou incompatibles.');
      [A[c], A[p]] = [A[p], A[c]];
      for (let l = 0; l < n; l++) if (l !== c) { const k = A[l][c] / A[c][c]; for (let j = c; j <= n; j++) A[l][j] -= k * A[c][j]; }
    }
    return A.map((l, i) => propre(l[n] / l[i]));
  }

  /* ----- Statistiques ----- */
  function stats(X, N = X.map(() => 1)) {
    if (N.some((n) => !Number.isInteger(n) || n < 0)) erreur('Les effectifs doivent être des entiers positifs.');
    const T = X.map((x, i) => [x, N[i]]).filter((t) => t[1]).sort((a, b) => a[0] - b[0]), n = T.reduce((s, t) => s + t[1], 0);
    if (!n) erreur('Ajoute au moins une valeur.');
    const somme = T.reduce((s, t) => s + t[0] * t[1], 0), moyenne = somme / n, sc = T.reduce((s, t) => s + t[1] * (t[0] - moyenne) ** 2, 0);
    const rang = (r) => { let k = 0; for (const [x, m] of T) { k += m; if (k >= r) return x; } return T[T.length - 1][0]; };
    return { n, somme, moyenne, sigma: Math.sqrt(sc / n), s: n > 1 ? Math.sqrt(sc / (n - 1)) : null, min: T[0][0], max: T[T.length - 1][0],
      q1: rang(Math.ceil(n / 4)), q3: rang(Math.ceil(3 * n / 4)), mediane: n % 2 ? rang((n + 1) / 2) : (rang(n / 2) + rang(n / 2 + 1)) / 2 };
  }
  function regression(X, Y) {
    const n = X.length; if (n < 2) erreur('Il faut au moins deux points.');
    const mx = X.reduce((s, x) => s + x, 0) / n, my = Y.reduce((s, y) => s + y, 0) / n;
    let xx = 0, xy = 0, yy = 0; X.forEach((x, i) => { xx += (x - mx) ** 2; yy += (Y[i] - my) ** 2; xy += (x - mx) * (Y[i] - my); });
    if (!xx) erreur('Tous les x sont identiques : pas de droite de tendance.');
    const a = xy / xx; return { n, mx, my, a, b: my - a * mx, r: yy ? xy / Math.sqrt(xx * yy) : null };
  }

  /* ----- Étude d'une fonction sur [a ; b] : zéros, extremums, aire ----- */
  const sur = (f) => (x) => { try { const y = f(x); return Number.isFinite(y) ? y : NaN; } catch { return NaN; } };
  function etudier(g, a, b) {
    const f = sur(g), n = 600, X = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), Y = X.map(f);
    const ok = Y.filter((y) => !Number.isNaN(y)); if (!ok.length) return null;
    const ech = Math.max(...ok.map(Math.abs)) || 1, pas = (b - a) / n, zeros = [], ext = [];
    const ajoute = (x) => { x = Math.abs(x) < pas * 1e-6 ? 0 : x; if (!zeros.some((z) => Math.abs(z - x) < pas * .6)) zeros.push(x); };
    for (let i = 0; i <= n; i++) {
      if (Math.abs(Y[i]) < 1e-13 * ech) ajoute(X[i]);
      if (i < n && Y[i] * Y[i + 1] < 0) {
        let [u, v, yu] = [X[i], X[i + 1], Y[i]];
        for (let k = 0; k < 80; k++) { const m = (u + v) / 2, y = f(m); if (Number.isNaN(y)) break; if (yu * y <= 0) v = m; else { u = m; yu = y; } }
        if (Math.abs(f((u + v) / 2)) < 1e-6 * Math.max(Math.abs(Y[i]), Math.abs(Y[i + 1]))) ajoute((u + v) / 2); // sinon c'est une asymptote
      }
      if (i > 0 && i < n) for (const s of [1, -1]) if (s * (Y[i] - Y[i - 1]) >= 0 && s * (Y[i] - Y[i + 1]) > 0) {
        let [u, v] = [X[i - 1], X[i + 1]];
        for (let k = 0; k < 60; k++) { const p = u + (v - u) / 3, q = v - (v - u) / 3; if (s * (f(p) - f(q)) > 0) v = q; else u = p; }
        const x = (u + v) / 2, y = f(x); if (Math.abs(y) <= 4 * Math.max(Math.abs(Y[i]), 1e-12 * ech)) ext.push({ x, y }); if (Math.abs(y) < 1e-9 * ech) ajoute(x);
      }
    }
    const tous = [...X.map((x, i) => ({ x, y: Y[i] })).filter((p) => !Number.isNaN(p.y)), ...ext];
    let aire = null;
    if (ok.length === n + 1) { aire = Y[0] + Y[n]; for (let i = 1; i < n; i++) aire += Y[i] * (i % 2 ? 4 : 2); aire *= pas / 3; }
    const lisse = (p) => ({ x: Number(p.x.toPrecision(7)), y: Number(p.y.toPrecision(9)) });
    return { zeros: zeros.sort((x, y) => x - y).map((x) => Number(x.toPrecision(9))), max: lisse(tous.reduce((m, p) => (p.y > m.y + 1e-12 * ech ? p : m))), min: lisse(tous.reduce((m, p) => (p.y < m.y - 1e-12 * ech ? p : m))), aire };
  }

  window.Moteur = { analyser, calculer, formater, degre2, degre3, systeme, stats, regression, etudier, sur };
})();
