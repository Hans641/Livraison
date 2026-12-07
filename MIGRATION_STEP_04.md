# Étape 4 sur 16 — Layout principal et navigation Angular

## 1. Résumé

Le shell Angular associe une sidebar rétractable, un header, un fil d’Ariane, un espace de contenu défilant et un menu de compte. Sur mobile, la navigation s’ouvre dans un drawer à gauche. Les modules métier restent des pages d’attente. Le dépôt de publication confirmé par l’utilisateur est `Hans641/Livraison`.

Les rapports d’audit et des étapes 2 et 3 ont été consultés. Le checkout de départ était propre, sur `main` au commit `500f07b`. Le contrôle TypeScript et le build Angular de départ ont réussi avant les modifications.

## 2. Architecture du layout

| Emplacement | Responsabilité |
| --- | --- |
| `layouts/dashboard-layout/` | Shell authentifié, drawer mobile, lien d’évitement, zone défilante, rendu enfant et métadonnées de navigation. |
| `layouts/auth-layout/` | Conteneur de connexion et des pages publiques 403/404. Son propre `router-outlet` affiche les vues existantes. |
| `layouts/components/` | Header, fil d’Ariane, sidebar, liens de sidebar et menu de compte. Le même composant Sidebar sert au panneau fixe et au drawer. |
| `core/navigation/` | Configuration typée des entrées, groupes, libellés, icônes, chemins, rôles et génération des breadcrumbs. |
| `core/services/` | Préférences visuelles de sidebar et de thème, avec repli si le stockage du navigateur est bloqué. |
| `shared/components/page-heading/` | En-tête de page réutilisable avec titre, description facultative et emplacement pour actions. |

## 3. Composants créés et réutilisés

Les nouveaux composants utilisent Angular standalone, OnPush et des inputs et outputs typés. Le shell réutilise Button, DropdownMenu, Drawer, Toasts, Skeleton, EmptyState et Lucide. DropdownMenu accepte désormais un template de déclencheur pour l’avatar et l’identité. Drawer accepte une position à gauche et une largeur facultative. Leurs comportements existants ont été vérifiés avec les tests du catalogue.

## 4. Configuration de la navigation

| Groupe | Entrées |
| --- | --- |
| Pilotage | Vue d’ensemble, Commandes, Suivi des livraisons |
| Gestion | Livreurs, Clients, Incidents, Statistiques |

Les routes enfants restent chargées à la demande. `RouterLinkActive` utilise la correspondance de chemin par sous-ensemble pour garder Commandes ou Livreurs actif sur une sous-route. Les liens actifs déclarent `aria-current="location"`. Les labels visuels et accessibles sont issus de la même configuration. La redirection racine et le catalogue réservé à la configuration de développement sont conservés.

## 5. Sidebar et préférence

La sidebar mesure 232 px ouverte et 70 px réduite, avec une transition de 200 ms. En mode réduit, les icônes restent centrées, les liens conservent leur nom accessible et une infobulle est visible au survol ou au focus. Échap ferme l’infobulle. L’état choisi est sauvegardé sous `livraison.ui.sidebar`. Une valeur invalide est ignorée et un refus du stockage laisse fonctionner la préférence en mémoire.

## 6. Titres et fil d’Ariane

Le header lit le titre de la route active. Angular utilise la même métadonnée pour le titre du document. Le fil d’Ariane utilise l’identifiant de section porté par la route. Il forme par exemple `Accueil / Commandes / Détail de la commande`. Les ancêtres sont des liens et le dernier élément porte `aria-current="page"`. Le fil d’Ariane est omis sur la vue d’ensemble, qui est déjà la destination d’Accueil. Aucun appel API n’est effectué à cet effet.

## 7. Permissions et compte

Les rôles proviennent de `AuthService`. Les liens Livreurs et Statistiques restent visibles pour ADMIN et MANAGER. Les autres entrées sont visibles pour les quatre rôles authentifiés. La matrice existante des guards reste appliquée aux routes, y compris aux formulaires de commande. Le filtrage de la navigation est un comportement d’interface.

Le menu de compte affiche l’identifiant et le rôle disponibles, ainsi que des initiales calculées à partir de l’identifiant. Le modèle actuel ne fournit pas d’e-mail ou de nom distinct. Un skeleton occupe la zone si l’identité est indisponible. Le menu permet de changer le thème et appelle la déconnexion de `AuthService`. Une erreur est signalée dans une notification et la route de connexion est ouverte après une déconnexion réussie.

## 8. Responsive et focus

La sidebar s’ouvre par défaut à partir de 1280 px et reste compacte par défaut sur tablette en l’absence de préférence explicite. En dessous de 768 px, le bouton du header ouvre le drawer avec overlay. Le drawer se ferme par Échap, clic sur le fond, navigation ou retour au breakpoint desktop. Le CDK confine le focus et le rend au bouton déclencheur. Le défilement du contenu est bloqué pendant l’ouverture. Le lien d’évitement place le focus sur le contenu principal.

La grille flexible et les minimums de largeur nuls permettent au contenu de s’ajuster. Le header mesure 60 px et le contenu utilise 24 px de marge interne sur desktop, 20 px sur tablette et 16 px sur mobile. Les actions de recherche globale et de notification n’ont pas d’entrée visible à ce stade. Le slot du header permet d’ajouter des actions contextuelles lorsqu’elles seront disponibles.

## 9. Gestion des thèmes

Le mode clair est utilisé par défaut. Le mode sombre Angular est activable depuis le compte avec `ThemeService`. Il surcharge les jetons CSS partagés, y compris ceux des menus et overlays. La préférence `livraison.ui.theme` est relue au démarrage. Les deux préférences sauvegardées concernent uniquement l’interface. Aucun état de session n’est enregistré dans `localStorage`. Le thème historique Thymeleaf reste disponible dans son propre frontend.

## 10. Fichiers créés et modifiés

- **Créés** : `core/navigation/{navigation,navigation.spec}.ts`, `core/services/{layout.service,theme.service,ui-preference,ui-preference.spec}.ts`, `layouts/auth-layout/auth-layout.ts`, les composants de `layouts/components/`, `layouts/dashboard-layout/dashboard-layout.css`, `shared/components/page-heading/page-heading.ts` et `styles/themes.css`.
- **Modifiés** : `app.config.ts`, `app.routes.ts`, le layout principal, les pages de connexion et d’erreur, la page d’attente, DropdownMenu, Modal, `styles.css`, `styles/components.css` et `package.json` pour le script de test.
- **Livrables et tests** : `frontend/scripts/layout.browser.mjs`, sept captures sous `docs/layout/` et ce rapport.

Aucune dépendance supplémentaire. Aucun fichier Java, endpoint, réglage Spring Security ou schéma de base de données modifié.

## 11. Commandes exécutées

Depuis `frontend/` :

```bash
npm run typecheck
npm run build
npm test
npm start -- --port 4205
UI_BASE_URL=http://127.0.0.1:4205 CHROMIUM_NO_SANDBOX=1 npm run test:ui
UI_BASE_URL=http://127.0.0.1:4205 CHROMIUM_NO_SANDBOX=1 UI_SCREENSHOTS_DIR=../docs/layout npm run test:layout
```

`npm run typecheck` appelle `tsc --noEmit -p tsconfig.app.json`. Les scripts navigateur utilisent Chromium local. Dans l’instance Cloud, l’option `CHROMIUM_NO_SANDBOX=1` est utilisée pour le binaire de test dans l’environnement isolé.

## 12. Résultats de compilation

TypeScript strict et le build Angular de production ont réussi. Le composant DashboardLayout est livré dans un chunk différé. Le serveur Angular de développement a également compilé et servi les routes. Les templates Thymeleaf et le backend n’ont pas été reconstruits pour cette étape frontend.

## 13. Résultats des tests

- **28 tests Vitest réussis**, incluant les rôles de navigation, les breadcrumbs, la lecture de préférence et le refus de stockage.
- **Suite Chromium du layout réussie** aux dimensions 1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024 et 390 × 844. Aucun débordement global constaté. La suite vérifie le changement de dimensions, la persistance de la sidebar et du thème, les routes directes, le rafraîchissement, le titre, les permissions, le lien d’évitement, les menus et le drawer.
- **Contrôles axe réussis** sur les états desktop clair, desktop sombre et drawer mobile, pour les règles sélectionnées WCAG jusqu’à 2.2 AA. Aucun blocage JavaScript constaté. Les préférences de mouvement réduit et une cible tactile de 44 px ont aussi été vérifiées.
- **Suite navigateur du Design System réussie**. Les composants de l’étape 3 restent utilisables.
- Les réponses de connexion et de déconnexion sont interceptées uniquement dans les tests navigateur avec des rôles USER, OPERATOR et MANAGER. Le code de navigation, les guards et `AuthService` sont exécutés normalement. La base de données et Spring n’ont pas été démarrés pour ces essais.

## 14. Captures Chromium

- [Sidebar développée](docs/layout/01-sidebar-developpee.png)
- [Sidebar réduite](docs/layout/02-sidebar-reduite.png)
- [Navigation active sur une sous-route](docs/layout/03-navigation-active.png)
- [Menu utilisateur](docs/layout/04-menu-utilisateur.png)
- [Navigation mobile ouverte](docs/layout/05-mobile-ouverte.png)
- [Navigation mobile fermée](docs/layout/06-mobile-fermee.png)
- [Thème sombre](docs/layout/07-theme-sombre.png)

## 15. Comparaison avec NexRoute

La capture disponible illustre les fondations visuelles du catalogue. Le shell en applique les surfaces blanches, la palette grise et orange, Geist, les bordures fines et les états compacts. Le pictogramme camion est propre à Livraison. Le menu actif reste blanc en mode clair, avec un liseré neutre, une ombre légère et une icône accentuée. Les emplacements réservés remplacent provisoirement les données métier.

## 16. Limitations

La session Angular réelle, la déconnexion de bout en bout avec Spring et le rapprochement des permissions API restent prévus à l’étape 5. Les vérifications sur Firefox, Safari et un lecteur d’écran physique restent à faire avant une recette multi-navigateurs complète. Le contenu des modules n’entre pas dans cette étape.

## 17. Recommandations pour l’étape 5

Figer le contrat de session, de profil, de déconnexion et de renouvellement CSRF. Vérifier chaque rôle côté API et Web et couvrir les réponses JSON de session expirée et d’accès refusé. Réutiliser les états visuels du menu, puis vérifier avec une session Spring réelle les redirections et le retour après connexion.
