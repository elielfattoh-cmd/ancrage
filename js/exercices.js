/* Exercices à chiffres variables. Les formules passent par un petit analyseur
   dédié : aucun code contenu dans une fiche importée n'est exécuté. */
(function () {
  'use strict';
  const NOM = '[\\p{L}_][\\p{L}\\d_]*';
  const FONCTIONS = {
    sqrt: Math.sqrt, racine: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    rad: (x) => x * Math.PI / 180, deg: (x) => x * 180 / Math.PI, min: Math.min, max: Math.max,
  };

  function evaluer(texte, vars) {
    const jetons = texte.match(new RegExp(`\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|${NOM}|\\S`, 'gu')) || [];
    let i = 0;
    const voir = () => jetons[i];
    const attendre = (c) => { if (jetons[i++] !== c) throw new Error(`« ${c} » attendu dans « ${texte} »`); };
    const somme = () => {
      let v = produit();
      while (voir() === '+' || voir() === '-') v = jetons[i++] === '+' ? v + produit() : v - produit();
      return v;
    };
    const produit = () => {
      let v = signe();
      while (voir() === '*' || voir() === '/') v = jetons[i++] === '*' ? v * signe() : v / signe();
      return v;
    };
    const signe = () => {
      if (voir() === '-') { i++; return -signe(); }
      if (voir() === '+') { i++; return signe(); }
      return puissance();
    };
    const puissance = () => {
      const base = atome();
      if (voir() === '^') { i++; return Math.pow(base, signe()); }
      return base;
    };
    const atome = () => {
      const j = jetons[i++];
      if (j === undefined) throw new Error(`Formule incomplète : « ${texte} »`);
      if (j === '(') { const v = somme(); attendre(')'); return v; }
      if (/^\d/.test(j)) return parseFloat(j);
      if (voir() === '(' && Object.hasOwn(FONCTIONS, j)) {
        i++;
        const args = [somme()];
        while (voir() === ',') { i++; args.push(somme()); }
        attendre(')');
        return FONCTIONS[j](...args);
      }
      if (Object.hasOwn(vars, j)) return vars[j];
      if (j === 'pi' || j === 'π') return Math.PI;
      throw new Error(`« ${j} » est inconnu dans « ${texte} »`);
    };
    const v = somme();
    if (i < jetons.length) throw new Error(`« ${jetons[i]} » inattendu dans « ${texte} »`);
    return v;
  }

  function respecte(contrainte, vars) {
    const m = contrainte.match(/^(.+?)(<=|>=|<|>)(.+)$/);
    if (!m) throw new Error(`Contrainte illisible : « ${contrainte} »`);
    const a = evaluer(m[1], vars), b = evaluer(m[3], vars);
    return m[2] === '<' ? a < b : m[2] === '>' ? a > b : m[2] === '<=' ? a <= b : a >= b;
  }

  const lignes = (t) => (t || '').split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean);
  function options(l) {
    let unite = '', decimales = null;
    l = l.replace(/,\s*d[ée]cimales?\s*:?\s*(\d+)/i, (_, d) => { decimales = Math.min(8, +d); return ''; });
    l = l.replace(/,\s*unit[ée]\s*:?\s*([^,]+)/i, (_, u) => { unite = u.trim(); return ''; });
    return { reste: l.trim(), unite, decimales };
  }

  function lireVariable(l) {
    const { reste, unite } = options(l);
    let m = reste.match(new RegExp(`^(${NOM})\\s*=\\s*(-?[\\d.]+)\\s*(?:à|a|\\.\\.)\\s*(-?[\\d.]+)(?:\\s*,\\s*pas\\s*:?\\s*([\\d.]+))?$`, 'iu'));
    if (m) {
      const v = { nom: m[1], min: +m[2], max: +m[3], pas: m[4] ? +m[4] : 1, unite };
      if (!(v.max >= v.min) || !(v.pas > 0)) throw new Error(`Plage incorrecte : « ${l} »`);
      return v;
    }
    m = reste.match(new RegExp(`^(${NOM})\\s*=\\s*(.+)$`, 'u'));
    const valeurs = m && m[2].split('|').map((x) => Number(x.trim()));
    if (!m || !valeurs.every(Number.isFinite)) throw new Error(`Variable illisible : « ${l} »`);
    return { nom: m[1], valeurs, unite };
  }
  function lireCalcul(l) {
    const { reste, unite, decimales } = options(l);
    const m = reste.match(new RegExp(`^(${NOM})\\s*=\\s*(.+)$`, 'u'));
    if (!m) throw new Error(`Calcul illisible : « ${l} »`);
    return { nom: m[1], formule: m[2], unite, decimales: decimales ?? 2 };
  }

  const nbDecimales = (x) => (String(x).split('.')[1] || '').length;
  const formaterNombre = (v, d) => {
    let s = v.toFixed(d);
    if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return (s === '-0' ? '0' : s).replace('.', ',');
  };

  /* Tire des valeurs et résout. Lève une erreur lisible si l'exercice est mal écrit. */
  function tirer(ex, hasard = Math.random) {
    const variables = lignes(ex.variables).map(lireVariable);
    const calculs = lignes(ex.calculs).map(lireCalcul);
    const contraintes = lignes(ex.contraintes);
    if (!calculs.length) throw new Error('Aucun calcul défini.');
    for (let essai = 0; essai < 500; essai++) {
      const vals = {}, textes = {}, unites = {};
      for (const v of variables) {
        let x, d;
        if (v.valeurs) { x = v.valeurs[Math.floor(hasard() * v.valeurs.length)]; d = nbDecimales(x); }
        else {
          const n = Math.floor((v.max - v.min) / v.pas + 1e-9);
          d = Math.max(nbDecimales(v.min), nbDecimales(v.pas));
          x = Number((v.min + Math.floor(hasard() * (n + 1)) * v.pas).toFixed(d));
        }
        vals[v.nom] = x; textes[v.nom] = formaterNombre(x, d); unites[v.nom] = v.unite;
      }
      if (!contraintes.every((c) => respecte(c, vals))) continue;
      for (const c of calculs) {
        const x = evaluer(c.formule, vals);
        if (!Number.isFinite(x)) throw new Error(`« ${c.nom} » ne donne pas un nombre.`);
        vals[c.nom] = x; textes[c.nom] = formaterNombre(x, c.decimales); unites[c.nom] = c.unite;
      }
      const resultat = (ex.resultat || '').trim() || calculs[calculs.length - 1].nom;
      if (!Object.hasOwn(vals, resultat)) throw new Error(`Le résultat « ${resultat} » n'est pas calculé.`);
      return { vals, textes, unites, resultat, valeur: vals[resultat], unite: unites[resultat] };
    }
    throw new Error('Les contraintes sont impossibles à respecter.');
  }

  const TROU = new RegExp(`\\{\\{\\s*(${NOM})\\s*\\}\\}`, 'gu');
  const remplir = (texte, tirage) => texte.replace(TROU, (m, n) => (tirage && Object.hasOwn(tirage.textes, n) ? tirage.textes[n] : m));

  function verifier(q) {
    try {
      let t;
      for (let i = 0; i < 40; i++) t = tirer(q.exercice);
      for (const [, n] of (q.question + q.reponse).matchAll(TROU)) {
        if (!Object.hasOwn(t.textes, n)) return `{{${n}}} n'est défini nulle part.`;
      }
      return null;
    } catch (e) { return e.message; }
  }

  function lireNombre(s) {
    const t = String(s).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.');
    return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : null;
  }
  const estJuste = (saisi, vrai) => Math.abs(saisi - vrai) <= Math.max(Math.abs(vrai) * 0.02, 1e-9);

  window.Exercices = { evaluer, tirer, remplir, verifier, lireNombre, estJuste };
})();
