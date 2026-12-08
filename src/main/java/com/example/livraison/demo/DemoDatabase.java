package com.example.livraison.demo;

import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.context.annotation.Import;
import org.springframework.core.env.Environment;

import java.sql.Connection;
import java.sql.SQLException;

@Configuration(proxyBeanMethods = false)
@Profile("demo")
@Import(DemoGenerator.class)
class DemoDatabase {
    static final String CATALOG = "livraison_demo";
    static final String JDBC_URL = "jdbc:mysql://127.0.0.1:3306/" + CATALOG;

    @Bean(destroyMethod = "close")
    HikariDataSource demoDataSource(Environment environment) throws SQLException {
        if (environment.matchesProfiles("production", "demo-data", "legacy-ui")) {
            throw new IllegalStateException("Le profil demo exige une exécution locale et exclusive des autres profils de données.");
        }
        var config = new HikariConfig();
        config.setJdbcUrl(JDBC_URL);
        config.setUsername(environment.getRequiredProperty("LIVRAISON_DEMO_DB_USERNAME"));
        config.setPassword(environment.getRequiredProperty("LIVRAISON_DEMO_DB_PASSWORD"));
        var source = new HikariDataSource(config);
        try (var connection = source.getConnection()) {
            verify(connection);
        } catch (SQLException | RuntimeException failure) {
            source.close();
            throw failure;
        }
        return source;
    }

    static void verify(Connection connection) throws SQLException {
        var metadata = connection.getMetaData();
        if (!"MySQL".equals(metadata.getDatabaseProductName()) || !CATALOG.equals(connection.getCatalog())
                || !JDBC_URL.equals(metadata.getURL())) {
            throw new IllegalStateException("Connexion MySQL locale à livraison_demo exigée.");
        }
    }
}
