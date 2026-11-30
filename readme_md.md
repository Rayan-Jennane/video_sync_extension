# SyncDuo

**SyncDuo** est une extension Chrome (Manifest V3) légère permettant de regarder des vidéos en synchronisation à deux sur n'importe quel site de streaming, en peer-to-peer (WebRTC), sans serveur intermédiaire pour les données.

## Fonctionnalités

* **Synchronisation universelle** : détecte automatiquement le lecteur vidéo principal (y compris dans les `<iframe>`) et synchronise la lecture, la pause et le déplacement dans la timeline.

* **Connexion directe (P2P)** : utilise WebRTC via PeerJS dans un document *offscreen* Chrome, ce qui évite les blocages liés aux politiques de sécurité (CSP) des sites de streaming.

* **Chat intégré & réactions** : discutez en direct et envoyez un coucou (`👋`) animé par-dessus la vidéo.

* **Interface discrète** : panneau flottant isolé (Shadow DOM), réductible en bulle avec indicateur de message non lu, et compatible avec le mode plein écran.

* **Aucune inscription** : créez une salle en un clic et partagez le code à 5 caractères.

## Installation (Mode développeur)

1. Clonez ou téléchargez ce dépôt :

```
git clone https://github.com/Rayan-Jennane/video_sync_extension.git

```

2. Ouvrez Chrome (ou un navigateur basé sur Chromium comme Brave, Edge, Opera) et rendez-vous sur `chrome://extensions/`.

3. Activez le **Mode développeur** en haut à droite.

4. Cliquez sur **Charger l'extension non empaquetée** et sélectionnez le dossier du projet.

## Utilisation

1. Ouvrez la même vidéo chacun de votre côté dans votre navigateur.

2. Cliquez sur l'icône **SyncDuo** dans la barre d'extensions (ou utilisez le panneau en bas à droite).

3. **Hôte** : cliquez sur **Créer une salle**, puis copiez le code généré et envoyez-le à votre partenaire.

4. **Invité** : entrez le code reçu et cliquez sur **Rejoindre**.

5. Une fois connectés, les actions sur la vidéo (`play`, `pause`, `seek`) sont automatiquement synchronisées.

## Architecture du projet

```
syncduo/
├── manifest.json     # Configuration Manifest V3 et permissions
├── background.js     # Service worker : relais des messages et état de session
├── content.js        # Détection vidéo, synchronisation et panneau UI (Shadow DOM)
├── offscreen.html    # Document invisible hébergeant la connexion WebRTC
├── offscreen.js      # Gestion des salles et des échanges PeerJS
└── peerjs.min.js     # Bibliothèque PeerJS embarquée

```

## Confidentialité

* Aucune donnée de navigation n'est collectée ni stockée.

* Les messages du chat et les événements de synchronisation transitent directement entre les deux navigateurs via WebRTC.

* PeerJS est uniquement utilisé pour la mise en relation initiale (signaling).

## Licence

Ce projet est distribué sous licence MIT.