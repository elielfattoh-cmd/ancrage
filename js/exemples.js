/* Trois fiches de départ en RDM, supprimables. */
(function () {
  'use strict';
  const poutre = (charge) => `~~~svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 170" font-family="sans-serif" font-size="15"><rect width="420" height="170" fill="#fff"/><g stroke="#222" stroke-width="2" fill="none"><path d="M50 90H370" stroke-width="5"/><path d="M50 93l-12 20h24zM370 93l-12 20h24zM34 118h32M354 118h32"/><path d="M50 145H370M50 139v12M370 139v12" stroke-width="1"/>${charge}</g><g fill="#222"><text x="24" y="95">A</text><text x="384" y="95">B</text><text x="205" y="140">L</text></g></svg>
~~~`;
  const FLECHE = (x) => `<path d="M${x} 48V84M${x - 5} 75l5 9 5-9"/>`;
  const REPARTIE = poutre('<path d="M50 48H370"/>' + [50, 90, 130, 170, 210, 250, 290, 330, 370].map(FLECHE).join('') + '<text x="203" y="38" fill="#222" stroke="none">q</text>');
  const PONCTUELLE = poutre('<path d="M160 25V84M154 73l6 11 6-11"/><path d="M50 122H160M50 117v10M160 117v10" stroke-width="1"/><text x="170" y="38" fill="#222" stroke="none">P</text><text x="100" y="117" fill="#222" stroke="none">a</text>');

  const MD = String.raw`---
notion: Principe fondamental de la statique (PFS)
matiere: RDM
importance: essentielle
---

## Définition

Si un solide est en équilibre par rapport à un repère galiléen, alors la **somme des forces extérieures** est nulle et la **somme des moments** de ces actions, calculée en un même point quelconque, est nulle :

$$\sum \vec{F}_{ext} = \vec{0} \qquad \sum \vec{M}_{/A}(\vec{F}_{ext}) = \vec{0}$$

## Question 1

Combien d'équations scalaires le PFS fournit-il dans le plan, et combien dans l'espace ?

### Réponse

- Dans le plan : **3** équations, $\sum F_x = 0$, $\sum F_y = 0$ et $\sum M_{/A} = 0$.
- Dans l'espace : **6** équations, trois de forces et trois de moments.

## Question 2

Pourquoi faut-il isoler le solide avant d'appliquer le PFS ?

### Réponse

Pour distinguer les actions **extérieures**, seules présentes dans les équations, des actions **intérieures**, qui s'annulent deux à deux. Isoler, c'est tracer la frontière du système, puis remplacer chaque appui par les actions qu'il exerce.

## Question 3

Quelles actions de contact un appui simple, une articulation et un encastrement peuvent-ils transmettre dans le plan ?

### Réponse

| Appui | Inconnues |
|---|---|
| Appui simple | 1 : force perpendiculaire à l'appui |
| Articulation | 2 : $R_x$ et $R_y$ |
| Encastrement | 3 : $R_x$, $R_y$ et un moment $M$ |

## Question 4

Quand dit-on qu'une structure est isostatique ou hyperstatique ?

### Réponse

- **Isostatique** : les équations de la statique suffisent, tout juste, à trouver les réactions.
- **Hyperstatique** : il y a plus d'inconnues que d'équations indépendantes. Il faut ajouter des conditions de déformation.

Compter les inconnues ne suffit pas toujours : il faut aussi vérifier que la structure n'est pas un mécanisme.

## Exercice 5

Une poutre AB sur deux appuis, de portée {{L}} m, porte une charge ponctuelle de {{P}} kN à {{a}} m de A. Son poids propre est négligé. Calcule la réaction verticale en A.

PONCTUELLE

### Variables

- L = 4 à 10, pas 0.5, unité m
- P = 10 à 60, pas 5, unité kN
- a = 1 à 8, pas 0.5, unité m

### Calculs

- d = L - a, unité m, décimales 2
- RA = P*(L-a)/L, unité kN, décimales 2
- RB = P*a/L, unité kN, décimales 2

### Contraintes

- a < L

### Résultat

RA

### Réponse

On isole la poutre, puis on écrit l'équilibre des moments en B, ce qui élimine $R_B$ :

$$R_A \times L - P \times (L - a) = 0$$

$$R_A = \frac{P(L-a)}{L} = \frac{ {{P}} \times {{d}} }{ {{L}} } = {{RA}} \text{ kN}$$

Vérification : $R_B = \frac{P\,a}{L} = {{RB}}$ kN, et $R_A + R_B = {{P}}$ kN, aux arrondis près.

---
notion: Hypothèses générales de la RDM
matiere: RDM
importance: essentielle
---

## Définition

Ce sont les simplifications qui permettent de calculer une pièce comme une **poutre**. Elles portent sur :

- le **matériau** : continu, homogène, isotrope, élastique linéaire ;
- la **géométrie** : une pièce longue par rapport à sa section, avec une ligne moyenne droite ou peu courbée ;
- les **déformations** : petites, avec des sections droites qui restent planes ;
- les **charges** : appliquées progressivement, sans effet dynamique.

## Question 1

Que signifient « continu », « homogène » et « isotrope » ?

### Réponse

- **Continu** : pas de vide ni de fissure à l'échelle étudiée.
- **Homogène** : mêmes propriétés en tout point.
- **Isotrope** : mêmes propriétés dans toutes les directions.

L'acier s'en approche bien. Le bois n'est pas isotrope, et le béton armé n'est pas homogène.

## Question 2

Que dit l'hypothèse de Navier-Bernoulli, et à quoi sert-elle ?

### Réponse

Les sections droites restent **planes** et **perpendiculaires à la ligne moyenne** après déformation. En flexion, la déformation varie donc linéairement sur la hauteur de la section. Avec un matériau élastique linéaire, on obtient :

$$\sigma(y) = \frac{M}{I}\, y$$

au signe près, selon la convention choisie.

## Question 3

Que dit le principe de Saint-Venant ?

### Réponse

Assez loin de la zone où une charge est appliquée, les contraintes ne dépendent que de la **résultante et du moment** de cette charge, pas de la façon dont elle est répartie. Les formules de la RDM ne sont donc pas fiables tout près des appuis et des charges concentrées.

## Question 4

À quoi sert l'hypothèse des petites déformations ?

### Réponse

Elle permet d'écrire l'équilibre sur la **géométrie initiale**, non déformée. Avec un matériau élastique linéaire, elle permet aussi le **principe de superposition** : l'effet de plusieurs charges est la somme des effets de chacune.

Elle n'est plus suffisante, par exemple, pour étudier le flambement.

## Question 5

Que dit la loi de Hooke, et dans quel domaine est-elle valable ?

### Réponse

En traction ou compression simple, la contrainte est proportionnelle à la déformation :

$$\sigma = E\,\varepsilon$$

$E$ est le module de Young. La loi est valable dans le **domaine élastique linéaire** : la pièce reprend sa forme quand on retire la charge.

---
notion: Moment fléchissant d'une poutre sur deux appuis
matiere: RDM
importance: normale
---

## Définition

Dans une section, le moment fléchissant $M$ est le moment, par rapport au centre de cette section, des actions exercées par une partie de la poutre sur l'autre. Il traduit la **flexion**.

Pour une charge uniformément répartie $q$ sur une portée $L$ :

$$M(x) = \frac{q\,x\,(L-x)}{2} \qquad M_{max} = \frac{qL^2}{8} \text{ à mi-portée}$$

## Question 1

Quel lien existe entre l'effort tranchant et le moment fléchissant ?

### Réponse

L'effort tranchant est la dérivée du moment, au signe près selon la convention :

$$\left| \frac{dM}{dx} \right| = |V|$$

À l'intérieur de la travée, le moment est donc extrême là où l'effort tranchant **s'annule ou change de signe**.

## Question 2

Quelle est l'allure du diagramme des moments sous une charge répartie uniforme, puis sous une charge ponctuelle ?

### Réponse

- Charge répartie uniforme : une **parabole**, maximale à mi-portée.
- Charge ponctuelle : deux **droites**, avec un sommet sous la charge.

Le moment est nul aux deux appuis simples dans les deux cas.

## Question 3

Si la portée double et que la charge répartie reste la même, que devient le moment maximal ?

### Réponse

Il est multiplié par **4**, car il dépend de $L^2$.

## Exercice 4

Une poutre sur deux appuis simples, de portée {{L}} m, porte une charge uniformément répartie de {{q}} kN/m, poids propre compris. Calcule le moment fléchissant maximal.

REPARTIE

### Variables

- L = 3 à 8, pas 0.5, unité m
- q = 5 à 20, unité kN/m

### Calculs

- R = q*L/2, unité kN, décimales 2
- M = q*L^2/8, unité kN·m, décimales 2

### Résultat

M

### Réponse

1. Par symétrie, chaque réaction vaut $\frac{qL}{2} = {{R}}$ kN.
2. L'effort tranchant s'annule à mi-portée : le moment y est maximal.

$$M_{max} = \frac{qL^2}{8} = \frac{ {{q}} \times {{L}}^2 }{8} = {{M}} \text{ kN·m}$$

## Exercice 5

Une section rectangulaire de largeur {{b}} cm et de hauteur {{h}} cm est soumise à un moment fléchissant de {{M}} kN·m autour de son axe horizontal. Calcule la contrainte normale maximale.

### Variables

- b = 10 à 20, pas 2, unité cm
- h = 24 à 40, pas 2, unité cm
- M = 10 à 40, pas 5, unité kN·m

### Calculs

- W = b*h^2/6, unité cm³, décimales 0
- sigma = M*1000/W, unité MPa, décimales 2

### Résultat

sigma

### Réponse

1. Module de flexion : $W = \frac{bh^2}{6} = \frac{ {{b}} \times {{h}}^2 }{6} = {{W}}$ cm³.
2. Contrainte : $\sigma_{max} = \frac{M}{W}$. Avec $M$ en kN·m et $W$ en cm³, on multiplie par 1000 pour obtenir des MPa.

$$\sigma_{max} = \frac{ {{M}} \times 1000 }{ {{W}} } = {{sigma}} \text{ MPa}$$
`;

  window.Exemples = () => {
    const ids = ['exemple-pfs', 'exemple-hypotheses', 'exemple-moment'];
    return Fiches.lire(MD.replace('PONCTUELLE', PONCTUELLE).replace('REPARTIE', REPARTIE)).map((n, i) => ({
      ...n, id: ids[i], creeLe: 1767222000000 + i, modifieLe: 1767222000000,
      questions: n.questions.map((q, k) => ({ ...q, id: `${ids[i]}-q${k + 1}` })),
    }));
  };
})();
