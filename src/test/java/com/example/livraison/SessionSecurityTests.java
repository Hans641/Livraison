package com.example.livraison;

import com.example.livraison.config.DataInitializer;
import com.example.livraison.entity.Client;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.Utilisateur;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.entity.enums.Role;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.repository.UtilisateurRepository;
import com.example.livraison.security.SecurityUser;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.UUID;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles({"angular-ui", "production"})
@Transactional
class SessionSecurityTests {
    @org.springframework.test.context.bean.override.convention.TestBean(methodName = "fixedLoginLimiter")
    private com.example.livraison.security.LoginAttemptFilter.Limiter loginLimiter;

    static com.example.livraison.security.LoginAttemptFilter.Limiter fixedLoginLimiter() {
        return new com.example.livraison.security.LoginAttemptFilter.Limiter(
                java.time.Clock.fixed(java.time.Instant.parse("2024-06-01T12:00:00Z"), java.time.ZoneOffset.UTC));
    }

    @MockitoBean
    private DataInitializer dataInitializer;

    @Autowired private MockMvc mvc;
    @Autowired private PasswordEncoder encoder;
    @Autowired private UtilisateurRepository users;
    @Autowired private ClientRepository clients;
    @Autowired private CommandeRepository orders;
    @Autowired private LivreurRepository deliverers;
    private final String password = UUID.randomUUID().toString();

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:session_security");
        registry.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        registry.add("spring.sql.init.mode", () -> "never");
    }

    @Test
    void apiLoginQuotaRemainsActiveAndLegacyPostIsDenied() throws Exception {
        var token = csrf();
        String username = UUID.randomUUID().toString();
        for (int attempt = 0; attempt < 10; attempt++) {
            mvc.perform(post("/api/auth/login").with(request -> {
                        request.setRemoteAddr("192.0.2.10");
                        return request;
                    }).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .formField("username", username).formField("password", password))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/login").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf())
                        .formField("username", username.toUpperCase(java.util.Locale.ROOT)).formField("password", password))
                .andExpect(status().isForbidden()).andExpect(header().doesNotExist("Location"));
        mvc.perform(post("/api/auth/login").cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .formField("username", username).formField("password", password))
                .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("LOGIN_THROTTLED"));
        mvc.perform(post("/api/auth/login").formField("username", username))
                .andExpect(status().isForbidden());
    }

    @Test
    void apiAnonymeEtRedirectionsHistoriquesRestentProtegees() throws Exception {
        for (String path : new String[]{"/api/auth/me", "/api/orders/summary", "/api/orders", "/api/orders/1/tracking", "/api/clients/1",
                "/api/deliverers/1", "/api/incidents", "/api/statistics/revenue"}) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("SESSION_REQUIRED"));
        }
        for (String path : new String[]{"/dashboard", "/statistiques", "/commandes/1", "/incidents"}) {
            mvc.perform(get(path)).andExpect(redirectedUrl("/app/connexion"));
        }
        mvc.perform(get("/login")).andExpect(redirectedUrl("/app/connexion"));
        mvc.perform(get("/")).andExpect(redirectedUrl("/app/"));
        mvc.perform(get("/api/not-a-route")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("SESSION_REQUIRED"));
    }

    @Test
    void connexionRenouvelleLaSessionEtLaDeconnexionLInvalide() throws Exception {
        var user = account(Role.OPERATOR);
        var oldSession = new MockHttpSession();
        String oldId = oldSession.getId();
        Cookie token = csrf();
        var result = mvc.perform(post("/api/auth/login").session(oldSession)
                        .cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("username", user.getUsername()).param("password", password))
                .andExpect(status().isNoContent())
                .andExpect(cookie().maxAge("XSRF-TOKEN", 0))
                .andReturn();

        var session = (MockHttpSession) result.getRequest().getSession(false);
        assertNotNull(session);
        assertNotEquals(oldId, session.getId());
        var context = (SecurityContext) session.getAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY);
        assertNull(((SecurityUser) context.getAuthentication().getPrincipal()).getPassword());
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(user.getId().intValue()))
                .andExpect(jsonPath("$.username").value(user.getUsername()))
                .andExpect(jsonPath("$.role").value("OPERATOR"))
                .andExpect(jsonPath("$.password").doesNotExist());

        mvc.perform(post("/api/auth/logout").session(session))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_REJECTED"));
        Cookie fresh = csrf();
        assertNotEquals(token.getValue(), fresh.getValue());
        mvc.perform(post("/api/auth/logout").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue()))
                .andExpect(status().isNoContent()).andExpect(cookie().maxAge("JSESSIONID", 0))
                .andExpect(cookie().maxAge("XSRF-TOKEN", 0));
        assertTrue(session.isInvalid());
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void identifiantsInvalidesEtRequetesSansCsrfSontRejetes() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_REJECTED"));

        Cookie token = csrf();
        mvc.perform(post("/api/auth/login").cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("LOGIN_FORM_REQUIRED"));
        mvc.perform(post("/api/auth/login").queryParam("ignored", "value")
                        .cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/auth/login").cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("username", "compte-inexistant").param("password", password))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
    }

    @Test
    void userNePeutPasEnumererDesRessourcesSansProprieteVerifiee() throws Exception {
        var session = login(Role.USER);
        long id = sampleOrder().getId();
        for (String path : new String[]{"/api/orders", "/api/orders/summary", "/api/orders/" + id, "/api/orders/" + id + "/tracking",
                "/api/orders/999999", "/api/clients/1", "/api/deliverers/1", "/api/incidents", "/api/statistics/revenue"}) {
            mvc.perform(get(path).session(session)).andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        }
        mvc.perform(get("/dashboard").session(session)).andExpect(redirectedUrl("/app/dashboard"));
        mvc.perform(get("/api/dashboard/pulse").session(session)).andExpect(status().isForbidden());
        mvc.perform(get("/api/not-a-route").session(session)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        mvc.perform(get("/commandes/" + id).session(session)).andExpect(status().isForbidden());
    }

    @Test
    void operateurGardeLectureOperationnelleSansAccesFinancierOuCreation() throws Exception {
        var session = login(Role.OPERATOR);
        var order = sampleOrder();
        mvc.perform(get("/api/orders/" + order.getId()).session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(order.getId().intValue()))
                .andExpect(jsonPath("$.prix").doesNotExist());
        mvc.perform(get("/api/orders").session(session).param("sort", "prix,asc")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/statistics/revenue").session(session)).andExpect(status().isForbidden());
        mvc.perform(get("/commandes/" + order.getId()).session(session))
                .andExpect(redirectedUrl("/app/commandes/" + order.getId()));
        mvc.perform(get("/commandes").session(session)).andExpect(redirectedUrl("/app/commandes"));
        mvc.perform(get("/api/orders").session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].prix").value(org.hamcrest.Matchers.nullValue()));
        var token = csrf();
        mvc.perform(post("/api/orders").session(session).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/incidents/1/resolve").session(session).cookie(token)
                        .header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isForbidden());
    }

    @Test
    void gestionnairesPeuventLireLesFinancesMaisPasModifierSansCsrf() throws Exception {
        var session = login(Role.MANAGER);
        var order = sampleOrder();
        mvc.perform(get("/api/orders/" + order.getId()).session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.prix").value(123456.0));
        mvc.perform(get("/api/statistics/revenue").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/orders/" + order.getId() + "/cancel").session(session))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_REJECTED"));
    }

    @Test
    void administrateurNePeutPasSupprimerUnClientAvecHistorique() throws Exception {
        var session = login(Role.ADMIN);
        var order = sampleOrder();
        var token = csrf();
        mvc.perform(delete("/api/clients/" + order.getClient().getId()).session(session).cookie(token)
                        .header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isConflict());
        assertTrue(orders.existsById(order.getId()));
        var unreferenced = clients.save(Client.builder().nom("Client sans commande").telephone("0000000001").build());
        mvc.perform(delete("/api/clients/" + unreferenced.getId()).session(session).cookie(token)
                        .header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isNoContent());
    }

    @Test
    void commandesCombineRechercheGlobaleFiltresTriEtPagination() throws Exception {
        var session = login(Role.OPERATOR);
        var first = orderForQuery("REF-CIBLE-01", StatutCommande.CREEE, PrioriteCommande.URGENTE, 12);
        var second = orderForQuery("REF-CIBLE-02", StatutCommande.CREEE, PrioriteCommande.URGENTE, 12);
        orderForQuery("REF-CIBLE-03", StatutCommande.LIVREE, PrioriteCommande.URGENTE, 12);
        orderForQuery("REF-CIBLE-04", StatutCommande.CREEE, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-CIBLE-05", StatutCommande.CREEE, PrioriteCommande.URGENTE, 13);
        orderForQuery("REF-AUTRE-01", StatutCommande.CREEE, PrioriteCommande.URGENTE, 12);

        for (int page = 0; page < 2; page++) {
            mvc.perform(get("/api/orders").session(session).param("reference", "cible")
                            .param("status", "CREEE").param("priority", "URGENTE")
                            .param("plannedFrom", "2026-12-12").param("plannedTo", "2026-12-12")
                            .param("sort", "numero,asc").param("size", "1").param("page", String.valueOf(page)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                    .andExpect(jsonPath("$.content[0].numero").value(page == 0 ? first.getNumero() : second.getNumero()))
                    .andExpect(jsonPath("$.content[0].dateCreation").exists())
                    .andExpect(jsonPath("$.content[0].prix").doesNotExist());
        }

        mvc.perform(get("/api/orders").session(session).param("plannedFrom", "2026-12-13")
                        .param("plannedTo", "2026-12-12")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/orders").session(session).param("priority", "INCONNUE")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/orders").session(session).param("sort", "client.password,asc")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/orders").session(session).param("reference", "REF%")).andExpect(status().isBadRequest());
    }

    @Test
    void syntheseCompteTouteLaPopulationSansMontant() throws Exception {
        var session = login(Role.OPERATOR);
        orderForQuery("REF-CREEE", StatutCommande.CREEE, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-ASSIGNEE", StatutCommande.ASSIGNEE, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-PRISE", StatutCommande.PRISE_EN_CHARGE, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-TRANSIT", StatutCommande.EN_TRANSIT, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-LIVREE", StatutCommande.LIVREE, PrioriteCommande.NORMALE, 12);
        orderForQuery("REF-ANNULEE", StatutCommande.ANNULEE, PrioriteCommande.NORMALE, 12);
        mvc.perform(get("/api/orders/summary").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(6)).andExpect(jsonPath("$.pending").value(1))
                .andExpect(jsonPath("$.assigned").value(1)).andExpect(jsonPath("$.moving").value(2))
                .andExpect(jsonPath("$.inProgress").value(3)).andExpect(jsonPath("$.delivered").value(1))
                .andExpect(jsonPath("$.prix").doesNotExist());
    }

    private Commande orderForQuery(String reference, StatutCommande status, PrioriteCommande priority, int day) {
        var order = sampleOrder();
        order.setNumero(reference);
        order.setStatut(status);
        order.setPriorite(priority);
        order.setDatePrevue(LocalDateTime.of(2026, 12, day, 23, 59, 59));
        return orders.saveAndFlush(order);
    }

    private Utilisateur account(Role role) {
        return users.save(Utilisateur.builder().username("test-" + UUID.randomUUID())
                .password(encoder.encode(password)).role(role).build());
    }

    @Test
    void creationModificationPrixEtTransitionRestentSousControleServeur() throws Exception {
        var client = clients.save(Client.builder().nom("Client formulaire").telephone("0000000071").build());
        var manager = login(Role.MANAGER);
        var token = csrf();
        String delivery = """
                {"adresseEnlevement":"Dépôt A","adresseLivraison":"Dépôt B","poids":3.5,"volume":0.25,
                 "priorite":"URGENTE","distance":12.5,"zone":"Nord","datePrevue":"2032-10-12T13:45"}
                """;
        String create = delivery.replaceFirst("\\{", "{\"clientId\":" + client.getId() + ",");
        double estimate = ((Number) com.jayway.jsonpath.JsonPath.read(mvc.perform(
                        post("/api/orders/estimate").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                                .contentType(MediaType.APPLICATION_JSON).content(delivery))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.estimation")).doubleValue();

        mvc.perform(post("/api/orders").session(manager).contentType(MediaType.APPLICATION_JSON).content(create))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CSRF_REJECTED"));
        int id = com.jayway.jsonpath.JsonPath.read(mvc.perform(
                        post("/api/orders").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                                .contentType(MediaType.APPLICATION_JSON).content(create))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.statut").value("CREEE"))
                .andExpect(jsonPath("$.prix").value(estimate)).andReturn().getResponse().getContentAsString(), "$.id");

        mvc.perform(put("/api/orders/" + id).session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(delivery.replace("Dépôt B", "Dépôt C")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.adresseLivraison").value("Dépôt C"))
                .andExpect(jsonPath("$.clientId").value(client.getId().intValue()));
        mvc.perform(post("/api/orders").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(create.replace("3.5", "0")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.details[0]").value(containsString("poids")));
        mvc.perform(post("/api/orders").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(create.replace("2032-10-12T13:45", "hier")))
                .andExpect(status().isBadRequest());

        var operator = login(Role.OPERATOR);
        mvc.perform(post("/api/orders/estimate").session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(delivery)).andExpect(status().isForbidden());
        mvc.perform(put("/api/orders/" + id).session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(delivery)).andExpect(status().isForbidden());
        mvc.perform(post("/api/orders/" + id + "/cancel").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isOk());
        mvc.perform(put("/api/orders/" + id).session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(delivery)).andExpect(status().isBadRequest());
    }

    @Test
    void suiviAligneLesDeuxModesDAttributionEtPreserveLeClassement() throws Exception {
        var order = orderForQuery("SUIVI-MANUEL", StatutCommande.CREEE, PrioriteCommande.URGENTE, 20);
        var collision = deliverer("Conflit horaire", "Test", 10, StatutLivreur.DISPONIBLE);
        var reserved = orderForQuery("SUIVI-DEJA", StatutCommande.ASSIGNEE, PrioriteCommande.NORMALE, 20);
        reserved.setLivreur(collision);
        orders.saveAndFlush(reserved);
        deliverer("Pause", "Test", 10, StatutLivreur.PAUSE);
        deliverer("Capacité faible", "Test", 0.5, StatutLivreur.DISPONIBLE);
        var manual = deliverer("Ailleurs", "Autre", 1, StatutLivreur.DISPONIBLE);
        var operator = login(Role.OPERATOR);
        var user = login(Role.USER);
        var csrf = csrf();
        String path = "/api/orders/" + order.getId();

        mvc.perform(get(path + "/assignment-candidates")).andExpect(status().isUnauthorized());
        mvc.perform(get(path + "/assignment-candidates").session(user)).andExpect(status().isForbidden());
        mvc.perform(get(path + "/assignment-candidates").session(operator).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(manual.getId().intValue()))
                .andExpect(jsonPath("$.content[0].telephone").doesNotExist());
        mvc.perform(get(path + "/assignment-candidates").session(operator).param("recherche", "autre"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        String chosen = "{\"livreurId\":" + manual.getId() + "}";
        mvc.perform(post(path + "/assign").session(operator).contentType(MediaType.APPLICATION_JSON).content(chosen))
                .andExpect(status().isForbidden());
        mvc.perform(post(path + "/assign").session(operator).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"livreurId\":" + collision.getId() + "}"))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(post(path + "/assign").session(operator).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(chosen))
                .andExpect(status().isOk()).andExpect(jsonPath("$.statut").value("ASSIGNEE"))
                .andExpect(jsonPath("$.nomLivreur").value("Ailleurs"));
        mvc.perform(get(path + "/assignment-candidates").session(operator)).andExpect(status().isBadRequest());

        mvc.perform(post(path + "/assign").session(operator).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isBadRequest());
        assertEquals(manual.getId(), orders.findById(order.getId()).orElseThrow().getLivreur().getId());

        var automatic = orderForQuery("SUIVI-AUTO", StatutCommande.CREEE, PrioriteCommande.NORMALE, 20);
        deliverer("Autre zone", "Est", 10, StatutLivreur.DISPONIBLE);
        var sameZone = deliverer("Zone identique", "Test", 10, StatutLivreur.DISPONIBLE);
        var otherTime = orderForQuery("SUIVI-AUTRE-HORAIRE", StatutCommande.EN_TRANSIT, PrioriteCommande.NORMALE, 21);
        otherTime.setLivreur(sameZone);
        orders.saveAndFlush(otherTime);
        String autoPath = "/api/orders/" + automatic.getId();
        mvc.perform(get(autoPath + "/assignment-candidates").session(operator))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(post(autoPath + "/assign").session(operator).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.nomLivreur").value("Zone identique"));
        assertEquals(collision.getId(), orders.findById(reserved.getId()).orElseThrow().getLivreur().getId());
        assertEquals(StatutLivreur.DISPONIBLE, deliverers.findById(collision.getId()).orElseThrow().getStatut());
        var tooHeavy = orderForQuery("SUIVI-IMPOSSIBLE", StatutCommande.CREEE, PrioriteCommande.NORMALE, 21);
        tooHeavy.setPoids(1000.0);
        orders.saveAndFlush(tooHeavy);
        mvc.perform(post("/api/orders/" + tooHeavy.getId() + "/assign").session(operator)
                        .cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isUnprocessableContent());
    }

    @Test
    void conflitHoraireSeulNeReserveAucunLivreur() throws Exception {
        var session = login(Role.OPERATOR);
        var token = csrf();
        var courier = deliverer("Livreur déjà engagé", "Test", 10, StatutLivreur.DISPONIBLE);
        var reserved = orderForQuery("CONFLIT-ACTIF", StatutCommande.PRISE_EN_CHARGE, PrioriteCommande.NORMALE, 20);
        reserved.setLivreur(courier);
        orders.saveAndFlush(reserved);
        var order = orderForQuery("CONFLIT-NOUVEAU", StatutCommande.CREEE, PrioriteCommande.NORMALE, 20);
        String path = "/api/orders/" + order.getId();
        mvc.perform(get(path + "/assignment-candidates").session(session))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(post(path + "/assign").session(session).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isUnprocessableContent());
        assertEquals(StatutCommande.CREEE, orders.findById(order.getId()).orElseThrow().getStatut());
        assertNull(orders.findById(order.getId()).orElseThrow().getLivreur());
        assertEquals(StatutLivreur.DISPONIBLE, deliverers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Test
    void suiviEnchaineLesTransitionsEtConsulteLesIncidentsDeLaCommande() throws Exception {
        var order = orderForQuery("SUIVI-LIVRAISON", StatutCommande.CREEE, PrioriteCommande.NORMALE, 21);
        var courier = deliverer("Livreur du scénario", "Test", 10, StatutLivreur.DISPONIBLE);
        var session = login(Role.OPERATOR);
        var csrf = csrf();
        String path = "/api/orders/" + order.getId();
        String proof = "{\"nomReceptionnaire\":\"Accueil test\"}";
        mvc.perform(post(path + "/start").session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isBadRequest());
        for (String action : new String[]{"assign", "pickup", "start"}) {
            mvc.perform(post(path + "/" + action).session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                    .andExpect(status().isOk());
        }
        mvc.perform(post(path + "/incidents").session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"type\":\"CLIENT_ABSENT\",\"description\":\"Accueil fermé\"}"))
                .andExpect(status().isCreated());
        mvc.perform(get(path + "/incidents").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].type").value("CLIENT_ABSENT"));
        mvc.perform(get("/api/orders/99999999/incidents").session(session)).andExpect(status().isNotFound());
        mvc.perform(post(path + "/deliver").session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(proof))
                .andExpect(status().isOk()).andExpect(jsonPath("$.codeConfirmation").isNotEmpty());
        mvc.perform(post(path + "/deliver").session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(proof)).andExpect(status().isBadRequest());
        mvc.perform(get(path + "/tracking").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.statut").value("LIVREE")).andExpect(jsonPath("$.dateLivraisonEffective").exists());
        assertEquals(StatutLivreur.DISPONIBLE, deliverers.findById(courier.getId()).orElseThrow().getStatut());
    }

    @Test
    void livreursFiltresChargePerformanceEtHistoriqueSontCalculésEnBase() throws Exception {
        var courier = deliverer("Cyclo central", "Nord", 15, StatutLivreur.EN_LIVRAISON);
        deliverer("Cyclo annexe", "Sud", 10, StatutLivreur.DISPONIBLE);
        var active = orderForQuery("LIVREUR-ACTIF", StatutCommande.ASSIGNEE, PrioriteCommande.NORMALE, 12);
        active.setLivreur(courier);
        active.setPoids(3.5);
        orders.saveAndFlush(active);
        var finished = orderForQuery("LIVREUR-TERMINE", StatutCommande.LIVREE, PrioriteCommande.NORMALE, 13);
        finished.setLivreur(courier);
        finished.setDateLivraisonEffective(finished.getDatePrevue().minusMinutes(15));
        orders.saveAndFlush(finished);
        var later = orderForQuery("LIVREUR-RETARD", StatutCommande.LIVREE, PrioriteCommande.NORMALE, 14);
        later.setLivreur(courier);
        later.setDateLivraisonEffective(later.getDatePrevue().plusDays(1));
        orders.saveAndFlush(later);

        var operator = login(Role.OPERATOR);
        var user = login(Role.USER);
        String path = "/api/deliverers/" + courier.getId();
        mvc.perform(get("/api/deliverers").session(operator)
                        .param("recherche", "CYClO").param("zone", "nord").param("vehicule", "Vélo")
                        .param("statut", "EN_LIVRAISON").param("sort", "capaciteMaximale,desc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].chargeActuelle").value(1));
        mvc.perform(get("/api/deliverers/summary").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2)).andExpect(jsonPath("$.delivering").value(1));
        mvc.perform(get(path + "/performance").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.byStatus.LIVREE").value(2)).andExpect(jsonPath("$.activeWeightKg").value(3.5))
                .andExpect(jsonPath("$.deliveredWithDates").value(2)).andExpect(jsonPath("$.onTime").value(1));
        mvc.perform(get(path + "/orders").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].numero").value("LIVREUR-ACTIF"))
                .andExpect(jsonPath("$.content[0].prix").doesNotExist());
        mvc.perform(get(path + "/orders").session(operator).param("active", "false").param("status", "LIVREE")
                        .param("from", "2026-12-13").param("to", "2026-12-13"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].numero").value("LIVREUR-TERMINE"));
        mvc.perform(get(path + "/orders").session(user)).andExpect(status().isForbidden());
        mvc.perform(get(path + "/performance")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/deliverers/99999999/orders").session(operator)).andExpect(status().isNotFound());
        mvc.perform(get("/api/deliverers").session(operator).param("sort", "commandes.prix,desc"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void livreursValidationDisponibilitéEtSuppressionPréserventLesAssociations() throws Exception {
        var manager = login(Role.MANAGER);
        var operator = login(Role.OPERATOR);
        var csrf = csrf();
        String body = """
                {"nom":"Coursier contrat","telephone":"0000000000","vehicule":"Vélo","zoneActivite":"Nord",
                 "statut":"DISPONIBLE","capaciteMaximale":15}
                """;
        String endpoint = "/api/deliverers";
        mvc.perform(post(endpoint).session(manager).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post(endpoint).session(operator).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(post(endpoint).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("15", "0")))
                .andExpect(status().isBadRequest());
        int id = com.jayway.jsonpath.JsonPath.read(mvc.perform(post(endpoint).session(manager)
                        .cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        var order = sampleOrder();
        String path = endpoint + "/" + id;
        mvc.perform(put(path).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("DISPONIBLE", "PAUSE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.statut").value("PAUSE"));
        mvc.perform(post("/api/orders/" + order.getId() + "/assign").session(operator).cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content("{\"livreurId\":" + id + "}"))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(put(path).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isOk());
        mvc.perform(post("/api/orders/" + order.getId() + "/assign").session(operator).cookie(csrf)
                        .header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content("{\"livreurId\":" + id + "}"))
                .andExpect(status().isOk());
        mvc.perform(put(path).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(body.replace("DISPONIBLE", "INDISPONIBLE")))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(delete(path).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isUnprocessableContent());
        order.setStatut(StatutCommande.ANNULEE);
        orders.saveAndFlush(order);
        mvc.perform(delete(path).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isUnprocessableContent());
        assertTrue(orders.existsById(order.getId()));
        var disposable = deliverer("Sans historique", "Nord", 5, StatutLivreur.DISPONIBLE);
        mvc.perform(delete(endpoint + "/" + disposable.getId()).session(manager).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()))
                .andExpect(status().isNoContent());
    }

    @Test
    void clientsRecherchePriveeHistoriqueEtMontantsRespectentLesPermissions() throws Exception {
        var manager = login(Role.MANAGER);
        var operator = login(Role.OPERATOR);
        var reader = login(Role.USER);
        var token = csrf();
        String body = """
                {"nom":"Atelier Contrat","telephone":"+000 012 34","email":"atelier@example.test","adresseParDefaut":"Dépôt A"}
                """;
        String endpoint = "/api/clients";
        mvc.perform(post(endpoint).session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(post(endpoint).session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                .contentType(MediaType.APPLICATION_JSON).content(body.replace("atelier@example.test", "invalid")))
                .andExpect(status().isBadRequest());
        int id = com.jayway.jsonpath.JsonPath.read(mvc.perform(post(endpoint).session(manager).cookie(token)
                .header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id");
        var client = clients.findById((long) id).orElseThrow();
        var order = sampleOrder();
        order.setClient(client);
        order.setDateCreation(LocalDateTime.now().minusDays(5));
        orders.saveAndFlush(order);
        var future = sampleOrder();
        future.setDateCreation(LocalDateTime.now().plusDays(2));
        orders.saveAndFlush(future);

        String search = """
                {"recherche":"ATELIER@EXAMPLE.TEST","withOrders":true,"withEmail":true}
                """;
        mvc.perform(post(endpoint + "/search").session(operator).contentType(MediaType.APPLICATION_JSON).content(search))
                .andExpect(status().isForbidden());
        mvc.perform(post(endpoint + "/search").session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                .contentType(MediaType.APPLICATION_JSON).content(search))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].orderCount").value(1));
        mvc.perform(get(endpoint + "/summary").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.recentClients").value(1)).andExpect(jsonPath("$.orders").value(2));

        String path = endpoint + "/" + id;
        mvc.perform(put(path).session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                .contentType(MediaType.APPLICATION_JSON).content(body.replace("Dépôt A", "Dépôt B")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.adresseParDefaut").value("Dépôt B"));
        mvc.perform(get(path + "/orders").session(operator).param("status", "CREEE").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].adresseLivraison").value("Point"))
                .andExpect(jsonPath("$.content[0].prix").doesNotExist());
        mvc.perform(get(path + "/metrics").session(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.byStatus.CREEE").value(1)).andExpect(jsonPath("$.orderValue").value(123456.0));
        mvc.perform(get(path + "/metrics").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.orderValue").doesNotExist());
        mvc.perform(get(path + "/orders").session(reader)).andExpect(status().isForbidden());
        mvc.perform(delete(path).session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isConflict());
    }

    @Test
    void incidentsSignalementRechercheEtResolutionConserventLaCommande() throws Exception {
        var operator = login(Role.OPERATOR);
        var manager = login(Role.MANAGER);
        var user = login(Role.USER);
        var token = csrf();
        var order = orderForQuery("INC-TEST-COMMANDE", StatutCommande.ANNULEE, PrioriteCommande.NORMALE, 10);
        String assignment = "/api/orders/" + order.getId() + "/incidents";
        String body = """
                {"type":"COLIS_ENDOMMAGE","description":"Contrôle de test"}
                """;
        mvc.perform(post(assignment).session(operator).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post(assignment).session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        int id = com.jayway.jsonpath.JsonPath.read(mvc.perform(post(assignment).session(operator)
                        .cookie(token).header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.numeroCommande").value("INC-TEST-COMMANDE"))
                .andReturn().getResponse().getContentAsString(), "$.id");
        String path = "/api/incidents/" + id;
        mvc.perform(get(path).session(user)).andExpect(status().isForbidden());
        mvc.perform(get(path).session(operator)).andExpect(status().isOk());
        mvc.perform(get("/api/incidents/9999999").session(operator)).andExpect(status().isNotFound());
        String query = """
                {"reference":"INC-TEST","type":"COLIS_ENDOMMAGE","resolved":false}
                """;
        mvc.perform(post("/api/incidents/search").session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .param("sort", "date,desc").param("size", "1").contentType(MediaType.APPLICATION_JSON).content(query))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/incidents/summary").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.open").value(1)).andExpect(jsonPath("$.affectedOrders").value(1));
        mvc.perform(get("/api/orders").session(operator).param("reference", "INC-TEST"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].hasOpenIncidents").value(true));
        String resolution = """
                {"resolution":"Colis remplacé"}
                """;
        mvc.perform(put(path + "/resolve").session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(resolution))
                .andExpect(status().isForbidden());
        mvc.perform(put(path + "/resolve").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"resolution\":\"  \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put(path + "/resolve").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(resolution))
                .andExpect(status().isOk()).andExpect(jsonPath("$.resolution").value("Colis remplacé"));
        mvc.perform(put(path + "/resolve").session(manager).cookie(token).header("X-XSRF-TOKEN", token.getValue())
                        .contentType(MediaType.APPLICATION_JSON).content(resolution))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/incidents/summary").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.open").value(0)).andExpect(jsonPath("$.resolved").value(1));
        mvc.perform(get("/api/orders").session(operator).param("reference", "INC-TEST"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].hasOpenIncidents").value(false))
                .andExpect(jsonPath("$.content[0].statut").value("ANNULEE"));
    }

    @Test
    void dashboardDateLaCreationEtLaLivraisonSeparémentEtProtègeLesMontants() throws Exception {
        var manager = login(Role.MANAGER);
        var operator = login(Role.OPERATOR);
        var user = login(Role.USER);
        var from = java.time.LocalDate.of(2026, 9, 16);
        var to = from.plusDays(1);
        var previous = sampleOrder();
        previous.setDateCreation(from.minusDays(1).atTime(12, 0));
        previous.setStatut(StatutCommande.LIVREE);
        previous.setDateLivraisonEffective(from.atStartOfDay());
        orders.saveAndFlush(previous);
        var included = sampleOrder();
        included.setDateCreation(from.atStartOfDay());
        included.setPrix(2500.0);
        orders.saveAndFlush(included);
        var excluded = sampleOrder();
        excluded.setDateCreation(to.plusDays(1).atStartOfDay());
        orders.saveAndFlush(excluded);

        String activity = "/api/dashboard/activity";
        mvc.perform(get(activity)).andExpect(status().isUnauthorized());
        mvc.perform(get(activity).session(user)).andExpect(status().isForbidden());
        mvc.perform(get("/api/dashboard/pulse").session(user)).andExpect(status().isForbidden());
        mvc.perform(get(activity).session(operator).param("period", "custom").param("from", from.toString()).param("to", to.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.days.length()").value(2))
                .andExpect(jsonPath("$.days[0].created").value(1)).andExpect(jsonPath("$.days[0].delivered").value(1))
                .andExpect(jsonPath("$.statuses.CREEE").value(1)).andExpect(jsonPath("$.statuses.LIVREE").doesNotExist())
                .andExpect(jsonPath("$.current.delivered").value(1)).andExpect(jsonPath("$.previous.created").value(1))
                .andExpect(jsonPath("$.finance").doesNotHaveJsonPath());
        mvc.perform(get(activity).session(manager).param("period", "custom").param("from", from.toString()).param("to", to.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.finance.orderValue").value(2500.0))
                .andExpect(jsonPath("$.finance.averageOrderValue").value(2500.0));
        mvc.perform(get(activity).session(manager).param("period", "custom").param("from", to.toString()).param("to", from.toString()))
                .andExpect(status().isBadRequest());
        mvc.perform(get(activity).session(manager).param("period", "custom").param("from", "2025-01-01").param("to", "2025-01-01"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.current.created").value(0))
                .andExpect(jsonPath("$.finance.orderValue").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(get("/api/dashboard/pulse").session(operator)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pending").value(2)).andExpect(jsonPath("$.recentOrders[0].prix").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.recentOrders[0].adresseLivraison").doesNotHaveJsonPath());
    }

    @Test
    void analyticsUsesBusinessDatesAndPreservesFinancialPermissions() throws Exception {
        String api = "/api/statistics/analytics";
        var manager = login(Role.MANAGER);
        var operator = login(Role.OPERATOR);
        var user = login(Role.USER);
        var from = java.time.LocalDate.of(2024, 2, 29);
        var courier = deliverer("Coursier test", "=Secteur", 30.0, StatutLivreur.DISPONIBLE);
        var delivered = sampleOrder();
        delivered.setDateCreation(from.minusDays(1).atTime(8, 0));
        delivered.setStatut(StatutCommande.LIVREE);
        delivered.setDateDebutTransit(from.atStartOfDay());
        delivered.setDateLivraisonEffective(from.atTime(2, 30));
        delivered.setDatePrevue(from.atTime(2, 30));
        delivered.setLivreur(courier);
        orders.saveAndFlush(delivered);
        var created = sampleOrder();
        created.setDateCreation(from.atTime(9, 0));
        created.setZone("=Secteur");
        created.setPrix(1234.56);
        orders.saveAndFlush(created);
        var excluded = sampleOrder();
        excluded.setDateCreation(from.plusDays(1).atStartOfDay());
        orders.saveAndFlush(excluded);

        mvc.perform(get(api)).andExpect(status().isUnauthorized());
        mvc.perform(get(api).session(operator)).andExpect(status().isForbidden());
        mvc.perform(get(api + "/export").session(user)).andExpect(status().isForbidden());
        var filters = org.springframework.util.MultiValueMap.<String, String>fromSingleValue(
                java.util.Map.of("period", "custom", "from", "2024-02-29", "to", "2024-02-29"));
        mvc.perform(get(api).session(manager).params(filters).param("section", "orders"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.metrics[0].value").value(1))
                .andExpect(jsonPath("$.metrics[0].reference").value(1)).andExpect(jsonPath("$.heatmap[0].label").value("5-9"))
                .andExpect(jsonPath("$.series[0].label").value("2024-02-29"));
        mvc.perform(get(api).session(manager).params(filters).param("section", "drivers").param("driver", courier.getId().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.metrics[0].value").value(1))
                .andExpect(jsonPath("$.metrics[2].value").value(100)).andExpect(jsonPath("$.metrics[3].value").value(2.5))
                .andExpect(jsonPath("$.rows[0].id").value(courier.getId()));
        mvc.perform(get(api).session(manager).params(filters).param("section", "finance"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.metrics[0].value").value(1234.56));
        mvc.perform(get(api + "/export").session(manager).params(filters).param("section", "finance"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(content().string(containsString("'=Secteur")))
                .andExpect(content().string(not(containsString("adresseLivraison"))));
        mvc.perform(get(api).session(manager).params(filters).param("section", "incidents"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.metrics[0].value").value(0));
        mvc.perform(get(api).session(manager).param("period", "custom").param("from", "2020-01-01").param("to", "2024-01-01"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void confirmsTheFourRolesOnReadAndExportContracts() throws Exception {
        var order = sampleOrder();
        String orderPath = "/api/orders/" + order.getId();
        for (var role : Role.values()) {
            var session = login(role);
            int operational = role == Role.USER ? 403 : 200;
            int managerial = role == Role.ADMIN || role == Role.MANAGER ? 200 : 403;
            mvc.perform(get(orderPath).session(session)).andExpect(status().is(operational));
            mvc.perform(get("/api/statistics/analytics/export").session(session))
                    .andExpect(status().is(managerial))
                    .andExpect(header().string("Referrer-Policy", "no-referrer"));
        }
    }

    @Test
    void calculationRejectsAmountsOutsideRoundingRange() throws Exception {
        var manager = login(Role.MANAGER);
        var token = csrf();
        mvc.perform(post("/api/orders/estimate").session(manager).cookie(token)
                        .header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"distance":1e30,"poids":2,"volume":1,"priorite":"NORMALE"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Le prix calculé dépasse le montant représentable."));
    }

    @Test
    void annulationRetourneeRespecteLesPermissionsEtConserveLesAssociations() throws Exception {
        var manager = login(Role.MANAGER);
        var reader = login(Role.USER);
        var operator = login(Role.OPERATOR);
        var token = csrf();
        var order = sampleOrder();
        var courier = deliverer("Livreur du retour", "Test", 20, StatutLivreur.EN_LIVRAISON);
        var active = sampleOrder();
        active.setStatut(StatutCommande.ASSIGNEE);
        active.setLivreur(courier);
        orders.saveAndFlush(active);
        var pickedUpAt = LocalDateTime.now().minusDays(1).withNano(0);
        order.setStatut(StatutCommande.RETOURNEE);
        order.setLivreur(courier);
        order.setDatePriseEnCharge(pickedUpAt);
        orders.saveAndFlush(order);
        String path = "/api/orders/" + order.getId();
        String performance = "/api/deliverers/" + courier.getId() + "/performance";

        mvc.perform(get(performance).session(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.byStatus.RETOURNEE").value(1));
        mvc.perform(post(path + "/cancel").cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(path + "/cancel").session(reader).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isForbidden());
        mvc.perform(post(path + "/cancel").session(operator)).andExpect(status().isForbidden());
        assertEquals(StatutCommande.RETOURNEE, orders.findById(order.getId()).orElseThrow().getStatut());

        mvc.perform(post(path + "/cancel").session(operator).cookie(token).header("X-XSRF-TOKEN", token.getValue()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.statut").value("ANNULEE"))
                .andExpect(jsonPath("$.prix").doesNotExist());
        mvc.perform(get("/api/clients/" + order.getClient().getId() + "/orders").session(manager))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].statut").value("ANNULEE"));
        mvc.perform(get(performance).session(manager)).andExpect(status().isOk())
                .andExpect(jsonPath("$.byStatus.RETOURNEE").doesNotHaveJsonPath())
                .andExpect(jsonPath("$.byStatus.ANNULEE").value(1))
                .andExpect(jsonPath("$.byStatus.ASSIGNEE").value(1));
        var saved = orders.findById(order.getId()).orElseThrow();
        assertEquals(courier.getId(), saved.getLivreur().getId());
        assertEquals(pickedUpAt, saved.getDatePriseEnCharge());
        assertEquals(123456.0, saved.getPrix());
        assertEquals(StatutCommande.ASSIGNEE, orders.findById(active.getId()).orElseThrow().getStatut());
        assertEquals(StatutLivreur.EN_LIVRAISON, deliverers.findById(courier.getId()).orElseThrow().getStatut());
    }

    private Livreur deliverer(String name, String zone, double capacity, StatutLivreur state) {
        return deliverers.save(Livreur.builder().nom(name).zoneActivite(zone).telephone("0000000000")
                .vehicule("Vélo").statut(state).capaciteMaximale(capacity).build());
    }

    private Cookie csrf() throws Exception {
        var response = mvc.perform(get("/api/auth/csrf")).andExpect(status().isNoContent())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andReturn().getResponse();
        Cookie cookie = response.getCookie("XSRF-TOKEN");
        assertNotNull(cookie);
        assertFalse(cookie.isHttpOnly());
        assertTrue(cookie.getSecure());
        return cookie;
    }

    private MockHttpSession login(Role role) throws Exception {
        Cookie token = csrf();
        return (MockHttpSession) mvc.perform(post("/api/auth/login").cookie(token)
                        .header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("username", account(role).getUsername()).param("password", password))
                .andExpect(status().isNoContent()).andReturn().getRequest().getSession(false);
    }

    @Autowired private com.example.livraison.service.OrderQueryService orderQueries;

    @Test
    void delayedPageMatchesHistoricalPopulationAndDashboardCount() throws Exception {
        var cutoff = LocalDateTime.of(2024, 6, 1, 12, 0);
        for (var status : StatutCommande.values()) {
            var order = sampleOrder();
            order.setStatut(status);
            order.setDatePrevue(cutoff.minusMinutes(1));
            orders.saveAndFlush(order);
        }
        var exact = sampleOrder();
        exact.setDatePrevue(cutoff);
        orders.saveAndFlush(exact);
        assertEquals(4, orderQueries.list(null, null, null, null, null, null, cutoff,
                org.springframework.data.domain.PageRequest.of(0, 2)).getTotalElements());
        var future = sampleOrder();
        future.setDatePrevue(LocalDateTime.now().plusDays(2));
        orders.saveAndFlush(future);

        for (var role : Role.values()) {
            var session = login(role);
            var list = mvc.perform(get("/api/orders").param("delayed", "true").param("size", "2").session(session));
            var old = mvc.perform(get("/api/orders/delayed").session(session));
            if (role == Role.USER) {
                list.andExpect(status().isForbidden());
                old.andExpect(status().isForbidden());
            } else {
                list.andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(5))
                        .andExpect(jsonPath("$.content.length()").value(2));
                if (role == Role.OPERATOR) list.andExpect(jsonPath("$.content[0].prix").value(org.hamcrest.Matchers.nullValue()));
                old.andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(5));
                mvc.perform(get("/api/dashboard/pulse").session(session))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.delayed").value(5));
                mvc.perform(get("/api/orders").param("delayed", "true").param("size", "2")
                                .param("page", "2").session(session))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.content.length()").value(1));
                mvc.perform(get("/api/orders").param("delayed", "true").param("status", "RETOURNEE").session(session))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
            }
        }
    }

    @Test
    void historicalMileageUsesCreatedRangeAndManagementPermissions() throws Exception {
        var day = java.time.LocalDate.of(2024, 7, 1);
        for (double distance : new double[]{12.5, 0.0, 8.0}) {
            var order = sampleOrder();
            order.setStatut(StatutCommande.LIVREE);
            order.setDistance(distance);
            order.setPrix(100.0);
            order.setDateCreation(day.atTime(23, 59, 59));
            order.setDateLivraisonEffective(day.plusDays(3).atStartOfDay());
            orders.saveAndFlush(order);
        }
        var excluded = sampleOrder();
        excluded.setStatut(StatutCommande.RETOURNEE);
        excluded.setDateCreation(day.atStartOfDay());
        orders.saveAndFlush(excluded);
        for (var role : Role.values()) {
            var session = login(role);
            var response = mvc.perform(get("/api/statistics/deliveries")
                    .param("debut", day.toString()).param("fin", day.toString()).param("zone", "Test").session(session));
            if (role == Role.ADMIN || role == Role.MANAGER) {
                response.andExpect(status().isOk()).andExpect(jsonPath("$.nombreLivraisons").value(3))
                        .andExpect(jsonPath("$.distanceTotaleParcourue").value(20.5))
                        .andExpect(jsonPath("$.chiffreAffaires").value(300.0));
                mvc.perform(get("/statistiques?debut=" + day + "&fin=" + day + "&zone=Test").session(session))
                        .andExpect(redirectedUrl("/app/statistiques?debut=" + day + "&fin=" + day + "&zone=Test"));
                mvc.perform(get("/api/statistics/deliveries").param("debut", day.plusDays(3).toString())
                                .param("fin", day.plusDays(3).toString()).session(session))
                        .andExpect(status().isOk()).andExpect(jsonPath("$.distanceTotaleParcourue").value(0));
            } else {
                response.andExpect(status().isForbidden()).andExpect(jsonPath("$.chiffreAffaires").doesNotHaveJsonPath());
            }
        }
    }

    private Commande sampleOrder() {
        var client = clients.save(Client.builder().nom("Client de test").telephone("0000000000").build());
        return orders.save(Commande.builder().numero("TEST-" + UUID.randomUUID()).client(client)
                .adresseEnlevement("Dépôt").adresseLivraison("Point").poids(1.0).volume(1.0).distance(1.0)
                .zone("Test").prix(123456.0).priorite(PrioriteCommande.NORMALE).statut(StatutCommande.CREEE)
                .dateCreation(LocalDateTime.now()).datePrevue(LocalDateTime.now().plusDays(1)).build());
    }
}
