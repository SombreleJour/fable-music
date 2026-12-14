# Journal des modifications

## 1.0.1
- **Correction des coupures du son au démarrage** :
  - la bibliothèque était relue dès le lancement avec l'album complet de chaque morceau, 6 pages à la fois, ce qui bloquait le fil d'exécution partagé avec MusicKit ;
  - elle ne demande plus que la date de l'album (`fields[library-albums]=dateAdded`), avec un repli automatique si Apple refuse ;
  - elle démarre environ 10 s après le lancement, au premier moment calme, et lit 2 pages à la fois en rendant la main au lecteur entre chaque page.
- **Journal de diagnostic** : `[lent]` pour une interface bloquée plus de 200 ms, `[lecture]` pour une attente de données audio, `[bibliothèque]` pour la durée de la relecture.

## 1.0.0
Première version empaquetée. Elle reprend toutes les fonctionnalités du prototype [musique-poc](https://github.com/SombreleJour/musique-poc), avec ces changements :
- **Paquets** : `.deb` (Ubuntu, Debian et dérivées), avec profil AppArmor pour le bac à sable de Chromium, et archive `.tar.gz`. Les deux sont fabriqués par electron-builder avec l'Electron castLabs (Widevine).
- **Données** : elles passent dans `~/.config/fable-music`. La personnalisation est créée au premier lancement à partir de `defaults/user`, sans jamais écraser les fichiers existants.
- **Journal intégré** (`logs/app.log`) : processus principal et console de l'interface, visibles dans Réglages → Réglages avancés.
- Nom **Fable Music** et icône provisoire, générée par `scripts/make-icon.mjs`.
