/* Texte enrichi : Markdown simple + formules LaTeX converties en MathML (natif dans Edge et Chrome). */
(function () {
  'use strict';
  const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SYMB = {};
  const ajoute = (type, txt) => txt.trim().split(/\s+/).forEach((p) => { const [k, v] = p.split(':'); SYMB[k] = [type, v]; });
  ajoute('mi', 'alpha:α beta:β gamma:γ delta:δ epsilon:ε varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ lambda:λ mu:μ nu:ν xi:ξ pi:π rho:ρ sigma:σ tau:τ upsilon:υ phi:φ varphi:φ chi:χ psi:ψ omega:ω Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Phi:Φ Psi:Ψ Omega:Ω infty:∞ ell:ℓ partial:∂ nabla:∇ emptyset:∅ varnothing:∅ hbar:ℏ');
  ajoute('mo', 'cdot:· times:× div:÷ pm:± mp:∓ leq:≤ le:≤ geq:≥ ge:≥ leqslant:≤ geqslant:≥ neq:≠ ne:≠ approx:≈ simeq:≃ sim:∼ equiv:≡ propto:∝ ll:≪ gg:≫ to:→ rightarrow:→ longrightarrow:⟶ leftarrow:← Rightarrow:⇒ implies:⇒ Leftrightarrow:⇔ iff:⇔ mapsto:↦ in:∈ notin:∉ subset:⊂ cup:∪ cap:∩ forall:∀ exists:∃ perp:⊥ parallel:∥ angle:∠ wedge:∧ vee:∨ ldots:… cdots:⋯ dots:… circ:∘ star:⋆ ast:∗ langle:⟨ rangle:⟩ lbrace:{ rbrace:} mid:| vert:| Vert:‖ uparrow:↑ downarrow:↓ prime:′');
  const GRANDS = { sum: '∑', prod: '∏', int: '∫', iint: '∬', oint: '∮' };
  const NOMS = ['sin', 'cos', 'tan', 'cot', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'ln', 'log', 'exp', 'det', 'dim'];
  const LIMITES = ['lim', 'max', 'min', 'sup', 'inf'];
  const ACCENTS = { vec: '→', overrightarrow: '→', bar: '¯', overline: '¯', hat: '^', widehat: '^', tilde: '~', dot: '˙', ddot: '¨' };
  const ESP = { ',': '.17em', ':': '.22em', ';': '.28em', ' ': '.3em', quad: '1em', qquad: '2em', '!': '0' };
  const POLICES = { mathbf: 'bold', boldsymbol: 'bold', mathbb: 'double-struck', mathcal: 'script' };

  const HAUT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '−', 'ⁿ': 'n' };
  const BAS = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₐ': 'a', 'ₑ': 'e', 'ₓ': 'x', 'ₘ': 'm', 'ₙ': 'n' };
  function mathml(src, bloc) {
    const jet = src.replace(/\{,\}/g, ',').match(/\\[a-zA-Z]+|\\.|\d+(?:[.,]\d+)?|\s+|[^\s]/gu) || [];
    let i = 0;
    const blancs = () => { while (/^\s/.test(jet[i] || '')) i++; };
    const brut = () => { // contenu littéral d'un groupe { … }
      blancs();
      if (jet[i] !== '{') return jet[i++] || '';
      i++; let n = 1, s = '';
      while (i < jet.length) { const t = jet[i++]; if (t === '{') n++; else if (t === '}' && !--n) break; s += t; }
      return s;
    };
    const arg = () => { blancs(); if (jet[i] === '{') { i++; const c = suite((t) => t === '}'); i++; return `<mrow>${c}</mrow>`; } return atome()[0] || '<mrow></mrow>'; };
    const delim = () => { blancs(); const t = jet[i++] || ''; if (t === '.') return ''; if (t[0] === '\\') { const k = t.slice(1); return SYMB[k] ? SYMB[k][1] : k === '|' ? '‖' : k; } return t; };

    const petits = (table) => { let s = ''; while (Object.hasOwn(table, jet[i] || '')) s += table[jet[i++]]; return /^\d+$/.test(s) ? `<mn>${s}</mn>` : [...s].map((c) => (/\d/.test(c) ? `<mn>${c}</mn>` : /[+−]/.test(c) ? `<mo>${c}</mo>` : `<mi>${c}</mi>`)).join(''); };
    function suite(fin) {
      let out = '';
      while (i < jet.length) {
        blancs();
        if (i >= jet.length || fin(jet[i])) break;
        let [base, limites] = atome();
        let bas = null, haut = null;
        for (;;) {
          blancs();
          if (jet[i] === '_' && bas === null) { i++; bas = arg(); }
          else if (jet[i] === '^' && haut === null) { i++; haut = arg(); }
          else if (bas === null && Object.hasOwn(BAS, jet[i] || '')) bas = petits(BAS);
          else if (haut === null && Object.hasOwn(HAUT, jet[i] || '')) haut = petits(HAUT);
          else if (jet[i] === "'") { i++; haut = (haut || '') + '<mo>′</mo>'; }
          else break;
        }
        const g = (x) => `<mrow>${x}</mrow>`;
        const [t1, t2, t3] = limites && bloc ? ['munder', 'mover', 'munderover'] : ['msub', 'msup', 'msubsup'];
        if (bas !== null && haut !== null) out += `<${t3}>${g(base)}${g(bas)}${g(haut)}</${t3}>`;
        else if (bas !== null) out += `<${t1}>${g(base)}${g(bas)}</${t1}>`;
        else if (haut !== null) out += `<${t2}>${g(base)}${g(haut)}</${t2}>`;
        else out += base;
      }
      return out;
    }

    function tableau(env) {
      if (env === 'array') brut();
      const finCell = (t) => t === '&' || t === '\\\\' || t === '\\end';
      const rangs = [[]];
      while (i < jet.length) {
        rangs[rangs.length - 1].push(suite(finCell));
        const t = jet[i++];
        if (t === '\\\\') rangs.push([]);
        else if (t !== '&') { brut(); break; }
      }
      if (rangs.length > 1 && rangs[rangs.length - 1].every((c) => !c)) rangs.pop();
      const aligne = /^align|^cases|^split/.test(env);
      const t = `<mtable${aligne ? ' class="aligne"' : ''}>${rangs.map((r) => `<mtr>${r.map((c) => `<mtd>${c}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;
      const [g, d] = { pmatrix: '()', bmatrix: '[]', vmatrix: '||', cases: '{' }[env] || '';
      return `<mrow>${g ? `<mo stretchy="true">${g}</mo>` : ''}${t}${d ? `<mo stretchy="true">${d}</mo>` : ''}</mrow>`;
    }

    function atome() {
      const t = jet[i++];
      if (t === undefined) return [''];
      if (t === '{') { const c = suite((x) => x === '}'); i++; return [`<mrow>${c}</mrow>`]; }
      if (/^\d/.test(t)) return [`<mn>${t}</mn>`];
      if (t[0] !== '\\') {
        if (/\p{L}/u.test(t)) return [`<mi>${h(t)}</mi>`];
        if (/[°%€]/.test(t)) return [`<mi mathvariant="normal">${t}</mi>`];
        return [`<mo${/[()[\]|]/.test(t) ? ' stretchy="false"' : ''}>${t === '-' ? '−' : t === '*' ? '∗' : h(t)}</mo>`];
      }
      const k = t.slice(1);
      if (/^[dt]?frac$/.test(k)) return [`<mfrac>${arg()}${arg()}</mfrac>`];
      if (k === 'sqrt') {
        blancs();
        if (jet[i] === '[') { i++; const n = suite((x) => x === ']'); i++; return [`<mroot>${arg()}<mrow>${n}</mrow></mroot>`]; }
        return [`<msqrt>${arg()}</msqrt>`];
      }
      if (['text', 'textrm', 'textbf', 'mathrm', 'operatorname', 'mbox'].includes(k)) return [`<mtext>${h(brut()).replace(/ /g, '\u00a0')}</mtext>`];
      if (POLICES[k]) return [`<mstyle class="mv-${POLICES[k]}">${arg()}</mstyle>`];
      if (ACCENTS[k]) return [`<mover accent="true">${arg()}<mo stretchy="${/^over|^wide/.test(k)}">${ACCENTS[k]}</mo></mover>`];
      if (k === 'underline') return [`<munder>${arg()}<mo>_</mo></munder>`];
      if (GRANDS[k]) return [`<mo largeop="${!!bloc}">${GRANDS[k]}</mo>`, !k.includes('int')];
      if (LIMITES.includes(k)) return [`<mo>${k}</mo>`, true];
      if (NOMS.includes(k)) return [`<mi>${k}</mi><mspace width=".17em"/>`];
      if (k === 'left') {
        const g = delim(), c = suite((x) => x === '\\right'); i++;
        const d = delim(), m = (x) => (x ? `<mo stretchy="true">${h(x)}</mo>` : '');
        return [`<mrow>${m(g)}${c}${m(d)}</mrow>`];
      }
      if (/^[bB]igg?[lr]?$/.test(k)) return [`<mo>${h(delim())}</mo>`];
      if (k === 'begin') return [tableau(brut().replace('*', ''))];
      if (k in ESP) return [`<mspace width="${ESP[k]}"/>`];
      if (['displaystyle', 'limits', 'nolimits', 'textstyle'].includes(k)) return [''];
      if (SYMB[k]) return [`<${SYMB[k][0]}>${h(SYMB[k][1])}</${SYMB[k][0]}>`];
      if (/^[%{}$&#_]$/.test(k)) return [`<mo stretchy="false">${h(k)}</mo>`];
      return [`<mtext class="inconnu">${h(t)}</mtext>`]; // commande non prise en charge : visible plutôt que perdue
    }
    let c = '';
    while (i < jet.length) { c += suite(() => false); }
    return `<math${bloc ? ' display="block"' : ''}><mrow>${c}</mrow></math>`;
  }

  function enLigne(txt, images) {
    const garde = [];
    const mettre = (x) => `\u0001${garde.push(x) - 1}\u0002`;
    txt = txt.replace(/[\u0001\u0002]/g, '')
      .replace(/`([^`]+)`/g, (_, c) => mettre(`<code>${h(c)}</code>`))
      .replace(/\$\$([^$]+)\$\$/g, (_, m) => mettre(mathml(m, true)))
      .replace(/\$([^$\n]+)\$/g, (_, m) => mettre(mathml(m, false)))
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, ref) => {
        const im = (images || []).find((x) => 'img:' + x.id === ref);
        return mettre(im && /^data:image\//.test(im.data) ? `<img class="schema" src="${h(im.data)}" alt="${h(alt)}">` : `<em class="inconnu">[image absente : ${h(alt || ref)}]</em>`);
      });
    txt = h(txt).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>');
    // Un code peut contenir un marqueur : on développe jusqu'à épuisement.
    return txt.replace(/\u0001(\d+)\u0002/g, (_, n) => garde[n]);
  }

  function texte(src, images) {
    const L = String(src || '').replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    const special = (l) => /^\s*(```|~~~|\$\$|[-*]\s|\d+[.)]\s|#{1,6}\s|\|)/.test(l);
    while (i < L.length) {
      const l = L[i];
      let m;
      if (!l.trim()) { i++; continue; }
      if ((m = l.match(/^\s*(```|~~~)\s*(\w*)/))) {
        const b = []; i++;
        while (i < L.length && !L[i].trim().startsWith(m[1])) b.push(L[i++]);
        i++;
        // Un SVG affiché comme image ne peut pas exécuter de script.
        out.push(m[2].toLowerCase() === 'svg'
          ? `<img class="schema" alt="Schéma" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(b.join('\n').trim())}">`
          : `<pre>${h(b.join('\n'))}</pre>`);
      } else if (/^\s*\$\$/.test(l)) {
        let b = l.trim().slice(2); i++;
        while (!b.includes('$$') && i < L.length) b += '\n' + L[i++];
        const [f, ...suite] = b.split('$$');
        out.push(`<div class="formule">${mathml(f, true)}</div>`);
        if (suite.join('').trim()) out.push(`<p>${enLigne(suite.join('').trim(), images)}</p>`);
      } else if (/^\s*([-*]|\d+[.)])\s/.test(l)) {
        const ord = /^\s*\d/.test(l), re = ord ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+/, li = [];
        while (i < L.length && L[i].trim() && (re.test(L[i]) || (/^\s+/.test(L[i]) && !special(L[i])))) {
          if (re.test(L[i])) li.push(L[i].replace(re, '')); else li[li.length - 1] += ' ' + L[i].trim();
          i++;
        }
        if (!li.length) { out.push(`<p>${enLigne(l, images)}</p>`); i++; } else out.push(`<${ord ? 'ol' : 'ul'}>${li.map((x) => `<li>${enLigne(x, images)}</li>`).join('')}</${ord ? 'ol' : 'ul'}>`);
      } else if (/^\s*#{1,6}\s/.test(l)) {
        out.push(`<h4>${enLigne(l.replace(/^\s*#+\s+/, ''), images)}</h4>`); i++;
      } else if (/^\s*\|.*\|\s*$/.test(l)) {
        const r = [];
        while (i < L.length && /^\s*\|.*\|\s*$/.test(L[i])) r.push(L[i++].trim().slice(1, -1).split('|').map((c) => c.trim()));
        const tete = r[1] && r[1].every((c) => /^:?-+:?$/.test(c));
        const lig = (c, b) => `<tr>${c.map((x) => `<${b}>${enLigne(x, images)}</${b}>`).join('')}</tr>`;
        out.push(`<div class="defile"><table>${tete ? lig(r[0], 'th') : ''}${r.slice(tete ? 2 : 0).map((c) => lig(c, 'td')).join('')}</table></div>`);
      } else {
        const p = [l]; i++;
        while (i < L.length && L[i].trim() && !special(L[i])) p.push(L[i++]);
        out.push(`<p>${p.map((x) => enLigne(x, images)).join('<br>')}</p>`);
      }
    }
    return `<div class="texte">${out.join('')}</div>`;
  }

  window.Rendu = { h, mathml, enLigne, texte };
})();
