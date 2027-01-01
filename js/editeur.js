/* Écriture des calculs comme sur papier. Une ligne contient des signes { t } et des structures { k, s }
   (fraction, racine, puissance…) dont chaque case s[i] est elle-même une ligne. */
(function () {
  'use strict';
  const h = Rendu.h;
  const CASES = { frac: 2, mixte: 3, sqrt: 1, cbrt: 1, rac: 2, pow: 1, exp: 1, logb: 2 };
  const AFFICHE = { 'asin(': 'sin⁻¹(', 'acos(': 'cos⁻¹(', 'atan(': 'tan⁻¹(', 'abs(': 'abs(' };
  const ligne = (it = []) => ({ it });
  const chiffre = (x) => !!x && !x.txt && /^[\d,]$/.test(x.t || '');
  const valeur = (x) => !!x && (!!x.k || !!x.txt || /^(x|[A-DFM]|Rép|π|e)$/.test(x.t));
  const copier = (l) => ({ it: l.it.map((x) => (x.k ? { k: x.k, s: x.s.map(copier) } : { ...x })) });

  /* Début de l'opérande placée juste avant la position i ; i s'il n'y en a pas. */
  function operande(it, i) {
    let j = i;
    while (j > 0 && (/^(pow|exp)$/.test(it[j - 1].k) || /^[!%°′″]$/.test(it[j - 1].t))) j--;
    const x = it[j - 1];
    if (chiffre(x)) { while (j > 0 && chiffre(it[j - 1])) j--; return j; }
    if (x?.t === ')') {
      let n = 0;
      while (j > 0) { const t = it[--j].t || ''; if (t === ')') n++; else if (t.endsWith('(') && !--n) return j; }
      return i;
    }
    return valeur(x) ? j - 1 : i;
  }

  /* Version en ligne, lue par le moteur de calcul. */
  function texte(l) {
    let s = '', n = 0;
    l.it.forEach((x, i) => {
      if (x.k) {
        const c = x.s.map(texte), avant = l.it[i - 1];
        if (x.k === 'frac') s += `((${c[0]})÷(${c[1]}))`;
        else if (x.k === 'mixte') s += `((${c[0]})+(${c[1]})÷(${c[2]}))`;
        else if (x.k === 'sqrt') s += `√(${c[0]})`;
        else if (x.k === 'cbrt') s += `∛(${c[0]})`;
        else if (x.k === 'rac') s += ` racn(${c[0]};${c[1]})`;
        else if (x.k === 'logb') s += ` logb(${c[0]};${c[1]})`;
        else if (x.k === 'pow') s += `^(${c[0]})`;
        else if (chiffre(avant) && /^[−-]?\d+$/.test(c[0])) s += `E${c[0].replace('−', '-')}`;
        else s += `${operande(l.it, i) < i ? '×' : ''}10^(${c[0]})`;
        return;
      }
      const t = x.txt || x.t;
      if (t.endsWith('(') || (x.txt && t[0] === '(')) { if (!x.txt) n++; } else if (t === ')' && --n < 0) throw new Error('Une parenthèse fermante est en trop.');
      s += /^\p{L}/u.test(t) ? ` ${t}${t.endsWith('(') ? '' : ' '}` : t;
    });
    return s + ')'.repeat(n);
  }

  /* MathML. cur : { l, i } position du curseur ; pos reçoit les positions cliquables. */
  function rendre(l, cur, pos) {
    const C = '<mspace class="curseur" width="2px" height="0.85em" depth="0.25em"/>';
    if (!l.it.length) { const n = pos.push({ l, i: 0 }) - 1; return `<mi class="case${cur?.l === l ? ' ici' : ''}" data-n="${n}">□</mi>`; }
    let U = []; // morceaux déjà rendus : { m, num, ouvre }
    l.it.forEach((x, i) => {
      if (cur?.l === l && cur.i === i) U.push({ m: C, cur: true });
      const n = pos.push({ l, i }) - 1, d = ` data-n="${n}"`;
      if (x.k) {
        const c = x.s.map((y) => `<mrow>${rendre(y, cur, pos)}</mrow>`);
        if (x.k === 'pow') {
          let j = U.length - 1; while (j >= 0 && U[j].cur) j--;
          if (U[j]?.num) while (j > 0 && (U[j - 1].num || U[j - 1].cur)) j--;
          const base = U.splice(Math.max(0, j)).map((u) => u.m).join('') || '<mi class="case">□</mi>';
          U.push({ m: `<msup${d}><mrow>${base}</mrow>${c[0]}</msup>` });
        } else U.push({ m: { frac: () => `<mfrac${d}>${c[0]}${c[1]}</mfrac>`, mixte: () => `<mrow${d}>${c[0]}<mfrac>${c[1]}${c[2]}</mfrac></mrow>`, sqrt: () => `<msqrt${d}>${c[0]}</msqrt>`, cbrt: () => `<mroot${d}>${c[0]}<mn>3</mn></mroot>`, rac: () => `<mroot${d}>${c[1]}${c[0]}</mroot>`,
          exp: () => `<mrow${d}><mo>×</mo><msup><mn>10</mn>${c[0]}</msup></mrow>`, logb: () => `<mrow${d}><msub><mi>log</mi>${c[0]}</msub><mo>(</mo>${c[1]}<mo>)</mo></mrow>` }[x.k]() });
        return;
      }
      const t = AFFICHE[x.t] || x.t;
      if (chiffre(x)) U.push({ m: `<mn${d}>${h(t)}</mn>`, num: true });
      else if (t.endsWith('(')) { const nom = t.slice(0, -1); U.push({ ouvre: nom, d, m: `${nom ? `<mi mathvariant="normal"${d}>${h(nom)}</mi>` : ''}<mo stretchy="false"${d}>(</mo>` }); }
      else if (t === ')') {
        let j = U.length - 1; while (j >= 0 && U[j].ouvre === undefined) j--;
        if (j < 0) U.push({ m: `<mo stretchy="false"${d}>)</mo>` });
        else { const g = U.splice(j), o = g[0]; U.push({ m: `<mrow>${o.ouvre ? `<mi mathvariant="normal"${o.d}>${h(o.ouvre)}</mi>` : ''}<mrow><mo stretchy="true"${o.d}>(</mo>${g.slice(1).map((u) => u.m).join('')}<mo stretchy="true"${d}>)</mo></mrow></mrow>` }); }
      } else U.push({ m: valeur(x) ? `<mi${/^(Rép|π|e)$/.test(t) ? ' mathvariant="normal"' : ''}${d}>${h(t)}</mi>` : /^[×÷+−;]$/.test(t) ? `<mo${d}>${t}</mo>` : `<mi mathvariant="normal"${d}>${h(t)}</mi>` });
    });
    if (cur?.l === l && cur.i === l.it.length) U.push({ m: C });
    return U.map((u) => u.m).join('');
  }
  const mathml = (l) => `<math>${rendre(l, null, [])}</math>`;

  class Editeur {
    constructor(t = '') { this.racine = ligne(); this.l = this.racine; this.i = 0; this.pos = []; for (const c of t) this.ecrire(c); }
    get vide() { return !this.racine.it.length; }
    texte() { return texte(this.racine); }
    copie() { return copier(this.racine); }
    charger(l) { this.racine = copier(l); this.lier(); this.fin(true); }
    vider() { this.racine = ligne(); this.l = this.racine; this.i = 0; }
    /* Chaque ligne connaît la structure qui la contient ; recalculé après chaque changement. */
    lier(l = this.racine, p = null) { l.p = p; l.it.forEach((x, i) => x.s?.forEach((y, c) => this.lier(y, { l, i, c, x }))); }
    html(actif) { this.pos = []; return `<math>${actif || !this.vide ? rendre(this.racine, actif ? { l: this.l, i: this.i } : null, this.pos) : ''}</math>`; }
    placer(n, apres) { const p = this.pos[n]; if (!p) return; this.l = p.l; this.i = Math.min(p.l.it.length, p.i + (apres && p.l.it.length ? 1 : 0)); }
    ecrire(t, txt) { this.l.it.splice(this.i++, 0, txt ? { t, txt } : { t }); this.lier(); }
    structure(k, contenu) {
      const x = { k, s: Array.from({ length: CASES[k] }, () => ligne()) };
      let c = 0;
      if (k === 'frac') {
        const j = operande(this.l.it, this.i);
        if (j < this.i) {
          let pris = this.l.it.splice(j, this.i - j); this.i = j; c = 1;
          if (pris[0].t === '(' && pris[pris.length - 1].t === ')') pris = pris.slice(1, -1);
          x.s[0].it = pris;
        }
      }
      this.l.it.splice(this.i, 0, x);
      if (contenu) { x.s[0].it = [...contenu].map((t) => ({ t })); this.i++; } else { this.l = x.s[c]; this.i = 0; }
      this.lier();
    }
    droite() {
      const x = this.l.it[this.i], p = this.l.p;
      if (x?.k) { this.l = x.s[0]; this.i = 0; } else if (x) this.i++;
      else if (p && p.c + 1 < p.x.s.length) { this.l = p.x.s[p.c + 1]; this.i = 0; } else if (p) { this.l = p.l; this.i = p.i + 1; } else return false;
      return true;
    }
    gauche() {
      const x = this.l.it[this.i - 1], p = this.l.p;
      if (x?.k) { this.l = x.s[x.s.length - 1]; this.i = this.l.it.length; } else if (x) this.i--;
      else if (p?.c) { this.l = p.x.s[p.c - 1]; this.i = this.l.it.length; } else if (p) { this.l = p.l; this.i = p.i; } else return false;
      return true;
    }
    vertical(sens) { // entre numérateur et dénominateur, même depuis une case plus profonde
      for (let p = this.l.p; p; p = p.l.p) {
        const c = p.x.k === 'frac' ? p.c + sens : p.x.k === 'mixte' && p.c ? p.c + sens : -1;
        if (c >= (p.x.k === 'mixte' ? 1 : 0) && c < p.x.s.length) { this.l = p.x.s[c]; this.i = Math.min(this.i, this.l.it.length); return true; }
        if (p.x.k === 'pow' && sens > 0) { this.l = p.l; this.i = p.i + 1; return true; }
      }
      return false;
    }
    debut() { this.l = this.racine; this.i = 0; }
    fin() { this.l = this.racine; this.i = this.racine.it.length; }
    effacer() {
      const x = this.l.it[this.i - 1], p = this.l.p, nu = (y) => y.s.every((s) => !s.it.length);
      if (x?.k && !nu(x)) { this.l = x.s[x.s.length - 1]; this.i = this.l.it.length; }
      else if (x) this.l.it.splice(--this.i, 1);
      else if (p) {
        const pleines = p.x.s.filter((s) => s.it.length);
        if (p.c && pleines.length && !(pleines.length === 1 && pleines[0] === p.x.s[0] && p.c === 1)) { this.gauche(); return; }
        const reste = pleines.length <= 1 ? pleines[0]?.it || [] : null;
        this.l = p.l; this.i = p.i;
        if (reste) { p.l.it.splice(p.i, 1, ...reste); if (p.c) this.i += reste.length; }
      }
      this.lier();
    }
    /* Remplace Rép et les variables par leur valeur du moment : l'historique reste juste. */
    figer(valeurs) {
      const f = (l) => { l.it.forEach((x, i) => { if (x.s) x.s.forEach(f); else if (Object.hasOwn(valeurs, x.t)) { const v = Number(valeurs[x.t].toPrecision(12)), e = (n) => String(n).replace('.', ',').replace(/e\+?/, 'E'); l.it[i] = { t: e(Number(v.toPrecision(10))).replace(/-/g, '−'), txt: `(${e(v)})` }; } }); return l; };
      return f(this.copie());
    }
  }
  window.Ecriture = { Editeur, mathml, texte, ligne };
})();
