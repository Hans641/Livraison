# Étape 14 — Responsive, animations et finitions UI/UX

## Audit et priorités

Le travail part de `a4a08ae`, sur une copie de `Hans641/Livraison` propre et synchronisée. L’audit initial, les comptes rendus des étapes 2 à 13 et les captures de référence du dépôt ont servi de point de départ.

| Impact | Constat | Correction |
| --- | --- | --- |
| Élevé | Les filtres des Clients, Livreurs et Incidents occupaient une grande partie de l’écran mobile, avant les résultats. | La recherche reste accessible et les contrôles avancés se déplient au besoin. Le bouton reflète son état par `aria-expanded` et la saisie demeure dans le formulaire quand le panneau se replie. |
| Élevé | Les dialogues courts en hauteur et les appareils avec encoche réduisaient l’espace des actions. | Les actions se replient, les en-têtes et pieds de dialogue restent visibles, et le contenu défile localement. Les zones sûres sont prises en compte dans la navigation authentifiée, le drawer et les notifications. |
| Moyen | Sur grand écran, une seule colonne pouvait s’étirer sur toute la largeur. Sur mobile, les en-têtes et actions formaient des groupes irréguliers. | Le layout borne la largeur utile à 112 rem, conserve la sidebar compacte tablette et aligne les en-têtes avec les tokens existants. |
| Moyen | Le remplacement variable du contenu d’un bouton pendant une requête pouvait modifier sa largeur. Les graphiques étaient parfois précédés de skeletons petits. | L’emplacement de l’icône reste constant et les boutons sans icône indiquent leur chargement dans leur largeur existante. Les graphiques du tableau de bord réservent une zone de chargement dimensionnée. |
| Moyen | Les dialogues, boutons et transitions de page présentaient des rythmes différents et certaines interactions de tableau signalaient le survol uniquement. | Tokens de 120, 180 et 250 ms, apparition légère du contenu et état visuel de la ligne au focus. Les animations décoratives sont désactivées selon la préférence système. |
| Faible | Des notifications identiques pouvaient s’accumuler. | Dédoublonnage tant qu’une notification identique est affichée. La fermeture manuelle reste disponible, avec gestion du focus existante. |

## Parcours et choix

Les formulaires mobiles restent en une colonne et les champs sur écran tactile utilisent une taille de police d’au moins 16 px pour améliorer la lisibilité et réduire le risque de zoom à la saisie. Les tableaux gardent leurs colonnes et un défilement horizontal localisé, utilisable au clavier. La recherche et le drawer de filtres de Commandes et Suivi utilisent le parcours existant. Les graphiques statistiques gardent leurs alternatives textuelles. La connexion et les pages d’erreur gardent leur logique de session et leurs liens de retour.

Les couleurs, les polices locales Geist et Inter, les badges et les icônes Lucide du Design System sont conservés. La transition de route agit sur l’opacité et un déplacement de deux pixels. La rétraction de la sidebar conserve sa transition de grille. Les overlays continuent de s’appuyer sur Angular CDK pour la gestion du focus et Échap. Aucun changement de dépendance, d’API, de formule statistique, de matrice de permissions ou de comportement de Spring Security.

## Ressources et limites

Les captures historiques permettent de comparer [connexion](docs/auth/connexion-mobile.png), [layout](docs/layout/05-mobile-ouverte.png), [commandes](docs/commandes/07-commandes-mobile.png), [formulaire](docs/formulaires-commandes/06-creation-mobile.png), [attribution](docs/suivi/09-attribution-mobile.png), [livreurs](docs/livreurs/03-mobile.png), [clients](docs/clients/03-mobile.png), [incidents](docs/incidents/06-mobile.png), [dashboard](docs/dashboard/dashboard-390.png) et [statistiques](docs/statistiques/statistiques-mobile.png).

Le bundle initial de production passe de 337,89 à 341,69 ko bruts, soit +3,80 ko. Le transfert estimé passe de 95,63 à 96,38 ko. Les cibles LCP, INP et CLS restent à mesurer en conditions représentatives. Le clavier virtuel, les appareils physiques, Firefox, Edge, Safari et iOS restent à vérifier sur leurs moteurs et appareils respectifs. Le contrôle Axe est ciblé et ne vaut pas attestation WCAG 2.2 AA.

## Vérifications

- `cd frontend && npm run typecheck && npm test && npm run build -- --base-href /app/` · 67 tests Angular réussis et build de production validé.
- `LIVRAISON_ORDERS_BROWSER_TEST=1 LIVRAISON_AUTH_BROWSER_TEST=1 CHROMIUM_NO_SANDBOX=1 /workspace/.livraison-cloud/mvn -o -Pangular test` · 22 tests réussis sous Java 21.0.13.1, données et serveur de test isolés sur H2 et loopback. Les parcours métier existants couvrent les formulaires de commande, l’attribution, le suivi, les fiches livreurs et clients, les incidents et le CSV. Le scénario responsive vérifie la connexion à 320 px et neuf vues à 2560, 1920, 1440, 1366, 1280, 1024, 768, 430, 390, 360 et 320 px, plus le paysage à 667 × 375. Il contrôle aussi le focus après Échap, les filtres dépliables, le drawer Commandes et le mouvement réduit.
- `npm run test:layout` et `npm run test:ui` · réussis avec Chromium et interactions isolées sur le serveur Angular de développement. Sidebar persistante, droits, 403 et 404 Angular, thème sombre, interactions clavier, piège de focus, menus et vérifications Axe.
- Captures après modification · [navigation à 320 px](docs/finitions-ui/navigation-320.png), [filtres des incidents à 320 px](docs/finitions-ui/filtres-incidents-320.png), [filtres des commandes à 320 px](docs/finitions-ui/filtres-commandes-320.png), [tableau de bord à 390 px](docs/finitions-ui/dashboard-390.png), [formulaire de commande à 390 px](docs/finitions-ui/commandes-nouvelle-390.png), [statistiques à 390 px](docs/finitions-ui/statistiques-390.png).
