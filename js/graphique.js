/* Courbe de l'oubli d'une notion : passé, aujourd'hui, avenir avec ou sans révision. */
(function () {
  'use strict';
  const { h } = Rendu;
  const J = Memoire.JOUR;
  const pct = (x) => Math.round(x * 100) + ' %';
  const jour = (t, an) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...(an ? { year: '2-digit' } : {}) });

  function calculer(etat, importance, delai, noteSimulee, maintenant = Date.now()) {
    const projete = !etat.nb;
    const etapes = projete ? [{ date: maintenant, note: 4, S: Memoire.solidite(null, null, 4, 0) }] : etat.etapes;
    const der = etapes[etapes.length - 1];
    const max = curseurMax(etat);
    const fin = maintenant + max * 1.5 * J;
    const debut = Math.max(etapes[0].date, maintenant - max * 1.5 * J);
    const passe = []; // un segment par révision : la rupture entre deux est le saut de mémoire
    etapes.forEach((e, i) => {
      const a = Math.max(e.date, debut), b = Math.min(etapes[i + 1]?.date ?? maintenant, maintenant);
      if (b < debut) return;
      const n = 40, seg = [];
      for (let k = 0; k <= n; k++) { const t = a + (b - a) * k / n; seg.push([t, Memoire.retention(e.S, (t - e.date) / J)]); }
      passe.push(seg);
    });
    const tr = maintenant + delai * J;
    const sansR = (t) => Memoire.retention(der.S, (t - der.date) / J);
    const Rr = sansR(tr);
    const S2 = Memoire.solidite(der.S, Rr, noteSimulee, 0);
    const avecR = (t) => (t < tr ? sansR(t) : Memoire.retention(S2, (t - tr) / J));
    const ligne = (f, a, b) => Array.from({ length: 81 }, (_, k) => { const t = a + (b - a) * k / 80; return [t, f(t)]; });
    return { projete, etapes, debut, fin, maintenant, passe, tr, Rr, S2, sansR, avecR, seuil: Memoire.SEUILS[importance],
      sans: ligne(sansR, maintenant, fin), avec: [[tr, Rr], ...ligne(avecR, tr, fin)],
      prochain: Memoire.intervalle(S2, importance, etapes.length + 1) };
  }
  const curseurMax = (etat) => Math.min(400, Math.max(14, Math.ceil((etat.jours || 1) * 2)));

  function dessiner(zone, etat, importance, delai, noteSimulee) {
    const c = calculer(etat, importance, delai, noteSimulee);
    const W = Math.max(280, zone.clientWidth), H = W < 520 ? 250 : 300;
    const g = { h: 26, d: 14, b: 28, g: 44 };
    const X = (t) => g.g + (t - c.debut) / (c.fin - c.debut) * (W - g.g - g.d);
    const Y = (r) => g.h + (1 - r) * (H - g.h - g.b);
    const chemin = (p) => p.map(([t, r], i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)} ${Y(r).toFixed(1)}`).join('');
    const nbTicks = W < 520 ? 3 : 6;
    const ticks = Array.from({ length: nbTicks + 1 }, (_, i) => c.debut + (c.fin - c.debut) * i / nbTicks);
    const long = c.fin - c.debut > 300 * J;
    const xa = X(c.maintenant), aGauche = xa > W - 110;
    const visibles = c.projete ? [] : c.etapes.filter((e) => e.date >= c.debut);
    zone.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Mémoire estimée au fil du temps. Les valeurs figurent dans le tableau sous le graphique.">
        ${[0, .25, .5, .75, 1].map((r) => `<line class="grille" x1="${g.g}" x2="${W - g.d}" y1="${Y(r)}" y2="${Y(r)}"/><text class="axe" x="${g.g - 8}" y="${Y(r) + 4}" text-anchor="end">${pct(r)}</text>`).join('')}
        ${ticks.map((t, i) => `<text class="axe" x="${X(t)}" y="${H - 8}" text-anchor="${i === 0 ? 'start' : i === nbTicks ? 'end' : 'middle'}">${jour(t, long)}</text>`).join('')}
        <line class="seuil" x1="${g.g}" x2="${W - g.d}" y1="${Y(c.seuil)}" y2="${Y(c.seuil)}"/>
        <line class="maintenant" x1="${xa}" x2="${xa}" y1="${g.h - 6}" y2="${H - g.b}"/>
        <text class="axe fort" x="${xa + (aGauche ? -5 : 0)}" y="${g.h - 12}" text-anchor="${aGauche ? 'end' : xa < 80 ? 'start' : 'middle'}">Aujourd’hui</text>
        <path class="l-sans" d="${chemin(c.sans)}"/>
        ${c.projete ? '' : c.passe.map((s) => `<path class="l-passe" d="${chemin(s)}"/>`).join('')}
        ${c.projete ? '' : c.passe.slice(1).map((s, i) => { const a = c.passe[i]; return `<path class="l-passe" d="${chemin([a[a.length - 1], s[0]])}"/>`; }).join('')}
        <path class="l-avec" d="${chemin(c.avec)}"/>
        ${visibles.map((e) => `<circle class="p-passe" cx="${X(e.date)}" cy="${Y(1)}" r="4.5"/>`).join('')}
        <circle class="p-avec" cx="${X(c.tr)}" cy="${Y(c.Rr)}" r="5"/>
        <g class="survol" visibility="hidden"><line class="maintenant" y1="${g.h}" y2="${H - g.b}"/></g>
      </svg><div class="bulle" hidden></div>`;
    const svg = zone.querySelector('svg'), bulle = zone.querySelector('.bulle'), survol = zone.querySelector('.survol');
    const passeA = (t) => { let e = null; for (const x of c.etapes) if (x.date <= t) e = x; return e && Memoire.retention(e.S, (t - e.date) / J); };
    svg.onpointermove = (ev) => {
      const b = svg.getBoundingClientRect(), x = Math.min(W - g.d, Math.max(g.g, (ev.clientX - b.left) * W / b.width));
      const t = c.debut + (x - g.g) / (W - g.g - g.d) * (c.fin - c.debut);
      survol.setAttribute('visibility', 'visible');
      survol.firstChild.setAttribute('x1', x); survol.firstChild.setAttribute('x2', x);
      bulle.hidden = false;
      bulle.innerHTML = `<b>${h(jour(t, true))}</b>` + (t < c.maintenant && !c.projete
        ? `<span><i class="cle passe"></i>Estimée : ${pct(passeA(t) ?? 0)}</span>`
        : `<span><i class="cle avec"></i>Avec révision : ${pct(c.avecR(t))}</span><span><i class="cle sans"></i>Sans : ${pct(c.sansR(t))}</span>`)
        + `<span><i class="cle tiret"></i>Seuil : ${pct(c.seuil)}</span>`;
      bulle.style.left = Math.min(b.width - bulle.offsetWidth - 4, Math.max(4, x * b.width / W + (x > W / 2 ? -bulle.offsetWidth - 12 : 12))) + 'px';
    };
    svg.onpointerleave = () => { bulle.hidden = true; survol.setAttribute('visibility', 'hidden'); };
    return c;
  }

  window.Graphique = { dessiner, calculer, curseurMax, pct, jour };
})();
