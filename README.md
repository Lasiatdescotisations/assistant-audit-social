# Assistant Audit Social, par Antevorta

Version **alpha 0.3.0**.

En ligne : https://lasiatdescotisations.github.io/assistant-audit-social/

Page web autonome qui accompagne un audit social et paie : dossiers multiples, pièces demandées et reçues avec relances, 84 contrôles du kit d'audit v2, constats chiffrés selon la prescription, rédaction du rapport et export Word, PDF ou texte.

## Utilisation
- Ouvrir `index.html` dans un navigateur (fonctionne hors ligne).
- Les dossiers sont enregistrés dans le navigateur (localStorage) : rien n'est envoyé sur un serveur. Exporter chaque dossier en JSON pour l'archiver ou le reprendre sur un autre poste.

## Synchronisation entre postes (Firebase)
- Connexion avec le compte Google ; base Firestore en région eur3 (Europe).
- Règles dans `firestore.rules` : seule l'adresse autorisée lit et écrit, et uniquement ses propres documents (`users/{uid}/dossiers/{id}`).
- La configuration web Firebase (`src/firebase-config.json`) n'est pas secrète ; la sécurité repose sur les règles d'accès.
- La synchronisation fonctionne depuis l'adresse github.io (pas depuis le fichier ouvert en local, ni dans l'aperçu claude.ai). Conflit entre deux postes : la version la plus récente l'emporte.
- La version 0.2.0 chiffrait les dossiers avec une phrase secrète ; la 0.3.0 sait les récupérer (Compte et synchronisation › Récupérer) puis les réenregistre en clair.

## Modifier
- `src/page.html` : structure et styles ; `src/app.js` : logique ; `src/kit.json` : pièces et contrôles issus du kit v2 ; `src/firebase-config.json` : projet Firebase.
- `python3 build.py` réassemble `index.html` (JSZip 3.10.1, jsPDF 2.5.1 et PptxGenJS 4.0.1 inclus dans `lib/`, licences MIT).

## Confidentialité
Ne jamais versionner de données client : pas d'export JSON de dossier ni de kit prérempli dans ce dépôt.
