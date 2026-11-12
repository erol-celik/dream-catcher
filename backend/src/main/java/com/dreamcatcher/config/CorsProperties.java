package com.dreamcatcher.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * Origins allowed to call the API: the Vite dev server and the Capacitor WebView.
 */
@Configuration
@ConfigurationProperties(prefix = "app.cors")
@Data
public class CorsProperties {

    private List<String> allowedOrigins = List.of(
            "http://localhost:5173",
            "http://localhost:5174",
            "http://localhost",
            "https://localhost",
            "capacitor://localhost"
    );

}
