# Fichiers de la machine (Lokkal) : réception et envoi — PROJET de contrat, 22.12.2026, à valider par features et dev avant tout écran

Parité ligne 12 (TURBO). Aujourd'hui : `file_offer` n'existe que sur nokker.ai (md/txt/csv/json, ≤ 2 Mo, stocké en base, `GET /v1/files/{id}`). Le web sait déjà afficher la bulle `file` et télécharger (blob, ou lien signé sur iOS). Ce document décrit la VARIANTE LOCALE : le fichier reste sur la machine liée et est servi par le noyau local. Rien ici n'est codé ; les noms de routes sont des propositions pour features.

## 1. Réception : Nina propose un fichier de la machine

- **Outil** `file_offer {path}` dans une session de la machine (même jail que `read_file` : sous la racine de la session, jamais en dehors, liens symboliques résolus avant le contrôle). Effet READ vers la personne ; **pas de copie** : le noyau garde `path` + `sha256` + `size` au moment de l'offre et refuse de servir si le fichier a changé depuis (410 `changed`) — décision à confirmer (copie figée dans `.nokker/offered/` si features préfère, plafond d'espace à fixer).
- **Types** (liste fermée, par extension ET signature) : `zip`, `png`, `jpg`, `pdf`, plus les 4 existants (`md`, `txt`, `csv`, `json`). `Content-Type` = le type de la liste, jamais déduit ; `nosniff`, `Content-Disposition: attachment`, CSP `sandbox; default-src 'none'`, `Cache-Control: private, no-store` (mêmes règles que FILE-OFFER.md §4). Jamais `html`/`svg`.
- **Taille max** : proposée 25 Mo par fichier (zip de livrable) ; au-delà, refus clair avec la taille. Quota de fichiers vivants : 20 par machine, durée de vie 7 jours (nombre et durée à fixer).
- **Bulle** `kind:"file"`, `state: {file_id: "lf_"+16 hex, name, size, type, expires_at, origin: "machine", machine_id: "mc_…"}` (le web aiguille sur `origin`; absent = cloud, comportement actuel inchangé).
- **Routes** (noyau local) : `GET /v1/local/files/{id}`, `POST /v1/local/files/{id}/link` (lien signé 2 min), `GET /v1/local/files`, `DELETE /v1/local/files/{id}` ; **via la passerelle** pour un client distant (téléphone) : `GET /v1/link/machines/{m}/files/{id}` (+ `/link`), en flux, mêmes en-têtes. Erreurs : 404 pas à toi / inconnu, 410 expiré ou modifié, 413 trop gros, 502 machine hors ligne (le web dit « la machine est éteinte »).
- **Capacité** : `GET /v1/capabilities` expose `local_files: true` ; le web n'affiche rien de neuf sans elle.

## 2. Carte quand le fichier sort de la machine

Un fichier lu par le client LOCAL (la page servie par la machine elle-même, même origine) ne sort pas : pas de carte. Dès qu'il traverse la passerelle vers un autre appareil (téléphone, web cloud), ses octets transitent par le relais : **carte d'approbation `file_egress`** « Envoyer <nom> (<taille>) vers cet appareil ? », une fois par fichier et par appareil, avec Autoriser/Refuser ; refus = 403 `egress_denied`. Contenu de la carte : nom, taille, type, empreinte courte, appareil demandeur. À décider par features/dev : (a) la carte se pose à la demande (premier `GET` distant → 202 `approval_required` + carte) ou (b) à l'offre. Le web gère (a) : bouton « Télécharger » → « En attente de ton accord sur la machine » → téléchargement dès l'accord.

## 3. Envoi : la personne dépose un fichier pour Nina

- **Route** `POST /v1/local/uploads` (multipart, champ `file`, + `thread_id`) ; via passerelle `POST /v1/link/machines/{m}/uploads`. Réponse `{upload_id: "lu_…", name, size, type}`. Le message part ensuite avec `attachments:[{kind:"file", upload_id}]` (même mécanisme que `texts`/`images`).
- **Types** acceptés : `pdf`, `png`, `jpg`, `zip` (ZIP : jamais extrait par le noyau sans carte ; zip-bomb : refus au-delà de 200 Mo décompressé), `md`, `txt`, `csv`, `json` ; ≤ 25 Mo. Pose du fichier dans `.nokker/inbox/<thread>/` de la session, jamais ailleurs, nom assaini ; la voix du modèle reçoit son chemin.
- **Confidentialité** : le fichier ne va PAS au modèle sans carte quand le modèle est hors machine (cloud). Une carte `file_to_model` « Lire <nom> avec <modèle> ? » est à poser par le noyau avant tout envoi du contenu ; refus = le fichier reste sur la machine, Nina le sait. (Dans le cloud nokker.ai l'envoi de fichier n'existe pas aujourd'hui : hors périmètre ; images et texte extrait sur l'appareil restent comme maintenant.)
- **Côté web** : entrée « Fichier » dans le menu Joindre (derrière `local_files`), puces de pièces jointes existantes, progression, erreurs 413/415 en clair.

## 4. Questions pour features (réponses attendues avant l'écran)

1. Copie figée ou `path` + empreinte ? Où, quel plafond d'espace ?
2. Taille max (25 Mo ?), quota, durée de vie.
3. Carte `file_egress` : à la demande (a) ou à l'offre (b) ? Qui la tient pour un fichier déjà approuvé (par appareil) ?
4. Carte `file_to_model` pour l'envoi : même forme que les cartes de lecture de fichier existantes ?
5. Négociation `X-Nokker-Kinds` : `file` est déjà annoncé par le web ; `origin` est un champ additif de l'état, sans nouveau kind.
6. Lien signé `/link` pour iOS : même durée (2 min) et même HMAC que le cloud ?

## 5. Ce que fera le web (après accord)

`FileOffer.tsx` lit `state.origin`; `machine` → client de la passerelle (`getMachineFile`, `linkMachineFile`) au lieu de `client.getFile` ; états : en attente d'accord / hors ligne / modifié / trop gros ; téléchargement identique (blob, lien signé iOS). Envoi : `composer` + `uploadMachineFile`. Tests vitest + mock-server (routes ci-dessus sous `MOCK_LOCAL_FILES=1`), e2e rejoué par NDyGen. Textes EN/FR listés pour gel HPC avant intégration.

## 6. Décisions de dev (22.12.2026) : elles remplacent les propositions ci-dessus quand elles diffèrent

- `path` + `sha256`, sans copie ; 410 `changed` si le fichier a changé depuis l'offre.
- 25 Mo par fichier, 20 fichiers vivants, 7 jours.
- Carte de sortie `file_egress` au PREMIER `GET` distant (option a : 202 `approval_required` + carte), une fois par fichier et par appareil.
- Lien signé : même HMAC et même durée (2 min) que le cloud.
- **Secrets** : `file_offer` applique la même liste de refus que `read_file` (`.env*`, clés ssh et pem, coffre, `~/.config/ninabot`, `*.key`, `id_*`), même sous la racine de la session. Refus avec la raison ; jamais de carte pour un fichier refusé.
- **Classe** : sous une classe confidentielle, Astral ou inconnue (politique armée), la sortie vers un autre appareil passe par la carte avec la mention « confidentiel », et `file_to_model` vers un modèle hors machine est REFUSÉ (comme `judge_class`). Texte de la mention : gel HPC.
- **Journal** : chaque offre et chaque sortie est journalisée (nom, taille, empreinte, appareil, décision), jamais le contenu.
- Tests noyau à couvrir (features) : évasion par lien symbolique, secret refusé sous la racine, 410 si le fichier change, carte de sortie et refus 403, zip-bomb, classe confidentielle côté modèle et côté appareil.
- Côté web (moi, après le noyau) : états « en attente de ton accord sur la machine », « refusé : fichier secret », « modifié depuis », « confidentiel » sur la carte de sortie ; les textes EN/FR passent par HPC avant intégration.
