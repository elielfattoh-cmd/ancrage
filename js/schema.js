/* Schéma à compléter : des zones masquées sur une image, à retrouver de mémoire. Positions en % de l'image. */
(function () {
  'use strict';
  const { h } = Rendu;
  const style = (z) => `left:${+z.x}%;top:${+z.y}%;width:${+z.l}%;height:${+z.h}%`;
  const trouver = (q, images) => images.find((x) => x.id === q.schema?.image && /^data:image\//.test(x.data));

  function vue(q, images, montrer) {
    const im = trouver(q, images);
    if (!im) return '<p class="inconnu">Image absente.</p>';
    return `<div class="plan"><img src="${h(im.data)}" alt="Schéma à compléter">${q.schema.zones.map((z, i) => `<span class="masque ${montrer ? 'ouvert' : ''}" style="${style(z)}">${i + 1}</span>`).join('')}</div>`
      + (montrer ? `<ol class="zones">${q.schema.zones.map((z) => `<li>${h(z.nom)}</li>`).join('')}</ol>` : '');
  }

  /* Éditeur : on trace un rectangle au doigt ou à la souris, puis on le nomme. */
  function editer(el, q, images, { choisir, modifie }) {
    const im = trouver(q, images), Z = q.schema.zones;
    el.innerHTML = `<label class="bouton">${im ? 'Changer l’image' : 'Choisir une image'}<input type="file" accept="image/*" hidden></label>`
      + (im ? `<p class="aide">Trace un rectangle sur chaque partie à masquer, puis écris la réponse attendue.</p><div class="plan trace"><img src="${h(im.data)}" alt="Image à masquer" draggable="false">${Z.map((z, i) => `<span class="masque ouvert" style="${style(z)}">${i + 1}</span>`).join('')}</div>
        ${Z.map((z, i) => `<div class="rang zone"><b>${i + 1}</b><input data-z="${i}" value="${h(z.nom)}" aria-label="Réponse de la zone ${i + 1}" placeholder="Réponse de la zone ${i + 1}"><button type="button" class="danger" data-zm="${i}">Retirer</button></div>`).join('')}` : '');
    const refaire = () => { modifie(); editer(el, q, images, { choisir, modifie }); };
    el.querySelector('input[type=file]').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      if (await choisir(f)) { Z.length = 0; refaire(); }
    };
    el.querySelectorAll('[data-z]').forEach((x) => { x.oninput = () => { Z[x.dataset.z].nom = x.value; modifie(); }; });
    el.querySelectorAll('[data-zm]').forEach((x) => { x.onclick = () => { Z.splice(+x.dataset.zm, 1); refaire(); }; });
    const plan = el.querySelector('.trace'); if (!plan) return;
    let dep = null, cadre = null;
    const pos = (e) => { const b = plan.getBoundingClientRect(), c = (v) => Math.min(100, Math.max(0, v)); return [c((e.clientX - b.left) / b.width * 100), c((e.clientY - b.top) / b.height * 100)]; };
    const rect = (e) => { const [x, y] = pos(e), r = (v) => Math.round(v * 10) / 10; return { x: r(Math.min(x, dep[0])), y: r(Math.min(y, dep[1])), l: r(Math.abs(x - dep[0])), h: r(Math.abs(y - dep[1])), nom: '' }; };
    plan.onpointerdown = (e) => { e.preventDefault(); dep = pos(e); cadre = document.createElement('span'); cadre.className = 'masque ouvert'; plan.append(cadre); try { plan.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } };
    plan.onpointermove = (e) => { if (dep) cadre.style.cssText = style(rect(e)); };
    plan.onpointercancel = () => { dep = null; cadre?.remove(); };
    plan.onpointerup = (e) => {
      if (!dep) return;
      const z = rect(e); dep = null; cadre.remove();
      if (z.l < 1.5 || z.h < 1.5) return; // simple toucher, pas un rectangle
      Z.push(z); refaire(); el.querySelector(`[data-z="${Z.length - 1}"]`).focus({ preventScroll: true });
    };
  }
  window.Schema = { vue, editer };
})();
