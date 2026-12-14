# Journal des modifications

## 1.0.0
Première version empaquetée. Elle reprend toutes les fonctionnalités du prototype [musique-poc](https://github.com/SombreleJour/musique-poc), avec ces changements :
- **Paquets** : `.deb` (Ubuntu, Debian et dérivées), avec profil AppArmor pour le bac à sable de Chromium, et archive `.tar.gz`. Les deux sont fabriqués par electron-builder avec l'Electron castLabs (Widevine).
- **Données** : elles passent dans `~/.config/fable-music`. La personnalisation est créée au premier lancement à partir de `defaults/user`, sans jamais écraser les fichiers existants.
- **Journal intégré** (`logs/app.log`) : processus principal et console de l'interface, visibles dans Réglages → Réglages avancés.
- Nom **Fable Music** et icône provisoire, générée par `scripts/make-icon.mjs`.
