# Journal des modifications

## 1.2.1
- **Couleur secondaire** (ex-« Couleur d'accent ») : grand panneau avec douze couleurs proposées, un carré d'intensité et de luminosité et une barre de teintes, appliqué en direct.
- **Pipette** : elle fonctionne sous Wayland et relève une couleur n'importe où à l'écran, avec l'outil du système (GNOME).
- **Date d'ajout** : quand Apple n'en donne pas pour un nouveau morceau, l'application note le premier jour où elle le voit. Les morceaux sans date déjà présents dans la bibliothèque restent sans date.

## 1.2.0
- **Connexion avec l'iPhone** : « Se connecter avec un iPhone » fonctionne. Un QR code s'affiche, et le Bluetooth doit être activé sur l'ordinateur et sur l'iPhone.
- **Fenêtre de connexion** : les pages d'Apple n'ont accès qu'à leurs propres cookies (ni caméra, ni position, ni notifications).
- **Enregistrement des playlists** : les changements faits ailleurs pendant une modification sont fusionnés, et l'application prévient avant de fermer si tout n'est pas enregistré.
- **Lecture** : l'icône à gauche d'un morceau le met en pause s'il est en cours, puis le reprend ; bouton « Aléatoire » sur la page d'un album ; message court quand une commande de lecture échoue.
- **Recherche** : photo des artistes, albums sur une seule rangée avec « Tout afficher », nom proche proposé quand Apple ne trouve rien.
- **Filtres** : accents, ordre des mots et fautes de frappe tolérés.
- **Colonnes** : à déplacer, masquer et afficher depuis les en-têtes ; genre et dates plus lisibles.
- **Accessibilité** : flèches Haut et Bas et Entrée dans les listes, focus gardé dans les menus et les fenêtres, boutons plus contrastés.
- **Sécurité du paquet** : l'exécutable installé ne peut plus servir à lancer du code Node (variables d'environnement et options de débogage ignorées) ; outils de fabrication mis à jour.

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
