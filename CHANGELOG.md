# Journal des modifications

## 1.1.0
- **Dossiers de playlists** :
  - créer, renommer, déplacer et supprimer des dossiers et des sous-dossiers, avec une page par dossier ;
  - ranger une playlist par glisser-déposer dans le bandeau ou sur la page d'un dossier, ou en cocher plusieurs d'un coup ;
  - supprimer un dossier propose d'abord de remonter son contenu. Rien n'est supprimé tant qu'Apple n'a pas confirmé la place de chaque playlist concernée.
- **Menus** : le même menu de playlist sur sa page, au clic droit dans le bandeau et sur la page d'un dossier. La description s'y modifie sur plusieurs lignes et peut être vidée.
- **Actualisation automatique** : les playlists et le bandeau sont relus toutes les 60 s, au retour sur la fenêtre et après un ajout, sans toucher à une modification ou à une saisie en cours.
- **Lecture** :
  - le morceau choisi est bien celui qui démarre : les morceaux indisponibles et les doublons décalaient la lecture ;
  - les morceaux indisponibles sont grisés ;
  - la lecture automatique envoie à Apple les bons identifiants quand la file contient des doublons.
- **File d'attente** : le haut reste visible pendant le défilement, la colonne Durée est retirée, et un glisser de plusieurs morceaux montre leurs pochettes et leur nombre.
- **Bouton « ⋯ » d'un morceau** : le menu s'ouvre de nouveau.
- **Délai maximal** sur les appels à Apple (30 s en lecture, 60 s en écriture), avec un message clair au lieu d'un chargement sans fin.
- **Sécurité** : ajout d'une Content-Security-Policy.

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
