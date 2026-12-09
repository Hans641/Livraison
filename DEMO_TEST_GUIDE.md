# NexRoute — Guide de recette manuelle

## Jeu de données

Le profil de volume `MANUEL` réutilise le générateur de l’étape 15.3. Il prépare 150 clients, 30 livreurs, 1 200 commandes, 45 incidents et quatre comptes. Les profils PETIT, STANDARD et PERFORMANCE restent utilisables avec leurs volumes existants.

Les commandes s’étendent sur six mois et comportent des créations récentes, des échéances dépassées et des échéances futures. Les coordonnées sont synthétiques. Les clients portent des noms de foyers et commerces fictifs. Les dix dernières fiches sont réservées à des clients sans commande. Les destinations incluent des quartiers d’Antananarivo ainsi qu’Antsirabe, Toamasina, Mahajanga et Fianarantsoa. Les kilomètres sont des estimations synthétiques et aucune adresse personnelle ni coordonnée GPS n’est générée.

| Statut de commande | Nombre prévu |
| --- | ---: |
| LIVREE | 990 |
| CREEE | 96 |
| ASSIGNEE | 6 |
| PRISE_EN_CHARGE | 6 |
| EN_TRANSIT | 6 |
| ANNULEE | 60 |
| RETOURNEE | 36 |

La répartition limite les missions actives à 18 pour conserver 10 livreurs disponibles, un en pause et un indisponible. Le volume indicatif de 228 missions actives ne correspondrait pas à ce parc avec une seule mission active par livreur. Les livraisons historiques ont chacune une preuve. Les dossiers de retour ont des événements intermédiaires connus, sans date effective de livraison ni preuve de réception.

## Préparation Ubuntu

Prérequis : Java 21, MySQL 8, Node.js compatible avec `frontend/package.json`, npm et le Maven Wrapper du dépôt. Garder les chemins entre guillemets.

Vérifier d’abord si `livraison_demo` existe. Dans le client MySQL lancé avec `sudo mysql`, exécuter :

```sql
SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = 'livraison_demo';
```

Si le catalogue est absent, créer le catalogue et un compte dédié. Si le compte existe déjà, réutiliser ses identifiants et vérifier ses droits. Le mot de passe renvoyé par MySQL reste local.

```sql
CREATE DATABASE livraison_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'livraison_demo_local'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON livraison_demo.* TO 'livraison_demo_local'@'127.0.0.1';
```

Se connecter à la cible au moyen du compte dédié et vérifier le catalogue et ses droits :

```bash
mysql --protocol=TCP -h 127.0.0.1 -u livraison_demo_local -p livraison_demo \
  -e 'SELECT DATABASE(); SHOW GRANTS;'
```

Depuis le dépôt :

```bash
cd "/chemin/vers/Livraison NexRoute"
umask 077
test -e .env.demo || cp .env.demo.example .env.demo
chmod 600 .env.demo
```

Renseigner `.env.demo` avec le compte MySQL et quatre mots de passe applicatifs **distincts**, de 12 caractères au minimum et 72 octets au maximum. Utiliser des valeurs correctement citées pour le shell. `openssl rand -hex 24` permet de produire une valeur par rôle. Garder ce fichier ignoré par Git. `LIVRAISON_DEMO_USERNAME_PREFIX` vaut `demo` par défaut. Il accepte des minuscules ASCII, des chiffres et des tirets après la première lettre, sur 40 caractères au maximum. Le choix des comptes s’applique à la première génération.

## Générer et démarrer Spring Boot

```bash
(
  set -a
  . ./.env.demo
  set +a
  export TZ=Indian/Antananarivo
  LIVRAISON_DEMO_VOLUME=MANUEL LIVRAISON_DEMO_GENERATE=true \
    ./mvnw spring-boot:run -Dspring-boot.run.profiles=demo
)
```

Attendre le journal `Result[generated=true, ...]`. L’option de génération est nécessaire au premier démarrage. Le générateur vérifie le profil et la connexion JDBC réelle à `127.0.0.1:3306/livraison_demo`. Il refuse un catalogue inattendu et une base non vide non reconnue. Une relance sur le jeu déjà reconnu produit `generated=false` et conserve les données modifiées. Les mots de passe enregistrés ne sont pas remplacés sur une relance. Un ancien jeu reconnu reste en place, quel que soit le volume demandé. Comparer ses volumes avant d’utiliser les références de ce guide.

Pour les démarrages suivants, reprendre la même commande sans `LIVRAISON_DEMO_GENERATE=true`. La date de référence par défaut est le jour civil à Madagascar. Fixer `LIVRAISON_DEMO_REFERENCE=AAAA-MM-JJ` sur une base vide pour une reproduction datée. La seed par défaut est 153.

Dans un second terminal :

```bash
cd "/chemin/vers/Livraison NexRoute/frontend"
npm ci
npm start
```

Ouvrir **http://localhost:4200/connexion**. Le proxy Angular redirige les API vers Spring Boot sur 8083. Le mode alternatif JAR permet d’afficher le badge de démonstration fourni par Spring :

```bash
cd "/chemin/vers/Livraison NexRoute"
(cd frontend && npm ci && npm run build -- --configuration production --base-href /app/)
./mvnw -Pangular package
(
  set -a
  . ./.env.demo
  set +a
  export TZ=Indian/Antananarivo
  java -jar target/livraison-0.0.1-SNAPSHOT.jar --spring.profiles.active=demo,angular-ui
)
```

Ouvrir **http://localhost:8083/app/connexion**. Arrêter le serveur Spring précédent avant de démarrer le JAR sur le même port.

| Rôle | Identifiant par défaut | Variable de mot de passe |
| --- | --- | --- |
| ADMIN | `demo-admin` | `LIVRAISON_DEMO_PASSWORD_ADMIN` |
| MANAGER | `demo-manager` | `LIVRAISON_DEMO_PASSWORD_MANAGER` |
| OPERATOR | `demo-operator` | `LIVRAISON_DEMO_PASSWORD_OPERATOR` |
| USER | `demo-user` | `LIVRAISON_DEMO_PASSWORD_USER` |

Les valeurs se retrouvent dans le fichier local utilisé à la génération. MySQL stocke uniquement les empreintes BCrypt des mots de passe applicatifs. Un préfixe personnalisé remplace la partie `demo` des quatre identifiants.

## Scénarios manuels

Utiliser les références sur une génération MANUEL neuve. Les mutations changent naturellement les scénarios. Pour comparer les rôles, utiliser des fenêtres privées distinctes.

| Test | Jeu de départ | Résultat attendu |
| --- | --- | --- |
| Créer et estimer | ADMIN ou MANAGER. Sélectionner par exemple `Démo · Comptoir Ravaka 0150` | Le client sans commande reste sélectionnable. L’estimation reflète les champs saisis puis la commande apparaît dans la liste. |
| Modifier | `DEMO-00019`, avant attribution | Modifier poids ou distance, vérifier l’estimation et enregistrer. Garder 2 kg pour la recette d’attribution. |
| Attribuer automatiquement | `DEMO-00019`, 2 kg | Plusieurs candidats disponibles au départ. Le serveur choisit le mieux classé et la commande devient ASSIGNEE. |
| Attribuer manuellement | `DEMO-00021`, 2 kg. Choisir `Coursier Démo 019` si encore disponible | Le livreur est affecté et passe en livraison. On peut exécuter ce scénario avant l’attribution automatique si l’on veut réserver précisément le livreur 019. |
| Réattribution | `DEMO-00001`, déjà ASSIGNEE à `Coursier Démo 001` | L’action n’est pas proposée. Le service refuse une nouvelle attribution tant que la commande n’est pas CREEE. |
| Même créneau | `DEMO-00021` et `DEMO-00024`. Affecter la première à 019 | Les dates prévues sont identiques. Le livreur occupé ne figure plus parmi les candidats de la seconde. Le test manuel observe l’effet combiné de la disponibilité et du créneau. La condition horaire isolée est couverte par les tests P1. |
| Capacité insuffisante | `DEMO-00022`, 30 kg | Le livreur 019, capacité 8 kg, est exclu. Au départ, le livreur 021 peut porter 120 kg. |
| Aucun candidat | `DEMO-00020`, 145 kg | La capacité maximale du parc est 120 kg. Le sélecteur ne trouve aucun candidat et l’attribution automatique refuse la commande. |
| Annulation | `DEMO-00023` avant mutation | L’annulation via le menu fait passer le statut à ANNULEE après confirmation. |
| Annuler une retournée | `DEMO-00115`, RETOURNEE | L’option de l’annulation est proposée aux rôles opérationnels. Le statut devient ANNULEE. |
| Suivi et preuve | `DEMO-00003`, EN_TRANSIT, et `DEMO-00211`, LIVREE | Les jalons affichés correspondent aux données existantes. La première peut être livrée en recette, la seconde sert de référence historique. |
| Gérer un incident | `DEMO-00006` et filtre Incidents ouverts | Un incident initial est ouvert. La résolution par un rôle de gestion met à jour son état. |
| Retards et filtres | Dashboard puis Commandes en retard. Chercher `DEMO-00023` avant annulation | La commande est présente. Le filtre est conservé au retour du détail. Le compteur et le total sans filtre supplémentaire correspondent sur une base stable. |
| Recherche et pagination | Commandes, recherche `DEMO`, page suivante puis filtre de statut | La liste navigue sur plusieurs pages et le compteur correspond au filtre actif. |
| Statistiques kilométriques et exports | ADMIN ou MANAGER, période couvrant un mois parmi les six derniers | Les cartes kilométriques et séries utilisent les données de la base. Les cartes historiques filtrent sur la création des commandes livrées. Les exports autorisés comprennent les données du périmètre sélectionné. |
| Permissions | Tester avec les quatre comptes | ADMIN et MANAGER accèdent aux montants et aux statistiques. OPERATOR peut lire les commandes et effectuer les opérations prévues, sans données financières. USER reste sur son accueil limité. |

Tarif d’illustration avec la configuration versionnée : 10 km, 2 kg, 0,10 m³ et priorité normale donnent **7 550 Ar**. Le moteur ajoute les majorations configurées et arrondit au centième.

## Préserver ou réinitialiser la démonstration

Pour revenir à la base habituelle, arrêter Spring Boot, fermer le sous-shell de démonstration et relancer depuis le terminal configuré avec les variables habituelles et sans profil `demo`. Reprendre une nouvelle session navigateur pour éviter de réutiliser un cookie du contexte précédent.

Pour repartir de zéro, faire d’abord une sauvegarde du catalogue de démonstration, avec des permissions locales restrictives :

```bash
umask 077
mkdir -p "$HOME/.local/share/nexroute/backups"
backup="$HOME/.local/share/nexroute/backups/livraison_demo-$(date +%Y%m%d-%H%M%S).sql"
mysqldump --protocol=TCP -h 127.0.0.1 -u livraison_demo_local -p \
  --single-transaction --no-tablespaces --databases livraison_demo > "$backup"
test -s "$backup"
```

Arrêter l’application et vérifier l’archive, le serveur et le nom du catalogue. Une réinitialisation destructive sur un MySQL installé doit attendre une confirmation explicite portant sur `livraison_demo`. Après autorisation explicite, un administrateur peut exécuter la procédure interactive suivante sur le **serveur local préalablement vérifié**. Elle nécessite le chemin de la sauvegarde validée dans le même shell.

```bash
test -s "$backup" &&
read -r -p 'Réinitialisation destructive. Taper exactement livraison_demo : ' confirmation &&
test "$confirmation" = livraison_demo &&
sudo mysql <<'SQL'
DROP DATABASE livraison_demo;
CREATE DATABASE livraison_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
SQL
```

Vérifier de nouveau les droits limités au catalogue. Relancer la génération explicite après avoir choisi les valeurs de connexion qui seront utilisées pour le nouveau jeu. Le générateur ne réalise aucune suppression. Sur Docker, une autre possibilité consiste à arrêter et renommer le conteneur isolé pour archiver son volume, puis à préparer un conteneur neuf.

## Vérification effectuée

La génération a été exécutée dans le conteneur MySQL **8.4.13 / InnoDB** isolé `livraison-163-demo` de l’espace de travail, avec la seed 153 et le jour de référence **9 décembre 2026**. Cela ne peuple pas le MySQL de votre ordinateur. Le conteneur de démonstration peut conserver ses données lors d’un arrêt et redémarrage. La base habituelle n’a pas été ouverte.

| Contrôle | Résultat observé |
| --- | --- |
| Enregistrements | 150 clients, 30 livreurs, 1 200 commandes, 45 incidents, 990 preuves et 4 comptes. |
| Statuts et disponibilité | Répartition du tableau ci-dessus vérifiée. Dix livreurs disponibles, 18 en livraison, un en pause et un indisponible. |
| Historique et dossiers | Créations du 10 juin au 9 décembre, échéances jusqu’au 13 décembre, 23 clients sans commande, 30 incidents ouverts et 15 résolus. |
| Intégrité et tarifs | Vérification SQL de toutes les lignes. Zéro commande incohérente sur les relations, capacités, chronologie et preuves contrôlées, zéro incident incohérent et zéro écart tarifaire au centième. |
| Chromium et permissions | Quatre connexions réussies. Dashboard et cartes kilométriques ouverts. 17 retards, même résultat dans le compteur et la liste. Export et statistiques autorisés à ADMIN et MANAGER, refusés à OPERATOR et USER. |
| Candidats | 10 pour DEMO-00019 et DEMO-00021, zéro pour DEMO-00020 et trois pour DEMO-00022. |
| Java et packaging | Maven avec Java 21. 40 tests exécutés et réussis sur 42 déclarés. Les deux suites Chromium complètes sont optionnelles et n’ont pas été activées lors du packaging. La recette ciblée Chromium ci-dessus a utilisé le vrai MySQL de démonstration. |

Les mutations décrites constituent des scénarios manuels. La recette navigateur sur MySQL a utilisé les lectures pour laisser les commandes dans leur état de départ.

Une seconde exécution explicite sur ce même MySQL a retourné `generated=false` avec les mêmes volumes, sans doublon. Dans l’espace de travail uniquement, le chemin du dossier privé de recette se retrouve avec `cat /tmp/163-demo-location`. Les identifiants applicatifs par défaut du tableau s’appliquent à cette instance. Les mots de passe sont dans son fichier `.env.demo` à accès restreint. Le service compilé écoute sur `127.0.0.1:4294` dans cet environnement isolé. Les ports et commandes Ubuntu ci-dessus s’appliquent à votre poste.
