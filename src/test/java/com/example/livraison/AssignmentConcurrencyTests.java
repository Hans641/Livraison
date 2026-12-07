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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.sql.DataSource;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@ActiveProfiles("production")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AssignmentConcurrencyTests {
    @Autowired private DataSource dataSource;
    @Autowired private CommandeService service;
    @Autowired private CommandeRepository orders;
    @Autowired private ClientRepository clients;
    @Autowired private LivreurRepository couriers;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> "jdbc:h2:mem:assignment_concurrency");
        properties.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        properties.add("spring.datasource.username", () -> "sa");
        properties.add("spring.datasource.password", () -> "");
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        properties.add("spring.sql.init.mode", () -> "never");
    }

    @BeforeAll
    void verifyDatabase() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertTrue(connection.getMetaData().getURL().startsWith("jdbc:h2:mem:assignment_concurrency"));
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

    private boolean assign(Commande order, Livreur courier) {
        try {
            service.assigner(order.getId(), courier.getId());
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
