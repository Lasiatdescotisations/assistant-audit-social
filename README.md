# Assistant Audit Social, par Antevorta

Version **alpha 0.1.0**. Dépôt privé.

Page web autonome qui accompagne un audit social et paie : dossiers multiples, pièces demandées et reçues avec relances, 84 contrôles du kit d'audit v2, constats chiffrés selon la prescription, rédaction du rapport et export Word, PDF ou texte.

## Utilisation
- Ouvrir `index.html` dans un navigateur (fonctionne hors ligne).
- Les dossiers sont enregistrés dans le navigateur (localStorage) : rien n'est envoyé sur un serveur. Exporter chaque dossier en JSON pour l'archiver ou le reprendre sur un autre poste.

## Modifier
- `src/page.html` : structure et styles ; `src/app.js` : logique ; `src/kit.json` : pièces et contrôles issus du kit v2.
- `python3 build.py` réassemble `index.html` (JSZip 3.10.1 et jsPDF 2.5.1 inclus dans `lib/`, licences MIT).

## Confidentialité
Ne jamais versionner de données client : pas d'export JSON de dossier ni de kit prérempli dans ce dépôt.
