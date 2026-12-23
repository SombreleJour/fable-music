# Fable Music

Client de bureau **non officiel** pour Apple Music sous Linux. Il est construit avec [Electron castLabs](https://github.com/castlabs/electron-releases), qui prend en charge le DRM Widevine, et [Svelte 5](https://svelte.dev). Il nécessite un abonnement Apple Music.

> ⚠️ Projet personnel, non affilié à Apple. Il réutilise le jeton du lecteur web d'Apple et des points d'accès privés d'`amp-api` : c'est contraire aux conditions d'utilisation d'Apple, et ces points d'accès peuvent changer sans préavis. Fourni tel quel, sans garantie : Apple peut le rendre inutilisable à tout moment, et chacun l'utilise sous sa propre responsabilité. Apple Music est une marque d'Apple Inc. La lecture passe par le DRM Widevine standard : rien n'est téléchargé ni déchiffré en dehors du lecteur.

## Fonctionnalités
- **Bibliothèque** : morceaux et albums, avec filtre, cache disque et mise à jour en arrière-plan ; lecture aléatoire de toute la bibliothèque.
- **Playlists** :
  - sélection multiple et glisser-déposer ;
  - annuler, rétablir, renommer, dupliquer, supprimer, épingler ;
  - date de création ;
  - dossiers et sous-dossiers, avec rangement par glisser-déposer ;
  - actualisation automatique des changements faits ailleurs ;
  - un seul envoi à Apple par lot de modifications.
- **Pages Artiste et Album**, avec liens cliquables partout. Colonne « Ajouté le » : date d'ajout de l'album à la bibliothèque.
- **Connexion** par mot de passe ou avec un iPhone (QR code et Bluetooth).
- **Filtres** qui tolèrent les accents, l'ordre des mots et les fautes de frappe ; colonnes à organiser depuis les en-têtes.
- **Recherche**, page **NEW** (sorties des artistes favoris), **file d'attente** modifiable.
- **Réglages** :
  - interface : thèmes, couleur secondaire, densité, colonnes, raccourcis, zoom, langue FR/EN ;
  - audio et chaîne d'effets façon EasyEffects ;
  - réglages avancés : diagnostic, caches, console API en lecture seule.
- **Qualité** : 256 kbit/s AAC, le maximum du lecteur web d'Apple.

## Installer

### Ubuntu, Debian, Mint, Pop!_OS (paquet .deb)
```bash
sudo apt install ./fable-music_1.2.0_amd64.deb
```
Pour une mise à jour, la même commande remplace l'ancienne version, sans toucher à tes données ni à ta session.

L'application apparaît dans le menu sous le nom **Fable Music** ; on peut aussi la lancer avec la commande `fable-music`. Le paquet installe un profil AppArmor (`/etc/apparmor.d/fable-music`), qui débloque le bac à sable de Chromium sur Ubuntu 24.04 et plus : aucune commande supplémentaire n'est nécessaire.

### Autres distributions (archive .tar.gz)
```bash
tar xzf fable-music-1.2.0.tar.gz
cd fable-music-1.2.0
./fable-music
```

Si le lancement échoue avec `Zygote process exited prematurely`, c'est que le système bloque le bac à sable. Pour savoir si ta machine est concernée :
```bash
sysctl kernel.apparmor_restrict_unprivileged_userns
```
Si la commande répond `= 1`, applique ce correctif dans le dossier décompressé :
```bash
sudo chown root:root chrome-sandbox && sudo chmod 4755 chrome-sandbox
```

### Premier lancement
- Widevine est téléchargé (quelques secondes).
- Une fenêtre de connexion Apple s'ouvre. Le mot de passe et la double authentification restent sur la page d'Apple.
- « Se connecter avec un iPhone » affiche un QR code à scanner : le Bluetooth doit être activé sur l'ordinateur et sur l'iPhone.
- La session dure ensuite environ six mois.

## Problèmes fréquents
| Symptôme | Solution |
|---|---|
| `Zygote process exited prematurely` (archive .tar.gz) | Correctif du bac à sable, section .tar.gz ci-dessus |
| Seuls des extraits de 30 s sont lus | Abonnement inactif, ou Widevine absent : Réglages → Réglages avancés → Réinstaller Widevine |
| La fenêtre de connexion revient sans cesse | Réglages → Réglages avancés → Diagnostic → Tester ; sinon Options → Changer de compte |
| Le son coupe pendant les premières minutes | Corrigé en 1.0.1 : la relecture de la bibliothèque attend la fin du démarrage et ne charge plus que la date des albums. Si ça persiste, le journal (Réglages → Réglages avancés) indique `[lent]` (interface bloquée), `[lecture]` (attente de données audio) et `[bibliothèque]` (durée de la relecture) |

## Données
| Emplacement | Contenu |
|---|---|
| `~/.config/fable-music/` | session Apple (cookies), module Widevine, caches |
| `~/.config/fable-music/user/` | réglages, disposition, raccourcis, thèmes, préréglages audio (voir le `README.md` de ce dossier) |
| `~/.config/fable-music/logs/app.log` | journal, également visible dans Réglages → Réglages avancés |

## Désinstaller
```bash
sudo apt remove fable-music
```

Pour effacer aussi les données (dont la session Apple) :
```bash
rm -rf ~/.config/fable-music
```

Pense ensuite à révoquer la session de l'appareil dans les réglages de ton Apple ID.

## Compiler depuis les sources
Prérequis :
- Linux x86_64 ;
- Node.js 20 ou plus récent, avec `corepack` ;
- git ;
- environ 1,5 Go d'espace disque.

Tout reste dans le dossier du projet : rien n'est installé ailleurs sur le système.

```bash
git clone https://github.com/SombreleJour/fable-music.git && cd fable-music
export COREPACK_HOME="$PWD/.corepack" electron_config_cache="$PWD/.cache/electron" ELECTRON_BUILDER_CACHE="$PWD/.cache/electron-builder"
mkdir -p .corepack/bin && corepack enable --install-directory "$PWD/.corepack/bin" pnpm   # pnpm local (electron-builder l'appelle)
export PATH="$PWD/.corepack/bin:$PATH"
pnpm install
node node_modules/electron/install.js     # Electron castLabs (~120 Mo)
pnpm test                                 # tests de la logique
pnpm dist                                 # → dist/fable-music_<version>_amd64.deb et dist/fable-music-<version>.tar.gz
```

**Lancer depuis les sources sans empaqueter** : `pnpm start`. Les données vont aussi dans `~/.config/fable-music`.

**Icône** : la source est `build/icon.svg`. Pour la changer, remplace `build/icon.png` (512×512), ou modifie `scripts/make-icon.mjs` puis lance `pnpm icon`.

## Organisation
```
main/          processus principal : fenêtre, protocole app://, IPC, permissions, connexion, jeton, journal
preload.cjs    seul pont entre l'interface et Node (liste fixe d'appels)
renderer/      interface Svelte : api/ (Apple), player/ (MusicKit, effets), lib/ (logique testée), i18n/, views/, components/
native/        licences, modification et recette du module main/passkey/webauthn.node (connexion avec l'iPhone)
defaults/user/ réglages et thèmes copiés dans ~/.config/fable-music/user au premier lancement
build/         icône et ressources de paquetage
scripts/       génération de l'icône
tests/         tests node:test
```

## Sécurité
- **Fenêtre de l'application** :
  - `contextIsolation`, `sandbox` et `webSecurity` restent activés, et `nodeIntegration` est désactivé ;
  - l'interface est servie par un protocole `app://` confiné ;
  - navigation et ouverture de fenêtres bloquées en dehors de l'application.
- **Content-Security-Policy** : scripts limités à l'application et au CDN de MusicKit, connexions limitées aux domaines d'Apple.
- **IPC** :
  - chaque appel est refusé s'il ne vient pas de l'interface ;
  - l'écriture de fichiers est limitée à une liste blanche dans le dossier `user/`, avec validation JSON.
- **Permissions** du navigateur : DRM, presse-papiers et plein écran uniquement.
- **Fenêtre de connexion** : elle est limitée à `https://*.apple.com`, et le client ne voit jamais le mot de passe.
- **Données sensibles** : les cookies et les jetons restent dans `~/.config/fable-music`, et n'apparaissent ni dans le journal ni dans l'interface.
- **Limites connues** :
  - MusicKit JS est chargé depuis le CDN d'Apple, sans vérification d'intégrité (SRI).

## Licence
[MIT](LICENSE).

## Historique
Voir [CHANGELOG.md](CHANGELOG.md).
