# Livraison — Audit technique et fonctionnel avant migration Angular

**Étape 1 sur 16.** Révision auditée `b75b67c2847e0caa27ae5127bade52206ff4fe3f`. Les constats proviennent du code de cette révision, sauf lorsqu’une observation d’exécution est datée ou explicitement attribuée à la préparation Cloud. Les propositions restent à valider avant toute implémentation.

## 1. Architecture existante

Le dépôt contient un monolithe Spring Boot. La même application sert les pages Thymeleaf et l’API JSON. Les contrôleurs Web et REST appellent les mêmes services. Les services réalisent les opérations métier, les repositories accèdent à MySQL via JPA, et les mappers exposent des DTO plutôt que les entités. Le frontend ne possède aucun cycle de compilation autonome.

| Emplacement | Responsabilité |
| --- | --- |
| Racine, `.mvn/wrapper/` | `README.md` documente les routes et le lancement. `pom.xml` déclare le parent Spring Boot, Java, les starters et la construction du JAR exécutable. `mvnw`, `mvnw.cmd` et les propriétés du wrapper fixent Maven. |
| `src/main/java/com/example/livraison/` | `LivraisonApplication` est le point d’entrée. Sauf indication contraire, les fichiers Java cités ci-dessous sont relatifs à ce paquet. |
| `config/`, `security/` | Chaînes de sécurité, authentification via repository et BCrypt, représentation du principal, initialisation des comptes et données de démonstration. |
| `controller/rest/`, `controller/web/` | Cinq contrôleurs REST pour 29 opérations. Six contrôleurs Web pour modèles de page, formulaires, redirections et messages flash. |
| `service/`, `service/impl/`, `util/` | Cinq contrats de service et leurs implémentations. Transactions sur les écritures. Génération des références, tarification et score d’attribution. |
| `repository/` | Six repositories JPA. Spécifications pour les listes filtrées. Méthodes dérivées pour le statut, la charge, les recherches par identifiant métier et par nom d’utilisateur. Plusieurs méthodes déclarées restent inutilisées. |
| `entity/`, `entity/enums/` | Six tables, cinq enums. Les enums représentent rôles, statuts de commande, statuts de livreur, priorités et types d’incident. |
| `dto/request/`, `dto/response/`, `mapper/` | Sept DTO d’entrée, sept DTO de sortie dont le format d’erreur, quatre mappers. Les services projettent eux-mêmes preuve de livraison et statistiques. Le mapper commande calcule aussi le flag de retard. |
| `exception/` | Exceptions métier et conseil MVC global. Le contrôleur Web traite certaines erreurs en flash. Le conseil global peut aussi intercepter une exception issue d’un contrôleur Web et produire du JSON. |
| `src/main/resources/` | Propriétés Spring, libellés localisés, onze templates dont un fichier de fragments, CSS de thème et composants, scripts locaux et bibliothèques statiques. |
| `src/test/` | Un test `@SpringBootTest`, `LivraisonApplicationTests.contextLoads()`. Aucun scénario métier, test de rôle ou test de contrat HTTP dans le dépôt. |

Inventaire initial de 100 fichiers suivis. `target/` et les fichiers internes Git ont été exclus. Aucun `livraison-documentation.md`, profil de test dédié, script de migration SQL ou pipeline CI versionné n’a été trouvé.

## 2. Technologies et versions

| Élément | Version ou configuration |
| --- | --- |
| Java | Cible 21 dans le POM. Runtime Debian 21.0.13 et compilateur Temurin 21.0.13.1 disponibles dans l’instance Cloud. |
| Spring Boot | 4.1.1. Starters MVC, Thymeleaf, JPA, Security et Validation. Driver MySQL Connector/J, Lombok facultatif. En test, starter Web MVC test et Spring Security Test. |
| Maven | Wrapper 3.3.4, distribution 3.9.16, version confirmée avec le binaire installé. |
| MySQL | JDBC local sur 3306, schéma `livraison_db`, création automatique configurée, SSL désactivé dans la configuration versionnée et paramètre de fuseau JDBC UTC. La préparation Cloud utilise MySQL 8.4 sur la boucle locale, un utilisateur dédié et JDBC en TLS. |
| Serveur HTTP | 8083 dans le dépôt. La configuration Cloud utilise 3000 en boucle locale, 8083 étant réservé dans cette instance. |
| UI actuelle | Thymeleaf avec extras Spring Security 6, Bootstrap 5.3.8, JavaScript classique, Font Awesome Free 6.7.2, Chart.js 4.5.1, Plus Jakarta Sans. Versions des bibliothèques statiques vérifiées dans leurs en-têtes. |
| Outillage UI | Node.js 24.22.3 et npm 11.19.1 disponibles. Aucun projet Angular ni manifeste npm dans le dépôt. Choisir une version Angular stable compatible avec Node 24 et épingler les versions de CLI, TypeScript, RxJS, Tailwind, Lucide Angular et Chart.js d’après leurs matrices officielles à l’étape 2. Prévoir un lockfile, un build TypeScript vers JavaScript et un proxy de développement de même origine. |

## 3. Inventaire fonctionnel

Les droits ci-dessous suivent la matrice de la section 5. **Tous** signifie les quatre rôles authentifiés. **AM** signifie ADMIN et MANAGER. **AMO** ajoute OPERATOR.

| Fonction | Fichiers, service et entités | Accès et comportement |
| --- | --- | --- |
| Connexion et déconnexion | `config/SecurityConfig.java`, `security/CustomUserDetailsService.java`, `security/SecurityUser.java`, `UtilisateurRepository`, `Utilisateur`, `LoginController`, `login.html`, `fragments.html` | Formulaire public, session et déconnexion Web. Basic par requête API. L’utilisateur doit être actif pour s’authentifier. Aucun endpoint REST pour ouvrir une session, récupérer le profil ou se déconnecter. |
| Rôles et permissions | `Role`, `SecurityUser`, `SecurityConfig`, restrictions `sec:authorize` des templates | Un rôle par utilisateur. Aucun rôle livreur, relation utilisateur–livreur, écran ni API de gestion des comptes. |
| Commandes | `CommandeRestController`, `CommandeWebController`, `CommandeServiceImpl`, `CommandeRepository`, `CommandeMapper`, DTO de commande, `Commande`, `Client`, `Livreur` | Création, liste, filtres, détail et cycle de vie. Création Web Tous, création et modification REST AM, lectures REST Tous. Le PUT existe uniquement en REST, sans page de modification. |
| Attribution automatique et manuelle | Contrôleurs commande, `CommandeServiceImpl`, `ScoreCalculator`, repositories commande et livreur, `Commande`, `Livreur`, `AssignRequest` | Même POST REST `/api/orders/{id}/assign`, avec identifiant facultatif. REST AMO. Dans la vue, actions AMO. Le POST Web accepte Tous. Disponibilité, poids et score détaillés en section 6. |
| Suivi et confirmation | Contrôleurs commande, `CommandeServiceImpl`, `CommandeMapper`, `CodeGenerator`, `PreuveLivraisonRepository`, `Commande`, `Livreur`, `PreuveLivraison` | REST détail, suivi et retards accessibles à Tous. Prise en charge, transit, livraison, annulation REST AMO. Échec et retour REST AM uniquement et sans action Web. Le suivi est un état courant. Aucun GPS, événement temps réel, historique REST ou relecture de preuve. |
| Clients | `ClientRestController`, `ClientServiceImpl`, `ClientRepository`, `ClientMapper`, `ClientRequest`, `ClientResponse`, `Client`, `Commande` | CRUD REST, recherche nom/téléphone. Lecture Tous, écritures AM. En Web, sélection d’un client dans la création de commande et affichage du nom, sans écran de gestion client. |
| Livreurs | Contrôleurs livreurs, `LivreurServiceImpl`, `LivreurRepository`, `CommandeRepository`, `LivreurMapper`, DTO livreur, `Livreur`, `Commande` | CRUD et liste des disponibles. Lectures REST Tous, écritures REST et pages Web AM. Affichage de la charge active et filtre statut. Le service bloque le passage direct EN_LIVRAISON → INDISPONIBLE et la suppression si charge active. |
| Incidents | `IncidentRestController`, contrôleurs commande et incident Web, `IncidentServiceImpl`, `IncidentRepository`, `IncidentMapper`, DTO incident, `Incident`, `Commande`, `Livreur` | Signalement depuis une commande, liste paginée, résolution. REST signalement AMO, liste Tous, résolution AM. Le POST Web de signalement et la résolution Web sont accessibles à Tous côté serveur. |
| Tarification | `PrixCalculator`, `CommandeServiceImpl`, `application.properties`, `Commande` | Calcul serveur lors des POST et PUT commandes, affichage dans liste et détail. Aucun devis REST ni formulaire de configuration des tarifs. |
| Statistiques | Contrôleurs statistiques, `StatistiquesServiceImpl`, `CommandeRepository`, `Commande`, `Livreur`, `StatistiquesResponse` | Deux GET équivalents accessibles à Tous. Vue dédiée AM. Agrégats et filtres calculés à la demande. |
| Tableau de bord | `DashboardController`, `dashboard.html`, `CommandeServiceImpl`, `StatistiquesServiceImpl`, `Commande` | Vue Tous. Compose cinq commandes de la première page sans tri explicite, les retards et les statistiques globales. Le tableau de bord a des API de données séparées. Aucun endpoint d’agrégation dédié. |

Les éléments exclusivement Web sont le login par formulaire, la déconnexion de session, le modèle composite du tableau de bord et le rendu de l’identité et du rôle dans le shell. À cela s’ajoutent les fonctions de présentation locales de la section 8. Toutes les écritures des écrans ont un équivalent REST, avec des écarts de droits. La recherche et le tri locaux sur les lignes déjà reçues ne nécessitent pas de nouvel endpoint pour une reprise à l’identique.

## 4. Cartographie REST actuelle

**Sources** `controller/rest/*.java`, `dto/{request,response}/`, `service/impl/`, `config/SecurityConfig.java`, `exception/GlobalExceptionHandler.java`. Toutes les opérations ci-dessous proviennent des annotations Java. `{id}` est un `Long`. Le corps indiqué est du JSON. « — » indique l’absence d’un paramètre ou corps dédié.

**Pagination P**. Spring Data `page` à base zéro, `size` par défaut 10 et `sort=champ,direction` répétable. Aucun tri par défaut déclaré. La réponse est un `Page<T>` sérialisé directement. La préparation Cloud a observé `content`, `pageable`, `sort`, `number`, `size`, `totalElements`, `totalPages`, `numberOfElements`, `first`, `last`, `empty`. Cette forme dépend de la sérialisation Spring Data. Les routes sans P ne sont pas paginées.

**Erreurs transverses.** L’advice transforme la validation Bean Validation et `InvalidOperationException` en 400, `ResourceNotFoundException` en 404, `BusinessException` en 422, `ConflictException` en 409, et les autres exceptions en 500. Aucun lancement de `ConflictException` trouvé dans les services. Les erreurs de conversion (identifiant, enum, date), JSON illisible, paramètre obligatoire absent et contraintes SQL peuvent tomber dans le gestionnaire générique 500. Les codes du tableau sont ceux des chemins explicites de succès et erreurs métier ou de validation. Pour toute route protégée, prévoir le traitement des réponses de sécurité 401 attendu et 403 selon la chaîne. Lors de la préparation Cloud, un GET sans authentification sur les clients a répondu 302 vers le login avec un en-tête Basic. Le contrat de sécurité n’a pas été rejoué lors de cet audit. Les erreurs émises par les filtres ne bénéficient pas automatiquement du DTO MVC.

### Commandes — 14 opérations

| Méthode et URL | Paramètres hors chemin | Corps | Réponse | Pagination et filtres | Codes spécifiques | Rôles |
| --- | --- | --- | --- | --- | --- | --- |
| POST `/api/orders` | — | `CreateCommandeRequest` | `CommandeResponse` | — | 201, 400, 404 si client absent | AM |
| GET `/api/orders` | `status?: StatutCommande`, `zone?: string` | — | `Page<CommandeResponse>` | P. Égalité statut et zone insensible à la casse, combinables | 200 | Tous |
| GET `/api/orders/{id}` | — | — | `CommandeResponse` | — | 200, 404 | Tous |
| PUT `/api/orders/{id}` | — | `UpdateCommandeRequest` | `CommandeResponse` | — | 200, 400, 404, 422 si livrée | AM |
| POST `/api/orders/{id}/assign` | — | `AssignRequest` facultatif, `livreurId` facultatif | `CommandeResponse` | — | 200, 400 si statut invalide, 404 si commande ou livreur absent, 422 si inéligible | AMO |
| POST `/api/orders/{id}/pickup` | — | — | `CommandeResponse` | — | 200, 400, 404 | AMO |
| POST `/api/orders/{id}/start` | — | — | `CommandeResponse` | — | 200, 400, 404 | AMO |
| POST `/api/orders/{id}/deliver` | — | `PreuveLivraisonRequest` | `PreuveLivraisonResponse` | — | 200, 400, 404 | AMO |
| POST `/api/orders/{id}/cancel` | — | — | `CommandeResponse` | — | 200, 404, 422 si déjà livrée | AMO |
| POST `/api/orders/{id}/incidents` | — | `IncidentRequest` | `IncidentResponse` | — | 201, 400, 404 si commande absente | AMO |
| GET `/api/orders/{id}/tracking` | — | — | `CommandeResponse`, même appel que le détail | — | 200, 404 | Tous |
| GET `/api/orders/delayed` | — | — | `CommandeResponse[]` | Filtre interne de retard, sans filtre client | 200 | Tous |
| POST `/api/orders/{id}/fail` | `motif?: string` en query, accepté puis ignoré | — | `CommandeResponse` | — | 200, 400, 404 | AM |
| POST `/api/orders/{id}/return` | — | — | `CommandeResponse` | — | 200, 400, 404 | AM |

### Clients — 5 opérations

| Méthode et URL | Paramètres hors chemin | Corps | Réponse | Pagination et filtres | Codes spécifiques | Rôles |
| --- | --- | --- | --- | --- | --- | --- |
| POST `/api/clients` | — | `ClientRequest` | `ClientResponse` | — | 201, 400 | AM |
| GET `/api/clients` | `recherche?: string` | — | `Page<ClientResponse>` | P. Sous-chaîne nom ou téléphone, insensible à la casse | 200 | Tous |
| GET `/api/clients/{id}` | — | — | `ClientResponse` | — | 200, 404 | Tous |
| PUT `/api/clients/{id}` | — | `ClientRequest` | `ClientResponse` | — | 200, 400, 404 | AM |
| DELETE `/api/clients/{id}` | — | — | Sans corps | — | 204, 404, 500 possible si FK bloque la cascade | AM |

### Livreurs — 6 opérations

| Méthode et URL | Paramètres hors chemin | Corps | Réponse | Pagination et filtres | Codes spécifiques | Rôles |
| --- | --- | --- | --- | --- | --- | --- |
| POST `/api/deliverers` | — | `LivreurRequest` | `LivreurResponse` | — | 201, 400 | AM |
| GET `/api/deliverers` | `statut?: StatutLivreur` | — | `Page<LivreurResponse>` | P. Égalité statut | 200 | Tous |
| GET `/api/deliverers/available` | — | — | `LivreurResponse[]` | Statut DISPONIBLE uniquement, sans filtre par commande | 200 | Tous |
| GET `/api/deliverers/{id}` | — | — | `LivreurResponse` | — | 200, 404 | Tous |
| PUT `/api/deliverers/{id}` | — | `LivreurRequest` | `LivreurResponse` | — | 200, 400, 404, 422 si transition refusée | AM |
| DELETE `/api/deliverers/{id}` | — | — | Sans corps | — | 204, 404, 422 si charge active, 500 possible si FK historique | AM |

### Incidents et statistiques — 4 opérations

| Méthode et URL | Paramètres hors chemin | Corps | Réponse | Pagination et filtres | Codes spécifiques | Rôles |
| --- | --- | --- | --- | --- | --- | --- |
| GET `/api/incidents` | — | — | `Page<IncidentResponse>` | P. Aucun filtre métier | 200 | Tous |
| PUT `/api/incidents/{id}/resolve` | `resolution: string` obligatoire via `@RequestParam` | Aucun JSON déclaré | `IncidentResponse` | — | 200, 404 | AM |
| GET `/api/statistics/deliveries` | `debut?`, `fin?` ISO `yyyy-MM-dd`, `livreurId?: Long`, `zone?: string` | — | `StatistiquesResponse` | Sans P. Date de création, livreur exact, zone insensible à la casse | 200 | Tous |
| GET `/api/statistics/revenue` | Identiques à `/deliveries` | — | `StatistiquesResponse` | Identique, même service et mêmes agrégats | 200 | Tous |

### Schémas des DTO

Les IDs Java sont des `Long`, les mesures et montants des nombres JSON, les enums des chaînes exactes et les dates-horaires des ISO locales sans décalage. Une valeur optionnelle en sortie peut être nulle.

| Entrée | Champs et validation |
| --- | --- |
| `CreateCommandeRequest` | `clientId` non nul. `adresseEnlevement`, `adresseLivraison`, `zone` non blancs. `poids`, `volume`, `distance` strictement positifs. `priorite` et `datePrevue` obligatoires. Pas de validation « date future ». |
| `UpdateCommandeRequest` | Les mêmes champs hors `clientId`, sans modification du client. Tous sont requis. |
| `AssignRequest` | `livreurId` nullable, sans validation de positivité côté DTO. |
| `PreuveLivraisonRequest` | `nomReceptionnaire` non blanc, `commentaire` facultatif. |
| `IncidentRequest` | `type` non nul, `description`, `resolution` facultatives. La limite SQL de description n’est pas validée par le DTO. |
| `ClientRequest` | `nom`, `telephone` non blancs, `email` facultatif contrôlé par `@Email`, `adresseParDefaut` facultative. Format de téléphone non contrôlé. |
| `LivreurRequest` | `nom`, `telephone`, `vehicule`, `zoneActivite` non blancs, `statut` obligatoire, `capaciteMaximale` strictement positive. |

| Sortie | Champs |
| --- | --- |
| `CommandeResponse` | `id`, `numero`, `clientId`, `nomClient`, `adresseEnlevement`, `adresseLivraison`, `poids`, `volume`, `priorite`, `distance`, `zone`, `prix`, `datePrevue`, `statut`, `livreurId`, `nomLivreur`, `enRetard`. Le livreur est nullable. Les horodatages de transition et la preuve sont absents. |
| `ClientResponse` | `id`, `nom`, `telephone`, `email`, `adresseParDefaut`. |
| `LivreurResponse` | `id`, `nom`, `telephone`, `vehicule`, `zoneActivite`, `statut`, `capaciteMaximale`, `chargeActuelle`. |
| `IncidentResponse` | `id`, `type`, `date`, `description`, `commandeId`, `numeroCommande`, `livreurId`, `nomLivreur`, `resolution`. Association livreur et résolution nullables. |
| `PreuveLivraisonResponse` | `id`, `dateHeure`, `nomReceptionnaire`, `codeConfirmation`, `commentaire`. |
| `StatistiquesResponse` | `nombreLivraisons`, `tauxReussite`, `tauxEchec`, `delaiMoyenHeures`, `chiffreAffaires`, `revenuMoyenParLivraison`, `distanceTotaleParcourue`. |
| `ErrorResponse` | `timestamp`, `status`, `error`, `message`, `path`, `details` (liste de messages de champ ou null). |

**API absentes ou insuffisantes pour la SPA.** Contrat JSON de session, profil courant avec rôle ou capacités, déconnexion et acquisition du jeton CSRF. Pour la parité, prévoir une source stable pour les KPI du dashboard avec les droits retenus, éventuellement via les API existantes. La recherche globale, les candidats éligibles à une commande, la relecture de la preuve et une vraie chronologie requièrent des contrats enrichis uniquement si ces besoins sont retenus. Aucun endpoint actuel ne doit être déduit d’un nom de méthode repository.

## 5. Sécurité et matrice des permissions

- **Authentification partagée.** `CustomUserDetailsService` charge le compte par nom via `UtilisateurRepository`. `DaoAuthenticationProvider` vérifie le hash BCrypt. `SecurityUser` expose `ROLE_` suivi de l’enum et utilise `actif` comme état d’activation. ADMIN et MANAGER ont les mêmes autorisations dans les règles observées. Aucun contrôle de propriété d’une commande ou d’un client, ni périmètre par zone. La sécurité de méthode est activée, sans annotations d’autorisation sur les contrôleurs ou services.
- **Chaîne API, ordre 1.** Sélection de `/api/**`, Basic, `STATELESS`, CSRF désactivé. La session Web n’est pas le mécanisme d’authentification de cette chaîne. Le premier matcher GET global gagne avant les restrictions spécifiques aux statistiques et livreurs. Les écritures de workflow listées gagnent avant le défaut AM. Les écritures `fail`, `return` et `resolve` relèvent du défaut AM. `/api/livreurs/**` apparaît dans la règle de sécurité sans contrôleur correspondant.
- **Chaîne Web, ordre 2.** Le login MVC sert le formulaire. Spring Security traite le POST avec `username` et `password`, redirige vers `/dashboard` au succès et le login avec indicateur d’erreur à l’échec. La session HTTP utilise normalement `JSESSIONID` et les protections Spring par défaut, dont le changement d’identifiant de session après authentification dans un conteneur Servlet moderne. Le POST de logout avec CSRF invalide la session et redirige vers `/login?logout`. Aucun remember-me ni réglage explicite des attributs Secure, HttpOnly, SameSite ou du délai de session dans le dépôt. Les attributs effectivement envoyés n’ont pas été relevés pendant cet audit. CSRF actif par défaut sur la chaîne Web, avec token transmis par les formulaires Thymeleaf. Les assets et le login sont publics. L’espace livreurs et les statistiques nécessitent AM, puis les autres chemins exigent une session authentifiée.
- **CORS et erreurs.** Aucune configuration CORS ou annotation `@CrossOrigin`, aucun traitement de prévalidation CORS explicite. Une SPA sur une origine distincte ne dispose pas d’un contrat CORS avec credentials. Le 302 REST constaté pendant la préparation Cloud est compatible avec un traitement de l’erreur via la chaîne Web. Cette cause reste à confirmer avec des tests de filtre et de dispatch. Le gestionnaire générique concatène le message de l’exception et les propriétés de Boot exposent message, type et stack sur demande pour le traitement d’erreur Boot.

| Capacité | ADMIN | MANAGER | OPERATOR | USER |
| --- | --- | --- | --- | --- |
| Session Web, dashboard, commandes en lecture | Oui | Oui | Oui | Oui |
| Création commande Web, serveur et bouton | Oui | Oui | Oui | Oui |
| Attribution, prise en charge, transit, confirmation et annulation Web, serveur | Oui | Oui | Oui | Oui |
| Affichage des actions Web sur détail et raccourcis opératoires de liste | Oui | Oui | Oui | Masqués |
| Signalement incident Web, serveur | Oui | Oui | Oui | Oui, formulaire masqué |
| Lecture et résolution d’incident Web, serveur et interface | Oui | Oui | Oui | Oui |
| Pages statistiques et gestion livreurs Web | Oui | Oui | Non | Non |
| API, lectures commandes et suivi, clients, incidents, livreurs et statistiques | Oui | Oui | Oui | Oui |
| API, créer ou modifier commande | Oui | Oui | Non | Non |
| API, assigner, prendre en charge, démarrer, confirmer, annuler, signaler | Oui | Oui | Oui | Non |
| API, échec et retour | Oui | Oui | Non | Non |
| API, écritures clients et livreurs, résolution incident | Oui | Oui | Non | Non |

Les écritures Web peu restrictives sont un problème serveur, puisque les restrictions Thymeleaf sont des conditions de rendu. Le tableau de bord expose déjà des chiffres globaux aux quatre rôles, alors que la page statistiques est restreinte. Une politique cible doit expliciter le droit de créer, résoudre et consulter les données nominatives ou financières. Les routes Angular devront refléter cette politique une fois validée.

**Stratégie Angular recommandée.** Servir la SPA et l’API sous la même origine en production, et utiliser un proxy du serveur Angular vers Spring en développement. Réutiliser la session Spring et la base utilisateurs, avec login et logout JSON, lecture du profil courant et erreurs JSON 401/403. Prévoir un cookie de session HttpOnly, Secure sous HTTPS et un SameSite adapté au déploiement. Exposer un mécanisme CSRF compatible Angular, par exemple cookie séparé lisible `XSRF-TOKEN` et en-tête `X-XSRF-TOKEN` pour les mutations relatives, avec initialisation avant login et renouvellement après login ou logout selon le contrat Spring. Maintenir la protection CSRF dès que l’API accepte la session. Conserver Basic seulement si un besoin de client non navigateur est confirmé, sur une surface séparée et testée. Aucun mot de passe dans le stockage du navigateur. L’état d’identité Angular dérive du profil serveur. Les guards et la visibilité des actions améliorent l’expérience, et chaque autorisation reste appliquée par Spring.

## 6. Règles métier

### Commandes et transitions

| Action | État accepté | Nouvel état et effets |
| --- | --- | --- |
| Créer | Client existant et DTO valide | `CREEE`. Référence `CMD-<jour>-<séquence>`, timestamp serveur, calcul du prix. |
| Modifier | `CREEE` uniquement | Même statut, client et numéro conservés. Trajet, colis, zone, priorité et date remplacés, prix recalculé. |
| Attribuer | `CREEE` et candidat éligible | `ASSIGNEE`, association du livreur, date d’assignation, livreur `EN_LIVRAISON`. |
| Prendre en charge | `ASSIGNEE` | `PRISE_EN_CHARGE`, date serveur. |
| Démarrer le transit | `PRISE_EN_CHARGE` | `EN_TRANSIT`, date de début. |
| Confirmer la livraison | `EN_TRANSIT` | `LIVREE`. Une preuve avec réceptionnaire, timestamp, code aléatoire à six chiffres généré par le serveur et commentaire facultatif. Date effective enregistrée. Retour du DTO preuve. Le code est généré à la confirmation, sans vérification d’un code fourni par le client. |
| Échec | `EN_TRANSIT` | `ECHEC_LIVRAISON`. Le paramètre `motif` ne produit aucune trace. |
| Retourner | `ECHEC_LIVRAISON` | `RETOURNEE`. Aucun horodatage dédié ni changement supplémentaire du livreur. |
| Annuler | Tout statut sauf `LIVREE` | `ANNULEE`, y compris depuis l’échec, le retour ou une annulation répétée. La vue masque l’action sur une commande déjà annulée. |

Livraison, échec et annulation rendent le livreur disponible s’il est encore `EN_LIVRAISON` et que sa charge active vaut zéro. L’association historique avec le livreur reste présente. Les états actifs pour la charge sont `ASSIGNEE`, `PRISE_EN_CHARGE`, `EN_TRANSIT`.

### Attribution et disponibilité

- **Manuelle.** Identifiant existant, statut `DISPONIBLE`, capacité maximale en kg supérieure ou égale au poids de cette commande. Le service refuse un conflit quand un autre ordre actif du livreur a exactement le même `datePrevue`. Il ne modélise pas d’intervalle ni de somme des poids. La zone n’est pas une condition.
- **Automatique.** Sans identifiant, filtre les livreurs disponibles et de capacité suffisante, puis choisit le score maximal. Le score vaut `0,5 × zone + 0,3 × 1/(1+charge) + 0,2 × priorité` avec les valeurs configurées. Zone identique sans distinction de casse = 1, autre = 0,3. Priorité très urgente = 1, urgente = 0,6, normale = 0,3. La priorité est constante pour les candidats d’une même commande, donc ne change pas leur classement. Le coefficient nommé distance pondère la zone. Aucun départage explicite ni contrôle du conflit horaire utilisé en manuel.
- **États livreur.** `DISPONIBLE`, `EN_LIVRAISON`, `INDISPONIBLE`, `PAUSE`. Le CRUD peut réaffecter le statut malgré une charge active, sauf passage direct `EN_LIVRAISON` → `INDISPONIBLE`. Le contrôle d’éligibilité doit rester côté serveur. Une liste « disponibles » seule ne garantit pas l’éligibilité ni la réservation.

### Tarification, retards et incidents

- **Tarification.** Arrondi à deux décimales de `(2000 + 500 × km + 200 × kg + 1500 × m³) × multiplicateur`. Multiplicateurs 1, 1,20 et 1,40 pour `NORMALE`, `URGENTE`, `TRES_URGENTE`. La vue affiche en ariary avec des montants souvent arrondis à l’unité. Les valeurs sont paramétrables et enregistrées sur la commande. Le backend reste l’autorité du montant.
- **Retard.** Liste dédiée si la date prévue est strictement antérieure à l’heure du serveur et que le statut est créé, assigné, pris en charge ou en transit. Le mapper exclut seulement livrée et annulée et peut signaler aussi échec et retour. Pas de tâche automatique, alerte poussée ni règle de retard réel après livraison.
- **Incident.** Cinq types, `CLIENT_ABSENT`, `ADRESSE_INCORRECTE`, `COLIS_ENDOMMAGE`, `VEHICULE_EN_PANNE`, `REFUS_CLIENT`. Signalement si la commande existe, avec livreur associé à cet instant, date serveur, description et résolution facultatives. Aucun changement de statut ni blocage selon l’état de commande. La résolution écrase un champ texte sans auteur, date ni protection contre la seconde résolution. Une chaîne vide est acceptée par le service. La vue utilise la nullité pour distinguer ouvert et résolu. Le formulaire Web impose du texte côté navigateur et ne demande pas de résolution lors du signalement.

Restent côté Spring les autorisations, la validation, les transactions, la sélection du livreur, la capacité et les conflits, la libération, les références, tous les changements d’état, les timestamps, la preuve, la tarification, les retards et les agrégats. Angular peut afficher les prochaines actions, les erreurs et les valeurs calculées par l’API.

## 7. Base de données et statistiques

Schéma **déduit des annotations JPA**. Les six tables ont une clé primaire `id` numérique auto-incrémentée. Les enums sont persistées comme chaînes via `EnumType.STRING`. Les noms de colonnes composés suivent la convention de nommage Hibernate et les clés étrangères explicites ci-dessous.

| Table | Champs obligatoires en plus de l’ID | Champs facultatifs, relations et contraintes |
| --- | --- | --- |
| `utilisateurs` | `username` unique, `password` (hash), `role`, `actif` booléen primitif | Actif par défaut à la construction. Aucune FK vers client ou livreur. |
| `clients` | `nom`, `telephone` | `email`, `adresse_par_defaut`. Téléphone sans contrainte unique. Relation inverse 1–N avec cascade JPA ALL et `orphanRemoval=false`. |
| `livreurs` | `nom`, `telephone`, `vehicule`, `zone_activite`, `statut`, `capacite_maximale` | Relation inverse 1–N vers commandes sans cascade. Charge calculée à partir des commandes, sans colonne charge. |
| `commandes` | `numero` unique, FK `client_id`, deux adresses, poids, volume, priorité, distance, zone, `date_prevue`, statut | FK `livreur_id` nullable, `prix`, `date_creation`, `date_assignation`, `date_prise_en_charge`, `date_debut_transit`, `date_livraison_effective`. Les timestamps sont alimentés par le service et restent nullables au niveau des mappings. |
| `incidents` | `type`, `date`, FK `commande_id` | FK `livreur_id` nullable, description longueur 1000, résolution nullable. N incidents peuvent viser la même commande. |
| `preuves_livraison` | FK `commande_id` unique, `date_heure`, `nom_receptionnaire`, `code_confirmation` | `commentaire`. Au plus une preuve par commande. Code sans unicité globale déclarée. |

Le service de statistiques sélectionne par **date de création**, à partir de minuit du début jusqu’à 23:59:59 de la fin, bornes incluses. Cela peut exclure les fractions de seconde de la dernière seconde. Filtres facultatifs par ID livreur et zone. Le dénominateur des deux taux est l’ensemble filtré, y compris commandes ouvertes et annulées. Les échecs regroupent échec et retour. Le chiffre d’affaires, le revenu moyen et la distance concernent les commandes livrées. La durée moyenne utilise création → livraison effective, convertie à la minute puis en heures. Les valeurs sont arrondies à deux décimales et les agrégats vides valent zéro. Un prix nul est traité comme zéro. La date de création est nullable en schéma, mais déréférencée lors du filtre. La vue dédiée n’expose pas le filtre par livreur. Le graphique calcule la catégorie « autres » à partir du complément à 100.

**Intégrité à préserver.** Une suppression de client peut supprimer ses commandes par cascade JPA, ou échouer si incidents et preuves référencent les commandes. Un livreur sans charge active peut encore être référencé par des commandes ou incidents historiques. Le code ne traduit pas ces conflits en réponse métier stable. La combinaison `ddl-auto=update`, création de base et initialiseur peut changer le schéma ou les données au démarrage. Aucun script SQL du dépôt ne fixe le schéma opérationnel. Aucun index métier explicite ni verrou/version JPA n’a été trouvé. Les données, FK et index physiques d’une instance existante n’ont pas été interrogés.

## 8. Pages Thymeleaf et correspondance Angular

Les fichiers de cette section se trouvent dans `src/main/resources/templates/`. Les routes Angular sont proposées. Les droits dans la colonne concernent l’interface actuelle. Le tableau de la section 5 décrit les droits serveur.

| Template et entrée Web | Données, formulaires et interactions à reprendre | Accès écran | Page Angular et dépendances API |
| --- | --- | --- | --- |
| `login.html`, GET /login | Formulaire identifiant et mot de passe, états erreur et déconnexion, validation, affichage du mot de passe, raccourcis de préremplissage de démonstration, commutateur de thème. | Public | `/connexion`, formulaire réactif. Contrat session, profil, logout et CSRF à établir. Préserver les raccourcis uniquement dans un environnement de démonstration explicite. |
| `dashboard.html`, GET / et /dashboard | Salutation, date, KPI livrées, réussite, CA et retards. Cinq commandes avec lien vers détail, commandes en retard, graphique annulaire et légende avec état vide. Compteurs animés et liens d’accès aux commandes. | Tous | `/dashboard`, appels listes de commandes, retards et statistiques. Valider les permissions des KPI et prévoir un tri fiable. Un endpoint composite est facultatif. |
| `commandes/list.html`, GET /commandes | Numéro, client, zone, priorité, statut, prix et date prévue. Filtres par zone et statut, filtres par pastilles, pagination serveur et recherche/tri sur la page. Lignes cliquables, menu d’actions, copie du numéro, aperçu rapide avec trajet, colis, livreur et progression. États vides. | Tous, raccourcis d’action AMO | `/commandes`, GET commandes. Le paramètre Web `statut` correspond à `status` en REST. La recherche globale demanderait un filtre serveur supplémentaire. |
| `commandes/form.html`, GET /commandes/nouvelle et POST /commandes | Choix client parmi les 100 premiers, adresses et zone, poids, volume, distance, priorité, date/heure prévue. Validation HTML/JS et Bean Validation, erreurs de champ et messages flash. | Tous en Web, AM pour POST REST | `/commandes/nouvelle`, GET clients et POST commandes. Maintenir la capacité de création des rôles approuvés, avec un sélecteur paginé/recherchable. |
| `commandes/detail.html`, GET /commandes/{id} | Trajet, colis, prix, livreur, date prévue, statut, retard, progression et cas terminaux. Formulaires d’attribution automatique ou par identifiant, prise en charge, transit, confirmation avec réceptionnaire et commentaire, annulation avec confirmation, signalement d’incident. Code de livraison affiché via flash après soumission. | Lecture Tous, actions affichées AMO | `/commandes/:id`, GET détail et mutations existantes. Reprendre le code de confirmation directement depuis le POST. La liste des candidats réellement éligibles, la relecture d’une preuve et une chronologie datée demandent des extensions si retenues. |
| `livreurs/list.html`, GET /livreurs | Nom et contact, véhicule, zone, statut, capacité et charge, filtres, tri et recherche de page, pagination, accès création et édition, suppression avec confirmation. | AM | `/livreurs`, GET/DELETE deliverers. Normaliser les conflits référentiels avant d’exposer les suppressions. |
| `livreurs/form.html`, GET /livreurs/nouveau et /livreurs/{id}/modifier | Création et édition du nom, téléphone, véhicule, zone, statut et capacité. Préremplissage édition, validation et retours d’erreur. | AM | `/livreurs/nouveau`, `/livreurs/:id/modifier`, GET détail, POST et PUT deliverers. |
| `incidents/list.html`, GET /incidents | Date et type, commande liée, livreur, description, résolution et badge d’état. Pagination, recherche/tri locaux, modale de résolution pour les incidents ouverts. | Tous en Web, résolution REST AM | `/incidents`, GET liste et PUT avec `resolution`. Valider la parité de rôle. Filtres globaux ou par commande facultatifs pour la reprise. |
| `statistiques.html`, GET /statistiques | Dates et zone, raccourcis 7 et 30 jours, mois, année et toutes périodes, KPI, métriques et définitions, bascule anneau/barres, légende interactive, état vide, impression native. | AM | `/statistiques`, GET statistiques. Le filtre livreur existe en REST et pourrait être ajouté après validation. Aucune série historique ni export de données déclaré. |
| `error.html`, vue d’erreur | Variantes 403 et 404, erreur générique, détail si présent et navigation de retour. Le conseil MVC peut produire du JSON à la place sur certains échecs. | Selon chaîne et chemin en cause | `/acces-refuse`, route 404 de fin et états d’erreur des features. Contrat d’erreur JSON stable requis pour les API. |
| `fragments.html`, inclusions | Shell, sidebar, topbar, liens d’accès, identité/rôle, déconnexion, thème, notifications et badges d’état, priorité et retard. Chargement des assets locaux. | Affichage selon rôle | `AppShellComponent`, `SidebarComponent`, `TopbarComponent`, composants partagés. Identité depuis le profil courant. |

**Comportements transverses.** `style.css` gère thèmes clair/sombre, responsive, cartes, tables adaptatives, états de focus, impression et réduction des animations. `app.js` gère préférence locale de thème, sidebar mobile et repli, état actif, avatar, date/salutation, toasts, confirmations, validation interactive, état de soumission, recherche locale insensible aux accents, tri accessible, navigation de ligne, copier, aperçu rapide, modale incident, compteurs et raccourcis de dates. `charts.js` lit les agrégats injectés, gère anneau/barres, légende, centre de l’anneau, états vides et mise à jour des couleurs du thème. Prévoir des équivalents Angular pour focus, Escape, clavier, mobile, chargement, erreurs, listes vides, confirmations et annonces accessibles. Les fonctionnalités REST sans écran actuel (CRUD clients, modification commande, échec et retour) restent disponibles et peuvent faire l’objet d’écrans ou actions après validation du périmètre.

## 9. Architecture Angular proposée

```text
frontend/
  src/
    app/
      core/
        auth/                 Session, AuthApi, état d’identité, guards
        http/                 intercepteurs, format d’erreur et pagination
        permissions/          capacités dérivées du profil et politique d’affichage
      shared/
        ui/                   table, pagination, badges, champs, dialogue, toasts, KPI
        charts/               composant Chart.js, légende et alternative textuelle
        formatting/           date locale, ariary, unités et libellés d’enums
      layouts/
        app-shell/            sidebar, topbar, région principale, navigation
        auth-layout/          cadre de connexion
      features/
        login/
        dashboard/
        commandes/
        clients/
        livreurs/
        incidents/
        statistiques/
        errors/
    environments/             URL relative API et options publiques
    styles/                   Tailwind, jetons, thème, focus, responsive, impression
```

- **Présentation.** Composants standalone, Reactive Forms typés, Angular Router avec chargement paresseux des features. Dans chaque feature, séparer `pages/`, composants de présentation et accès aux données. Reprendre les routes françaises en section 8. Prévoir sous réserve de validation `/clients` et `/commandes/:id/modifier` pour les fonctionnalités déjà présentes en REST. Le shell protège les routes métier. Les guards d’identité et de capacités traitent les accès directs. Route joker vers la vue introuvable.
- **État.** Signals privés pour listes, filtres, sélection, statut de chargement et erreurs, et `computed` pour l’état dérivé. Un service d’état par feature lorsque plusieurs composants partagent les données. Paramètres Router comme source persistante de pagination et filtres de navigation. RxJS pour HTTP, debounce de recherche, annulation de requêtes obsolètes via `switchMap`, combinaison des demandes du dashboard et rafraîchissement après mutation. Éviter les répétitions automatiques des mutations.
- **Données.** Services `CommandesApi`, `ClientsApi`, `LivreursApi`, `IncidentsApi`, `StatistiquesApi`, `AuthApi`. Modèles TypeScript dédiés aux DTO des sections 4 et 5, plages de dates, demandes paginées, unions de chaînes correspondant aux enums Java et profils. Mapper une fois les noms divergents et la réponse paginée dans la couche HTTP. Conserver les dates locales sans ajout de fuseau implicite jusqu’à décision du contrat et définir la représentation des grands IDs avant de garantir un type `number`.
- **Transport et sécurité.** URL relative de même origine, intercepteur de normalisation d’erreurs et traitement de l’expiration 401, avec 403 distinct. Utiliser la prise en charge XSRF d’Angular accordée au contrat Spring. Codes de validation liés aux champs pour éviter de parser des messages libres. Guards pour navigation et service de permissions pour visibilité. États d’identité distinguant vérification, connecté et anonyme.
- **Graphiques et design.** Chart.js dans un composant ciblé, instance mise à jour et détruite avec le cycle de vie, alternative textuelle et légende accessible. Lucide Angular pour les icônes importées à la demande. Tailwind et variables de styles sémantiques pour thèmes, densité, surfaces, focus et états.

### Direction artistique NexRoute

La capture n’est pas accessible dans le contexte reçu ni dans le dépôt ou les dossiers de pièces jointes examinés. Les choix ci-dessous reposent sur la description fournie. Les proportions exactes, la palette et les détails de la capture restent à confirmer avant la conception graphique.

- Sidebar blanche compacte avec séparateur fin, icônes monochromes, libellés courts et état actif orange à contraste lisible. Version mobile repliable avec focus et fermeture accessibles.
- Arrière-plan gris très clair, cartes et tableaux blancs, bordures fines, rayons mesurés et ombres discrètes. Réserver l’accent orange aux actions principales, états actifs et repères graphiques. Distinguer la couleur de marque des états opérationnels.
- Cartes statistiques compactes avec valeur, unité et libellé direct. Tableaux denses avec en-têtes nets, chiffres tabulaires, hiérarchie typographique et badges pastel texte plus couleur. Adapter les colonnes ou les lignes aux petites largeurs.
- Typographie sans serif moderne. Plus Jakarta Sans est disponible comme référence existante. Uniformiser les composants de connexion, navigation, formulaires, détail, graphiques et erreurs. Conserver l’option sombre comme fonctionnalité et appliquer NexRoute au thème clair principal. Vérifier contraste, focus, lisibilité, mouvement réduit et états de données.

## 10. Modifications backend potentiellement nécessaires

| Priorité | Modification proposée | Effet attendu |
| --- | --- | --- |
| Critique | Valider la matrice cible, restreindre les écritures Web et les lectures REST selon la politique, appliquer les règles serveur pendant la coexistence et tester chaque rôle. | Une interface Angular ne perd pas une capacité légitime et n’introduit pas d’accès implicite aux données. |
| Critique | Ajouter une session JSON de même origine, profil courant, contrat CSRF, logout et réponses stables 401/403. Mettre les comptes de démonstration sous profil explicite et contrôler l’exposition des diagnostics. | Authentification exploitable sans persister les identifiants. |
| Critique | Définir le traitement de la suppression client et de l’historique livreur, avec contrôle et erreur métier cohérente. | Préserver les commandes, incidents et preuves lorsque ces actions sont proposées dans la SPA. |
| Important | Stabiliser les formes d’erreur et de pagination, mapper conversion et JSON invalide sur 400, contraintes de références sur 409 selon le contrat et donner un tri explicite aux données récentes. | Contrats TypeScript prévisibles, messages précis et tableaux reproductibles. |
| Important | Aligner éligibilité manuelle/automatique et définition des retards, protéger les transitions concurrentes, rendre la référence commande persistante, clarifier annulation et motif d’échec. | Résultats métier cohérents lors des actions concurrentes ou répétées. |
| Important | Définir la projection dashboard et la politique d’agrégats. Enrichir preuve et suivi, filtre global, filtres incidents, candidat d’attribution et aperçu de prix selon les besoins confirmés. | Préserver les fonctions existantes. Les extensions restent des décisions de produit. |
| Important | Isoler les tests de la base de développement, définir un profil avec MySQL jetable, jeu de données contrôlé et tests de contrat HTTP. Gérer les évolutions de schéma de façon explicite. | Régression vérifiable sans démarrer un test sur la base opérationnelle. |
| Mineur | Consolider les deux routes de statistiques dans la consommation Angular, tout en gardant les routes publiées pour leurs clients existants. Uniformiser les libellés et documenter noms des paramètres. | Moins de duplication et une transition sans rupture de contrat. |

## 11. Risques et écarts observés

| Niveau | Constat et conséquence |
| --- | --- |
| Critique | Les POST Web de workflow et d’incidents sont autorisés à tout compte connecté, indépendamment des contrôles de rendu. La première règle GET REST rend aussi visibles statistiques et données de livreurs à des rôles exclus des pages Web correspondantes. Voir `SecurityConfig` et section 5. |
| Critique | Les comptes de démonstration sont créés avec des mots de passe prédéfinis si la table utilisateurs est vide, et le formulaire HTML inclut un préremplissage. Risque si le même réglage est exposé hors démonstration. Voir `DataInitializer` et `login.html`. |
| Critique | La cascade JPA depuis le client peut retirer des commandes. Des liens historiques peuvent bloquer la suppression d’un livreur pourtant sans commande active. Voir `Client`, `ClientServiceImpl` et `LivreurServiceImpl`. |
| Important | L’API n’a pas de contrat adapté à la session navigateur. 302 observé sur une requête API anonyme lors de la préparation. Les détails internes peuvent sortir via l’advice et la configuration d’erreurs. |
| Important | L’attribution, la libération de charge et les transitions sont transactionnelles, sans verrou ou version explicites. Les requêtes concurrentes peuvent décider à partir du même état. La contrainte unique protège la preuve au niveau SQL, avec risque de 500 exposé. |
| Important | La séquence de numéros est en mémoire et redémarre à 1 pour chaque processus. Un redémarrage le même jour ou plusieurs instances peuvent provoquer une collision avec l’unicité SQL. |
| Important | Écarts métier documentés en section 6. Conflit horaire absent en automatique, retards divergents, motif d’échec ignoré, annulation très permissive, statut livreur modifiable malgré une charge. L’API et le Web ne valident pas de la même façon les formulaires de preuve et d’incident. |
| Important | `findAll()` sur les commandes pour retards et statistiques, comptage de charge par candidat et par ligne livreur, pages sans tri déterministe. Les coûts croissent avec le volume. |
| Important | Monnaie en `Double`, dates locales sans offset, bornes statistiques sensibles aux fractions de seconde, date de création nullable, pagination dépendante de l’implémentation Spring. Vérifier ces invariants avant de figer les types UI. |
| Important | Le test Spring utilise la configuration générale, qui peut créer des tables et des données. La suite actuelle n’établit ni la compatibilité REST ni les protections de rôle. |
| Mineur | Routes statistiques redondantes, paramètres `status` et `statut` divergents, recherche de tableau locale à la page courante, bloc « récentes » alimenté sans tri explicite. |
| Mineur | Capture NexRoute indisponible pour comparer les dimensions et tokens. Le cahier visuel textuel permet d’orienter le design avant ce contrôle. |

## 12. Vérifications exécutées

| Vérification | Résultat |
| --- | --- |
| `git rev-parse HEAD`, `git ls-files`, `git status --short`, inventaire des fichiers | Révision indiquée en tête, 100 fichiers suivis au départ, checkout initial propre. Pas de documentation dédiée ni de capture détectée dans les emplacements examinés. |
| `java -version`, compilateur Temurin `javac -version`, binaire Maven `-v`, fichiers POM et wrapper | Java 21.0.13, compilateur 21.0.13.1, Maven 3.9.16, Spring Boot 4.1.1 déclaré. |
| `node -v`, `npm -v` | 24.22.3 et 11.19.1. |
| `node --check` sur `app.js` et `charts.js` | Les deux vérifications de syntaxe ont réussi. |
| `ss -ltn` et consultation de l’état Docker | Aucun listener constaté pour 3000, 8083 ou 3306. Le conteneur local MySQL est présent et arrêté au moment du contrôle. |
| Requêtes HTTP, SQL, build et tests backend dans cette étape | Non exécutés. Aucun serveur ni conteneur lancé. Aucun profil de test isolé. Le test de contexte peut initialiser une base via les propriétés actives et `DataInitializer`. |
| Vérifications antérieures, lors de la préparation Cloud | Maven `verify` réussi, un test de contexte réussi avec le MySQL Cloud local, connexion Web et GET authentifié des clients validés sur l’instance de préparation. Constats historiques uniquement. |

## 13. Recommandations pour l’étape suivante

1. Faire valider la matrice cible, notamment la création par OPERATOR ou USER, la résolution d’incidents, la lecture des statistiques et les données de livreurs. Décider de la coexistence Web/API pendant la migration.
2. Valider le contrat de session et le déploiement de même origine. Documenter les réponses d’authentification, de validation et de pagination. Préparer les tests de contrat sur une base dédiée avant de changer la sécurité ou les comportements métier.
3. Choisir et épingler la version Angular et sa chaîne Node/TypeScript, puis initialiser `frontend/` dans une tâche séparée après validation. Prévoir le proxy de développement, les routes et l’ossature standalone.
4. Fournir la capture NexRoute pour comparer la densité, la grille, le contraste et les proportions avant de construire le shell. Utiliser les pages et actions de la section 8 comme critères de recette, avec une vérification par rôle.
5. Traiter d’abord les opérations susceptibles de modifier des historiques et les incohérences de sécurité avant d’exposer les mutations dans l’interface Angular.
