# Étape 15 — Audit global avant mise en production

## Résumé exécutif

**NO-GO pour une mise en production.** Les corrections ciblées renforcent l’intégrité des transitions et de l’attribution, sécurisent les bornes d’arrondi et améliorent la remontée d’erreurs. La protection contre les tentatives de connexion répétées, la rotation attestée des anciens identifiants, l’analyse complète des dépendances Maven et la validation concurrente sur MySQL restent des prérequis de mise en service.

Le dépôt contrôlé est `Hans641/Livraison`, à partir de `c901f39` sur `main`, avec un arbre propre. L’API publique GitHub confirme sa visibilité publique. Le travail d’audit reste local sur `migration/15-audit`. Les rapports de l’audit initial et des étapes 2 à 14 sont présents et ont servi de référence, notamment la matrice de l’étape 5 et les limites des étapes 12 à 14. Aucune réécriture, suppression de sauvegarde, connexion à la base réelle ou migration de schéma.

## Méthode et inventaire des constats

Exécution de référence sur H2 et Chromium, lecture des couches Angular et Spring, revue des rôles et des transactions, corrections ciblées puis vérifications. Les constats de sécurité ci-dessous décrivent les contrôles attendus et les conditions générales d’apparition.

| ID | Gravité | Condition, fichier et impact | Correction et preuve | État |
| --- | --- | --- | --- | --- |
| AUD-01 | P1 | Dans `CommandeServiceImpl`, deux écritures concurrentes pouvaient valider le même état initial de la commande ou du livreur. Risque d’affectations incohérentes. | Verrou de la commande avant décision. Verrous des livreurs avant réservation ou modification. Test H2 avec deux transactions sur deux commandes et un livreur, puis le cas réciproque. | Corrigé et vérifié sur H2. Validation MySQL en attente. |
| AUD-02 | P1 | Dans `SecurityConfig`, aucune limitation des tentatives de connexion n’est applicative. Le contrôle éventuel au niveau du proxy de production est inconnu. | À traiter à l’entrée de production pour les authentifications API et historiques, derrière un proxy de confiance. Mesurer les seuils et la récupération sans divulguer l’existence des comptes. | Ouvert. |
| AUD-03 | P1 | Les anciens identifiants prévisibles mentionnés à l’étape 5 peuvent survivre dans les installations anciennes. La configuration actuelle utilise des références d’environnement. | Rotation ou révocation à attester sur chaque environnement concerné. La suppression de la valeur dans une révision récente ne suffit pas à la révoquer. Aucun secret retranscrit. | Ouvert, état des installations inconnu. |
| AUD-04 | P1 | Le pilote, les plans et les verrous sous MySQL ne sont pas validés par H2. La séparation des flux par propriétaire ou tenant n’est pas représentée dans le modèle actuel. | Vérifier en préproduction isolée sur MySQL, avec la matrice validée. Confirmer avant ouverture si l’application est exploitée dans un seul périmètre organisationnel. | Ouvert. |
| AUD-05 | P2 | Dans `PrixCalculator`, un prix hors plage de l’arrondi pouvait aboutir à une saturation de `Math.round`. | Rejette les montants hors plage ou non finis avant persistance. Test REST de l’estimation. Tarifs, coefficients et arrondis normaux inchangés. | Corrigé. |
| AUD-06 | P2 | Les retards chargeaient toutes les commandes avant filtrage. L’attribution automatique comptait la charge individuellement pour chaque candidat. | Filtre de date et de statut en base, chargement contrôlé des relations, un agrégat groupé pour la charge. Contrats et coefficients conservés. | Corrigé, gain expliqué par les requêtes. Latence à mesurer. |
| AUD-07 | P2 | Les erreurs de décodage après un statut HTTP de succès étaient rapportées comme une erreur générique de requête côté Angular. | Erreur applicative 502 explicite et message de repli 429. Test Vitest portant sur le message et la confidentialité du corps. | Corrigé. |
| AUD-08 | P2 | La politique de référent HTTP reposait sur le comportement du navigateur dans les deux chaînes. | `Referrer-Policy: no-referrer` sur les deux chaînes, test de contrat HTTP. La CSP et les conditions HSTS finales restent à éprouver sur la configuration HTTPS. | En-tête corrigé. |
| AUD-09 | P2 | npm signale cinq alertes élevées et treize modérées dans l’outillage complet. Aucune alerte dans le périmètre `--omit=dev` au moment de l’audit. | Aucun correctif compatible proposé automatiquement pour les alertes élevées. Restreindre l’exécution CI aux sources et registres approuvés, puis revalider les versions Angular prises en charge. | Ouvert pour la chaîne de build. |
| AUD-10 | P2 | La statistique historique lit toutes les commandes et repose sur leur date de création. Les vues récentes agrègent en base et distinguent la date de confirmation. | Maintien des anciens contrats. Comparer uniquement les indicateurs de même cohorte. Remplacer la lecture historique lors de l’étape de retrait si elle reste exposée. | Ouvert. |
| AUD-11 | P2 | L’attaque de disponibilité par pagination profonde et certains retours historiques non paginés reste à évaluer à volumétrie significative. | Mesurer puis borner par les pratiques d’exploitation ou une évolution de contrat validée. | Ouvert. |

Aucun P0 confirmé dans les contrôles effectués. Ce constat est limité au périmètre et aux tests décrits ici.

## Architecture, fonctionnement et protections

Angular utilise des routes lazy standalone, Signals, composants OnPush et API typées. Les flux d’annuaire et de statistiques annulent les lectures obsolètes par RxJS. La saisie filtrée utilise du debounce sur les parcours existants. Les écritures ne font pas l’objet de nouvelles tentatives automatiques. L’intercepteur traite les 401 de la session courante et la réorientation à la connexion. Les erreurs 5xx sont présentées avec un message générique. Les commandes et les retours financiers s’appuient sur des DTO, des mappers et des agrégats Java filtrés par rôle.

Spring sépare contrôleurs, services transactionnels, repositories et DTO. Les exceptions fonctionnelles conservent leurs statuts de validation, conflit ou refus. Un conflit de verrou retourne 409 et demande une actualisation. Les diagnostics SQL et piles d’exécution restent exclus des réponses. Aucune journalisation du corps des requêtes d’authentification n’est activée. La corrélation des 500 et les journaux d’audit d’opérations sensibles restent à définir.

Authentification par session, BCrypt et mécanisme de renouvellement d’identifiant vérifié. Le profil HTTPS fixe le cookie de session Secure, HttpOnly et SameSite Lax, avec expiration après 30 minutes d’inactivité. Les tests vérifient le cookie CSRF Secure sous le profil de production, sa rotation à la connexion, le rejet des mutations sans jeton et l’invalidation effective à la déconnexion. Le cookie CSRF est lisible par Angular pour l’en-tête de même origine. Les routes API refusent par défaut les méthodes non déclarées. Les essais dédiés ci-dessous n’étendent pas le périmètre à des requêtes visant à exploiter une vulnérabilité.

### Matrice de vérification

| Ressource/action | ADMIN | MANAGER | OPERATOR | USER | Observation |
| --- | --- | --- | --- | --- | --- |
| Commande par identifiant | 200 | 200 | 200, DTO sans prix | 403 | Test des quatre rôles et test dédié de masquage opérateur. |
| Export agrégé | 200 | 200 | 403 | 403 | Contrat vérifié pour les quatre rôles. |
| Création et modification Commandes | Autorisé | Autorisé | Refusé | Refusé | Workflows gestionnaire, cas opérateur refusé, barrières de rôle pour USER. |
| Attribution et transitions d’exécution | Autorisé | Autorisé | Autorisé | Refusé | Test opérateur bout en bout et tests transactionnels H2. |
| Lecture client, livreur, incident | Autorisé | Autorisé | Autorisé | Refusé | Tests d’identifiants directs et listes protégées. |
| Gestion clients/livreurs, résolution d’incident | Autorisé | Autorisé | Refusé | Refusé | Contrôles sur les méthodes, tests de mutation et de suppression protégée. |
| Dashboard opérationnel et données financières | Autorisé | Autorisé | Opérationnel sans montants | Accueil sans agrégats | Contrat JSON, vérification de la sidebar et tests Chromium. |
| Accès anonyme à une ressource métier API | 401 | 401 | 401 | 401 | Test sans session. |

Les contrôles d’identifiant sont liés au rôle et au périmètre détaillé à l’étape 5. Aucun propriétaire individuel n’est dérivé artificiellement d’un identifiant de commande. Les exports et agrégats sont filtrés côté serveur. L’accès par URL et les corps DTO sont contrôlés. Le projet n’implémente pas d’attribution groupée. Certaines vérifications de refus dépendent de tests de contrat et de règles déclarées, plutôt que d’une répétition de tout le parcours pour chacun des quatre rôles.

### XSS, injections, secrets et historique

La revue Angular n’a pas trouvé de `bypassSecurityTrust` ni d’usage applicatif de `innerHTML`. Les usages historiques examinés créent des fragments HTML fixes et remplissent les valeurs éditables avec `textContent`. Thymeleaf échappe les valeurs textuelles. Les expressions HQL dynamiques des rapports utilisent des fragments fixes et des paramètres liés. Les tris opérationnels utilisent des listes autorisées. L’export CSV protège les cellules textuelles et les contrôles d’autorisation. Aucune certification exhaustive OWASP ni exécution d’exploit.

Les fichiers locaux et générés sont ignorés, et `.env.example` reste générique. La lecture des règles Git et de l’historique a été faite sans afficher les valeurs sensibles. L’interface historique reste présente et ses contrôleurs utilisent la chaîne Spring Web avec autorisation par méthode et CSRF. Le profil `legacy-ui` exclut le contrôleur SPA, mais les anciens contrôleurs existent aussi dans le profil Angular. Leur protection a été vérifiée pour les routes anonymes et les accès financiers, leur retrait relève de l’étape 16.

### Transactions, stockage et statistiques

Les modifications et transitions prennent le verrou de la commande avant de vérifier le statut. Pour l’attribution automatique, les livreurs éligibles sont verrouillés dans l’ordre des identifiants. L’agrégation de charge remplace les lectures par candidat, avec les mêmes facteurs de score. La réservation manuelle conserve son contrôle de disponibilité, poids et horaire. La résolution d’incident utilise déjà une mise à jour conditionnelle. La preuve de livraison conserve une unicité en base et est sauvegardée dans la transaction de changement de statut. Le verrouillage du bassin de livreurs éligibles peut augmenter l’attente lorsque plusieurs attributions automatiques coïncident. Les conflits longs, les deadlocks et la libération concurrente doivent être vérifiés sur la version MySQL de préproduction.

Les annotations JPA confirment les clés étrangères métiers et les unicités de référence et de preuve. La configuration de production demande `ddl-auto=validate`. L’audit n’a pas inspecté les tables réelles. Sur un clone de préproduction, contrôler les index de `(statut, date_prevue)`, `(livreur_id, statut, date_prevue)`, `(statut, date_livraison_effective)` et les dates d’incident ou de création avec EXPLAIN avant toute migration. Les conseils d’index ne constituent pas des prescriptions appliquées.

Les tests existants couvrent le prix calculé côté serveur, la disponibilité et les transitions, le mois bissextile, les bornes exclusives et les références vides. Le dashboard et les statistiques récentes distinguent création et date effective. Le comparatif financier exclut les paiements non suivis. Aucun changement de formule ou d’unité.

## Dépendances et mesures

- Le scan npm complet rapporte 18 entrées (13 modérées et 5 élevées). npm ne propose pas de correctif automatique compatible pour les entrées élevées, qui concernent la CLI et des dépendances transitives de développement. Le scan `--omit=dev` retourne zéro entrée. Une alerte de dépendance ne démontre pas à elle seule une exposition de l’application.
- L’arbre Maven a été obtenu avec le plugin `maven-dependency-plugin:3.9.0`. Le lot OSV de 92 coordonnées de compilation et d’exécution a été bloqué par un HTTP 403 du tunnel. Ce résultat laisse l’analyse des vulnérabilités Maven incomplète. La revue des licences transitives n’a pas été terminée.
- Chromium et Axe couvrent les parcours H2 de la connexion à l’export et les onze tailles du scénario responsive. Les scénarios de résilience couvrent la session expirée et les erreurs de lecture partielles. Les mesures de charge multi-utilisateur et les plans MySQL ne sont pas disponibles. Le passage Lighthouse décrit ci-dessous est une mesure de laboratoire limitée à la connexion.

## Comparatif et exécutions

| Indicateur | Avant | Après |
| --- | --- | --- |
| Vitest réussis / échoués | 67 / 0 | 68 / 0 |
| Maven réussis / échoués | 22 / 0 | 26 / 0 |
| Couverture Angular des lignes | Non mesuré | 14,75 % (295 / 1 999) |
| Couverture Java des lignes | Non mesuré | 85,42 % (1 025 / 1 200) |
| Alertes npm complètes / hors développement | 18 / 0 | 18 / 0, versions inchangées |
| Problèmes de sécurité ou d’intégrité corrigés | 0 pour cette étape | Sérialisation des transitions et de l’attribution, politique de référent explicite |
| Bundle initial brut / transfert estimé | 341,69 / 96,38 ko | 341,84 / 96,45 ko |
| Ressources du build navigateur | Non mesuré | 1 309 611 octets, mesure de l’arborescence locale |
| Latence, p95, débit, échecs sous charge | Non mesuré | Non mesuré |
| Requêtes SQL par endpoint | Non mesuré | Non mesuré. Charge des candidats groupée en une requête SQL. |
| Lighthouse connexion (performance / accessibilité / bonnes pratiques) | Non mesuré | 99 / 100 / 96 |
| Lighthouse LCP / CLS / TBT | Non mesuré | 0,61 s / 0 / 95,5 ms |
| INP et métriques terrain | Non mesuré | Non mesuré |
| Accessibilité | Scénarios Chromium et contrôles Axe ciblés réussis | Scénarios Chromium et contrôles Axe ciblés réussis |

JaCoCo mesure aussi 87,32 % des lignes de `CommandeServiceImpl`, 90 % de `PrixCalculator`, 100 % de `ScoreCalculator` et 97,37 % d’`AnalyticsService`. La couverture de configuration ne garantit pas l’exhaustivité des règles testées. Côté Angular, V8 couvre les fichiers de production de `src/app` et exclut les spécifications. Cette couverture unitaire n’inclut pas les parcours Chromium. Elle reste nettement sous l’objectif indicatif de 80 %, en particulier pour les composants métier et les interactions avec les services HTTP.

Lighthouse 13.7.0, Chromium headless, profil mobile simulé, a chargé le build de production sur loopback. Le serveur statique local simulait une session anonyme et ne reproduisait pas les en-têtes ni le TLS de Spring. Il s’agit d’une mesure de la page de connexion, distincte des parcours authentifiés. Le contrôle console relève le 401 attendu de la session anonyme et un favicon absent dans le serveur local. TBT mesure le blocage du thread principal en laboratoire et ne vaut pas mesure d’INP.

Commandes de contrôle exécutées depuis la copie de travail, sans écriture sur MySQL réel.

- Référence frontend · `cd frontend && npm run typecheck && npm test && npm run build -- --configuration production --base-href /app/` · code 0.
- Frontend final · `cd frontend && npx tsc --noEmit -p tsconfig.app.json && npm test && npx ng build --configuration production --base-href /app/` · code 0. Aucun script de lint configuré.
- Couverture frontend · `npm test -- --coverage --coverage.include=src/app/**/*.ts --coverage.exclude=**/*.spec.ts --coverage.reportsDirectory=/tmp/s15-v8-global` · code 0, fournisseur V8 4.1.12 installé hors du dépôt.
- Versions · `node -v` → 24.22.3, `npm -v` → 11.19.1, `/workspace/.livraison-cloud/mvn -version` → Maven 3.9.16 avec Java 21.0.13.1. Le lanceur Cloud délègue à la version du Wrapper configurée dans le dépôt et à son JDK 21.
- Référence backend et navigateur · `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` · code 0.
- Tests ciblés · `/workspace/.livraison-cloud/mvn -o -Dtest=AssignmentConcurrencyTests,SessionSecurityTests test` · code 0, 22 tests.
- Suite finale et couverture · `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -B -Pangular org.jacoco:jacoco-maven-plugin:0.8.14:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.14:report` · code 0, 26 tests, aucun ignoré. Les bases H2 sont configurées dans les classes de test et le contrôle de concurrence vérifie explicitement son URL avant l’écriture de fixtures.
- Lighthouse · `CHROME_PATH=/usr/bin/chromium /tmp/livraison-s15-lighthouse/node_modules/.bin/lighthouse http://127.0.0.1:4275/app/connexion --chrome-flags='--headless --no-sandbox --disable-dev-shm-usage' --only-categories=performance,accessibility,best-practices --output=json --output-path=/tmp/s15-lighthouse.json --quiet` · code 0.
- Rejeu E2E avec la compilation Angular finale · `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular -Dtest=OrdersBrowserE2eTests,AuthBrowserE2eTests test` · code 0, les deux suites passent. Une comparaison binaire confirme que la page d’entrée servie par Spring provient du build final.
- Dépendances · `npm audit --json` · code 1 (alertes). `npm audit --omit=dev --json` · code 0. `/workspace/.livraison-cloud/mvn -B org.apache.maven.plugins:maven-dependency-plugin:3.9.0:tree -DoutputFile=/tmp/s15-maven-tree` · code 0. Consultation OSV bloquée, code curl 56.
- Vérifications Git · `git status -sb`, `git log`, `git check-ignore`, `git diff --check`. Aucun artefact de build ou rapport de couverture ajouté à Git.

## Fichiers modifiés

- Frontend · normalisation d’erreur API et test Vitest associé.
- Backend · `SecurityConfig`, `GlobalExceptionHandler`, `CommandeRepository`, `LivreurRepository`, `CommandeServiceImpl`, `LivreurServiceImpl`, `PrixCalculator`.
- Tests · `SessionSecurityTests`, `AssignmentConcurrencyTests`.
- Documentation · le présent rapport.

## Conditions de passage à l’étape 16

Préparer une préproduction MySQL isolée avec les paramètres et index envisagés. Tester les collisions et les verrous InnoDB avec la même configuration que la cible. Confirmer le périmètre organisationnel, la rotation des anciens identifiants et la politique de limitation de connexion. Valider HTTPS, HSTS, CSP, proxy et collecte des erreurs avec des requêtes de contrat et une analyse des dépendances reproductible. Réévaluer les pages historiques et les limites de pagination lors du packaging. Refaire les mesures au volume cible avant une décision de déploiement.
