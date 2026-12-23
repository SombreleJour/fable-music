# Personnalisation

Le plus simple : **Options → Réglages** dans l'application. Tout ce qui y est réglé est écrit ici, et tout ce que tu modifies ici à la main s'applique **à chaud**.

| Fichier | Rôle |
|---|---|
| `config.json` | thème, couleur secondaire (`accent`), taille du texte, langue, qualité audio, volume (départ / mémorisé), lecture automatique, chaîne d'effets audio (`audioEffects`), enregistrement auto des playlists, page NEW, journal verbeux |
| `layout.json` | taille de fenêtre (au démarrage), barre latérale `left`/`right` et largeur, densité (`rowHeight`), taille des pochettes, colonnes des listes (`index`, `artwork`, `title`, `artist`, `album`, `dateAdded`, `duration`, ou n'importe quel attribut Apple comme `genreNames`, `releaseDate`, `composerName`, avec leur largeur en px ou en `fr`), largeur de la file d'attente (`queue.width`) |
| `keybindings.json` | raccourcis : une touche ou une liste (`"Ctrl+Alt+Z"`, `"Alt+ArrowLeft"`, `"Space"`…). Par défaut : Ctrl+Z = page précédente, Ctrl+Alt+Z = annuler une modification de playlist, Ctrl+L = file d'attente, Ctrl +/−/0 = zoom |
| `themes/*.css` | thèmes : surcharge des variables de `renderer/theme/default.css` ou de n'importe quel sélecteur |
| `audio-presets/*.json` | préréglages de la chaîne d'effets (Réglages → Audio avancé) |

Une valeur absente garde sa valeur par défaut. Une erreur de JSON s'affiche en haut à droite.
