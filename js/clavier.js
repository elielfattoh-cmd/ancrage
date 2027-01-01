/* Barre de symboles scientifiques : s'ouvre en bas de l'écran dès qu'un champ de texte est touché.
   Chaque □ est une case à remplir. */
(function () {
  'use strict';
  const { h, mathml, texte } = Rendu;
  const mots = (t) => t.trim().split(/\s+/);

  const FORMULES = [['Fraction', '\\frac{□}{□}'], ['Puissance', '□^{□}'], ['Indice', '□_{□}'], ['Indice et puissance', '□_{□}^{□}'], ['Racine carrée', '\\sqrt{□}'], ['Racine n-ième', '\\sqrt[□]{□}'],
    ['Vecteur', '\\vec{□}'], ['Moyenne', '\\bar{□}'], ['Somme', '\\sum_{□}^{□} □'], ['Intégrale', '\\int_{□}^{□} □ \\,d□'], ['Dérivée', '\\frac{d□}{d□}'], ['Dérivée partielle', '\\frac{\\partial □}{\\partial □}'],
    ['Limite', '\\lim_{□ \\to □} □'], ['Parenthèses', '\\left(□\\right)'], ['Valeur absolue', '\\left|□\\right|'], ['Système', '\\begin{cases}□\\\\□\\end{cases}'], ['Matrice', '\\begin{pmatrix}□&□\\\\□&□\\end{pmatrix}']]
    .map(([nom, t]) => ({ nom, t, math: true, vue: mathml(t, false) }));
  const CENTREE = { nom: 'Formule centrée sur sa ligne', t: '$$□$$', bloc: true, vue: 'Centrée' };
  const car = (t) => mots(t).map((c) => ({ t: c, nom: c, vue: h(c) }));
  const GREC = ['Grec', car('α β γ δ ε ζ η θ κ λ μ ν ξ π ρ σ τ φ χ ψ ω Γ Δ Θ Λ Π Σ Φ Ψ Ω')];
  const SIGNES = ['Signes', car('× · ÷ ± − = ≠ ≈ ≤ ≥ < > ≪ ≫ ∝ ≡ ∞ √ ∑ ∫ ∂ ∇ → ← ↑ ↓ ⇒ ⇔ ∈ ∉ ⊂ ∪ ∩ ∅ ∀ ∃ ⊥ ∥ ∠ ° ′ ″ % ‰ ∅ ⌀').filter((x, i, l) => l.findIndex((y) => y.t === x.t) === i)];
  const INDICES = ['x² x₁', car('² ³ ⁴ ⁵ ⁶ ⁿ ⁻¹ ⁻² ⁻³ ⁺ ⁻ ₀ ₁ ₂ ₃ ₄ ₅ ₆ ₇ ₈ ₉ ₐ ₑ ₓ ₘ ₙ')];
  const UNITES = ['Unités', car('kN kN·m kN/m kN/m² kN/m³ N/mm² MPa GPa kPa m² m³ mm² cm² cm³ cm⁴ m/s m/s² kg/m³ °C Ω V A W kW kWh Hz µm').map((x) => ({ ...x, unite: true }))];
  const CALCULS = ['Calculs', [['√', 'sqrt(□)'], ['xⁿ', '^□'], ['sin°', 'sin(rad(□))'], ['cos°', 'cos(rad(□))'], ['tan°', 'tan(rad(□))'], ['ln', 'ln(□)'], ['log', 'log(□)'], ['exp', 'exp(□)'], ['|x|', 'abs(□)'], ['min', 'min(□, □)'], ['max', 'max(□, □)'], ['π', 'pi'],
    ['×', '*'], ['÷', '/'], ['(', '('], [')', ')'], ['<', ' < '], ['>', ' > '], ['à', ' à '], ['pas', ', pas □'], ['unité', ', unité □'], ['décimales', ', décimales □']].map(([vue, t]) => ({ nom: vue, t, vue: h(vue) }))];
  const ONGLETS = { texte: [['Formules', [...FORMULES, CENTREE]], GREC, SIGNES, INDICES, UNITES], simple: [GREC, SIGNES, INDICES, UNITES], code: [CALCULS, GREC] };

  /* Le curseur est-il dans une formule ? Renvoie son délimiteur ($ ou $$), sinon ''. */
  function formuleOuverte(v, pos) {
    let ouvert = '';
    for (const [t] of v.slice(0, pos).matchAll(/\$\$|\$|\n/g)) {
      if (t === '\n') { if (ouvert === '$') ouvert = ''; } else if (!ouvert) ouvert = t; else if (ouvert === t) ouvert = '';
    }
    return ouvert;
  }

  function remplacer(c, a, b, t) {
    c.focus({ preventScroll: true }); c.setSelectionRange(a, b);
    // execCommand garde l'annulation par Ctrl+Z ; setRangeText prend le relais s'il est refusé.
    if (!document.execCommand('insertText', false, t)) { c.setRangeText(t, a, b, 'end'); c.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  function inserer(c, x) {
    const v = c.value;
    let a = c.selectionStart, b = c.selectionEnd, t = x.t, sel = v.slice(a, b);
    if (sel === '□') sel = '';
    else if (/[$\n]/.test(sel)) { a = b; sel = ''; }
    const dans = formuleOuverte(v, a);
    if (x.unite && dans) t = `\\text{${t}}`;
    if (x.bloc) {
      if (dans) return;
      t = (a && v[a - 1] !== '\n' ? '\n' : '') + t + (v[b] === '\n' ? '' : '\n');
    }
    if (x.math && !sel && /^□[_^]/.test(t)) { // « x » déjà écrit devient la base
      const base = v.slice(0, a).match(dans ? /[^\s$=+\-*/,(□]$/u : /(?<![\p{L}\d\\$])[\p{L}\d]{1,3}$/u);
      if (base) { if (dans) t = t.slice(1); else { a -= base[0].length; t = base[0] + t.slice(1); } }
    }
    if (sel && t.includes('□')) t = t.replace('□', () => sel);
    if (x.math && !dans) t = `${v[a - 1] === '$' ? ' ' : ''}$${t}$${v[b] === '$' ? ' ' : ''}`;
    remplacer(c, a, b, t);
    const k = t.indexOf('□');
    if (k >= 0) c.setSelectionRange(a + k, a + k + 1);
  }

  /* Va à la case suivante de la formule, sinon juste après la formule. */
  function suivant(c) {
    const v = c.value, p = c.selectionEnd, d = formuleOuverte(v, p), k = v.indexOf('□', p), f = d ? v.indexOf(d, p) : -1;
    if (k >= 0 && (f < 0 || k < f)) c.setSelectionRange(k, k + 1);
    else if (f >= 0) c.setSelectionRange(f + d.length, f + d.length);
    c.focus({ preventScroll: true });
  }

  const modeDe = (c) => (!c.matches?.('[data-c],[data-z],textarea#saisie') || c.readOnly || c.disabled || c.tagName === 'SELECT' ? '' : c.classList.contains('code') ? 'code' : c.tagName === 'TEXTAREA' ? 'texte' : 'simple');
  let champ = null, mode = '', onglet = {}, replie = false;
  const barre = document.createElement('div');
  barre.id = 'clavier'; barre.hidden = true; barre.setAttribute('role', 'toolbar'); barre.setAttribute('aria-label', 'Symboles scientifiques');

  function paragraphe(c) {
    const v = c.value, p = c.selectionStart, a = v.lastIndexOf('\n\n', p - 1), b = v.indexOf('\n\n', p);
    return v.slice(a < 0 ? 0 : a, b < 0 ? v.length : b).replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  }
  function apercu() {
    const z = barre.querySelector('.rendu'); if (!z || !champ) return;
    const t = mode === 'texte' ? paragraphe(champ) : '';
    z.hidden = !/[$*]/.test(t);
    z.innerHTML = z.hidden ? '' : texte(t);
  }
  function dessiner() {
    const L = ONGLETS[mode], i = onglet[mode] || 0;
    barre.classList.toggle('replie', replie);
    barre.innerHTML = replie ? '<button type="button" data-ouvrir>Ω Symboles</button>'
      : `<div class="rendu" hidden aria-label="Aperçu"></div><div class="onglets">${L.map(([n], k) => `<button type="button" data-o="${k}" aria-pressed="${k === i}">${n}</button>`).join('')}${mode === 'simple' ? '' : '<button type="button" data-suivant title="Case suivante (touche Tab)">Suivant →</button>'}<button type="button" data-fermer aria-label="Replier les symboles">✕</button></div>
      <div class="touches">${L[i][1].map((x, k) => `<button type="button" data-k="${k}" title="${h(x.nom)}" aria-label="${h(x.nom)}">${x.vue}</button>`).join('')}</div>`;
    apercu(); place();
  }
  function place() { document.documentElement.style.setProperty('--clavier', barre.hidden ? '0px' : barre.offsetHeight + 'px'); }
  function montrer(c) {
    const m = modeDe(c); if (!m) return cacher();
    champ = c;
    if (barre.hidden || m !== mode) { mode = m; barre.hidden = false; document.body.classList.add('ecrit'); dessiner(); } else apercu();
    // Le champ ne doit pas rester caché sous la barre.
    const r = c.getBoundingClientRect(), bas = innerHeight - barre.offsetHeight - 12;
    if (r.top + 90 > bas) scrollBy(0, r.top + Math.min(r.height, 120) - bas);
  }
  function cacher() { if (barre.hidden) return; champ = null; barre.hidden = true; document.body.classList.remove('ecrit'); place(); }

  barre.addEventListener('mousedown', (e) => e.preventDefault()); // le champ garde le curseur
  barre.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !champ) return;
    const d = b.dataset;
    if ('ouvrir' in d) { replie = false; dessiner(); } else if ('fermer' in d) { replie = true; dessiner(); }
    else if (d.o) { onglet[mode] = +d.o; dessiner(); } else if ('suivant' in d) suivant(champ);
    else if (d.k) inserer(champ, ONGLETS[mode][onglet[mode] || 0][1][d.k]);
    champ.focus({ preventScroll: true }); apercu(); place();
  });
  document.addEventListener('focusin', (e) => { if (!barre.contains(e.target)) montrer(e.target); });
  document.addEventListener('focusout', () => setTimeout(() => { if (champ && document.activeElement !== champ && !barre.contains(document.activeElement)) cacher(); }));
  document.addEventListener('input', (e) => { if (e.target === champ) { apercu(); place(); } });
  document.addEventListener('selectionchange', () => { if (champ && document.activeElement === champ && mode === 'texte') { apercu(); place(); } });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.shiftKey || e.target !== champ || mode === 'simple' || replie) return;
    const v = champ.value, p = champ.selectionEnd, ligne = v.slice(p).split('\n')[0];
    if (mode === 'texte' ? formuleOuverte(v, p) : ligne.includes('□')) { e.preventDefault(); suivant(champ); }
  });
  new MutationObserver(() => { if (champ && !champ.isConnected) cacher(); }).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', place);
  document.body.append(barre);

  window.Clavier = { formuleOuverte, inserer, suivant, ONGLETS };
})();
