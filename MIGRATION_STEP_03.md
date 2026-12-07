# Étape 3 sur 16 — Design System Livraison

## 1. Résumé

Le socle Angular 21 de l’étape 2 accueille désormais un système de composants commun et un catalogue interactif. La capture mobile fournie pendant cette étape sert de référence pour l’ordre palette, typographie, boutons et badges, l’orange, les séparateurs et les surfaces. Les écrans métier, la navigation principale et le dashboard définitifs appartiennent aux étapes suivantes.

Le code de départ est le commit `222a1a1` de la copie locale `Livraison`. Le dépôt cible annoncé, `Hans641/Livraison_angular`, a renvoyé 403 à une lecture Git. Le développement a donc continué localement sur le socle de l’étape 2.

## 2. Architecture du Design System

`frontend/src/styles.css` charge les polices locales, Tailwind CSS 4, les styles techniques des overlays CDK et les feuilles partagées. `styles/tokens.css` est la source des couleurs, espacements, dimensions et états. Le bloc `@theme inline` expose des alias Tailwind pour ces mêmes variables. Le reset complète le preflight avec les styles de focus. Les styles de typographie, composants, utilitaires et animations occupent chacun une feuille. Le catalogue possède uniquement ses règles de mise en page dans sa feuille locale.

Les composants standalone utilisent OnPush, des inputs et outputs typés, des Signals et la projection de contenu suivant le cas. Le catalogue est isolé dans `features/design-system/`. Aucun composant générique ne fait d’appel métier ou HTTP.

## 3. Jetons graphiques

| Groupe | Valeurs principales |
| --- | --- |
| Identité | Orange `#FF632D`, texte `#171717`, fond `#F7F7F7`, blanc `#FFFFFF`, bordure `#E8E8E8`, sidebar `#FAFAFA`. |
| Contraste | Texte du bouton orange `#0D0906` y compris au survol et à la pression, focus orange foncé `#B64216`, texte secondaire `#666666`, texte discret `#6F6F6F`. Les champs ont une bordure dédiée `#888888`. |
| Statuts | Fonds gris, vert, jaune, rouge, bleu et orange pastel avec textes assombris. Le libellé reste visible avec chaque statut. |
| Typographie | Geist Variable, Inter Variable, puis sans-serif système. Titres 28 et 18 px, texte 14 px, données 13 px, légendes 12 px, indicateurs 30 px. Chiffres tabulaires pour les montants et statistiques. |
| Dimensions | Grille 4 à 48 px. Boutons 32, 38 ou 44 px, champs 40 px, lignes de tableau 44 px, badges 24 px. Les principaux contrôles tactiles atteignent 44 px. |
| Relief et mouvement | Rayons 4 à 16 px, ombres légères, transitions 150 à 250 ms, désactivation des animations avec la préférence de mouvement réduit. Les cycles de chargement s’arrêtent aussi dans ce mode. |

Le thème Angular clair est la base. Le thème sombre de l’interface Thymeleaf reste disponible dans l’interface historique.

## 4. Composants créés

| Famille | Composants et directives |
| --- | --- |
| Actions | `Button` sur élément natif `button[uiButton]`. |
| Formulaires | `FormField`, `NativeControl` pour input, recherche, date, textarea, select, checkbox, radio et switch, `SearchInput` avec pictogramme et `PasswordInput` avec bouton d’affichage. |
| Données | `StatusBadge`, `StatCard`, `DataTable<T>`, `Pagination`, `FilterBar`. |
| Interactions | `DropdownMenu` avec CDK Menu, `Modal` et `ui-drawer` avec CDK Dialog, `ConfirmDialog`, `Tooltip`, `Tabs`, `Toasts` et `ToastService`. |
| États | `Skeleton`, `Spinner`, `EmptyState`, `ErrorState`, `Alert`. |

## 5. Composants et infrastructure réutilisés

Le catalogue s’ajoute au routage, au chargement différé, à Tailwind, à Lucide Angular et à Inter déjà intégrés à l’étape 2. La classe de surface existante est enrichie avec les jetons. Les composants métier temporaires bénéficient de la typographie et des styles globaux. Les guards de session et les routes métier existantes continuent de s’appliquer.

## 6. Variantes et conventions

- **Bouton**. `primary`, `secondary`, `outline`, `ghost`, `danger`, `icon`. Tailles `small`, `medium` et `large`. Pendant le chargement, le bouton natif devient désactivé et annonce son état. Un bouton sans texte reçoit un `label`.
- **Formulaires**. Les contrôles HTML gardent leurs types, contraintes et value accessors Angular natifs. Pour un checkbox ou un radio relié à Reactive Forms, déclarer également `type="checkbox"` ou `type="radio"` dans le template pour que le compilateur sélectionne l’accessor approprié. Le champ fournit l’identifiant, le lien du label, les descriptions et le message d’erreur.
- **Badges**. `neutral`, `success`, `warning`, `danger`, `info`, `primary`. Les correspondances couvrent les huit statuts commande et les quatre statuts livreur, dont les noms ont été vérifiés dans les enums Java.
- **Carte statistique**. Valeur absente, chargement, tendance montante, descendante ou stable. Le jugement favorable, défavorable ou neutre est fourni indépendamment de la direction.
- **Table et pagination**. Le parent fournit colonnes, données, identité des lignes, sélection et tri. Les cellules peuvent recevoir un `TemplateRef`, y compris pour un badge ou un menu. Le tableau émet les décisions de tri et de sélection sans trier les lignes lui-même. La sélection globale concerne les lignes visibles et préserve les autres clés sélectionnées. Les indices sortants de pagination commencent à zéro. Les libellés commencent à un.
- **Filtres**. Slots `filter-tabs`, `filter-search`, `filter-controls`, `filter-action`, `filter-active`, `filter-reset`. Le parent conserve la logique de recherche, de filtres et de pagination.
- **Interactions**. Dialogues et menus gèrent Échap et retour du focus avec CDK. Confirmation positive explicite et résultat booléen. Les notifications persistent jusqu’à leur fermeture. Les onglets contrôlés proposent les flèches, Début et Fin. L’infobulle s’affiche au survol et au focus et se masque avec Échap.
- **États**. Skeleton texte, carte, tableau ou formulaire, spinner petit, moyen ou grand et alertes info, succès, avertissement ou danger.

## 7. Exemples Angular

```html
<button uiButton variant="primary" [icon]="plusIcon" [loading]="saving()" type="submit">
  Enregistrer
</button>

<ui-form-field controlId="contact-email" label="E-mail" [required]="true" [error]="emailError()">
  <input uiInput type="email" [formControl]="email" required />
</ui-form-field>

<ui-status-badge [label]="presentation.label" [tone]="presentation.tone" />
<ui-stat-card label="Retards" [value]="delayedCount()" [trend]="delayTrend()" />
```

```html
<ui-data-table label="Commandes" [columns]="columns" [rows]="page().content" [rowKey]="orderKey"
  [sort]="sort()" (sortChange)="changeServerSort($event)" />

<ui-pagination [pageIndex]="page().number" [pageSize]="page().size" [totalItems]="page().totalElements"
  [pageSizes]="[10, 20, 50]" (pageChange)="loadPage($event)" (pageSizeChange)="changeSize($event)" />
```

## 8. Fichiers

- **Créés** sous `frontend/src` : `styles/reset.css`, `styles/utilities.css`, `app/development.routes.ts`, `app/development.routes.local.ts`, les composants et tests sous `app/shared/components/ui/`, et les quatre fichiers du catalogue sous `app/features/design-system/`.
- **Modifiés** : `frontend/angular.json`, `package.json`, `package-lock.json`, `src/app/app.routes.ts`, `src/styles.css` et les feuilles existantes `tokens.css`, `typography.css`, `components.css`, `animations.css`.
- **Ajoutés pour la vérification** : `frontend/scripts/design-system.browser.mjs`, les deux captures sous `docs/design-system/` et ce rapport.
- Dépendances ajoutées : Angular Forms 21.2.27, Angular CDK 21.2.14, Geist Variable 5.3.1, Playwright Core 1.65.2 et axe-core 4.14.1. Angular, Tailwind et Lucide restent dans les versions de l’étape 2.

## 9. Accéder au catalogue

Depuis `frontend/`, exécuter `npm ci` puis `npm start` et accéder à `/design-system` sur le serveur local. Le catalogue ne dépend d’aucun backend. La route locale est ajoutée par remplacement de fichier uniquement dans la configuration Angular `development`.

Pour relancer le contrôle navigateur avec Chromium installé :

```bash
UI_BASE_URL=http://127.0.0.1:4200 npm run test:ui
```

Les variables facultatives sont `CHROMIUM_PATH`, `UI_PRODUCTION_URL` pour vérifier également un serveur configuré en production, et `UI_SCREENSHOTS_DIR` pour enregistrer les captures.

## 10. Compilation

`npm run typecheck`, `npm run build -- --configuration development` et `npm run build` ont réussi. Les bundles JavaScript de production ont été contrôlés pour confirmer l’absence du catalogue et des données fictives. Le navigateur a également vérifié que `/design-system` affiche la page 404 sous configuration production.

## 11. Tests

- **19 tests Vitest réussis**, dont 11 paires de texte et fond, deux bordures ou focus, les index de pagination, les badges et la suppression de notification. Les tests existants de l’étape 2 restent inclus.
- **Suite Chromium réussie**. Contrôle de l’état chargement du bouton, des badges, de la liaison des labels et erreurs, de l’affichage du mot de passe, du switch et des radios. Contrôle du tri, de la sélection, des états du tableau, du changement de page et de taille de page. Navigation clavier des menus et onglets, modale, drawer, confirmation, fermeture du toast et infobulle.
- Les tests Spring n’ont pas été relancés pour ces changements frontend. Aucun serveur métier ou accès MySQL n’a été nécessaire.

## 12. Accessibilité et responsive

Le navigateur a validé l’absence de débordement de page à 1920, 1440, 1366, 1024, 768 et 390 px. Le tableau défile dans sa propre zone. Le test mobile avec pointeur tactile valide une cible de 44 px pour le bouton et l’absence d’animation quand la préférence de mouvement réduit est active.

La suite a vérifié Tab, Échap, les flèches, le confinement du focus dans les dialogues et le retour du focus au déclencheur. L’analyse axe des règles sélectionnées WCAG jusqu’à 2.2 AA n’a signalé aucune violation dans l’état initial du catalogue sur ordinateur et sur mobile. Ces contrôles ne remplacent pas une recette complète avec des lecteurs d’écran.

## 13. Captures

- [Catalogue sur ordinateur, largeur 1440 px](docs/design-system/desktop.png)
- [Catalogue sur mobile, largeur 390 px](docs/design-system/mobile.png)

Captures réalisées dans Chromium headless. L’aide SUID Chromium n’étant pas utilisable dans l’instance Cloud, le navigateur automatisé a été limité aux serveurs locaux et lancé avec `CHROMIUM_NO_SANDBOX=1`.

## 14. Comparaison avec la référence

En mobile, l’ordre des quatre premières sections, les cinq aplats, les séparateurs fins et les badges pastel suivent la capture. En largeur desktop, les mêmes sections se placent en deux colonnes. Le bouton orange conserve l’aplat exact. Son texte sombre remplace le texte blanc de la référence pour franchir AA dans les états testés. La capture ne montre pas de tableau ni de stat cards. Leur comparaison a donc reposé sur les dimensions et descriptions du cahier des charges.

## 15. Limitations

Les exemples du catalogue restent isolés. Le chargement, les cas d’erreur et la confirmation restent des démonstrations. La connexion Angular, les données métier et le design de la navigation finale attendent leurs étapes dédiées. Les captures concernent Chromium. Safari, Firefox et un lecteur d’écran physique restent à vérifier avant une recette multi-navigateurs. L’accès au dépôt GitHub privé cible n’a pas été établi.

## 16. Étape suivante

Lors de l’étape 4, appliquer ces jetons au shell Angular existant et réutiliser les boutons, menus, notifications et règles de focus dans la future sidebar et le header. Aucun travail de cette étape n’a été commencé.
