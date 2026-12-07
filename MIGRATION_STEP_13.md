# Étape 13 — Statistiques avancées et rapports

Le menu **Statistiques** ouvre `/app/statistiques`. Les vues Vue générale, Commandes, Livraisons, Livreurs, Clients, Incidents et Finances conservent les mêmes filtres. L’onglet Rapports reprend la vue sélectionnée, affiche ses dates, son périmètre et son heure de génération, puis permet d’exporter les agrégats en CSV. La grille compacte, les champs et les alertes reprennent le Design System. Le graphique Chart.js est partagé avec le dashboard et chargé à la demande. Un tableau consultable au clavier donne les valeurs derrière le graphique.

## Contrats et sources

| Route | Rôle | Résultat |
| --- | --- | --- |
| `GET /api/statistics/analytics` | ADMIN et MANAGER | Rapports et séries agrégés, métadonnées des périodes, groupes paginés |
| `GET /api/statistics/analytics/export` | ADMIN et MANAGER | CSV UTF-8 avec métadonnées, KPI, séries, ventilation visible et heatmap si disponible |

Les paramètres sont `section`, `period`, `from`, `to`, `compare`, `refFrom`, `refTo`, `zone`, `driver`, `page` et `sort`. Les filtres de zone et de livreur se combinent. La zone est une correspondance exacte insensible à la casse d’après le champ de commande. Le livreur est l’affectation actuelle. L’analyse des incidents filtre par la commande concernée. Les filtres restent dans l’état Angular hors de l’URL de navigation.

Les contrôleurs historiques, les deux endpoints historiques et leurs formules sont conservés. Ces endpoints sélectionnent les commandes par date de création puis calculent des indicateurs sur cette cohorte. Ils peuvent produire une valeur différente de la vue Livraisons, qui sélectionne d’abord les confirmations selon leur date effective. Le sélecteur serveur est partagé avec le dashboard, qui conserve une limite de 93 jours.

## Catalogue des mesures

Toutes les mesures et ventilations appliquent les filtres du rapport. Les numérateurs et dénominateurs sont calculés sur l’ensemble du périmètre. Un dénominateur nul ou une moyenne sans observations donne une valeur indisponible.

| Mesure | Date et calcul |
| --- | --- |
| Créations et attente | Date de création. Comptage total, puis comptage des commandes de la cohorte actuellement `CREEE`. |
| Annulation | État actuel `ANNULEE` ÷ créations de cette période. Il n’existe pas de date d’annulation dédiée. |
| Réussite | `LIVREE` ÷ (`LIVREE` + `ECHEC_LIVRAISON` + `RETOURNEE`) d’après le statut actuel de la cohorte de créations. Exclut annulations et commandes ouvertes. |
| Livraisons terminées | Commandes `LIVREE` par date effective. Une livraison peut être comptée pendant une période postérieure à la création. |
| Ponctualité | Livraison effective au plus tard à la date prévue ÷ livraisons avec date prévue. Mesure calendaire indépendante du temps de transit. |
| Durée moyenne de transit | Moyenne des secondes entre début de transit et livraison effective, divisée par 3600. Horodatages absents ou inversés exclus. |
| Livreurs | Livraisons effectives et ponctuelles par livreur associé. Tri par volume ou nom, pagination serveur et accès à la fiche. La ponctualité utilise le nombre de livraisons évaluables. |
| Clients ayant commandé | Clients distincts de la cohorte de créations. Une ligne temporelle compte les clients distincts de son propre intervalle. Une même personne peut apparaître dans plusieurs intervalles. |
| Fréquence | Nombre de créations ÷ nombre de clients distincts de la cohorte. |
| Signalements et commandes affectées | Nombre d’incidents signalés dans la plage et nombre de commandes distinctes sur ces signalements. L’état ouvert ou résolu est celui observé lors de la génération. |
| Pareto | Catégories d’incidents triées par fréquence et somme cumulée des effectifs ÷ total des signalements de la plage. |
| Montants commandés | Somme des prix renseignés, en Ar. La moyenne divise cette somme par le nombre de prix renseignés. Calcul décimal côté Java après agrégation de la colonne historique. Ventilation par zone textuelle. |
| Carte de chaleur | Créations agrégées par jour de la semaine et heure. Les cellules affichent leur effectif, avec état vide lorsque la plage ne contient aucune création horodatée. |

Les statuts de la vue générale portent sur les créations de la période. Les volumes par zone portent sur la date de création ou la date effective selon la section. Aucune carte GPS ni géocodage externe n’est nécessaire pour des regroupements de zones textuelles.

## Périodes et comparaisons

Les dates calendaires vont du début choisi à minuit inclus au lendemain de la fin à minuit exclu. Le calcul suit le calendrier civil du serveur, dans la même convention que les `LocalDateTime` métier. Aujourd’hui peut être partiel. Les périodes courantes prennent en charge aujourd’hui, hier, 7 et 30 jours glissants, mois en cours, mois précédent, trimestre calendaire, année civile et intervalle personnalisé de 366 jours maximum.

Les références disponibles couvrent la plage immédiatement précédente de même durée, le mois civil avant le mois du début, les mêmes dates de l’année précédente et une référence personnalisée. Les écarts de taux sont exprimés en points. Les autres métriques montrent une différence absolue et une variation relative si la référence est non nulle et que les durées concordent. Les volumes bruts restent consultables lorsque les durées diffèrent. Les séries sont quotidiennes jusqu’à 93 jours et mensuelles au-delà, avec la même granularité pour les deux périodes. Les jours sans événements comptables valent zéro dans une série observée. Les montants sans observation restent indisponibles.

## Sécurité et coûts

Spring Security protège les deux routes, y compris en accès direct. OPERATOR et USER conservent le périmètre de l’étape 12. Le CSV contient des agrégats et les seuls noms professionnels des livreurs pour le rapport correspondant. Il exclut les téléphones, adresses, e-mails et identités des clients. Les cellules textuelles sont échappées et préfixées lorsqu’elles pourraient être interprétées comme des formules. Les réponses sont `no-store` et les fichiers sont générés à la demande, avec un nom fixé par le catalogue.

Une requête HTTP charge chaque rapport. Les lectures obsolètes sont annulées avec `switchMap`. Les calculs en base utilisent des projections scalaires HQL, sans chargement d’entités ni requêtes par ligne. Le nombre de groupes est borné par période, par énumération ou par pagination. Une page de ventilation compte au plus 20 lignes. Les points de la heatmap sont limités aux 168 cases calendaires possibles. Le schéma de production reste intact.

## Limites et évolutions

Les données disponibles ne permettent pas de dater les annulations et les échecs, de calculer le temps de résolution, de compter les nouveaux clients selon une date d’inscription, ni de mesurer les encaissements ou un coût réel de trajet. Les distributions de durée, la médiane, les filtres par statut et catégorie, la récurrence client et la charge historique du livreur restent à compléter. Le CSV est le format initial. Le classement des incidents et la ponctualité collective répondent à des définitions explicites, sans notation des livreurs. Les plans d’exécution et temps de réponse sur une volumétrie MySQL représentative restent à mesurer avant toute proposition d’index.

## Architecture et contrôles techniques

- Angular · `features/statistiques` regroupe la page, le graphique, le transport et les modèles, avec une route chargée à la demande. `shared/analytics` partage les périodes et le chargement de Chart.js avec le dashboard. Le formulaire reste disponible pendant une erreur, avec une action de reprise. Un échec de téléchargement préserve le rapport consulté.
- Spring · `AnalyticsController` assemble le contrat HTTP et le CSV, `AnalyticsService` centralise les indicateurs par section, `AnalyticsReport` expose les projections et `ReportingPeriod` calcule la période et la référence.
- `cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/` · 67 tests Vitest réussis, typage et build validés. Bundle initial de 337,42 à 337,89 ko bruts. Page analytique chargée à la demande, 22,73 ko bruts. Chart.js partagé, 219,22 ko bruts.
- `/workspace/.livraison-cloud/mvn -o -Dtest=SessionSecurityTests#analyticsUsesBusinessDatesAndPreservesFinancialPermissions test` · contrat vérifié en H2, notamment année bissextile, frontière exclusive, temps de transit, valeur décimale, filtres et refus financier ou d’export.
- `UI_ANALYTICS_SCREENSHOTS_DIR="$PWD/docs/statistiques" LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` · 22 tests Maven réussis, aucun ignoré. Le scénario Chromium du module vérifie les sept sections, le rendu, la consultation clavier des valeurs, l’absence de débordement global aux six largeurs demandées, l’analyse Axe de la section Commandes, une période vide, le téléchargement CSV et le refus d’export pour OPERATOR. Les scénarios utilisent H2 et des données de test sur l’interface loopback.
- Captures · [desktop](docs/statistiques/statistiques-desktop.png), [mobile](docs/statistiques/statistiques-mobile.png), [heatmap](docs/statistiques/statistiques-heatmap.png).
