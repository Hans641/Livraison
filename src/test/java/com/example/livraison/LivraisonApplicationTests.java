package com.example.livraison;

import com.example.livraison.config.DataInitializer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import javax.sql.DataSource;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@ActiveProfiles("angular-ui")
@AutoConfigureMockMvc
class LivraisonApplicationTests {

    @MockitoBean
    private DataInitializer dataInitializer;

    @Autowired
    private DataSource dataSource;

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> "jdbc:h2:mem:livraison_test");
        properties.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        properties.add("spring.datasource.username", () -> "sa");
        properties.add("spring.datasource.password", () -> "");
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        properties.add("spring.jpa.show-sql", () -> "false");
        properties.add("spring.sql.init.mode", () -> "never");
    }

    @Test
    void contextLoads() throws SQLException {
        try (var connection = dataSource.getConnection();
             var statement = connection.createStatement();
             var users = statement.executeQuery("SELECT COUNT(*) FROM utilisateurs")) {
            assertEquals("H2", connection.getMetaData().getDatabaseProductName());
            assertTrue(users.next());
            assertEquals(0, users.getInt(1));
        }
    }

    @Test
    void spaForwardsDirectRoutesOnly() throws Exception {
        mvc.perform(get("/app/commandes/nouvelle")).andExpect(forwardedUrl("/app/index.html"));
        mvc.perform(get("/commandes/nouvelle")).andExpect(redirectedUrl("/app/connexion"));
        var context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                "test-user", null, AuthorityUtils.createAuthorityList("ROLE_USER")));
        var session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);

        mvc.perform(get("/app/commandes/nouvelle").session(session))
                .andExpect(forwardedUrl("/app/index.html"));
        mvc.perform(get("/app/commandes/42/modifier").session(session))
                .andExpect(forwardedUrl("/app/index.html"));
        for (String path : new String[]{"/commandes", "/api/orders"}) {
            mvc.perform(get(path).session(session)).andExpect(status().isForbidden())
                    .andExpect(result -> assertNull(result.getResponse().getForwardedUrl(), path));
        }
        for (String path : new String[]{"/app/missing.js", "/app/missing"}) {
            mvc.perform(get(path)).andExpect(status().isNotFound())
                    .andExpect(result -> assertNull(result.getResponse().getForwardedUrl(), path));
        }
    }
}
