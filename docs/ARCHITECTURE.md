# Architecture de NexRoute

## Services et composants

```mermaid
flowchart LR
  Navigateur --> Angular["Angular · layout, guards, pages métier"]
  Angular --> HTTP["Services HTTP · /api"]
  HTTP --> Security["Spring Security · session, rôles, CSRF"]
  Security --> REST["Contrôleurs REST · DTO et validation"]
  REST --> Services["Services métier · transactions"]
  Services --> Calcul["PrixCalculator et ScoreCalculator"]
  Services --> Repositories["Repositories JPA"]
  Repositories --> MySQL["MySQL 8"]
  Navigateur --> SPA["Spring MVC · index Angular et redirections GET"]
  SPA --> Angular
```

En développement, Angular écoute sur 4200 et son proxy transmet les requêtes à Spring Boot sur 8083. En mode compilé, Spring sert Angular sous `/app/` et les API sur la même origine. Le contrôleur SPA transmet les routes Angular recensées à l’index. Le profil Spring `angular-ui` active le contrôleur SPA et les redirections GET de compatibilité. La racine servie par Spring redirige vers `/app/` dans ce mode. Les autres routes sont gérées par le routeur Angular ou retournent un statut HTTP approprié côté serveur.

```mermaid
flowchart TD
  Route["Route Angular lazy"] --> Page["Page standalone et Signals"]
  Page --> UI["Composants du Design System"]
  Page --> FeatureAPI["Service HTTP de la fonctionnalité"]
  FeatureAPI --> Interceptors["Intercepteurs · session, CSRF, erreurs"]
  Route --> Guards["Guards et navigation autorisée"]
  Interceptors --> API["API REST Spring"]
```

## Authentification et autorisations

```mermaid
sequenceDiagram
  participant A as Angular
  participant S as Spring Security
  participant B as Authentification BCrypt
  A->>S: GET /api/auth/csrf
  S-->>A: Cookie XSRF-TOKEN
  A->>S: POST /api/auth/login avec jeton
  S->>S: Contrôle CSRF et quota IP / compte
  S->>B: Vérification des identifiants
  B-->>S: Identité et rôle
  S-->>A: 204 et session renouvelée
  A->>S: GET /api/auth/csrf puis GET /api/auth/me
  S-->>A: Profil de session
  A->>S: POST /api/auth/logout avec jeton
  S-->>A: 204 et session invalidée
```

Les autorisations effectives sont définies dans [SecurityConfig](../src/main/java/com/example/livraison/config/SecurityConfig.java) et [AccessPolicy](../src/main/java/com/example/livraison/security/AccessPolicy.java). ADMIN et MANAGER accèdent aux statistiques financières et à l’export. OPERATOR accède aux opérations autorisées, sans les montants. USER reçoit l’accueil limité. L’application repose sur un périmètre organisationnel unique. Le quota de connexion est en mémoire par instance et protège la connexion API utilisée par Angular. Le code 429 accompagné de `Retry-After` indique la saturation temporaire.

## Principales familles REST

| Chemin | Usage |
| --- | --- |
| `/api/auth/{csrf,login,me,logout}` | Session et CSRF |
| `/api/dashboard/{activity,pulse}` | Activité et indicateurs courants |
| `/api/orders` et `/{id}` | Liste paginée, estimation, création, détail, modification et transitions |
| `/api/orders/delayed`, `/{id}/tracking`, `/{id}/assignment-candidates` | Retards, suivi et candidats |
| `/api/clients` et `/api/deliverers` | Fiches, commandes associées et indicateurs |
| `/api/incidents` et `/{id}/resolve` | Recherche, détail et résolution |
| `/api/statistics/analytics` et `/export` | Analyse et export CSV |
| `/api/statistics/{deliveries,revenue}` | Agrégats historiques filtrés par date de création |

## Affectation et tarification

Le manuel vérifie le candidat demandé. L’automatique filtre sur le statut disponible, le poids maximal et l’absence de mission active à la même date prévue. La charge active est agrégée par candidat. Le score combine une contribution zone (1 ou 0,3), une contribution charge `1 / (1 + charge)` et une contribution priorité (1, 0,6 ou 0,3) selon les poids `livraison.score.*`. Pour une même commande, la contribution de priorité est identique parmi les candidats. Le score ne calcule pas un itinéraire.

```mermaid
sequenceDiagram
  participant A as Angular
  participant R as CommandeRestController
  participant S as CommandeService
  participant DB as InnoDB
  A->>R: POST /api/orders/id/assign
  R->>S: assigner(id, null)
  S->>DB: Verrou sur commande puis candidats compatibles
  S->>DB: Agrégation des charges actives
  S->>S: Classement avec ScoreCalculator
  S->>DB: Enregistrer commande et livreur dans la transaction
  S-->>A: État final ou erreur métier
```

Le prix vaut `base + distance × tarif/km + poids × tarif/kg + volume × tarif/m³`, puis application de la majoration pour la priorité et arrondi au centième. Les coefficients sont déclarés sous `livraison.tarif.*` dans la configuration Spring.

```mermaid
stateDiagram-v2
  [*] --> CREEE
  CREEE --> ASSIGNEE
  ASSIGNEE --> PRISE_EN_CHARGE
  PRISE_EN_CHARGE --> EN_TRANSIT
  EN_TRANSIT --> LIVREE
  EN_TRANSIT --> ECHEC_LIVRAISON
  ECHEC_LIVRAISON --> RETOURNEE
  CREEE --> ANNULEE
  ASSIGNEE --> ANNULEE
  PRISE_EN_CHARGE --> ANNULEE
  EN_TRANSIT --> ANNULEE
  ECHEC_LIVRAISON --> ANNULEE
  RETOURNEE --> ANNULEE
```

Le diagramme illustre les changements d’état. Le service refuse l’annulation après livraison. Rejouer une affectation hors de `CREEE` est refusé. Les droits et validations de l’API restent applicables à chaque appel.

## Classes et relations principales

```mermaid
classDiagram
  class Commande {
    numero
    statut
    datePrevue
    prix
  }
  class Client
  class Livreur {
    statut
    capaciteMaximale
  }
  class Incident
  class PreuveLivraison
  class Utilisateur {
    username
    role
  }
  Commande --> Client
  Commande --> Livreur
  Incident --> Commande
  Incident --> Livreur
  PreuveLivraison --> Commande
```

```mermaid
erDiagram
  CLIENTS ||--o{ COMMANDES : passe
  LIVREURS o|--o{ COMMANDES : assure
  COMMANDES ||--o{ INCIDENTS : concerne
  LIVREURS o|--o{ INCIDENTS : associe
  COMMANDES ||--o| PREUVES_LIVRAISON : possede
```

Voir la [procédure de démonstration](../MIGRATION_STEP_15_3.md), les [tests transactionnels](../MIGRATION_STEP_15_4.md) et le [validation de parité](../MIGRATION_STEP_16_1.md) et le [rapport de clôture](../MIGRATION_STEP_16_2.md).
