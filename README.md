# Livraison — Systeme de gestion d'un service de livraison

Projet Spring Boot (Projet 5 du devoir "Projets – Framework Java").

## Stack
- Java 21, Spring Boot 4.1.1
- Spring Web (MVC), Spring Data JPA, Spring Security, Thymeleaf, Validation
- MySQL

## Architecture (voir src/main/java/com/example/livraison)
config / controller (rest + web) / dto (request + response) / entity /
repository / service (+ impl) / exception / mapper / security / util

## Lancement local

Configurer Java 21, puis fournir `LIVRAISON_DB_URL`, `LIVRAISON_DB_USERNAME` et `LIVRAISON_DB_PASSWORD` dans l’environnement du processus Maven ou Java. Voir `.env.example` pour les noms attendus. Utiliser une base MySQL dédiée au développement et exécuter `./mvnw spring-boot:run`.

L’application écoute sur le port 8083 par défaut. Dans `frontend/`, `npm ci` puis `npm start` démarre Angular sur 4200. Le proxy relaie `/api` et conserve une origine commune pour le navigateur.

Les comptes sont administrés dans la base utilisateur et utilisent des hashs BCrypt. Aucun compte n’est créé automatiquement au démarrage. Pour un déploiement HTTPS, activer le profil `production` en plus du profil d’interface voulu. Le profil `demo-data` est réservé aux données métier de démonstration hors production.

## Interface Thymeleaf
- http://localhost:8083/login — connexion
- /dashboard — tableau de bord
- /commandes — gestion des commandes (creation, assignation, workflow, incidents)
- /livreurs — gestion des livreurs (ADMIN/MANAGER)
- /incidents — suivi et resolution des incidents
- /statistiques — statistiques filtrables (ADMIN/MANAGER)

## API REST (session Spring Security et CSRF)
- POST/GET /api/orders, GET /api/orders/{id}, PUT /api/orders/{id}
- POST /api/orders/{id}/assign (assign|body {"livreurId": n} optionnel -> attribution automatique si absent)
- POST /api/orders/{id}/pickup, /start, /deliver, /cancel, /fail, /return
- POST /api/orders/{id}/incidents
- GET /api/orders/{id}/tracking, GET /api/orders/delayed
- POST/GET /api/deliverers, GET /api/deliverers/available
- POST/GET /api/clients
- GET /api/incidents, PUT /api/incidents/{id}/resolve
- GET /api/statistics/deliveries, /api/statistics/revenue

## Workflow des commandes
CREEE -> ASSIGNEE -> PRISE_EN_CHARGE -> EN_TRANSIT -> LIVREE
etats alternatifs : ANNULEE, ECHEC_LIVRAISON -> RETOURNEE

L'attribution automatique (util/ScoreCalculator) selectionne le livreur DISPONIBLE
ayant la capacite suffisante et le meilleur score (zone + charge actuelle + priorite).
La tarification (util/PrixCalculator) est configurable via application.properties.

## A completer / points d'attention pour la soutenance
- Les tests unitaires (src/test) sont a etoffer selon les exigences du cours.
- Le compte "livreur" (login pour un livreur consultant ses propres livraisons)
  n'est pas implemente : les roles geres sont ADMIN/MANAGER/OPERATOR/USER.
- Ajouter des logs/audit si demande par la grille de correction.
