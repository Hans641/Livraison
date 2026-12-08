package com.example.livraison;

import com.example.livraison.entity.Client;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.Incident;
import com.example.livraison.entity.Utilisateur;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.entity.enums.Role;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.entity.enums.TypeIncident;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.repository.UtilisateurRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("angular-ui")
@EnabledIfEnvironmentVariable(named = "LIVRAISON_ORDERS_BROWSER_TEST", matches = "1")
class OrdersBrowserE2eTests {
    @Autowired private DataSource dataSource;
    @Autowired private UtilisateurRepository users;
    @Autowired private ClientRepository clients;
    @Autowired private CommandeRepository orders;
    @Autowired private LivreurRepository couriers;
    @Autowired private IncidentRepository incidents;
    @Autowired private PasswordEncoder encoder;
    @LocalServerPort private int port;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> "jdbc:h2:mem:orders_browser");
        properties.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        properties.add("spring.datasource.username", () -> "sa");
        properties.add("spring.datasource.password", () -> "");
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        properties.add("spring.sql.init.mode", () -> "never");
        properties.add("server.address", () -> "127.0.0.1");
    }

    @Test
    void navigateurEtCommandesSpring() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertEquals("H2", connection.getMetaData().getDatabaseProductName());
        }
        assertEquals(0L, users.count());
        String password = UUID.randomUUID().toString();
        users.save(Utilisateur.builder().username("gestion-test").password(encoder.encode(password)).role(Role.MANAGER).build());
        users.save(Utilisateur.builder().username("operations-test").password(encoder.encode(password)).role(Role.OPERATOR).build());
        createOrders();

        runBrowser("scripts/orders.browser.mjs", password);
        runBrowser("scripts/order-editor.browser.mjs", password);
        users.save(Utilisateur.builder().username("lecture-test").password(encoder.encode(password)).role(Role.USER).build());
        couriers.save(Livreur.builder().nom("Équipe Cyclo").telephone("0000000000").vehicule("Vélo cargo")
                .zoneActivite("Secteur 1").statut(StatutLivreur.DISPONIBLE).capaciteMaximale(10.0).build());
        couriers.save(Livreur.builder().nom("Équipe Transit").telephone("0000000000").vehicule("Utilitaire")
                .zoneActivite("Secteur Sud").statut(StatutLivreur.DISPONIBLE).capaciteMaximale(10.0).build());
        runBrowser("scripts/tracking.browser.mjs", password);
        runBrowser("scripts/deliverers.browser.mjs", password);
        runBrowser("scripts/clients.browser.mjs", password);
        runBrowser("scripts/incidents.browser.mjs", password);
        createDashboardActivity();
        runBrowser("scripts/dashboard.browser.mjs", password);
        runBrowser("scripts/analytics.browser.mjs", password);
        runBrowser("scripts/responsive.browser.mjs", password);
        var client = clients.findAll().getFirst();
        for (String reference : new String[]{"RETOUR-LISTE", "RETOUR-DETAIL"}) {
            orders.save(Commande.builder().numero(reference).client(client)
                    .adresseEnlevement("Dépôt test").adresseLivraison("Relais test").zone("Secteur test")
                    .poids(1.0).volume(1.0).distance(2.0).prix(1500.0)
                    .priorite(PrioriteCommande.NORMALE).statut(StatutCommande.RETOURNEE)
                    .dateCreation(LocalDateTime.now()).datePrevue(LocalDateTime.now().plusDays(1)).build());
        }
        runBrowser("scripts/returned-orders.browser.mjs", password);
    }

    private void runBrowser(String script, String password) throws Exception {
        var command = new ProcessBuilder("node", script)
                .directory(Path.of("frontend").toFile()).redirectErrorStream(true);
        command.environment().put("UI_BASE_URL", "http://127.0.0.1:" + port);
        command.environment().put("E2E_ORDERS_PASSWORD", password);
        var process = command.start();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var output = executor.submit(() -> new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8));
            boolean completed = process.waitFor(140, TimeUnit.SECONDS);
            if (!completed) process.destroyForcibly();
            assertTrue(completed, "Le scénario de commandes a dépassé le délai de test.");
            assertEquals(0, process.exitValue(), output.get(10, TimeUnit.SECONDS).replace(password, "[masqué]"));
        } finally {
            if (process.isAlive()) process.destroyForcibly();
        }
    }

    private void createDashboardActivity() {
        var sampleClients = clients.findAll();
        var now = LocalDateTime.now();
        var statuses = new StatutCommande[] { StatutCommande.CREEE, StatutCommande.ASSIGNEE,
                StatutCommande.PRISE_EN_CHARGE, StatutCommande.EN_TRANSIT, StatutCommande.LIVREE,
                StatutCommande.ANNULEE };
        for (int day = 1; day <= 14; day++) {
            for (int offset = 0; offset < (day * 5) % 7 + 1; offset++) {
                var created = now.minusDays(day).withHour(8 + offset);
                var status = statuses[(day + offset) % statuses.length];
                var order = orders.save(Commande.builder().numero("VUE-%02d-%02d".formatted(day, offset))
                        .client(sampleClients.get((day + offset) % sampleClients.size()))
                        .adresseEnlevement("Hub de test").adresseLivraison("Relais de test").zone("Secteur Nord")
                        .poids(2.0).volume(1.0).distance(12.0).prix(10_000.0 + day * 700)
                        .priorite(PrioriteCommande.values()[0]).statut(status).dateCreation(created)
                        .datePrevue(created.plusHours(5))
                        .dateLivraisonEffective(status == StatutCommande.LIVREE ? created.plusHours(4) : null)
                        .build());
                if (day <= 2 && offset == 0) {
                    incidents.save(Incident.builder().type(day == 1 ? TypeIncident.COLIS_ENDOMMAGE : TypeIncident.values()[0])
                            .date(created.plusHours(1)).commande(order).build());
                }
            }
        }
    }

    private void createOrders() {
        String[] businesses = {"Atelier Horizon", "Maison Atlas", "Studio Sillage", "Comptoir Rivage", "Éditions Boréal", "Collectif Noro"};
        String[] destinations = {"Dépôt Nord", "Relais du Parc", "Plateforme Est", "Centre de distribution", "Point Rivage", "Entrepôt Sud"};
        StatutCommande[] statuses = {StatutCommande.CREEE, StatutCommande.ASSIGNEE, StatutCommande.PRISE_EN_CHARGE,
                StatutCommande.EN_TRANSIT, StatutCommande.LIVREE, StatutCommande.ANNULEE};
        Client[] fixtureClients = new Client[businesses.length];
        for (int i = 0; i < businesses.length; i++) {
            fixtureClients[i] = clients.save(Client.builder().nom(businesses[i]).telephone("000000000" + i).build());
        }
        for (int i = 1; i <= 26; i++) {
            int rank = (i - 1) % businesses.length;
            var client = fixtureClients[rank];
            var schedule = LocalDateTime.of(2030, 1, i, 10, 30);
            orders.save(Commande.builder().numero("EXP-2030-%04d".formatted(i)).client(client)
                    .adresseEnlevement("Hub central").adresseLivraison(destinations[rank]).zone("Secteur " + (rank + 1))
                    .poids(1.5).volume(1.0).distance(10.0).prix(12_000.0 + i * 1_250)
                    .priorite(PrioriteCommande.values()[(i - 1) % 3]).statut(statuses[rank])
                    .datePrevue(schedule).dateCreation(schedule.minusDays(2)).build());
        }
    }
}
