# Étape 5 sur 16 — Authentification, sécurité et permissions

## 1. Résumé

Le frontend Angular se connecte à Spring Security avec une session serveur et une protection CSRF. Le parcours comprend un formulaire NexRoute, la restauration de session, la reprise d’une destination autorisée, la déconnexion et des états d’erreur distincts. Les vues métier Angular restent des pages d’attente. Le dépôt de publication confirmé est `Hans641/Livraison`.

## 2. Architecture d’authentification

Le checkout de départ `afc6c73` avait une chaîne REST Basic sans CSRF et une chaîne de formulaire Thymeleaf. L’audit du code a confirmé l’absence des quatre endpoints de session attendus. Cette étape ajoute le contrat ci-dessous, avec le même fournisseur d’identité et la même base des comptes BCrypt pour Angular et Thymeleaf. Le principal en session ne contient plus l’entité utilisateur ni le hash de mot de passe. Aucun JWT, stockage persistant d’identité ou deuxième système d’authentification.

| Méthode et endpoint | Requête | Succès | Refus et conditions |
| --- | --- | --- | --- |
| GET `/api/auth/csrf` | Sans corps ni identifiants | 204 et cookie `XSRF-TOKEN` si nécessaire | Public. Réponse non mise en cache. |
| POST `/api/auth/login` | Corps `application/x-www-form-urlencoded` avec `username` et `password`, sans paramètres dans l’URL | 204, session authentifiée, identifiant de session renouvelé s’il existait, suppression du cookie CSRF précédent | 400 `LOGIN_FORM_REQUIRED` si le format est interdit, 401 `INVALID_CREDENTIALS`, 403 `CSRF_REJECTED`, 503 si le fournisseur échoue. |
| GET `/api/auth/me` | Cookie de session, sans corps | 200 JSON `{ id, username, role }` | 401 `SESSION_REQUIRED` sans session valide. Aucune adresse électronique ou nom distinct dans le modèle existant. |
| POST `/api/auth/logout` | Cookie CSRF, en-tête assorti, cookie de session s’il existe | 204, session invalidée si présente, cookies de session et CSRF expirés | 403 `CSRF_REJECTED` si le jeton est invalide ou manquant. Avec un jeton valide, la sortie reste idempotente après expiration. |

## 3. Connexion

Le formulaire Angular valide les champs requis. Il utilise les attributs de gestionnaire de mots de passe, permet l’affichage du mot de passe et se soumet avec Entrée. Pendant la requête, les champs et le bouton sont désactivés et le bouton annonce le chargement. Le service obtient d’abord le jeton CSRF, transmet le corps de formulaire, obtient le jeton renouvelé, puis vérifie le profil serveur. Le champ de mot de passe est vidé à la fin de la requête. Le retour est limité aux routes métier internes reconnues et permises au rôle reçu. Une URL externe, ambiguë ou non autorisée mène à la vue d’ensemble.

## 4. Déconnexion

Le menu de compte demande un jeton au besoin puis soumet un POST unique. Angular efface le profil et les droits après confirmation ou après un 401 explicite. Les services de données actuels ne détiennent pas de cache métier persistant. Un refus CSRF ou une coupure réseau conserve l’état local et affiche un message. Après succès, l’utilisateur revient à la connexion. Le prochain GET de sécurité peut émettre un nouveau jeton, notamment avant une reconnexion. Les préférences de thème et de sidebar sont conservées.

## 5. Sessions et expiration

`AuthService` expose `currentUser`, `authStatus`, `isAuthenticated`, `isInitializing` et `roles`. Les états sont `initializing`, `authenticated`, `anonymous` et `error`. La vérification initiale est partagée entre l’application et les guards. Une erreur réseau garde un profil déjà vérifié en mémoire et ne simule pas une déconnexion. Un 401 d’une API métier pour la session courante efface l’identité, redirige vers la connexion et conserve le chemin demandé. Le rechargement d’une page vérifie la session auprès du serveur.

La session inactive expire après 30 minutes par défaut. Les tests navigateur utilisent un délai spécifique, uniquement dans le serveur de test. Les valeurs de rôle et d’identité sont attachées au principal de session actuel. La révocation immédiate de sessions lors d’un changement de rôle ou de compte reste à définir si l’administration des comptes devient interactive.

## 6. CSRF

La chaîne REST utilise le mode SPA de Spring Security avec `CookieCsrfTokenRepository`. La convention est `XSRF-TOKEN` pour le cookie lisible par Angular et `X-XSRF-TOKEN` pour l’en-tête. Le traitement natif Angular envoie l’en-tête sur les requêtes mutantes à la même origine. Le jeton est effacé lors de la connexion et de la déconnexion et réémis lors de l’amorçage suivant. Le formulaire Thymeleaf conserve le traitement CSRF de sa chaîne. Les rejets 403 identifiant la cause CSRF sont signalés séparément. Aucune mutation n’est rejouée automatiquement.

## 7. Cookies, origine et déploiement

| Cookie | Paramètres |
| --- | --- |
| `JSESSIONID` | HttpOnly, SameSite=Lax, session serveur, Secure activé par le profil `production`. L’identifiant change après authentification lorsqu’une session préexistait. |
| `XSRF-TOKEN` | Lisible par JavaScript pour le transport CSRF, chemin `/`, SameSite=Lax, Secure en production ou sur requête HTTPS. Ce cookie ne représente aucune identité. |

Le proxy Angular relaie `/api` et les appels restent relatifs. En production, le JAR sert Angular sous `/app/` avec l’API sur la même origine. Aucune autorisation CORS wildcard n’a été ajoutée. Le déploiement doit activer `production` derrière HTTPS et assurer la terminaison et les en-têtes TLS au niveau de l’infrastructure.

## 8. Matrice des permissions

**G** = ADMIN et MANAGER. **O** = ADMIN, MANAGER et OPERATOR. Les autres règles concernent les quatre rôles authentifiés, y compris USER, uniquement là où cela est indiqué. Les rôles Java `ADMIN`, `MANAGER`, `OPERATOR`, `USER` deviennent des autorités Spring `ROLE_*`.

| Action | Endpoint REST ou Web | Rôle et règle serveur | Conditions et visibilité Angular |
| --- | --- | --- | --- |
| Vue d’ensemble | GET `/`, `/dashboard` côté historique | Authentifié. Le modèle avec agrégats et données d’activité est réservé à G. | Route Angular accessible aux quatre rôles. Page d’attente. |
| Consulter les commandes | GET `/api/orders`, `/api/orders/{id}`, `/api/orders/delayed` | O. `prix` nul pour OPERATOR. Pour ce rôle, tri limité à une liste de critères opérationnels. | `orders.read`. Liste filtrable et paginée d’après le contrat existant. |
| Créer une commande | POST `/api/orders` | G. | `orders.create`. Validation de la demande et client existant. |
| Modifier une commande | PUT `/api/orders/{id}` | G. | `orders.update`. Commande à l’état CREEE. |
| Annuler | POST `/api/orders/{id}/cancel` | O. | `orders.operate`. Une commande livrée ne peut pas être annulée. |
| Attribution automatique ou manuelle | POST `/api/orders/{id}/assign` | O dans les deux modes. | `orders.operate`. Commande CREEE. En manuel, disponibilité, capacité et conflits horaires. En automatique, mécanisme de sélection existant. |
| Suivre une livraison | GET `/api/orders/{id}/tracking` | O. Projection sans prix pour OPERATOR. | `tracking.read`. Ressource identifiée par la commande. |
| Prendre en charge, mettre en transit, confirmer | POST `/api/orders/{id}/pickup`, `/start`, `/deliver` | O. | `orders.operate`. Transitions et preuve de livraison existantes. |
| Déclarer un échec ou un retour | POST `/api/orders/{id}/fail`, `/return` | G. | `orders.closeFailure`. Échec depuis EN_TRANSIT, retour depuis ECHEC_LIVRAISON. |
| Lire les clients | GET `/api/clients`, `/api/clients/{id}` | O. | `clients.read`. |
| Gérer les clients | POST `/api/clients`, PUT/DELETE `/api/clients/{id}` | G. | `clients.manage`. Suppression 409 si des commandes référencent le client. |
| Lire les livreurs | GET `/api/deliverers`, `/api/deliverers/available`, `/api/deliverers/{id}` | O. | `deliverers.read` permet la consultation opérationnelle. Le module de gestion reste affiché à G comme à l’étape 4. |
| Gérer les livreurs | POST `/api/deliverers`, PUT/DELETE `/api/deliverers/{id}` | G. | `deliverers.manage`. Les contraintes existantes sur les livraisons liées restent applicables. |
| Lire et signaler un incident | GET `/api/incidents`, POST `/api/orders/{id}/incidents` | O. | `incidents.read` et `incidents.report`. Le signalement cible une commande connue. |
| Résoudre un incident | PUT `/api/incidents/{id}/resolve` | G. | `incidents.resolve`. L’incident doit exister. |
| Statistiques et finances | GET `/api/statistics/deliveries`, `/api/statistics/revenue`, GET `/statistiques` historique | G. Les valeurs de prix des autres réponses de commande sont également limitées à G. | `statistics.read` et `finance.read`. |

Les routes historiques de création, attribution, prise en charge, transit, livraison, annulation, signalement, résolution et gestion des livreurs utilisent les mêmes catégories d’autorisation que leurs équivalents REST. Le catalogue et le shell public ne fournissent aucune ressource métier. USER garde l’identité, la vue d’ensemble limitée et la sortie de session pendant la définition de son périmètre.

## 9. Guards et intercepteur

Les guards fonctionnels séparent authentification, accès invité et permission. Ils attendent la session initiale, retournent des `UrlTree` et laissent l’accès à la vue d’erreur sans boucle. `PermissionService` expose le rôle, l’appartenance à un ensemble et la vérification d’une ou plusieurs permissions. La sidebar dérive de la même matrice que les métadonnées de route.

L’intercepteur borne ses décisions aux URL relatives de l’API. Les points de session sont exclus des redirections automatiques. Les 401 métier, les 403 d’autorisation, les 403 CSRF, les erreurs réseau, validation et serveur restent distinguables. Les 5xx sont normalisés sans renvoyer le diagnostic. Le traitement natif XSRF reste actif. Une requête vers une origine externe ne reçoit pas l’en-tête CSRF.

## 10. Modifications Spring Security

La chaîne 1 correspond à `/api/**`, active une session si nécessaire, fixe l’authentification par formulaire et applique les autorisations explicites par méthode. Basic est retiré. Le défaut refuse les routes non déclarées. Les erreurs de session sont des réponses JSON plutôt que des redirections. Le filtre de connexion valide le format du POST avant la lecture des identifiants.

La chaîne 2 protège l’interface historique même si `legacy-ui` est actif. Les pages d’activité exigent des droits explicites. Les ressources statiques, la connexion et le shell Angular public sont accessibles afin que le navigateur puisse charger le formulaire avant la session. Le shell ne transporte ni profil, ni autorisation backend, ni données métier.

## 11. Failles et corrections

- **Lectures financières REST**. La règle GET générale précédait la règle statistiques. Les deux agrégats et les prix unitaires sont désormais réservés aux rôles de gestion. Le tri financier est rejeté pour OPERATOR.
- **Historique**. Les pages étaient authentifiées mais plusieurs règles d’écriture étaient plus larges que leurs équivalents REST. Les deux chaînes appliquent maintenant les mêmes restrictions opérationnelles. Le tableau de bord historique n’interroge pas les agrégats pour un rôle non gestionnaire.
- **Accès par identifiant**. Aucun lien de propriété entre un utilisateur USER et une commande, un client, un livreur ou un incident n’a été trouvé. Les accès de ce rôle aux ressources sont provisoirement refusés au serveur avant toute lecture par identifiant.
- **Historique client**. La cascade de suppression a été retirée et une vérification du côté propriétaire de la relation empêche de supprimer un client lié à des commandes. Les contraintes référentielles restent actives et une violation se traduit par un 409 générique.
- **Identifiants et erreurs**. Suppression du préremplissage historique, du provisionnement des comptes de démonstration et des valeurs de connexion MySQL embarquées. La base requiert désormais des secrets d’environnement. Les diagnostics internes et traces ne sont pas exposés par le traitement générique.

## 12. Décisions métier à valider

1. **Création par OPERATOR.** La politique REST historique réservait cette action aux rôles de gestion, tandis que le Web l’autorisait à tout compte authentifié. Le serveur conserve la règle REST. Une ouverture à OPERATOR requiert une décision explicite et des tests de périmètre.
2. **Consultation par USER.** La recommandation est d’introduire un rattachement vérifiable à la commande ou au client, puis de filtrer listes, détails et suivi selon ce rattachement. Si USER doit représenter un rôle interne transversal, il faut préciser les ressources et champs que ce rôle peut légitimement consulter. Le refus temporaire reste actif jusque-là.
3. **Périmètre d’OPERATOR.** La lecture opérationnelle globale existante est conservée pour exécuter assignation et suivi. Un découpage par secteur, agence ou livreur nécessiterait un modèle d’affectation. Les montants et agrégats sont masqués en attendant la validation d’une éventuelle politique financière plus fine.

## 13. Fichiers créés et modifiés

- **Backend** : `SecurityConfig`, `SecurityUser`, `ApiSecurityErrors`, `ApiLoginFormFilter`, `AccessPolicy`, `AuthRestController`, projections et tri de commande, dashboard historique, gestionnaire d’erreurs, protection de suppression client.
- **Configuration et Thymeleaf** : propriétés communes et de production, initialiseur de démonstration, `.env.example`, `.gitignore`, README, vue historique limitée, fragments, pages commande et connexion historiques.
- **Angular** : `AuthService`, intercepteur, modèles, permissions, métadonnées/retour Router, guards, démarrage, sidebar et compte, formulaires et styles de connexion, vues publiques et d’accès refusé.
- **Vérifications** : tests HTTP Angular, suite MockMvc, scénario `AuthBrowserE2eTests`, scripts Chromium et trois captures.

## 14. Commandes exécutées

```bash
cd frontend
npm run typecheck
npm test
npm run build -- --base-href /app/
# Sur le serveur de développement local utilisé pour la non-régression
UI_BASE_URL=http://127.0.0.1:4205 CHROMIUM_NO_SANDBOX=1 npm run test:layout
UI_BASE_URL=http://127.0.0.1:4205 CHROMIUM_NO_SANDBOX=1 npm run test:ui
cd ..
/workspace/.livraison-cloud/mvn -v
/workspace/.livraison-cloud/mvn -o compile
/workspace/.livraison-cloud/mvn -o test
LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 UI_SCREENSHOTS_DIR=/workspace/Livraison/docs/auth \
  /workspace/.livraison-cloud/mvn -o -Pangular clean verify
```

Le script Maven Cloud vérifié sélectionne Java 21.0.13.1 et Maven 3.9.16. Pour une machine locale, utiliser `./mvnw` sous Java 21. Le test navigateur E2E nécessite Chromium local, Angular construit avec la base `/app/` et la variable d’activation du test. L’option sans sandbox est utilisée uniquement pour le binaire de test dans l’instance Cloud isolée.

## 15. Résultats Angular

Compilation TypeScript stricte et build de production réussis. **46 tests Vitest réussis**, dont les requêtes encodées, la déduplication des restaurations, les erreurs 401/403 et réseau, le flux logout, les guards, la matrice d’affichage, l’absence d’envoi du jeton à une origine externe et les destinations de retour. Les tests de l’étape 4 qui fournissent un profil simulé ont été adaptés au contrat réel et leurs protections restent actives.

## 16. Résultats backend

Compilation Java 21, tests Spring et vérification du JAR réussis. **10 tests Maven réussis**, dont les tests de contexte et SPA, sept scénarios MockMvc de sécurité et le scénario Chromium à serveur réel. Les tests utilisent H2 en mémoire avec surcharge explicite du datasource et désactivation des fixtures de démonstration. Les régressions Chromium du layout et du catalogue ont aussi réussi. Le profil historique a été testé avec le profil de production. Le cookie CSRF Secure en production a été observé dans MockMvc. MySQL n’a été ni démarré ni contacté pour les tests.

## 17. Résultats de bout en bout

Chromium a utilisé le build Angular servi par Tomcat sur la boucle locale, avec un compte OPERATOR créé uniquement dans la base H2 du test. Ont été vérifiés : redirection anonyme, formulaire requis et rejet d’identifiants, connexion réussie, cookies et renouvellement CSRF, reprise de l’URL demandée, profil et navigation du rôle, rafraîchissement, refus des statistiques, repli sur une URL non autorisée, expiration serveur, déconnexion et nouvelle tentative anonyme. Le formulaire a été vérifié en 1440, 768 et 390 px. Sur la vue mobile de connexion initiale, axe n’a relevé aucune violation dans les règles sélectionnées WCAG jusqu’à 2.2 AA.

## 18. Captures

- [Connexion sur ordinateur](docs/auth/connexion-desktop.png)
- [Connexion sur tablette](docs/auth/connexion-tablette.png)
- [Connexion sur mobile](docs/auth/connexion-mobile.png)

Les captures ont été prises avant la saisie des identifiants de test. Le panneau desktop représente trois phases logistiques et reste absent du layout mobile.

## 19. Risques et limites avant mise en service

- Renouveler ou révoquer les comptes issus des anciens jeux de démonstration. Les identifiants prévisibles publiés dans l’historique Git ne sont plus utilisés par le code actuel, mais leur suppression des fichiers ne change pas les comptes déjà présents. Faire de même pour tout secret MySQL réellement utilisé dans une version précédente.
- Vérifier les cookies de session Secure et HSTS derrière le véritable frontal HTTPS. Le test navigateur utilise HTTP sur la boucle locale. Vérifier aussi les limites de tentatives et la surveillance de l’authentification au niveau du déploiement.
- Valider les périmètres de la section 12 et définir l’invalidation immédiate des sessions en cas de révocation administrative.
- Aucun test sur une base MySQL réelle, ni vérification multi-navigateurs ou lecteur d’écran physique. La couche d’accès est testée avec H2.

## 20. Pour l’étape 6

Brancher les commandes sur le contrat REST existant et utiliser les permissions et états de session centralisés. Vérifier la distinction entre lecture, création, modification, attribution et lecture des montants. Garder la tarification, les transitions métier et les décisions de périmètre côté serveur. L’étape 6 n’a pas été commencée.
