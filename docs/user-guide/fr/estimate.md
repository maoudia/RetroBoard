Un board peut estimer ses tickets sans devenir une salle de poker: les tickets sont des notes, chacun a son propre tour de cartes scellées, et l'estimation retenue reste sur la note. C'est le même board, le même lien et les mêmes personnes, chiffrés comme le reste; rien n'est envoyé à Jira.

Le chemin court: **Options, Importer des tickets**, colle ta liste; **Options, Estimer**, démarre; chacun joue une carte, le facilitateur révèle et en garde une; **Exporter les estimations** à la fin.

## import
Colle un ticket par ligne, ou un CSV exporté de Jira. Une clé comme `PROJ-123` en début de ligne est reconnue: coller deux fois la même liste met les notes à jour sans les doubler. Les tickets arrivent dans une colonne « Tickets ». Une estimation fournie par le CSV est gardée et s'affiche sur la note « était 5 » dans une pastille en pointillés, jusqu'à ce qu'un tour décide.

## start
**Options, Estimer** demande de quelles colonnes viennent les tickets (la colonne Tickets est choisie pour toi) et quel jeu de cartes utiliser, puis démarre. Sans agenda, un agenda d'une phase est créé; sinon une phase d'estimation est ajoutée après la phase en cours. Seuls les facilitateurs la démarrent.

## phase
Le ticket est sur la table, la file à côté (sur téléphone, derrière **À suivre**) et tes cartes en bas. Chacun joue une carte, personne ne voit les autres avant la révélation. Le facilitateur garde alors une carte, vote encore, met le ticket de côté ou le marque à découper; une majorité de « découper » ou de « besoin d'information » indique le bouton principal. L'estimation est une pastille sur la note pour tout le monde, et modifier la note la conserve.

## summary
Le bilan compte les tickets estimés, mis de côté et à découper, additionne les estimations chiffrées et compte les tours. **Exporter les estimations** ouvre l'export sur les estimations seules: un CSV qui retourne dans l'import de Jira (tu nommes le champ), un tableau à coller, un tableau Markdown, et la section Estimation du rapport. Aucune carte n'apparaît à côté d'un nom dans un export.
