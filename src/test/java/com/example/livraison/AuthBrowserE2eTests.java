package com.example.livraison;

import com.example.livraison.entity.Utilisateur;
import com.example.livraison.entity.enums.Role;
import com.example.livraison.repository.UtilisateurRepository;
import jakarta.servlet.http.HttpSessionEvent;
import jakarta.servlet.http.HttpSessionListener;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.web.servlet.ServletListenerRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import javax.sql.DataSource;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("angular-ui")
@Import(AuthBrowserE2eTests.ShortSessions.class)
@EnabledIfEnvironmentVariable(named = "LIVRAISON_AUTH_BROWSER_TEST", matches = "1")
class AuthBrowserE2eTests {
    private static final int SESSION_SECONDS = 10;

    @Autowired private DataSource dataSource;
    @Autowired private UtilisateurRepository users;
    @Autowired private PasswordEncoder encoder;
    @LocalServerPort private int port;

    @DynamicPropertySource
    static void isolatedDatabase(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> "jdbc:h2:mem:auth_browser");
        properties.add("spring.datasource.driver-class-name", () -> "org.h2.Driver");
        properties.add("spring.datasource.username", () -> "sa");
        properties.add("spring.datasource.password", () -> "");
        properties.add("spring.jpa.hibernate.ddl-auto", () -> "create-drop");
        properties.add("spring.sql.init.mode", () -> "never");
        properties.add("server.address", () -> "127.0.0.1");
    }

    @Test
    void navigateurEtSessionSpring() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertEquals("H2", connection.getMetaData().getDatabaseProductName());
        }
        assertEquals(0L, users.count());
        String password = UUID.randomUUID().toString();
        String username = "operateur-e2e";
        users.save(Utilisateur.builder().username(username).password(encoder.encode(password)).role(Role.OPERATOR).build());

        var command = new ProcessBuilder("node", "scripts/auth.browser.mjs")
                .directory(Path.of("frontend").toFile()).redirectErrorStream(true);
        var environment = command.environment();
        environment.put("UI_BASE_URL", "http://127.0.0.1:" + port);
        environment.put("E2E_AUTH_USERNAME", username);
        environment.put("E2E_AUTH_PASSWORD", password);
        environment.put("E2E_AUTH_SESSION_SECONDS", Integer.toString(SESSION_SECONDS));
        var process = command.start();
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var output = executor.submit(() -> new String(process.getInputStream().readAllBytes(), StandardCharsets.UTF_8));
            boolean completed = process.waitFor(120, TimeUnit.SECONDS);
            if (!completed) process.destroyForcibly();
            assertTrue(completed, "Le test Chromium a dépassé deux minutes");
            String log = output.get(10, TimeUnit.SECONDS).replace(password, "[masqué]");
            assertEquals(0, process.exitValue(), log);
        } finally {
            if (process.isAlive()) process.destroyForcibly();
        }
    }

    @TestConfiguration
    static class ShortSessions {
        @Bean
        ServletListenerRegistrationBean<HttpSessionListener> testSessionTimeout() {
            return new ServletListenerRegistrationBean<>(new HttpSessionListener() {
                @Override
                public void sessionCreated(HttpSessionEvent event) {
                    event.getSession().setMaxInactiveInterval(SESSION_SECONDS);
                }
            });
        }
    }
}
