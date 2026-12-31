/* Une notion <-> un fichier .md lisible dans Obsidian. Le même format sert à l'import depuis Claude. */
(function () {
  'use strict';
  const IMPORTANCES = ['essentielle', 'normale', 'secondaire'];
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16);
  const liste = (t) => (t || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (/^[-*]\s/.test(l) ? l : '- ' + l)).join('\n');

  function ecrire(n) {
    let s = `---\nnotion: ${n.nom}\nmatiere: ${n.matiere}\nimportance: ${n.importance}\nid: ${n.id}\nmodifiee: ${new Date(n.modifieLe).toISOString()}\n---\n\n# ${n.nom}\n\n## Définition\n\n${n.definition.trim()}\n`;
    n.questions.forEach((q, i) => {
      const ex = q.type === 'exercice';
      s += `\n## ${ex ? 'Exercice' : 'Question'} ${i + 1}\n\n${q.question.trim()}\n`;
      if (ex) {
        s += `\n### Variables\n\n${liste(q.exercice.variables)}\n\n### Calculs\n\n${liste(q.exercice.calculs)}\n`;
        if (q.exercice.contraintes.trim()) s += `\n### Contraintes\n\n${liste(q.exercice.contraintes)}\n`;
        if (q.exercice.resultat.trim()) s += `\n### Résultat\n\n${q.exercice.resultat.trim()}\n`;
      }
      s += `\n### Réponse\n\n${q.reponse.trim()}\n`;
    });
    return s;
  }

  const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function lireUne(entete, corps) {
    const champs = {};
    entete.split('\n').forEach((l) => { const m = l.match(/^\s*([\p{L}]+)\s*:\s*(.*)$/u); if (m) champs[sansAccent(m[1])] = m[2].trim().replace(/^(["'])(.*)\1$/, '$2'); });
    const n = { id: uid(), nom: champs.notion || '', matiere: champs.matiere || 'Sans matière',
      importance: IMPORTANCES.includes(sansAccent(champs.importance || '')) ? sansAccent(champs.importance) : 'normale',
      definition: '', questions: [], images: [], sauvegardes: [], creeLe: Date.now(), modifieLe: Date.now() };
    let q = null, cible = null, cloture = null, tampon = [];
    const vider = () => { if (cible) cible(tampon.join('\n').trim()); tampon = []; };
    for (const l of corps.split('\n')) {
      const f = l.match(/^\s*(`{3,}|~{3,})/);
      if (f) { if (!cloture) cloture = f[1]; else if (f[1].startsWith(cloture)) cloture = null; }
      const titre = !cloture && !f && l.match(/^(#{1,3})\s+(.+?)\s*:?\s*$/);
      const nom = titre && sansAccent(titre[2]);
      if (titre && titre[1] === '#' ) { vider(); cible = null; continue; }
      if (titre && titre[1] === '##' && /^definition/.test(nom)) { vider(); cible = (t) => { n.definition = t; }; continue; }
      if (titre && titre[1] === '##' && /^(question|exercice)\b/.test(nom)) {
        vider();
        q = { id: uid(), type: nom.startsWith('ex') ? 'exercice' : 'comprehension', question: '', reponse: '', exercice: { variables: '', calculs: '', contraintes: '', resultat: '' } };
        n.questions.push(q);
        const cq = q; cible = (t) => { cq.question = t; }; continue;
      }
      const sous = titre && titre[1] === '###' && q && nom.match(/^(reponse|solution|variables|calculs|contraintes|resultat)s?$/);
      if (sous) {
        vider();
        const cq = q, c = sous[1];
        cible = c === 'reponse' || c === 'solution' ? (t) => { cq.reponse = t; } : (t) => { cq.exercice[c] = c === 'resultat' ? t.replace(/^[-*]\s+/, '') : t; };
        continue;
      }
      tampon.push(l);
    }
    vider();
    return n;
  }

  function problemes(n) {
    const p = [];
    if (!n.nom.trim()) p.push('Le nom de la notion est vide.');
    if (!n.definition.trim()) p.push('La définition est vide.');
    n.questions.forEach((q, i) => {
      if (!q.question.trim()) p.push(`Question ${i + 1} : l'énoncé est vide.`);
      if (!q.reponse.trim()) p.push(`Question ${i + 1} : la réponse est vide.`);
      if (q.type === 'exercice') { const e = Exercices.verifier(q); if (e) p.push(`Exercice ${i + 1} : ${e}`); }
    });
    return p;
  }

  function lire(texte) {
    let t = String(texte).replace(/\r/g, '').replace(/^\ufeff/, '');
    t = t.replace(/^`{4,}.*$/gm, ''); // bloc de code à quatre accents ajouté par Claude
    t = t.replace(/^```(?:markdown|md|yaml)?[ \t]*\n(?=---\n)/gm, '');
    const re = /^---[ \t]*\n((?:[^\n]*\n)*?)---[ \t]*$/gm, trouves = [];
    let m;
    while ((m = re.exec(t))) {
      if (/^\s*notion\s*:/mi.test(m[1]) && !/^#/m.test(m[1])) trouves.push({ debut: m.index, fin: re.lastIndex, entete: m[1] });
      else re.lastIndex = m.index + 3; // simple filet horizontal : on repart juste après
    }
    return trouves.map((x, i) => lireUne(x.entete, t.slice(x.fin, trouves[i + 1]?.debut)));
  }

  const CONSIGNE = `Tu prépares des fiches de révision de génie civil à partir du cours que je te donne. Réponds uniquement avec les fiches, dans un seul bloc de code délimité par quatre accents graves, au format Markdown exact ci-dessous. Tu peux enchaîner plusieurs fiches dans le même bloc.

RÈGLES
- Une fiche = une notion qui se comprend seule.
- 5 questions par défaut, moins ou plus si la notion le justifie. Des questions de compréhension, pas des détails à réciter.
- Si la notion se calcule, ajoute un ou deux exercices types. Leurs nombres changent à chaque révision : écris {{NOM}} partout où une valeur apparaît, dans l'énoncé ET dans la réponse.
- Formules en LaTeX entre $…$ dans le texte, ou $$…$$ seules sur leur ligne.
- Schéma utile : un bloc ~~~svg … ~~~ avec un SVG simple (viewBox, traits noirs, fond blanc). Un schéma ne change pas avec les nombres : mets-y des lettres.
- N'invente rien qui contredise mon cours. Signale un doute dans la réponse par « À vérifier : ».
- importance : essentielle, normale ou secondaire.

RÈGLES DES EXERCICES
- Variables : « - L = 3 à 8, pas 0.5, unité m » ou une liste « - b = 20 | 25 | 30, unité cm ». Point décimal, valeurs réalistes.
- Calculs : « - M = q*L^2/8, unité kN·m, décimales 2 ». Opérateurs + - * / ^ et parenthèses ; fonctions sqrt, sin, cos, tan, asin, acos, atan, rad, deg, exp, ln, log, abs, min, max ; constante pi. Les angles sont en radians : écris sin(rad(a)) pour des degrés. Écris les conversions d'unités dans la formule.
- Noms de variables : lettres, chiffres et _ seulement.
- Contraintes, facultatif : « - a < L ».
- Résultat : le nom du calcul que je dois trouver.
- Vérifie chaque formule sur un exemple avant de répondre.

FORMAT
---
notion: Moment fléchissant maximal
matiere: RDM
importance: essentielle
---

# Moment fléchissant maximal

## Définition

Texte de la définition, avec $M = \\frac{qL^2}{8}$.

## Question 1

Énoncé de la question ?

### Réponse

Réponse expliquée.

## Exercice 2

Une poutre sur deux appuis de portée {{L}} m porte une charge répartie de {{q}} kN/m. Calcule le moment maximal.

### Variables

- L = 3 à 8, pas 0.5, unité m
- q = 5 à 20, unité kN/m

### Calculs

- M = q*L^2/8, unité kN·m, décimales 2

### Résultat

M

### Réponse

$$M = \\frac{qL^2}{8} = \\frac{ {{q}} \\times {{L}}^2}{8} = {{M}} \\text{ kN·m}$$

MON COURS :
`;

  window.Fiches = { ecrire, lire, problemes, uid, IMPORTANCES, CONSIGNE, sansAccent };
})();
