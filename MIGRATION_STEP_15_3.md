# Étape 15.3 — Jeu de démonstration local NexRoute

## Préconditions et modèle

Les rapports 15.1, 15.1.1 et 15.2 ont été consultés. P1 et P2 étaient validés localement et l’étape 15.2 concluait GO. La validation concurrente MySQL reste prévue à l’étape 15.4.

Le modèle existant suffit. La référence de commande est unique, le client est obligatoire, l’affectation au livreur est facultative et la preuve est unique par commande. Un incident appartient à une commande et peut porter une association au livreur. Le champ résolution sépare les incidents ouverts et les incidents traités. Les comptes utilisent l’identifiant unique, le rôle existant et BCrypt. Les adresses, véhicules, poids, volumes, dates et statuts proviennent exclusivement des propriétés existantes. Aucun nom de personne réelle, numéro attribué ou adresse privée n’est utilisé.

## Architecture et protections

Le profil Spring explicite `demo` construit sa propre datasource. L’URL est fixée à `jdbc:mysql://127.0.0.1:3306/livraison_demo`. La connexion réelle est contrôlée avec le nom du moteur, le catalogue et l’URL JDBC avant que Spring dispose de la datasource pour initialiser le schéma. Le profil est incompatible avec `production`, `legacy-ui` et l’ancien initialiseur `demo-data`. Le lancement de démonstration écoute par défaut sur loopback.

L’option supplémentaire `LIVRAISON_DEMO_GENERATE=true` est nécessaire pour exécuter le générateur. Le runner revérifie la cible réelle avant d’appeler le service transactionnel. Les mots de passe distincts sont fournis localement et hachés par le mécanisme de l’application. Les quatre comptes uniques sont insérés et synchronisés avant les fixtures métier. En cas de conflit simultané, la contrainte d’unicité fait échouer l’une des transactions. Une base reconnue par la première référence réservée et les quatre comptes attendus est laissée en place. Une base partiellement occupée ou non reconnue est refusée. La détection est volontairement conservatrice si une des références marqueurs est supprimée.

Le fichier HTML Angular servi par Spring sous le profil `demo,angular-ui` contient un marqueur du serveur. Angular en déduit l’indication « Démonstration · données synthétiques » sans modifier les JSON de l’API. Le marqueur fait partie du document livré avec ce backend et n’est pas lié à un rôle, au nom d’utilisateur ou à un paramètre d’URL.

## Volumes et distribution

| Volume | Clients prévus | Livreurs prévus | Commandes prévues | Incidents prévus | Finalité |
| --- | ---: | ---: | ---: | ---: | --- |
| PETIT | 20 | 8 | 100 | 10 | Vérification rapide |
| STANDARD | 150 | 30 | 1 200 | 80 | Présentation locale |
| PERFORMANCE | 1 000 | 150 | 20 000 | 1 000 | Préparation de l’étape 15.4, génération explicite seulement |

Le profil standard prévoit 942 livrées, 120 créées, 60 retournées, 60 annulées et 18 actives, réparties à raison de six dans chacun des statuts assignée, prise en charge et en transit. L’objectif indicatif de 15 % d’activité courante dépasserait la capacité opérationnelle du parc. Pour préserver des candidats disponibles et une affectation active par livreur, le surplus est versé à l’historique livré. Les trois volumes créent chacun quatre comptes et une preuve par commande livrée.

### Cohérence métier

- Les douze mois sont pondérés par mois civil. Les clients du premier quart commandent plus souvent. Une partie des profils apparaît uniquement dans les commandes récentes. Les livreurs ont des véhicules et capacités variés et une charge historique inégale.
- Les dates passées enregistrent les jalons permis par le statut. Les preuves utilisent la véritable date effective de la fixture. Des livraisons passées sont ponctuelles ou tardives. Les commandes en cours ont une date prévue passée ou proche de la date de référence. Les états de la flotte concordent avec les missions actives générées.
- Le véritable `PrixCalculator` produit chaque prix à partir des km, kg, m³ et de la priorité. Les agrégations du dashboard et des statistiques lisent ces valeurs. Aucun statut, tarif ou score n’a été ajouté.
- L’historique utilise des instantanés cohérents plutôt que le moteur interactif, dont les transitions horodatent avec l’heure du serveur. Les candidats, l’attribution manuelle et l’automatique peuvent ensuite être démontrés avec le moteur réel sur les commandes créées et les livreurs disponibles. Certaines commandes créées pèsent 145 kg avec une flotte plafonnée à 120 kg. Le scénario sans candidat est donc compatible avec les règles normales. Les commandes déjà assignées illustrent le refus de réattribution. La double réservation du même créneau avec un livreur marqué disponible relève des fixtures de non-régression P1, sans ajout d’un état contradictoire au jeu normal.
- Les localités réelles sont des libellés de zone. Les adresses, distances et profils sont synthétiques. Les distances illustrent des ordres de grandeur, sans géocodage ni optimisation d’itinéraire. Les missions historiques réservent un créneau par livreur sur une grille de deux jours, avec une marge de cinq heures au-delà du trajet prévu. Le planning synthétique ne prétend pas reproduire un agenda réel. Les incidents emploient uniquement les catégories existantes et des résolutions textuelles de démonstration.

## Lancement local sur Ubuntu

Prérequis : Java 21, MySQL 8, Node compatible avec le projet et npm. Sur ton ordinateur, créer la base et son compte après ton autorisation. Exemple à exécuter dans le client MySQL avec un compte d’administration MySQL, en vérifiant le serveur local :

```sql
CREATE DATABASE livraison_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'livraison_demo_local'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON livraison_demo.* TO 'livraison_demo_local'@'127.0.0.1';
```

Récupérer le mot de passe généré dans ta session MySQL locale. Ne pas le copier dans ce rapport ou dans les commandes partagées. Le compte doit être limité à cette seule base. Si l’installation utilise une règle d’hôte différente pour les connexions TCP locales, valider d’abord le compte et ses droits sur `127.0.0.1:3306`. Si MySQL utilise `caching_sha2_password`, garder TLS actif sur l’instance locale pour que le connecteur puisse authentifier le compte.

```bash
cp .env.demo.example .env.demo
chmod 600 .env.demo
```

Renseigner `.env.demo` en local, avec quatre mots de passe distincts d’au moins 12 caractères et d’au plus 72 octets UTF-8. Utiliser une syntaxe shell avec des valeurs correctement citées. Puis, depuis la racine :

```bash
(cd frontend && npm ci && npm run build -- --configuration production --base-href /app/)
(
  set -a
  . ./.env.demo
  set +a
  LIVRAISON_DEMO_GENERATE=true LIVRAISON_DEMO_VOLUME=STANDARD \
  LIVRAISON_DEMO_SEED=153 LIVRAISON_DEMO_REFERENCE=2026-12-08 \
    ./mvnw -Pangular spring-boot:run -Dspring-boot.run.profiles=demo,angular-ui
)
```

Hibernate initialise le schéma de démonstration, après la vérification de cible. Ouvrir `http://127.0.0.1:8083/app/connexion`. Cette méthode lance Angular depuis le build servi par Spring et conserve le marqueur de démonstration. Les comptes de l’application sont `demo-admin`, `demo-manager`, `demo-operator` et `demo-user`, chacun avec le mot de passe dédié. Pour des graphiques par rapport à la date du jour, omettre `LIVRAISON_DEMO_REFERENCE` ou choisir une date récente. Le défaut est le jour civil à Madagascar. La seed et la date identiques, sur une base vide, restituent les données métier. Les identifiants techniques et sels BCrypt peuvent varier.

Après génération, arrêter le processus et le relancer en profil `demo,angular-ui` en chargeant le même `.env.demo` et en omettant `LIVRAISON_DEMO_GENERATE`. Le schéma et les données restent utilisables. Pour revenir à la base habituelle, quitter le sous-shell de démonstration puis reprendre le lancement du README avec la configuration habituelle. Ne pas passer le profil `demo`.

Une régénération complète nécessite une décision explicite. Sauvegarder ou exporter les données de démonstration, vérifier le nom du catalogue et arrêter l’application. Faire recréer une base **vide** de démonstration par l’administrateur local après confirmation, puis relancer avec la seed et le volume voulus. Le générateur n’efface rien et ne remplace pas les données d’une base déjà remplie.

## Fichiers de l’étape et limites

- `src/main/java/com/example/livraison/demo/` pour le datasourcing protégé, le runner, les volumes, le générateur et le marqueur HTML.
- `application-demo.properties`, `.gitignore`, `.env.demo.example` et ce rapport.
- `frontend/src/app/app.ts` pour l’indication visuelle commune.
- `src/test/java/com/example/livraison/demo/DemoGeneratorTests.java` et `frontend/scripts/demo.browser.mjs` pour la validation isolée.

Aucun serveur, compte SQL ou base MySQL de démonstration n’a été créé dans l’ordinateur de l’utilisateur. La compilation n’atteste pas le DDL MySQL, les plans SQL ou le comportement à 20 000 commandes. À l’étape 15.4, vérifier d’abord la configuration et les volumes sur une base de démonstration séparée autorisée, puis définir le protocole et les seuils du test de charge avant toute génération volumineuse.

## Données effectivement générées

Les volumes ci-dessous ont été vérifiés sur H2 en mémoire. Les deux générations PETIT ont été annulées par rollback après comparaison des commandes pour une date et une seed identiques. Le jeu STANDARD a servi aux vérifications navigateur avant l’arrêt de la base de test.

| Volume | Clients | Livreurs | Commandes | Incidents | Comptes | Preuves |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| PETIT, par exécution | 20 | 8 | 100 | 10 | Non mesuré | Non mesuré |
| STANDARD | 150 | 30 | 1 200 | 80 | 4 | 942 |
| PERFORMANCE | Non exécuté | Non exécuté | Non exécuté | Non exécuté | Non exécuté | Non exécuté |

Répartition STANDARD vérifiée en base : `LIVREE` 942, `CREEE` 120, `RETOURNEE` 60, `ANNULEE` 60, `ASSIGNEE` 6, `PRISE_EN_CHARGE` 6 et `EN_TRANSIT` 6. Une nouvelle exécution sur ce jeu a conservé les compteurs. Les tests vérifient les rôles et le hachage, les relations entre commandes, livreurs, preuves et incidents, la chronologie, les capacités et les prix. Le garde de connexion refuse H2 et un catalogue MySQL simulé différent.

## Vérifications exécutées

| Commande | Résultat |
| --- | --- |
| `npm run typecheck` puis `npm test` dans `frontend` | Code 0, 70 tests réussis |
| `npm run build -- --configuration production --base-href /app/` dans `frontend` | Code 0, bundle initial de 343,19 kB bruts et 96,89 kB en transfert estimé. Référence précédente de 342,45 kB bruts |
| `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` | Code 0, 32 tests réussis, aucun échec ni test sauté. Exécuté avant le dernier ajustement du calendrier historique |
| `npm run test:layout` et `npm run test:ui` dans `frontend` | Code 0, suites Chromium sur six largeurs, navigation, clavier et contrôles axe |
| `git diff --check`, `node --check frontend/scripts/demo.browser.mjs`, `git check-ignore .env.demo` | Code 0 pour chaque commande |

Sur H2 avec le jeu STANDARD, Chromium a testé les connexions des quatre rôles, les écrans métiers accessibles, le dashboard, la pagination et le détail des commandes, ainsi que l’export statistique autorisé ou refusé selon le rôle. Le test du badge injecte le marqueur HTML dans la réponse du serveur de test H2. Le contrôleur Spring a aussi été vérifié séparément sur le build assemblé.

Après le dernier ajustement, `LIVRAISON_ORDERS_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular -Dtest=DemoGeneratorTests test` a réussi avec trois tests, aucun échec ni test sauté. Cette exécution a vérifié de nouveau les volumes STANDARD, le scénario Chromium à quatre rôles et l’absence de chevauchement des créneaux synthétiques contrôlés par le test.

## Verdict pour l’étape 15.4

**GO CONDITIONNEL.** Le générateur, les volumes PETIT et STANDARD et le parcours Angular ont des résultats positifs en environnement isolé. Valider le démarrage complet sur un MySQL local autorisé avec le compte limité à `livraison_demo` avant de prendre les mesures de robustesse. Le comportement concurrent propre à MySQL, le chargement du volume PERFORMANCE et ses mesures restent à vérifier. Aucune écriture n’a été effectuée dans `livraison_db`.
