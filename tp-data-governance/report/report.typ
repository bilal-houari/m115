#import "template.typ": *

#show: project.with(
  title: "T.P. Gouvernance des données",
  authors: (
    (name: "Bilal Houari", email: "houari.bilal@etu.uae.ac.ma", affiliation: "Master I.D.I.A."),
  ),
  date: "4 Décembre, 2026",
)

= TP 1 : Analyse FAT

J'ai choisi le scoring de solvabilité. Une banque utilise un modèle pour estimer le risque de non-remboursement d'un crédit. Le score aide à prendre la décision.

== Équité

- *Données peu représentatives :* les personnes immigrées, les travailleurs du secteur informel et les personnes sans historique bancaire peuvent être classés à tort à risque faute de justificatifs.
- *Biais indirect :* l'adresse peut refléter le milieu social.
- *Biais de sélection :* on ne sait pas comment les personnes refusées auraient remboursé.
- *À mesurer :* parmi les personnes qui remboursent, combien avaient été classées à risque ? Comparer ce taux de faux positifs entre femmes et hommes, et entre personnes immigrées et non immigrées si les données sont utilisables légalement. Comparer aussi les taux de refus et indiquer les effectifs.

== Responsabilité

- *Banque :* assume la décision de crédit et audite les écarts entre groupes et les recours.
- *Fournisseur :* documente le modèle et corrige ses défauts.
- *DPO :* conseille la banque sur les données personnelles.
- *Recours :* le client peut corriger ses données et demander un réexamen par un agent habilité à changer la décision.

== Transparence

- *Client :* expliquer l'usage du score, les données utilisées, les motifs du refus et le recours.
- *Model Card :* usage, performances et limites du modèle.
- *Datasheet :* provenance des données, groupes représentés et données manquantes.

== Mesures prioritaires

- Mieux représenter les profils peu présents dans les données.
- Retirer les variables indirectes qui ne sont pas justifiées.
- Mesurer les écarts entre groupes avant le lancement puis régulièrement.
- Faire réexaminer les dossiers proches du seuil et les refus contestés.

#pagebreak()

= TP 2 : Cartographie RGPD / AI Act

La comparaison suppose que le RGPD et l'AI Act s'appliquent au système.

#table(
  columns: (auto, 1fr, 1fr),
  inset: 6pt,
  table.header([*Dimension*], [*RGPD*], [*AI Act*]),
  [Rôles],
  [La banque est responsable du traitement. L'éditeur est sous-traitant s'il traite les données pour elle. Un organisme qui reçoit des données est destinataire.],
  [L'éditeur est fournisseur, la banque déployeur. Un intermédiaire européen peut être importateur si l'éditeur est hors UE, ou distributeur s'il revend le système.],
  [Risque],
  [Le profilage peut affecter l'accès au crédit.],
  [Haut risque : évaluation de la solvabilité de personnes physiques.],
  [Impact],
  [AIPD requise : le profilage sert de base à une décision qui affecte significativement le client.],
  [La banque réalise une évaluation de l'impact sur les droits fondamentaux (FRIA) avant le déploiement.],
  [Transparence],
  [Indiquer la finalité, la base légale, les données et leur source, la durée de conservation et les droits. Si la décision est entièrement automatisée et a un effet significatif, expliquer sa logique et ses conséquences.],
  [Le fournisseur remet les instructions d'utilisation. La banque informe le client de l'utilisation du système. Ce score interne ne nécessite pas de marquage spécifique.],
  [Supervision],
  [Éviter une décision significative entièrement automatisée, sauf exception et garanties.],
  [Un agent formé peut ignorer le score ou revenir sur la décision.],
  [Documentation],
  [Tenir le registre et limiter la conservation des données.],
  [Tenir la documentation technique et conserver les journaux sous le contrôle de la banque au moins six mois, sauf règle contraire.],
)

*Priorités :*
- Faire l'AIPD et la FRIA avant le lancement.
- Mesurer les écarts entre groupes.
- Vérifier qu'un agent peut corriger une décision.

#pagebreak()
= TP 4 : À faire avant la mise en production

== Équité

- Vérifier quels profils sont peu présents dans les données.
- Comparer les faux positifs par groupe et noter les effectifs.
- Corriger les écarts importants, puis refaire les tests.

== Responsabilité et recours

- Nommer le responsable du système et l'agent chargé des recours.
- Enregistrer la version du modèle et la décision finale pour chaque dossier.
- Tester un recours de bout en bout : correction des données, réexamen et réponse au client.

== Transparence

- Préparer une notice qui explique le rôle du score et comment contester un refus.
- Vérifier sur un exemple que le motif du refus est compréhensible.
- Mettre à jour la Model Card et la Datasheet.

== RGPD et AI Act

- Fixer la base légale, retirer les données inutiles et fixer leur durée de conservation.
- Tester une demande d'accès et une demande de rectification.
- Documenter le classement haut risque et finaliser l'AIPD et la FRIA.
- Vérifier qu'un agent peut modifier une décision et consigner la raison.

== Sécurité et suivi

- Limiter l'accès aux dossiers et aux journaux.
- Tester le système avec des données manquantes ou incohérentes.
- Prévoir quand revoir les taux d'erreur après le lancement.
- Désigner la personne qui peut suspendre le score en cas d'incident.

#pagebreak()
= TP 3 : Rumeur sur RSA-2048

*Au 4 décembre 2026*, la #link("https://www.reuters.com/business/media-telecom/german-cybersecurity-agency-examines-claim-rsa-2048-encryption-was-cracked-2026-11-30/")[rumeur] selon laquelle un laboratoire d'IA aurait cassé RSA-2048 reste sans preuve publique. Elle arrive alors que les modèles de langage aident à faire de vraies avancées en maths : la preuve de l'hypothèse de Riemann, élaborée avec l'aide d'un LLM et vérifiée par #link("https://math.mit.edu/~drew/grh")[Lean], en est un exemple. Ça explique pourquoi ces progrès intéressent aussi les cryptographes. Pour RSA, la question est de savoir s'ils peuvent changer la difficulté de la factorisation :

- *Pourquoi RSA en dépend :* multiplier deux grands nombres premiers est facile ; les retrouver à partir de leur produit est beaucoup plus difficile. Factoriser RSA-896 est un progrès, mais RSA-2048 reste loin de ce qu'on sait faire publiquement.
- *Le lien avec P vs NP :* on s'intéresse à ce que les LLM pourraient apporter à ce problème encore ouvert. Si P = NP, on pourrait factoriser en temps polynomial, sans garantie que ce soit rapide en pratique. Et savoir factoriser rapidement ne suffirait pas à trancher P vs NP.
