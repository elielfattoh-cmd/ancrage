# Ancrage

Révision espacée avec une courbe de l'oubli par notion. Tout reste sur l'appareil.

## Ouvrir l'appli
Double-clique sur `index.html` et ouvre-le avec Edge. Aucune installation n'est nécessaire.

Les fiches sont enregistrées dans le navigateur, séparément pour chaque adresse. Pour passer de cette version
à celle installée depuis une adresse web, utilise **Réglages > Exporter**, puis **Importer et fusionner**.

## Règles de calcul (`js/memoire.js`)
- Mémoire estimée : `R = e^(-t/S)`, avec `t` en jours depuis la dernière révision et `S` la solidité du souvenir.
- Rappel quand R atteint 95 % (essentielle), 90 % (normale) ou 80 % (secondaire). Première révision le lendemain.
- `S` augmente après une réussite, d'autant plus que l'oubli avait commencé. Elle baisse après une note sous 3/5.
- Une partie notée sous 3/5 réduit le gain de toute la fiche.
- Comprise : moyenne d'au moins 4/5 sur les 10 dernières révisions, 5 jours différents, dernière note d'au moins 3/5.

Ces coefficients sont des réglages de départ. À partir de 50 révisions utiles, `calibrer` compare les prévisions aux
résultats et ajuste la durée des souvenirs. Ce réglage se désactive dans Réglages.

## Symboles et calculatrice
- `js/clavier.js` : barre de symboles sous les champs de texte. Chaque □ est une case à remplir, la touche Tab passe à la suivante.
- `js/calculatrice.js` : clavier, écran et applications (calculs, graphique, tableau, équations, statistiques, exercice) ;
  `js/editeur.js` : écriture comme sur papier ; `js/moteur.js` : calculs, sans exécuter de code. Une multiplication sans signe passe avant la division : `1÷2π` vaut `1÷(2π)`,
  et l'écriture affichée au-dessus du calcul montre toujours comment il est compris.

## Prévu ensuite
Mind map des relations entre notions, à partir des prérequis, puis éventuellement Google Drive, notifications et temps de réponse.

## Tests
`outils/serveur.ps1` lance l'appli sur http://localhost:8765 ; les tests sont à `/outils/tests.html`.
