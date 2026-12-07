# Étape 2 sur 16 — Initialisation du frontend Angular

## 1. Résumé

Angular 21 est initialisé dans `frontend/` à partir du dépôt Thymeleaf décrit dans [MIGRATION_AUDIT.md](MIGRATION_AUDIT.md). Cette étape fournit le routage, le transport HTTP, les modèles de contrat, des pages d’attente et les premières vérifications de bout en bout du socle. L’original Thymeleaf reste disponible.

## 2. État initial

Le checkout de départ et `origin/main` pointaient vers `9867597`. L’arbre de travail ne contenait aucun frontend Angular, fichier npm, endpoint de session `/api/auth/**` ou profil Maven `angular`. L’hypothèse de migration partielle a été retirée par l’utilisateur. Le projet et le lockfile Angular ont donc été créés pendant cette étape. L’erreur d’import `app.routes` ne correspondait à aucun fichier initial.

## 3. Corrections et périmètre

- Configuration Angular standalone stricte, chargement différé des pages, compilation zoneless par défaut et scripts npm de vérification.
- Contrats HTTP typés, jeton CSRF par convention Angular et protections de navigation sans substitution d’identité.
- Styles NexRoute de base, police Inter locale et icône Lucide sur la page de connexion.
- Routage Spring à chemins explicites sous `/app`, packaging optionnel et suite Spring isolée sur H2.

## 4. Java et Maven

L’instance Cloud dispose du JDK Temurin 21.0.13.1 dans `/workspace/.livraison-cloud/jdk-21`. `java`, `javac` et Maven 3.9.16 ont utilisé ce JDK. Le wrapper du dépôt reste sur Maven 3.9.16. La cible Java du POM reste 21.

```bash
export JAVA_HOME=/workspace/.livraison-cloud/jdk-21
export PATH="$JAVA_HOME/bin:$PATH"
java -version
javac -version
MAVEN_USER_HOME=/workspace/.livraison-cloud/maven ./mvnw -v
```

Hors Cloud, affecter à `JAVA_HOME` le chemin local du JDK 21 et utiliser `./mvnw`. Le script Cloud `/workspace/.livraison-cloud/mvn` sélectionne ce JDK et configure le cache et le proxy Maven déjà disponibles.

## 5. Dépendances vérifiées

| Paquet | Version installée |
| --- | --- |
| Angular core, common, compiler, platform-browser et router | 21.2.27 |
| Angular CLI et build | 21.2.32 |
| TypeScript, RxJS | 5.9.3, 7.8.2 |
| Tailwind CSS et plugin PostCSS | 4.3.5 |
| Lucide Angular, Chart.js | 1.0.0, 4.6.3 |
| Inter Variable, Vitest | 5.3.1, 4.1.12 |
| Node.js, npm | 24.22.3, 11.19.1 |

`npm ci` a installé le graphe verrouillé, sans forcer les peer dependencies. `npm ls --depth=0` et `ng version` ont confirmé la distribution. npm signale que `lucide-angular` est déprécié au profit de `@lucide/angular`. La version demandée est conservée et le rendu SVG a été vérifié.

## 6. Architecture

`src/app/core/` contient l’authentification, le guard, les permissions d’affichage, l’intercepteur, les modèles et les services HTTP. `layouts/dashboard-layout/` contient le layout provisoire. `features/auth/` et `features/errors/` contiennent les pages publiques. `shared/components/` fournit une page d’attente réutilisée sur les routes métier. `src/environments/` définit le préfixe API partagé et `src/styles/` contient les quatre feuilles importées par `styles.css`. Les répertoires métier seront introduits avec leurs premiers composants.

## 7. Routage

| Type | Routes |
| --- | --- |
| Redirection | `/` → `/dashboard` |
| Publiques dans Angular | `/connexion`, `/acces-refuse`, route 404 finale |
| Session requise | `/dashboard`, `/commandes`, `/commandes/:id`, `/suivi`, `/clients`, `/incidents` |
| Session et rôle ADMIN ou MANAGER selon le contrat actuel | `/commandes/nouvelle`, `/commandes/:id/modifier`, `/livreurs`, `/livreurs/nouveau`, `/livreurs/:id/modifier`, `/statistiques` |

Tous les modules métier sont des pages d’attente. Les routes statiques qui peuvent entrer en conflit précèdent les dynamiques. Les droits UI proviennent du rôle retourné par le futur profil Spring. Les permissions serveur sont inchangées.

## 8. Services, modèles et identité

`OrdersApi`, `ClientsApi`, `DeliverersApi`, `IncidentsApi` et `StatisticsApi` couvrent les 29 opérations REST auditées. Les modèles reprennent les noms JSON, les enums Java, la nullabilité et les dates ISO locales sous forme de chaînes. Les DTO de création et d’édition de commande sont distincts. La confirmation de livraison retourne `DeliveryProof`. La pagination Spring conserve ses métadonnées. Les paramètres facultatifs absents sont omis et les tris multiples sont transmis séparément.

`AuthService` prépare le contrat cible de l’étape 5. Il demande le jeton CSRF avant connexion, soumet `username` et `password` en URL-encoded, redemande le jeton puis restaure l’identité. Le guard refuse l’accès en cas de session absente ou de requête en échec. Le dépôt actuel utilise encore Basic sur `/api/**`, donc la connexion Angular n’est pas utilisable en réel à cette étape. La page de connexion est temporaire et fournit un lien vers le formulaire Spring existant.

## 9. HTTP et packaging

L’URL est relative à l’origine dans les deux configurations Angular. En développement, `npm start` écoute sur `127.0.0.1:4200` et relaie `/api` et `/api/**` vers `127.0.0.1:8083`. L’intercepteur conserve les messages métier, fournit un repli pour les erreurs réseau ou de protocole et masque les détails des 5xx côté UI. Aucune mutation n’est rejouée automatiquement.

Le profil Maven `angular` copie le build Angular dans `static/app`. Le profil Spring `angular-ui` active le forward des routes Angular connues vers `/app/index.html`. La SPA de production utilise le préfixe `/app/`, tandis que l’API conserve `/api`. Les URL de l’interface historique, les ressources et les erreurs API restent hors du fallback. La condition de profil désactive le fallback si `legacy-ui` est demandé. Aucun profil historique fonctionnel n’existait dans ce dépôt. Une URL inconnue sous `/app` chargée directement conserve le traitement d’erreur Spring. La route 404 Angular s’applique une fois la SPA chargée.

## 10. Fichiers

- Créés dans `frontend/` `.gitignore`, `.postcssrc.json`, `angular.json`, `package.json`, `package-lock.json`, `proxy.conf.json`, `tsconfig.json` et `tsconfig.app.json`.
- Créés sous `frontend/src/` `main.ts`, `index.html`, `styles.css`, `styles/{tokens,typography,components,animations}.css` et `environments/environment.ts`.
- Créés sous `frontend/src/app/` `app.ts`, `app.config.ts`, `app.routes.ts`, les services, modèles, permissions, guard et tests sous `core/`, le layout provisoire et les trois composants de page.
- Côté Spring, création de `controller/web/AngularController.java` et modification de `pom.xml` et `LivraisonApplicationTests.java`.
- Mise à jour du présent rapport. Les templates, la configuration de sécurité et les services métier Spring n’ont pas été édités.

## 11. Commandes exécutées

```bash
# frontend/
node --version
npm --version
npm ci --no-audit --no-fund
npm ls --depth=0
npx --no-install ng version
npm run typecheck
npm test
npm run build
npm start
npm run build -- --base-href /app/

# Racine, avec le JDK 21 et la configuration Maven de cette instance
/workspace/.livraison-cloud/mvn -o test
/workspace/.livraison-cloud/mvn -Pangular clean verify
```

Contrôles complémentaires avec Chromium headless local, un serveur HTTP de test sur la boucle locale, et inspection du JAR. Un premier packaging hors ligne a échoué faute de cache pour le plugin Maven Clean. Il a été relancé avec accès Maven Central.

## 12. Résultats

- TypeScript strict, compilation des templates, builds de production et serveur de développement réussis.
- Vitest **3 tests réussis**. Spring **2 tests réussis**, dont assertion du moteur H2 en mémoire et de l’absence de comptes de démonstration, et vérification des forwards et de la protection de session. `DataInitializer` est remplacé par un mock dans la suite avant le chargement du contexte.
- Chromium a vérifié les trois vues publiques, la redirection racine et le retour à la connexion pour douze routes privées. Les styles Tailwind, la police Inter et le SVG Lucide sont appliqués. Aucune exception JavaScript ou erreur de console applicative bloquante détectée. Chromium a été lancé en mode headless dans l’instance isolée, avec son sandbox interne désactivé à cause du helper SUID indisponible. Les vérifications sont restées sur la boucle locale.
- Le proxy Vite a conservé le chemin, les paramètres et le statut HTTP avec un amont de test local sur un port libre. La cible versionnée 8083 est réservée par Codex Cloud et n’a pas été utilisée comme serveur de test. La session réelle Spring et la connexion Angular bout en bout restent à valider à l’étape 5.
- Le JAR inclut les ressources Angular avec la base `/app/` et les templates Thymeleaf. H2 reste une dépendance de test. MySQL n’a pas été démarré ni contacté pendant les vérifications.

## 13. Lancement

Pour lancer le frontend seul sur la boucle locale, entrer dans `frontend/`, lancer `npm ci`, puis `npm start`. Hors Cloud, le proxy attend un backend configuré indépendamment sur le port 8083. Pour produire le JAR avec Angular, construire d’abord `npm run build -- --base-href /app/`, puis lancer `./mvnw -Pangular clean verify` à la racine sous Java 21. L’activation du profil Spring `angular-ui` sert ensuite les routes connues sous `/app/`, sous les protections Spring existantes. Utiliser un environnement dédié et des paramètres de datasource explicites avant tout lancement du JAR.

## 14. Problèmes encore présents

La session REST, les actions métier, le dashboard réel, le layout définitif et les graphiques sont à réaliser lors des étapes prévues. Le shell Angular est temporaire. Le thème sombre Thymeleaf est préservé dans l’interface historique. Le frontend Angular utilise pour l’instant la base claire. L’accès direct aux modules autorisés avec une vraie session Angular attend le backend de l’étape 5.

## 15. Sécurité à traiter

Valider la matrice des droits et le contrat de session JSON, notamment les comportements de connexion, déconnexion et expiration, le renouvellement CSRF, les réponses 401/403 et la politique concernant les lectures métier et financières. Le scénario de lectures anonymes avec `legacy-ui` décrit dans le cahier des charges n’a pas été reproduit puisque le profil est absent. Les comptes de démonstration et diagnostics existants restent à isoler avant déploiement. Tout identifiant réel découvert doit être renouvelé et externalisé. Aucun mécanisme Spring de sécurité n’a été désactivé pour cette étape.

## 16. Étape suivante

À l’étape 3, valider les jetons avec la référence NexRoute, puis développer les états de focus, la densité des composants, les variantes de badges et les règles communes d’accessibilité. Le dashboard et les autres écrans métier restent des étapes ultérieures.
