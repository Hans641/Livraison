package com.example.livraison.demo;

import com.example.livraison.entity.enums.Role;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumMap;

@Component
@Profile("demo")
@ConditionalOnProperty(name = "livraison.demo.generate", havingValue = "true")
@RequiredArgsConstructor
class DemoRunner implements CommandLineRunner {
    private static final Logger LOG = LoggerFactory.getLogger(DemoRunner.class);
    private final DemoGenerator generator;
    private final DataSource source;
    private final Environment environment;

    @Override
    public void run(String... args) throws Exception {
        try (var connection = source.getConnection()) {
            DemoDatabase.verify(connection);
        }
        var volume = environment.getProperty("livraison.demo.volume", DemoVolume.class, DemoVolume.STANDARD);
        long seed = environment.getProperty("livraison.demo.seed", Long.class, 153L);
        var reference = LocalDate.parse(environment.getProperty("livraison.demo.reference",
                LocalDate.now(ZoneId.of("Indian/Antananarivo")).toString()));
        var accountPrefix = environment.getProperty("livraison.demo.username-prefix", "demo");
        var result = generator.generate(volume, seed, reference, accountPrefix, () -> {
            var passwords = new EnumMap<Role, String>(Role.class);
            for (Role role : Role.values()) {
                passwords.put(role, environment.getRequiredProperty("LIVRAISON_DEMO_PASSWORD_" + role.name()));
            }
            return passwords;
        });
        LOG.info("Démonstration locale : {}", result);
    }
}
