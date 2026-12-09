package com.example.livraison.demo;

import com.example.livraison.entity.enums.Role;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.repository.PreuveLivraisonRepository;
import com.example.livraison.repository.UtilisateurRepository;
import com.example.livraison.util.PrixCalculator;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.data.domain.Sort;

import javax.sql.DataSource;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("angular-ui")
@Import(DemoGenerator.class)
class DemoGeneratorTests {
    @Autowired private DataSource source;
    @Autowired private DemoGenerator generator;
    @Autowired private CommandeRepository orders;
    @Autowired private LivreurRepository couriers;
    @Autowired private IncidentRepository incidents;
    @Autowired private PreuveLivraisonRepository proofs;
    @Autowired private UtilisateurRepository users;
    @Autowired private PrixCalculator prices;
    @Autowired private PasswordEncoder encoder;
    @Autowired private TransactionTemplate transactions;
    @LocalServerPort private int port;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:demo_generator");
        registry.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.sql.init.mode", () -> "never");
        registry.add("server.address", () -> "127.0.0.1");
    }

    @Test
    void productionGuardRejectsH2BeforeAnyGeneration() throws Exception {
        try (var connection = source.getConnection()) {
            assertThrows(IllegalStateException.class, () -> DemoDatabase.verify(connection));
        }
    }

    @Test
    void productionGuardRejectsUnexpectedCatalogEvenWithMySqlMetadata() throws Exception {
        var connection = mock(java.sql.Connection.class);
        var metadata = mock(java.sql.DatabaseMetaData.class);
        when(connection.getMetaData()).thenReturn(metadata);
        when(metadata.getDatabaseProductName()).thenReturn("MySQL");
        when(metadata.getURL()).thenReturn(DemoDatabase.JDBC_URL);
        when(connection.getCatalog()).thenReturn("livraison_db");
        assertThrows(IllegalStateException.class, () -> DemoDatabase.verify(connection));
    }

    @Test
    void standardDemoHasConsistentChronologyPricesRelationsAndRoles() throws Exception {
        var reference = LocalDate.now();
        try (var connection = source.getConnection()) {
            assertTrue(connection.getMetaData().getURL().startsWith("jdbc:h2:mem:demo_generator"));
        }
        var passwords = new EnumMap<Role, String>(Role.class);
        String base = UUID.randomUUID().toString();
        for (Role role : Role.values()) passwords.put(role, base + "-" + role);
        var firstSample = sample(reference, passwords);
        assertEquals(100, firstSample.size());
        assertEquals(firstSample, sample(reference, passwords));
        assertEquals(0, orders.count());
        transactions.executeWithoutResult(transaction -> {
            var manual = generator.generate(DemoVolume.MANUEL, 153L, reference, "recette", () -> passwords);
            assertEquals(150L, manual.clients());
            assertEquals(30L, manual.couriers());
            assertEquals(1200L, manual.orders());
            assertEquals(45L, manual.incidents());
            assertEquals(990L, manual.proofs());
            assertEquals(96L, manual.statuses().get(StatutCommande.CREEE));
            assertEquals(36L, manual.statuses().get(StatutCommande.RETOURNEE));
            assertEquals(Role.ADMIN, users.findByUsername("recette-admin").orElseThrow().getRole());
            assertEquals(145.0, orders.findByNumero("DEMO-00020").orElseThrow().getPoids());
            var scheduled = orders.findByNumero("DEMO-00021").orElseThrow().getDatePrevue();
            assertEquals(scheduled, orders.findByNumero("DEMO-00024").orElseThrow().getDatePrevue());
            assertFalse(generator.generate(DemoVolume.MANUEL, 153L, reference, "recette",
                    () -> { throw new AssertionError("Relance en lecture seule attendue"); }).generated());
            transaction.setRollbackOnly();
        });
        var result = generator.generate(DemoVolume.STANDARD, 153L, reference, () -> passwords);
        assertTrue(result.generated());
        assertEquals(150L, result.clients());
        assertEquals(30L, result.couriers());
        assertEquals(1200L, result.orders());
        assertEquals(80L, result.incidents());
        assertEquals(4L, result.users());
        assertEquals(942L, result.proofs());
        assertEquals(6L, result.statuses().get(StatutCommande.ASSIGNEE));
        assertEquals(6L, result.statuses().get(StatutCommande.PRISE_EN_CHARGE));
        assertEquals(6L, result.statuses().get(StatutCommande.EN_TRANSIT));
        assertEquals(120L, result.statuses().get(StatutCommande.CREEE));
        assertEquals(60L, result.statuses().get(StatutCommande.RETOURNEE));
        assertEquals(60L, result.statuses().get(StatutCommande.ANNULEE));
        assertEquals(942L, result.statuses().get(StatutCommande.LIVREE));
        for (Role role : Role.values()) {
            var user = users.findByUsername(DemoGenerator.username(role)).orElseThrow();
            assertEquals(role, user.getRole());
            assertTrue(encoder.matches(passwords.get(role), user.getPassword()));
        }

        var active = EnumSet.of(StatutCommande.ASSIGNEE, StatutCommande.PRISE_EN_CHARGE, StatutCommande.EN_TRANSIT);
        var latestFinish = new java.util.HashMap<Long, java.time.LocalDateTime>();
        for (var order : orders.findAll(Sort.by("dateCreation"))) {
            assertNotNull(order.getClient().getId());
            assertFalse(order.getDateCreation().isBefore(reference.minusMonths(12).atStartOfDay()));
            assertTrue(order.getDateCreation().isBefore(order.getDatePrevue()));
            assertEquals(prices.calculer(order.getDistance(), order.getPoids(), order.getVolume(), order.getPriorite()), order.getPrix());
            if (order.getLivreur() != null) {
                assertTrue(order.getPoids() <= order.getLivreur().getCapaciteMaximale());
                assertTrue(order.getDateCreation().isBefore(order.getDateAssignation()));
                var previous = latestFinish.get(order.getLivreur().getId());
                assertTrue(previous == null || !previous.isAfter(order.getDateAssignation()));
                if (!active.contains(order.getStatut())) {
                    latestFinish.put(order.getLivreur().getId(), order.getDatePrevue().plusHours(5));
                }
            }
            if (order.getDatePriseEnCharge() != null) assertTrue(order.getDateAssignation().isBefore(order.getDatePriseEnCharge()));
            if (order.getDateDebutTransit() != null) assertTrue(order.getDatePriseEnCharge().isBefore(order.getDateDebutTransit()));
            if (order.getStatut() == StatutCommande.LIVREE) {
                assertTrue(order.getDateDebutTransit().isBefore(order.getDateLivraisonEffective()));
                assertTrue(order.getDateLivraisonEffective().isBefore(reference.atStartOfDay()));
            } else {
                assertNull(order.getDateLivraisonEffective());
            }
        }
        for (var incident : incidents.findAll()) {
            assertFalse(incident.getDate().isBefore(incident.getCommande().getDateCreation()));
            assertTrue(incident.getDate().isBefore(reference.atStartOfDay()));
            assertEquals(incident.getCommande().getLivreur().getId(), incident.getLivreur().getId());
        }
        for (var proof : proofs.findAll()) {
            assertEquals(StatutCommande.LIVREE, proof.getCommande().getStatut());
            assertEquals(proof.getCommande().getDateLivraisonEffective(), proof.getDateHeure());
        }
        for (var courier : couriers.findAll()) {
            assertEquals(courier.getStatut() == StatutLivreur.EN_LIVRAISON ? 1 : 0,
                    orders.countByLivreurIdAndStatutIn(courier.getId(), active.stream().toList()));
        }

        var replay = generator.generate(DemoVolume.PETIT, 42L, reference.plusDays(1), () -> fail("Second appel sans secrets"));
        assertFalse(replay.generated());
        assertEquals(result.statuses(), replay.statuses());
        assertEquals(result.orders(), replay.orders());
        assertEquals(result.incidents(), replay.incidents());
        if ("1".equals(System.getenv("LIVRAISON_ORDERS_BROWSER_TEST"))) {
            assertTrue(new DemoIndexController().index().getBody()
                    .contains("<meta name=\"livraison-environment\" content=\"demo\">"));
            var browser = new ProcessBuilder("node", "scripts/demo.browser.mjs")
                    .directory(new java.io.File("frontend")).inheritIO();
            browser.environment().put("UI_BASE_URL", "http://127.0.0.1:" + port);
            browser.environment().put("DEMO_BROWSER_PASSWORD_BASE", base);
            var process = browser.start();
            try {
                assertTrue(process.waitFor(90, TimeUnit.SECONDS));
                assertEquals(0, process.exitValue());
            } finally {
                process.destroyForcibly();
            }
        }
    }
    private java.util.List<String> sample(LocalDate reference, EnumMap<Role, String> passwords) {
        return transactions.execute(transaction -> {
            var result = generator.generate(DemoVolume.PETIT, 153L, reference, () -> passwords);
            assertEquals(20, result.clients());
            assertEquals(8, result.couriers());
            assertEquals(10, result.incidents());
            var snapshot = orders.findAll(Sort.by("numero")).stream().map(order ->
                    order.getNumero() + "|" + order.getClient().getNom() + "|" + order.getStatut() + "|"
                    + order.getZone() + "|" + order.getPrix() + "|" + order.getDateCreation()
                    + "|" + order.getDatePrevue() + "|" + order.getDateLivraisonEffective()).toList();
            transaction.setRollbackOnly();
            return snapshot;
        });
    }

}
