package com.example.livraison;

import com.example.livraison.entity.Client;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.exception.BusinessException;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.service.CommandeService;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.sql.DataSource;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("production")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AssignmentConcurrencyTests {
    @Autowired private DataSource dataSource;
    @Autowired private CommandeService service;
    @Autowired private CommandeRepository orders;
    @Autowired private ClientRepository clients;
    @Autowired private LivreurRepository couriers;

    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods = false)
    static class TestDatabase {
        @org.springframework.context.annotation.Bean(destroyMethod = "close")
        com.zaxxer.hikari.HikariDataSource testDataSource(org.springframework.core.env.Environment environment) throws Exception {
            boolean mysql = mysqlEnabled();
            if (!java.util.Set.of(environment.getActiveProfiles()).equals(java.util.Set.of("production"))) {
                throw new IllegalStateException("Profil de test isolé requis");
            }
            var config = new com.zaxxer.hikari.HikariConfig();
            config.setJdbcUrl(mysql ? MYSQL_URL : H2_URL);
            config.setUsername(mysql ? "livraison_test" : "sa");
            config.setPassword(mysql ? java.util.Objects.requireNonNull(System.getenv("LIVRAISON_TEST_MYSQL_PASSWORD")) : "");
            if (mysql) config.setConnectionInitSql("SET SESSION innodb_lock_wait_timeout = 5");
            var source = new com.zaxxer.hikari.HikariDataSource(config);
            try (var connection = source.getConnection()) {
                if (mysql) verifyMysql(connection);
                else assertTrue(connection.getMetaData().getURL().startsWith(H2_URL));
                return source;
            } catch (Exception | AssertionError failure) {
                source.close();
                throw failure;
            }
        }
    }

    private static final String MYSQL_URL = "jdbc:mysql://127.0.0.1:33314/livraison_test";
    private static final String H2_URL = "jdbc:h2:mem:assignment_concurrency";

    private static boolean mysqlEnabled() {
        return "1".equals(System.getenv("LIVRAISON_TEST_MYSQL"));
    }

    private static void verifyMysql(java.sql.Connection connection) throws java.sql.SQLException {
        assertEquals("MySQL", connection.getMetaData().getDatabaseProductName());
        assertEquals(MYSQL_URL, connection.getMetaData().getURL());
        assertEquals("livraison_test", connection.getCatalog());
        try (var statement = connection.createStatement()) {
            try (var grants = statement.executeQuery("SHOW GRANTS")) {
                boolean scoped = false;
                while (grants.next()) {
                    String grant = grants.getString(1);
                    if (grant.startsWith("GRANT USAGE ON *.* TO ")) continue;
                    assertTrue(grant.startsWith("GRANT ALL PRIVILEGES ON `livraison\\_test`.* TO `livraison_test`@"));
                    scoped = true;
                }
                assertTrue(scoped);
            }
            try (var engine = statement.executeQuery("SELECT @@default_storage_engine")) {
                assertTrue(engine.next());
                assertEquals("InnoDB", engine.getString(1));
            }
        }
    }

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry properties) {
        properties.add("spring.jpa.hibernate.ddl-auto", () -> mysqlEnabled() ? "update" : "create-drop");
        properties.add("spring.sql.init.mode", () -> "never");
    }

    @BeforeAll
    void verifyDatabase() throws Exception {
        try (var connection = dataSource.getConnection()) {
            if (mysqlEnabled()) verifyMysql(connection);
            else assertTrue(connection.getMetaData().getURL().startsWith(H2_URL));
        }
    }

    @Test
    void twoOrdersCannotReserveTheSameAvailableCourier() throws Exception {
        var courier = courier();
        var first = order();
        var second = order();

        assertEquals(1, runConcurrently(() -> assign(first, courier), () -> assign(second, courier)));
        assertEquals(1, orders.countByLivreurIdAndStatutIn(courier.getId(), java.util.List.of(StatutCommande.ASSIGNEE)));
        assertEquals(StatutLivreur.EN_LIVRAISON, couriers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Test
    void oneOrderCannotReserveTwoCouriers() throws Exception {
        var order = order();
        var first = courier();
        var second = courier();

        assertEquals(1, runConcurrently(() -> assign(order, first), () -> assign(order, second)));
        var selected = orders.findById(order.getId()).orElseThrow().getLivreur().getId();
        Long remaining = selected.equals(first.getId()) ? second.getId() : first.getId();
        assertEquals(StatutLivreur.DISPONIBLE, couriers.findById(remaining).orElseThrow().getStatut());
    }

    @Test
    void automaticAndManualAssignmentsCannotReserveTheSameCourier() throws Exception {
        var courier = courier();
        courier.setCapaciteMaximale(50.0);
        couriers.save(courier);
        var first = order();
        var second = order();
        first.setPoids(40.0);
        second.setPoids(40.0);
        second.setDatePrevue(first.getDatePrevue());
        orders.saveAll(java.util.List.of(first, second));

        assertEquals(1, runConcurrently(() -> assign(first, null), () -> assign(second, courier)));
        assertEquals(1, orders.countByLivreurIdAndStatutIn(courier.getId(), java.util.List.of(StatutCommande.ASSIGNEE)));
        assertEquals(StatutLivreur.EN_LIVRAISON, couriers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Test
    void automaticAssignmentsCannotDoubleBookOneCourier() throws Exception {
        var available = courier();
        available.setCapaciteMaximale(120.0);
        couriers.save(available);
        var first = order();
        var second = order();
        first.setPoids(120.0);
        second.setPoids(120.0);
        orders.saveAll(java.util.List.of(first, second));
        assertEquals(1, runConcurrently(() -> assign(first, null), () -> assign(second, null)));
        assertEquals(1, orders.countByLivreurIdAndStatutIn(available.getId(), java.util.List.of(StatutCommande.ASSIGNEE)));
    }

    @Test
    void cancelAndAssignmentLeaveOrderCancelledAndCourierFree() throws Exception {
        var courier = courier();
        var order = order();
        runConcurrently(() -> assign(order, courier), () -> {
            service.annuler(order.getId());
            return true;
        });
        assertEquals(StatutCommande.ANNULEE, orders.findById(order.getId()).orElseThrow().getStatut());
        assertEquals(StatutLivreur.DISPONIBLE, couriers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Autowired private PlatformTransactionManager transactions;
    @Autowired private MockMvc mvc;

    @Test
    void rollbackAfterReservationReleasesOrderAndCourier() {
        var courier = courier();
        var order = order();
        new TransactionTemplate(transactions).executeWithoutResult(status -> {
            service.assigner(order.getId(), courier.getId());
            orders.flush();
            status.setRollbackOnly();
        });
        assertEquals(StatutCommande.CREEE, orders.findById(order.getId()).orElseThrow().getStatut());
        assertEquals(StatutLivreur.DISPONIBLE, couriers.findById(courier.getId()).orElseThrow().getStatut());
        assertTrue(assign(order, courier));
    }

    @Test
    void returnedOrderCanBeCancelledWithoutConcurrentReassignment() throws Exception {
        var courier = courier();
        var order = order();
        order.setStatut(StatutCommande.RETOURNEE);
        orders.save(order);
        assertEquals(1, runConcurrently(() -> assign(order, courier), () -> {
            service.annuler(order.getId());
            return true;
        }));
        assertEquals(StatutCommande.ANNULEE, orders.findById(order.getId()).orElseThrow().getStatut());
        assertEquals(StatutLivreur.DISPONIBLE, couriers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Test
    void onlyOneConcurrentPickupCanAdvanceTheOrder() throws Exception {
        var order = order();
        assertTrue(assign(order, courier()));
        Callable<Boolean> pickup = () -> {
            try {
                service.priseEnCharge(order.getId());
                return true;
            } catch (InvalidOperationException rejectedTransition) {
                return false;
            }
        };

        assertEquals(1, runConcurrently(pickup, pickup));
        assertEquals(StatutCommande.PRISE_EN_CHARGE, orders.findById(order.getId()).orElseThrow().getStatut());
    }

    @Test
    void realLockTimeoutReturnsHttpConflictAndLeavesOrderIntact() throws Exception {
        var order = order();
        var token = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try (var worker = Executors.newSingleThreadExecutor()) {
            var holdingLock = worker.submit(() -> new TransactionTemplate(transactions).executeWithoutResult(status -> {
                orders.findForUpdate(order.getId()).orElseThrow();
                locked.countDown();
                try {
                    assertTrue(release.await(12, TimeUnit.SECONDS));
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(interrupted);
                }
            }));
            try {
                assertTrue(locked.await(5, TimeUnit.SECONDS));
                mvc.perform(post("/api/orders/{id}/cancel", order.getId()).with(user("operator-test").roles("OPERATOR"))
                                .cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                        .andExpect(status().isConflict());
            } finally {
                release.countDown();
            }
            holdingLock.get(5, TimeUnit.SECONDS);
        }

        assertEquals(StatutCommande.CREEE, orders.findById(order.getId()).orElseThrow().getStatut());
        assertEquals(StatutCommande.ANNULEE, service.annuler(order.getId()).getStatut());
    }

    private boolean assign(Commande order, Livreur courier) {
        try {
            service.assigner(order.getId(), courier == null ? null : courier.getId());
            return true;
        } catch (BusinessException | InvalidOperationException expectedRejection) {
            return false;
        }
    }

    private int runConcurrently(Callable<Boolean> first, Callable<Boolean> second) throws Exception {
        var barrier = new CyclicBarrier(2);
        try (var workers = Executors.newFixedThreadPool(2)) {
            var a = workers.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return first.call(); });
            var b = workers.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return second.call(); });
            return (a.get(10, TimeUnit.SECONDS) ? 1 : 0) + (b.get(10, TimeUnit.SECONDS) ? 1 : 0);
        }
    }

    private Commande order() {
        var client = clients.save(Client.builder().nom("Client de test").telephone("000000000").build());
        return orders.save(Commande.builder().numero(UUID.randomUUID().toString()).client(client)
                .adresseEnlevement("Départ de test").adresseLivraison("Arrivée de test").zone("Centre")
                .poids(2.0).volume(1.0).distance(5.0).dateCreation(LocalDateTime.now()).datePrevue(LocalDateTime.now().plusDays(1))
                .priorite(PrioriteCommande.NORMALE).statut(StatutCommande.CREEE).build());
    }

    private Livreur courier() {
        return couriers.save(Livreur.builder().nom("Livreur de test").telephone("000000000")
                .zoneActivite("Centre").vehicule("Vélo").capaciteMaximale(25.0).statut(StatutLivreur.DISPONIBLE).build());
    }
}
