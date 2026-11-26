#import "template.typ": *

#show: project.with(
  title: "T.P. Signalements urbains",
  authors: (
    (name: "Bilal Houari", email: "houari.bilal@etu.uae.ac.ma", affiliation: "Master I.D.I.A."),
  ),
  date: "20 Novembre, 2026",
)

#let shot(path, caption, width: 90%) = figure(
  rect(stroke: gray, inset: 4pt, image(path, width: width)),
  caption: caption,
)

#show raw.where(block: false): it => box(
  fill: luma(240),
  inset: (x: 3pt),
  outset: (y: 3pt),
  radius: 3pt,
  text(font: "Adwaita Mono", size: 0.86em, it),
)

#show raw.where(block: true): it => block(
  width: 100%,
  fill: luma(246),
  radius: 3pt,
  inset: 8pt,
  text(font: "Adwaita Mono", size: 0.78em, it),
)

Le but de ce mini-projet est de créer une application décentralisée pour signaler des problèmes urbains et suivre leur traitement par la municipalité. Comme pour le TP Certificate Registry, j'utilise Foundry pour le contrat et Anvil pour la blockchain locale. L'architecture reste très proche du TP précédent, appliquée à un autre domaine. La page web en React permet de créer un signalement, de l'affecter à une équipe, de changer son statut et de consulter son historique.

= Le contrat

Le contrat `UrbanIssueRegistry` enregistre chaque signalement avec un identifiant unique, un type, une localisation, une description, une date, une priorité et l'adresse du citoyen. Le statut suit le cycle :
#align(center)[`Reported → Assigned → InProgress → Resolved → Closed`]

La création d'un signalement est publique. Seul le propriétaire du contrat, qui représente la municipalité, peut affecter une équipe, changer le statut ou ajouter un commentaire. Un identifiant ne peut pas être réutilisé, un statut ne peut pas revenir en arrière et un signalement fermé ne peut plus être modifié. Chaque opération ajoute une entrée d'historique avec la date, l'adresse de l'acteur, le statut, l'équipe et le commentaire. Des événements Solidity (`IssueCreated`, `TeamAssigned`, `StatusUpdated`) sont aussi émis.

= Foundry et Docker

Je travaille dans mon environnement Docker Kali. J'entre dans le conteneur et je lance Foundry directement dans le terminal. Les tests couvrent la création, les champs obligatoires, les identifiants uniques, les droits du propriétaire, l'affectation, le cycle complet des statuts et l'import par lot.

```sh
cd /workspace/m115/tp-signal
forge build && forge test
forge lint
```

La même capture montre les tests et `forge lint`, qui ne signale aucun avertissement.

#shot("images/01-tests-and-lint.jpeg", [Les tests du contrat et `forge lint` dans le même terminal.])

= Anvil et Enkrypt

Comme pour le TP précédent, j'utilise une blockchain locale et le portefeuille Enkrypt. La configuration est identique, donc je réutilise les captures du rapport Certificate Registry. Je démarre Anvil avec Docker ; la blockchain écoute sur le port `8545` avec le chain ID `31337`.

```sh
docker compose -f ../../../compose.yaml --profile blockchain up -d anvil
```

Le réseau Anvil Local utilise le RPC `http://127.0.0.1:8545` et le chain ID `31337`. J'importe le compte de test 1 : il devient propriétaire du registre et peut gérer les signalements.

#shot("images/02-enkrypt-network.jpeg", [Le réseau Anvil Local dans Enkrypt, comme pour le TP précédent.])

#shot("images/03-enkrypt-wallet.jpeg", [Le compte de test 1 dans Enkrypt utilise le réseau Anvil Local.])

Une fois connecté à la page, le portefeuille apparaît comme municipalité.

#shot("images/04-app-wallet-connected.jpeg", [Le portefeuille est connecté à l'application.])

= Déploiement du contrat

Je déploie le contrat avec le script Foundry :

```sh
cd /workspace/m115/tp-signal
forge script script/Deploy.s.sol:DeployScript \
  --rpc-url http://anvil:8545 --broadcast --unlocked \
  --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
```

Je copie l'adresse affichée dans `.env.local`, puis je lance la page avec `npm run dev`.

#shot("images/05-deploy-registry.jpeg", [Le déploiement du registre avec Foundry.])

= Déclaration d'un signalement

Dans le formulaire, je saisis un identifiant, le type de problème, la localisation, la description, la priorité et la date. Je confirme la transaction dans Enkrypt. Le statut et le hash de transaction s'affichent dans la page.

#shot("images/06-issue-confirmation.jpeg", [Je confirme la création du signalement dans Enkrypt.])

= Gestion municipale

Avec le compte de la municipalité, j'ouvre un signalement. Je choisis une équipe, le statut suivant et un commentaire d'intervention. La mise à jour est enregistrée dans la blockchain.

#shot("images/07-manage-issue.jpeg", [L'affectation d'une équipe et le changement de statut.])

= Import Excel

L'onglet d'import lit le fichier `test-issues.xlsx` côté client, affiche un aperçu et signale les lignes invalides. Je sélectionne les lignes valides, puis je les enregistre en une seule transaction. Cette partie fonctionne, mais je ne joins pas de capture car elle est secondaire par rapport au reste.

= Historique et traçabilité

Chaque signalement garde la liste de ses actions. L'historique affiche le statut, l'équipe, le commentaire, la date et l'adresse de l'acteur.

#shot("images/08-history.jpeg", [L'historique du signalement `TEST-ISSUE-01` après son affectation.])

= Transaction de mise à jour dans le terminal

Le reçu ci-dessous correspond à la transaction de mise à jour du signalement `TEST-ISSUE-01`, celui créé plus haut dans la déclaration. Le signalement passe de `Reported`, sans équipe, à `Assigned` avec `RoadWorksTeam`.

```sh
cd /workspace/m115/tp-signal
cast receipt <hash-de-transaction> --rpc-url http://anvil:8545
```

#shot("images/09-transaction-receipt.jpeg", [Le reçu de la mise à jour de `TEST-ISSUE-01` : passage de `Reported` à `Assigned` avec `RoadWorksTeam`.])
