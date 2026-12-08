# Étape 15.4 — Robustesse, sécurité et performances

## Résumé exécutif

La première validation InnoDB a été exécutée sur MySQL 8.4.13 dans un conteneur jetable avec le catalogue `livraison_test`. Un second conteneur MySQL a accueilli le jeu STANDARD du générateur 15.3 pour explorer les plans SQL, les parcours Angular et des lectures concurrentes. Les deux connexions étaient limitées au loopback et à des comptes dédiés. La base habituelle `livraison_db` n’a été ni ouverte ni modifiée.

La connexion API et Thymeleaf applique désormais un quota commun avant BCrypt, après CSRF. La recette n’a pas nécessité de modification des règles d’éligibilité, du scoring, des tarifs, des transitions ni des permissions. Les mesures sur le jeu STANDARD ne justifient pas de modification des requêtes ou du schéma à cette étape.

## État initial et suivi des réserves

Rapports 15, 15.1, 15.1.1, 15.2 et 15.3 relus. Branche `main`, base Git `fdeb643`, changements locaux des étapes précédentes présents et conservés. La référence 15.3 était de 70 tests Angular, 32 Maven et des parcours Chromium H2. La validation MySQL et une observation sous charge étaient ses réserves principales.

| Réserve | Statut | Justification |
| --- | --- | --- |
| Tentatives répétées | Résolue et vérifiée pour l’instance locale | Quota partagé testé côté API et Thymeleaf. Le déploiement multi-instance demanderait une politique commune. |
| P1, divergence d’éligibilité en cas de conflit horaire | Résolue et vérifiée | Les règles de l’étape 15.1.1 sont préservées et la régression métier est rejouée dans la suite. |
| P2, annulation de `RETOURNEE` | Résolue et vérifiée | Transition conservée, parcours navigateur existant et test transactionnel dédié. |
| Démarrage du profil demo sur MySQL | Résolue et vérifiée | Jeu STANDARD inséré sur MySQL 8.4.13, 150 clients, 30 livreurs, 1 200 commandes, 80 incidents, 942 preuves et quatre comptes. |
| Concurrence MySQL | Partiellement résolue | Neuf scénarios sur InnoDB, dont un HTTP 409 sur verrou réel. Les profils de charge en écriture restent à valider. |
| Profil PERFORMANCE, capacité à 25/50 sessions | Non testé | Paliers lourds laissés en exécution explicite. |
| Couverture Angular faible | Partiellement résolue | Ajout d’un contrat 429 sans réessai. Une part importante des composants métier n’est couverte que par les parcours navigateur. |
| Audit npm de l’outillage | Non résolue | 18 alertes, dont cinq élevées et treize modérées. Zéro signalée par l’audit hors développement. |
| Base d’avis Maven et licences | Partiellement résolue | Graphe transitif extrait. Analyse de vulnérabilités et licences sans scanner disponible. |
| Rotation des anciens identifiants | En attente d’une intervention utilisateur | Aucun secret modifié. Révoquer les anciens accès, vérifier la rotation et garder les valeurs hors de Git. |
| HTTPS, HSTS et CSP futurs | En attente d’une intervention utilisateur | À valider avec la topologie HTTPS et les ressources réelles servies. |

## Transactions et intégrité

La suite construit une datasource de test avant Hibernate. Sans option, seul H2 mémoire est admis. Pour MySQL, elle exige le profil attendu, une URL loopback fixe, le catalogue `livraison_test`, un compte présentant uniquement son droit de base (USAGE) et son accès au catalogue isolé, ainsi que le moteur par défaut InnoDB. Le serveur vérifié était en `REPEATABLE-READ`. Le délai InnoDB des sessions de test est borné à cinq secondes. Les scénarios synchronisent deux threads sur une barrière et exécutent des appels au service dans des transactions séparées. Le rollback est vérifié après flush.

| Scénario | Attendu contrôlé |
| --- | --- |
| Une commande, deux livreurs manuels | Un seul livreur réservé, l’autre libre |
| Deux commandes, un livreur manuel | Une seule affectation |
| Deux affectations automatiques | Une seule réservation d’un candidat exclusif |
| Automatique contre manuelle | Une seule réservation du même livreur |
| Annulation contre affectation | Commande annulée et livreur libre après les deux opérations |
| Échec après réservation | Rollback des deux entités et nouvelle affectation possible |
| Annulation d’une commande retournée contre tentative d’affectation | Annulation conservée et aucun livreur réservé |
| Deux prises en charge simultanées | Une seule transition vers `PRISE_EN_CHARGE` |
| Annulation REST pendant un verrou détenu par une autre transaction | Délai borné, HTTP 409, commande intacte puis annulation possible après libération |

Les opérations de modification prennent un verrou pessimiste sur la commande. L’affectation manuelle verrouille ensuite le livreur demandé. L’automatique verrouille les candidats disponibles, compatibles en poids et sans conflit horaire, triés par identifiant. La charge courante est agrégée en une requête après sélection, puis le score existant départage les candidats en Java. L’annulation libère le livreur dans la transaction de la commande. Les scénarios ne constituent pas un test exhaustif des interblocages. Le test HTTP effectue un POST avec CSRF sous rôle OPERATOR pendant qu’un autre thread détient le verrou. Il vérifie la restitution du contrôle et l’état de la commande. La durée des attentes pendant un mélange soutenu d’opérations d’écriture reste à mesurer. Les refus métier restent distincts et peuvent retourner 400 ou 422.

## SQL, dashboard et moteur d’affectation

Plans relevés en lecture sur 1 200 commandes et 80 incidents. Les coûts et lignes sont des estimations de l’optimiseur.

| Requête | Plan observé | Suite |
| --- | --- | --- |
| Conflit d’horaire par livreur | Accès `ref` par la FK livreur, 52 lignes estimées, filtre résiduel | Mesurer le gain éventuel de `(livreur_id, statut, date_prevue)` sur PERFORMANCE avant de proposer une migration. |
| Comptage complet par statut | `ALL` sur 1 200 lignes, table temporaire | Conserver en l’état. Tester un index couvrant si la latence globale l’exige. |
| Livraisons par date effective et statut livré | `ALL` sur 1 200 lignes, filtre estimé à 1,39 % | Évaluer `(statut, date_livraison_effective)` sur un catalogue de performance. |
| Filtre par date d’incident | `ALL` sur 80 lignes | Index date à évaluer si le volume ou le coût mesuré augmente. |

Les agrégations Angular de commandes, livraisons, clients et livreurs s’appuient déjà sur des projections et des groupements SQL. La création et la livraison effective utilisent des dates distinctes. Les lectures de rapports lient les valeurs à des paramètres, et les tris API sont filtrés par liste autorisée. Les index de clés étrangères client, livreur et commande étaient présents. Deux `EXPLAIN ANALYZE` en lecture complètent les estimations. Le filtre des candidats sans prise de verrou a scanné 30 livreurs sur la clé primaire et utilisé une anti-jointure imbriquée vers la FK livreur. Il a retourné six candidats en 0,72 ms environ. Le regroupement journalier des créations de décembre a scanné 1 200 commandes, filtré 138 lignes et utilisé une table temporaire, pour environ 2,6 ms. Chaque plan n’a été exécuté qu’une fois. Aucun index ajouté. Aucune réécriture de requête ou du moteur de classement. Le coût par phase du scoring, le décompte SQL par appel et les attentes InnoDB en charge ne sont pas mesurés. Le plan des candidats ci-dessus exclut le coût de la prise de verrou.

## Angular et mesures de navigation

Le routage métier est chargé à la demande. Les listes étudiées gèrent leur recherche avec debounce et annulent les lectures obsolètes via `switchMap`. Les graphiques examinés utilisent OnPush, déconnectent leurs observateurs et détruisent les instances à la libération. Aucun stockage de données privées supplémentaire. L’unique changement Angular de production est le message explicite pour le 429 de connexion.

| Mesure | Référence | Étape 15.4 |
| --- | --- | --- |
| Bundle initial brut, transfert estimé | 343,19 kB, 96,89 kB à l’étape 15.3 | 343,19 kB, 96,89 kB |
| Taille de l’arborescence du build navigateur | Non relevée à l’étape 15.3 | 1 314 646 octets |
| Lighthouse connexion, performance / accessibilité / bonnes pratiques | 99 / 100 / 96 à l’étape 15 | 98 / 100 / 96 |
| Lighthouse connexion, LCP / CLS / TBT | 0,61 s / 0 / 95,5 ms à l’étape 15 | 0,624 s / 0 / 169 ms |
| Poids chargé sur la connexion par Lighthouse | Non comparé | 437 973 octets |

Lighthouse 13 en mode mobile simulé a utilisé un serveur statique loopback avec une session anonyme simulée, comme à l’étape 15. Ce rapprochement historique ne permet pas d’attribuer la différence de TBT au changement actuel. Les métriques terrain et l’INP restent non mesurés.

Navigation Chromium de laboratoire en 1 440 × 900 sur le build de production et le MySQL STANDARD, une observation par page, sans limitation réseau. La colonne stabilité est la somme simple des décalages hors interaction, sans fenêtre normalisée des Core Web Vitals.

| Page | Titre visible | LCP observé | Décalages | Ressources |
| --- | ---: | ---: | ---: | ---: |
| Connexion | 469 ms | 408 ms | 0 | 24 |
| Dashboard | 326 ms | 308 ms | 0,0070 | 40 |
| Liste des commandes | 296 ms | 260 ms | 0,0036 | 42 |
| Détail | 291 ms | 272 ms | 0 | 41 |
| Statistiques | 243 ms | 236 ms | 0 | 36 |

Pas de comparaison avant/après pour les pages authentifiées. Pas de TBT par page, de mesure mémoire du navigateur ni de mesure d’interactivité terrain.

## Charge et conditions

Le serveur Spring et MySQL 8.4.13 ont tourné sur le même environnement Cloud. Le cgroup autorisait quatre cœurs et 32 Gio, sur Xeon Platinum 8573C. Cinq lectures en alternance par session, dix séries, HTTP loopback et compte ADMIN synthétique. Connexions de préparation hors chronométrage, aucune attribution côté benchmark. La simulation initiale a réussi à un et cinq utilisateurs, pour 50 et 250 lectures, sans erreur et à 25,6 et 107,0 requêtes/s. La mesure à une session a précédé celle à cinq sessions et inclut une chauffe plus marquée.

| Lecture | 1 session p50 / p95 | 5 sessions p50 / p95 |
| --- | ---: | ---: |
| Détail | 12,1 / 113,9 ms | 19,4 / 38,0 ms |
| Liste | 25,2 / 93,7 ms | 38,5 / 76,1 ms |
| Recherche | 21,2 / 40,3 ms | 36,8 / 80,2 ms |
| Dashboard pulse | 50,5 / 82,6 ms | 68,6 / 133,0 ms |
| Analyse | 28,2 / 373,2 ms | 46,6 / 75,4 ms |

Après validation de la version finale du quota, le script livré a exécuté de nouveau les paliers sur la même base. À 1, 5 et 10 sessions, il a terminé 50, 250 et 500 lectures sans erreur, à 17,0, 98,0 et 190,1 requêtes/s.

| Lecture, version finale | 1 session p50 / p95 | 5 sessions p50 / p95 | 10 sessions p50 / p95 / p99 indicatif |
| --- | ---: | ---: | ---: |
| Détail | 20,0 / 128,5 ms | 19,8 / 33,8 ms | 20,3 / 39,3 / 42,4 ms |
| Liste | 37,5 / 128,0 ms | 34,8 / 56,8 ms | 39,4 / 57,6 / 60,8 ms |
| Recherche | 44,7 / 95,0 ms | 42,5 / 62,0 ms | 39,7 / 55,9 / 70,4 ms |
| Dashboard pulse | 77,3 / 233,4 ms | 91,1 / 178,2 ms | 86,3 / 152,0 / 181,1 ms |
| Analyse | 48,3 / 368,7 ms | 57,4 / 93,0 ms | 58,8 / 85,8 / 113,1 ms |

Les p95 de lecture restent sous les seuils indicatifs sur ces échantillons. Les séries durent de 2,55 à 2,95 secondes, avec 10, 50 ou 100 observations par endpoint. Le p99 à 100 observations est descriptif et doit être confirmé sur une campagne plus longue. Les échantillons des deux premiers paliers sont trop petits pour interpréter un p99. Un second passage à dix sessions, avec échantillonnage local de `/proc` toutes les 100 ms, a relevé 4,53 secondes CPU et un pic RSS observé de 447,1 Mio pour Spring, contre 2,19 secondes CPU et 487,1 Mio pour MySQL. La fenêtre de 3,93 secondes inclut les authentifications préparatoires. Le débit réel terrain, les temps d’attente SQL et l’attribution sous charge n’ont pas été mesurés. Le script `tools/demo-read-load.py` se limite au loopback, exige le marqueur demo, refuse toute redirection et interrompt l’envoi au premier échec. Il permet de reproduire les paliers en lecture. Le profil PETIT donne un point de chauffe rapide, STANDARD une référence, puis PERFORMANCE une seconde référence de volume. Exécuter 25 et 50 sessions uniquement après examen des résultats du palier inférieur et avec `--heavy`.

## Sécurité, robustesse et secrets

- Le quota tient compte de l’IP de transport et de l’identifiant normalisé, sans lire les en-têtes de transfert. Les tentatives en cours et les échecs occupent le quota de 30 par IP ou 10 par compte par minute. Une authentification réussie restitue son quota. Deux dictionnaires plafonnés à 4 096 clés expirent à la fenêtre suivante. En cas de saturation, une nouvelle clé peut recevoir un 429 jusqu’au renouvellement. La réponse ne dépend pas de l’existence du compte. Risques résiduels : blocage temporaire ciblé, pic possible à la jonction des fenêtres, IP partagée derrière un proxy et compteurs propres à une instance.
- Le 429 inclut `Retry-After`, un code JSON pour Angular et un texte lisible pour Thymeleaf. Les parcours de redirection, BCrypt, CSRF et session sont conservés. Aucun réessai d’écriture ajouté. Les autres statuts continuent d’emprunter les gestionnaires existants. Les 500/502 réels pendant une panne MySQL et les délais de transport ne font pas l’objet d’une injection de panne dans ce cycle.
- Les quatre rôles restent testés via la suite existante, dont le périmètre des exports. Le modèle actuel suppose une organisation unique. Les colonnes financières continuent à dépendre du rôle côté serveur.
- Contrôles de code et tests existants pour validations, CSRF, CSV, paramètres liés, échappement de texte et absence de diagnostics SQL dans les réponses métier. Les protections de référent et d’encadrement Spring sont préservées. Pour un futur HTTPS, déployer une CSP d’abord en mode rapport, vérifier les sources de scripts, styles et polices, puis activer HSTS après validation TLS et cookies Secure.
- `.env` et `.env.demo` sont ignorés et absents de l’index Git. Les builds Angular n’importent pas ces fichiers. Les exemples conservent les noms des variables, et les valeurs éphémères sont restées dans des fichiers à accès restreint de la machine de travail. L’exposition historique signalée à l’étape 15 requiert une rotation attestée. Aucun historique réécrit.
- `npm audit --json` a signalé 18 alertes, dont 5 élevées et 13 modérées. `npm audit --omit=dev --json` en signale zéro. `lucide-angular` reste à examiner avant changement d’intégration. Les entrées élevées remontent via l’outillage Angular CLI, npm, node-gyp, pacote et tar. L’arbre Maven a été généré sous Maven 3.9.16 et Java 21.0.13.1, sans base de vulnérabilités Maven ni audit complet des licences. Aucune mise à niveau de dépendance dans cette étape.

## Tests automatisés et couverture

| Contrôle | Avant ou référence | Après |
| --- | --- | --- |
| Vitest | 70 réussis à 15.3 et au départ de 15.4 | 71 réussis, dont le rejet 429 sans réessai ni redirection |
| Java, passage intégral H2 avec Chromium | 32 réussis à 15.3 | 40 réussis, 0 échec, 0 ignoré. Ce passage inclut P1, P2 et les parcours des quatre rôles |
| Tests transactionnels MySQL 8.4.13 | Non exécutés à 15.3 | 9 réussis, 0 échec, dont le nouveau 409 sous contention. |
| V8, périmètre des fichiers chargés par les tests | 76,68 % des lignes | 76,68 % des lignes, 296/386 |
| V8, ensemble du code Angular `src/app` hors spécifications | 14,75 % à l’étape 15 | 14,73 %, 295/2 002 |
| JaCoCo, lignes | 85,42 % à l’étape 15 | 85,54 % (1 230/1 438) |
| Compilation Angular de production et vérification TypeScript | Réussies à 15.3 | Réussies |

Le premier passage Java avant modification a été invalidé par un chevauchement de compilations dans le même répertoire `target`. Les chiffres JaCoCo de l’étape 15 servent de référence historique, sur un périmètre de code différent. Lors du développement, le quota appliqué aux authentifications réussies a fait échouer cinq tests ; la restitution sur succès a été vérifiée au passage intégral suivant. Le dernier passage intégral a inclus les neuf scénarios H2, confirmés séparément sur MySQL 8.4. Les scénarios de navigateur et leurs appels métier sont distincts de la couverture Angular unitaire.

## Fichiers et commandes

- Quota de connexion et réponse HTTP `src/main/java/com/example/livraison/security/LoginAttemptFilter.java`, `ApiSecurityErrors.java` et `config/SecurityConfig.java` dans le même package racine.
- UI et test HTTP Angular `frontend/src/app/features/auth/connection-page.ts` et `frontend/src/app/core/auth/auth.spec.ts`.
- Tests Spring `src/test/java/com/example/livraison/AssignmentConcurrencyTests.java`, `SessionSecurityTests.java` et `security/LoginAttemptLimiterTests.java`.
- Relecture sous charge `tools/demo-read-load.py` et ce rapport.

Commandes effectivement utilisées, depuis le dépôt sauf mention contraire

- Dans `frontend`, `npm run typecheck`, `npm test -- --coverage`, `npm test -- --coverage --coverage.include='src/app/**/*.ts' --coverage.exclude='**/*.spec.ts'` et `npm run build -- --configuration production --base-href /app/`.
- `docker run --rm -d --pull=never` avec l’image locale `mysql:8.4` et les liaisons 127.0.0.1:33314 et 127.0.0.1:3306. Consultation par `docker exec … mysql`, `SHOW GRANTS`, `SHOW INDEX`, `EXPLAIN SELECT` et `EXPLAIN ANALYZE SELECT`.
- `LIVRAISON_TEST_MYSQL=1 /workspace/.livraison-cloud/mvn -o -B -Dtest=AssignmentConcurrencyTests test`, avec mot de passe fourni séparément par variable d’environnement.
- `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -B -Pangular org.jacoco:jacoco-maven-plugin:0.8.14:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.14:report`.
- `/workspace/.livraison-cloud/mvn -o -B -Pangular spring-boot:run -Dspring-boot.run.profiles=demo,angular-ui`, port 4281 et base de démonstration isolée.
- Lighthouse avec `--only-categories=performance,accessibility,best-practices` sur `http://127.0.0.1:4275/app/connexion`, et Chromium Playwright sur le port 4281.
- `python3 tools/demo-read-load.py --workers 1`, puis paliers `5` et `10`, mots de passe synthétiques sans affichage.
- `npm audit --json`, `npm audit --omit=dev --json` et `/workspace/.livraison-cloud/mvn -o -B org.apache.maven.plugins:maven-dependency-plugin:3.9.0:tree -DoutputFile=/tmp/154-maven-tree`.
- `git status --short`, `git log -4 --oneline`, `git check-ignore .env .env.demo`, `git ls-files .env .env.demo` et `git diff --check`.

## Reproduction locale et étape 16

Créer et démarrer la démonstration selon le rapport 15.3. Pour rejouer les tests transactionnels sur Ubuntu avec Docker et une instance jetable, choisir un port libre à 33314, préparer un fichier temporaire protégé avec `MYSQL_DATABASE=livraison_test`, `MYSQL_USER=livraison_test`, `MYSQL_PASSWORD` et `MYSQL_ROOT_PASSWORD` générés localement. Docker crée ce catalogue et un compte limité à celui-ci à l’initialisation d’un nouveau conteneur. Une installation MySQL hôte existante ne fait pas partie de cette procédure.

```bash
docker run --rm -d --name livraison-test-154 \
  --env-file /chemin/protege/mysql-test.env \
  -p 127.0.0.1:33314:3306 mysql:8.4
LIVRAISON_TEST_MYSQL=1 ./mvnw -Dtest=AssignmentConcurrencyTests test
python3 tools/demo-read-load.py --port 4281 --workers 1
```

Attendre la disponibilité du serveur MySQL et fournir auparavant `LIVRAISON_TEST_MYSQL_PASSWORD` sans le recopier dans l’historique shell. Le script de charge suppose un serveur de démonstration démarré sur le port indiqué et demande le mot de passe synthétique sans écho. Aucun changement de services ou de bases de l’ordinateur de l’utilisateur n’a été effectué.

Avant une mise en service, traiter en priorité l’attestation de rotation des secrets et l’audit de dépendances de la chaîne de build. Consolider ensuite la recette HTTP de contention MySQL, les paliers lourds et le profil PERFORMANCE, les contrôles de panne, puis la mesure des index avec les mêmes données et plans de référence.

### Anomalies et risques résiduels

| Priorité | Écart | Action avant mise en service |
| --- | --- | --- |
| P1 | Rotation des anciens identifiants non attestée | Révoquer les identifiants concernés et confirmer les nouveaux accès. |
| P2 | Alertes élevées npm dans l’outillage et absence de scan Maven complet | Vérifier les versions compatibles et faire échouer la CI sur les alertes applicables à la chaîne de build. |
| P2 | Pas de mesure des attentes InnoDB sous charge mixte | Sur un jeu jetable PERFORMANCE, mesurer les délais et conflits pour les lectures et écritures simultanées. Le tri des candidats exprime l’ordre logique, mais la stratégie d’accès InnoDB mérite un plan et une trace sur le volume cible. |
| P2 | Limiteur en mémoire par instance | Avant toute architecture à plusieurs instances, tester une politique partagée et une extraction d’IP limitée aux proxies approuvés. |
| P2 | Pannes 500/502 et indisponibilité MySQL sans campagne d’injection | Rejouer les interruptions contrôlées sur un conteneur isolé et confirmer les états UI. |
| P3 | Couverture unitaire Angular basse | Cibler les composants métier, les délais et les ressources après expiration de session. |

## Verdicts

**Finalisation locale Angular — GO CONDITIONNEL.** La recette fonctionnelle, le contrôle HTTP de concurrence sur MySQL et les premiers paliers de charge permettent de préparer l’étape 16 après validation. Les performances sous pression soutenue, les pannes réelles et le volume PERFORMANCE restent à qualifier.

**Préparation à une mise en production — NO-GO.** La rotation des secrets et l’audit des dépendances restent ouverts, avec une validation de charge et de résilience encore limitée. Aucun déploiement, push ni changement de la base habituelle.
