package dev.viths.bodega;

import java.io.Serializable;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

@Configuration
class Security {
    enum Role { OPERATOR, SUPERVISOR, AUDITOR }
    enum Company { ANDES, COSTA }
    record Actor(UUID workspace, Company company, Role role) implements Serializable {
        String name() { return company.name().toLowerCase(java.util.Locale.ROOT) + "/" + role.name().toLowerCase(java.util.Locale.ROOT); }
    }

    @Bean
    HttpSessionSecurityContextRepository contexts() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    SecurityFilterChain filter(HttpSecurity http, HttpSessionSecurityContextRepository contexts) throws Exception {
        return http
            .securityContext(context -> context.securityContextRepository(contexts))
            .authorizeHttpRequests(auth -> auth
                .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/", "/index.html", "/style.css", "/app.js", "/viths-emblem.svg", "/health", "/api/csrf", "/openapi.yaml").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/demo/session").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/adjustments").hasRole("OPERATOR")
                .requestMatchers(HttpMethod.POST, "/api/adjustments/*/approve").hasRole("SUPERVISOR")
                .requestMatchers(HttpMethod.GET, "/api/inventory", "/api/adjustments", "/api/adjustments/*").authenticated()
                .anyRequest().denyAll())
            .exceptionHandling(errors -> errors.authenticationEntryPoint((request, response, error) -> response.sendError(401)))
            .headers(headers -> headers
                .contentSecurityPolicy(csp -> csp.policyDirectives("default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"))
                .referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.NO_REFERRER)))
            .build();
    }
}
