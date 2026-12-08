package com.example.livraison.demo;

import com.example.livraison.entity.Client;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.Incident;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.PreuveLivraison;
import com.example.livraison.entity.Utilisateur;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.entity.enums.Role;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.entity.enums.TypeIncident;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.repository.PreuveLivraisonRepository;
import com.example.livraison.repository.UtilisateurRepository;
import com.example.livraison.util.PrixCalculator;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.Random;
import java.util.function.Supplier;

@RequiredArgsConstructor
class DemoGenerator {
    private static final String FIRST_REFERENCE = "DEMO-00001";
    private static final List<String> ZONES = List.of("Antananarivo", "Antsirabe", "Toamasina", "Mahajanga",
            "Fianarantsoa", "Toliara", "Moramanga", "Ambositra");
    private static final int[] MONTH_WEIGHTS = {7, 6, 8, 7, 8, 6, 7, 7, 9, 10, 12, 15};
    private static final List<StatutCommande> ACTIVE = List.of(StatutCommande.ASSIGNEE,
            StatutCommande.PRISE_EN_CHARGE, StatutCommande.EN_TRANSIT);
    private final ClientRepository clients;
    private final LivreurRepository couriers;
    private final CommandeRepository orders;
    private final IncidentRepository incidents;
    private final PreuveLivraisonRepository proofs;
    private final UtilisateurRepository users;
    private final PrixCalculator prices;
    private final PasswordEncoder encoder;
    private final EntityManager entities;

    record Result(boolean generated, long clients, long couriers, long orders, long incidents,
                  long proofs, long users, Map<StatutCommande, Long> statuses) {}

    @Transactional
    public Result generate(DemoVolume volume, long seed, LocalDate reference, Supplier<Map<Role, String>> credentials) {
        if (orders.findByNumero(FIRST_REFERENCE).isPresent()
                && List.of(Role.values()).stream().allMatch(role -> users.findByUsername(username(role))
                        .filter(user -> user.getRole() == role).isPresent())) {
            return result(false);
        }
        if (clients.count() + couriers.count() + orders.count() + incidents.count() + proofs.count() + users.count() != 0) {
            throw new IllegalStateException("Base non vide sans jeu de démonstration reconnu. Génération refusée.");
        }
        var passwords = credentials.get();
        for (Role role : Role.values()) {
            String password = passwords.get(role);
            if (password == null || password.isBlank() || password.length() < 12
                    || password.getBytes(StandardCharsets.UTF_8).length > 72) {
                throw new IllegalArgumentException("Chaque mot de passe de démonstration doit compter au moins 12 caractères et au plus 72 octets.");
            }
        }
        if (new HashSet<>(passwords.values()).size() != Role.values().length) {
            throw new IllegalArgumentException("Les quatre mots de passe de démonstration doivent être distincts.");
        }
        // Les noms uniques sont écrits en premier. Une course entre deux générations
        // échoue sur l'unicité avant l'insertion des données métier et annule la transaction.
        for (Role role : Role.values()) {
            users.save(Utilisateur.builder().username(username(role)).role(role)
                    .password(encoder.encode(passwords.get(role))).build());
        }
        users.flush();

        var random = new Random(seed);
        var customerData = new ArrayList<Client>();
        for (int i = 0; i < volume.clients; i++) {
            String zone = ZONES.get(i % ZONES.size());
            customerData.add(clients.save(Client.builder().nom("Client Démo %04d".formatted(i + 1))
                    .telephone("00001%05d".formatted(i + 1)).email("client-demo-%04d@example.com".formatted(i + 1))
                    .adresseParDefaut("Site fictif %04d · %s".formatted(i + 1, zone)).build()));
        }

        int activeCount = Math.max(1, volume.couriers * 3 / 5);
        var courierData = new ArrayList<Livreur>();
        var vehicles = List.of("Vélo cargo", "Moto", "Utilitaire");
        var capacities = List.of(8.0, 25.0, 120.0);
        for (int i = 0; i < volume.couriers; i++) {
            int vehicle = i < activeCount ? i % 3 : (i - activeCount) % 3;
            var status = i < activeCount ? StatutLivreur.EN_LIVRAISON : i >= volume.couriers - 2
                    ? (i % 2 == 0 ? StatutLivreur.PAUSE : StatutLivreur.INDISPONIBLE) : StatutLivreur.DISPONIBLE;
            courierData.add(couriers.save(Livreur.builder().nom("Coursier Démo %03d".formatted(i + 1))
                    .telephone("00002%05d".formatted(i + 1)).zoneActivite(ZONES.get(i % ZONES.size()))
                    .vehicule(vehicles.get(vehicle)).capaciteMaximale(capacities.get(vehicle)).statut(status).build()));
        }

        var statuses = new ArrayList<StatutCommande>(volume.orders);
        for (int i = 0; i < activeCount; i++) statuses.add(ACTIVE.get(i % ACTIVE.size()));
        statuses.addAll(Collections.nCopies(volume.orders / 10, StatutCommande.CREEE));
        statuses.addAll(Collections.nCopies(volume.orders / 20, StatutCommande.RETOURNEE));
        statuses.addAll(Collections.nCopies(volume.orders / 20, StatutCommande.ANNULEE));
        statuses.addAll(Collections.nCopies(volume.orders - statuses.size(), StatutCommande.LIVREE));

        var schedules = new HashMap<Long, Set<LocalDate>>();
        int activeIndex = 0;
        int incidentCount = 0;
        var cutoff = reference.atStartOfDay();
        for (int i = 0; i < statuses.size(); i++) {
            var status = statuses.get(i);
            boolean active = ACTIVE.contains(status);
            boolean assigned = active || status == StatutCommande.LIVREE || status == StatutCommande.RETOURNEE;
            var courier = active ? courierData.get(activeIndex++)
                    : assigned ? selectHistoricalCourier(courierData, random, schedules) : null;
            var client = selectClient(customerData, random, active || status == StatutCommande.CREEE);
            var order = createOrder(i, random, cutoff, status, courier, client, schedules);
            if (status == StatutCommande.LIVREE) {
                proofs.save(PreuveLivraison.builder().commande(order).dateHeure(order.getDateLivraisonEffective())
                        .nomReceptionnaire("Accueil démonstration").codeConfirmation("DEM%06d".formatted(i + 1)).build());
            }
            // Les retours passent avant les livraisons dans la génération.
            if (incidentCount < volume.incidents && (status == StatutCommande.RETOURNEE || status == StatutCommande.LIVREE
                    || active && i % 5 == 0)) {
                addIncident(order, incidentCount++, status == StatutCommande.LIVREE);
            }
            if ((i + 1) % 250 == 0) {
                entities.flush();
                entities.clear();
            }
        }
        return result(true);
    }

    private Commande createOrder(int i, Random random, LocalDateTime cutoff, StatutCommande status, Livreur courier,
                                 Client client, Map<Long, Set<LocalDate>> schedules) {
        boolean live = ACTIVE.contains(status) || status == StatutCommande.CREEE;
        String zone = courier != null && random.nextInt(5) != 0 ? courier.getZoneActivite() : ZONES.get(random.nextInt(ZONES.size()));
        double weight = 0.5 + random.nextInt(courier == null ? 160 : courier.getCapaciteMaximale().intValue() * 4) / 4.0;
        if (courier != null) weight = Math.min(weight, courier.getCapaciteMaximale());
        // Certaines commandes en attente dépassent la capacité de la flotte de démonstration.
        if (status == StatutCommande.CREEE && i % 31 == 0) weight = 145;
        double distance = client.getAdresseParDefaut().endsWith(zone) ? 2 + random.nextInt(25) : 36 + random.nextInt(840);
        double volume = Math.round(weight * (2 + random.nextInt(5))) / 100.0;
        int priorityDraw = random.nextInt(10);
        var priority = priorityDraw < 7 ? PrioriteCommande.NORMALE
                : priorityDraw < 9 ? PrioriteCommande.URGENTE : PrioriteCommande.TRES_URGENTE;
        long routeHours = distance < 30 ? 7 : 30;
        var created = live ? cutoff.minusDays(1 + random.nextInt(6)).plusHours(7 + random.nextInt(10))
                : reserveHistoricalTime(cutoff.toLocalDate(), random, courier, schedules);
        var planned = live ? cutoff.plusDays(random.nextInt(6) - 1).plusHours(8 + random.nextInt(10))
                : created.plusHours(routeHours);
        if (planned.isBefore(created.plusHours(4))) planned = created.plusHours(4);
        var dispatch = courier == null ? null : created.plusHours(1);
        var pickup = dispatch == null || status == StatutCommande.ASSIGNEE ? null : dispatch.plusHours(1);
        var transit = pickup == null || status == StatutCommande.PRISE_EN_CHARGE ? null : pickup.plusHours(1);
        var delivered = status == StatutCommande.LIVREE ? planned.plusHours(random.nextInt(7) == 0 ? 5 : -2) : null;
        return orders.save(Commande.builder().numero("DEMO-%05d".formatted(i + 1)).client(client).livreur(courier)
                .adresseEnlevement("Hub fictif · " + client.getAdresseParDefaut()).adresseLivraison("Relais fictif · " + zone)
                .poids(weight).volume(volume).distance(distance).zone(zone).priorite(priority)
                .prix(prices.calculer(distance, weight, volume, priority)).statut(status)
                .dateCreation(created).datePrevue(planned).dateAssignation(dispatch).datePriseEnCharge(pickup)
                .dateDebutTransit(transit).dateLivraisonEffective(delivered).build());
    }

    private LocalDateTime reserveHistoricalTime(LocalDate reference, Random random, Livreur courier,
                                                 Map<Long, Set<LocalDate>> schedules) {
        var occupied = courier == null ? null : schedules.computeIfAbsent(courier.getId(), id -> new HashSet<>());
        var start = reference.minusMonths(12).plusDays(1);
        var last = reference.minusDays(8);
        int slots = (int) ((last.toEpochDay() - start.toEpochDay()) / 2 + 1);
        // Entre deux créneaux, l'écart minimal est de 38 h. Il couvre le trajet
        // historique maximal de 30 h, y compris une marge de 5 h pour les retards.
        while (true) {
            var day = start.plusDays(2L * random.nextInt(slots));
            if (random.nextInt(15) < MONTH_WEIGHTS[day.getMonthValue() - 1]
                    && (occupied == null || occupied.add(day))) {
                return day.atTime(7 + random.nextInt(11), random.nextInt(60));
            }
        }
    }

    private Client selectClient(List<Client> customers, Random random, boolean recent) {
        int population = recent ? customers.size() : customers.size() * 9 / 10;
        return customers.get(random.nextInt(random.nextInt(10) < 6 ? population / 4 : population));
    }

    private Livreur selectHistoricalCourier(List<Livreur> staff, Random random, Map<Long, Set<LocalDate>> schedules) {
        // Le plafond garde des créneaux libres même au volume PERFORMANCE.
        var eligible = staff.stream().filter(courier -> schedules.getOrDefault(courier.getId(), Set.of()).size() < 145).toList();
        if (eligible.isEmpty()) throw new IllegalStateException("La capacité historique du jeu de démonstration est atteinte.");
        int candidates = random.nextInt(10) < 6 ? Math.max(1, eligible.size() / 2) : eligible.size();
        return eligible.get(random.nextInt(candidates));
    }

    private void addIncident(Commande order, int index, boolean resolved) {
        var type = TypeIncident.values()[index % TypeIncident.values().length];
        var date = order.getDateDebutTransit() != null ? order.getDateDebutTransit().plusMinutes(20)
                : order.getDateCreation().plusHours(1);
        incidents.save(Incident.builder().commande(order).livreur(order.getLivreur()).date(date).type(type)
                .description("Simulation logistique · " + switch (type) {
                    case CLIENT_ABSENT -> "aucun contact au créneau prévu";
                    case ADRESSE_INCORRECTE -> "relais à confirmer";
                    case COLIS_ENDOMMAGE -> "emballage à contrôler";
                    case VEHICULE_EN_PANNE -> "arrêt du véhicule pendant la mission";
                    case REFUS_CLIENT -> "remise refusée au point de livraison";
                })
                .resolution(resolved || index % 4 == 0 ? "Dossier de démonstration traité" : null).build());
    }

    static String username(Role role) { return "demo-" + role.name().toLowerCase(Locale.ROOT); }

    private Result result(boolean generated) {
        var counts = new EnumMap<StatutCommande, Long>(StatutCommande.class);
        orders.countGroupedByStatus().forEach(row -> counts.put(row.getStatus(), row.getTotal()));
        return new Result(generated, clients.count(), couriers.count(), orders.count(), incidents.count(), proofs.count(),
                users.count(), Map.copyOf(counts));
    }
}
