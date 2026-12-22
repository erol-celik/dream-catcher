package com.dreamcatcher.config;

import com.dreamcatcher.security.JwtUtil;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The repository is public, so a signing key that ships with the code is known to everyone.
 * The application must refuse to start until JWT_SECRET is provided.
 * Loads the real application.yml; needs neither Docker nor a database.
 */
class JwtSecretConfigurationTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(TestConfig.class);

    @Test
    void refusesToStartWithoutSecret() {
        // An empty value stands for "not set", whatever the developer's own environment holds.
        runner.withSystemProperties("JWT_SECRET=")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void refusesToStartWithTooShortSecret() {
        runner.withSystemProperties("JWT_SECRET=too-short")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void startsWithProvidedSecret() {
        runner.withSystemProperties("JWT_SECRET=unit-test-only-key-that-is-longer-than-32-bytes")
                .run(context -> assertThat(context).hasNotFailed().hasSingleBean(JwtUtil.class));
    }

    @Test
    void codeCarriesNoDefaultSecret() {
        assertThat(new JwtProperties().getSecret()).isNull();
    }

    @Configuration
    @EnableConfigurationProperties
    @Import({JwtProperties.class, JwtUtil.class})
    static class TestConfig {
    }
}
