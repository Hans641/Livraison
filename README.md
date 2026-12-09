# NexRoute · Livraison

NexRoute centralise la préparation des commandes, l’affectation des livreurs et le suivi d’un service de livraison. L’interface Angular couvre les commandes, le suivi, les livreurs, les clients, les incidents, le tableau de bord et les statistiques avec export CSV autorisé.

Angular 21 et TypeScript communiquent avec une API Spring Boot 4.1.1 sur Java 21. Spring Security gère les sessions et CSRF. Spring Data JPA accède à MySQL 8. Les tests isolés utilisent H2 ou un MySQL dédié. Consultez la [documentation technique](docs/ARCHITECTURE.md).

| Rôles | Périmètre principal |
| --- | --- |
| ADMIN et MANAGER | Gestion opérationnelle et accès aux statistiques, montants et exports autorisés |
| OPERATOR | Consultation opérationnelle, affectation et suivi selon le statut, sans accès financier |
| USER | Session et accueil limité, sans accès aux API des ressources opérationnelles |

## Installation et développement

Prérequis : Java 21, MySQL 8, npm et Node.js compatible avec [frontend/package.json](frontend/package.json). Utiliser un compte MySQL limité au catalogue local choisi. Copier [.env.example](.env.example) vers un fichier local ignoré, renseigner `LIVRAISON_DB_URL`, `LIVRAISON_DB_USERNAME` et `LIVRAISON_DB_PASSWORD`, puis les exporter dans le terminal qui démarre Java. Le profil par défaut utilise Hibernate `update`. Sélectionner explicitement la base de développement avant le lancement. Le démarrage normal ne crée pas de compte de démonstration.

Depuis la racine et dans un second terminal pour Angular :

```sh
./mvnw spring-boot:run
```

```sh
cd frontend
npm ci
npm start
```

Ouvrir `http://localhost:4200/connexion`. Le proxy Angular transmet `/api` à Spring Boot sur le port 8083. La base MySQL locale écoute habituellement sur le port 3306.

## Application compilée

```sh
(cd frontend && npm ci && npm run build -- --configuration production --base-href /app/)
./mvnw -Pangular clean package
java -jar target/livraison-0.0.1-SNAPSHOT.jar --spring.profiles.active=angular-ui
```

Le JAR embarque le build Angular et sert l’interface sur `http://localhost:8083/app/connexion`. Le profil Maven `angular` **copie** les ressources produites par le build npm. Le profil Spring `angular-ui` active les routes Angular. Arrêter le serveur de développement Spring avant d’utiliser le même port pour le JAR.

## Démonstration et tests

Le [guide de recette manuelle](DEMO_TEST_GUIDE.md) décrit les comptes, les scénarios et le volume MANUEL de la démonstration. La [procédure des volumes historiques](MIGRATION_STEP_15_3.md) utilise le catalogue distinct `livraison_demo`, un compte SQL dédié et [.env.demo.example](.env.demo.example). Activer la génération explicitement sur ce catalogue. Les volumes PETIT et STANDARD ont été vérifiés en environnement isolé. Le mode PERFORMANCE reste à qualifier.

```sh
(cd frontend && npm test)
./mvnw test
```

Les scénarios Chromium et InnoDB se lancent séparément selon le [rapport de robustesse](MIGRATION_STEP_15_4.md). Les tests d’écriture utilisent exclusivement des bases isolées.

## Règles et limites

Le moteur vérifie disponibilité, poids maximal et conflits de créneau avant attribution. Il classe ensuite les candidats selon la zone, la charge active et la priorité configurée. Le prix utilise un montant de base, la distance, le poids, le volume et une majoration selon la priorité. Les [règles et états](docs/ARCHITECTURE.md) détaillent le comportement réel.

Angular est l’unique interface. En mode compilé, la racine Spring redirige vers `/app/`. Les anciens liens GET de navigation les plus utiles redirigent vers leurs équivalents Angular selon les autorisations existantes.

Sur Ubuntu, exécuter les commandes depuis le répertoire du projet avec `cd "/chemin/vers/Livraison NexRoute"` si le chemin contient des espaces. Charger les variables de base avant de lancer Maven ou Java, par exemple dans un sous-shell avec `set -a`, `. ./.env`, puis `set +a`, si le fichier local utilise la syntaxe shell. Utiliser un compte dédié et vérifier le nom du catalogue.

Voir le [rapport de clôture](MIGRATION_STEP_16_2.md). Les réserves de sécurité et de charge concernent la préparation à une éventuelle mise en production.
