package com.example.livraison.config;

import com.example.livraison.security.ApiSecurityErrors;
import com.example.livraison.security.ApiLoginFormFilter;
import com.example.livraison.security.CustomUserDetailsService;
import com.example.livraison.security.LoginAttemptFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.SavedRequestAwareAuthenticationSuccessHandler;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

import java.time.Clock;

import static com.example.livraison.security.AccessPolicy.MANAGEMENT;
import static com.example.livraison.security.AccessPolicy.OPERATIONS;
import static jakarta.servlet.http.HttpServletResponse.SC_NO_CONTENT;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    DaoAuthenticationProvider authenticationProvider(CustomUserDetailsService users, PasswordEncoder passwords) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(users);
        provider.setPasswordEncoder(passwords);
        return provider;
    }

    @Bean
    LoginAttemptFilter.Limiter loginLimiter() {
        return new LoginAttemptFilter.Limiter(Clock.systemUTC());
    }

    @Bean
    @Order(1)
    SecurityFilterChain apiFilterChain(HttpSecurity http, DaoAuthenticationProvider provider,
                                       LoginAttemptFilter.Limiter limiter,
                                       @Value("${server.servlet.session.cookie.secure:false}") boolean secureCookies)
            throws Exception {
        var csrfCookies = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfCookies.setCookieCustomizer(cookie -> {
            cookie.path("/").sameSite("Lax");
            if (secureCookies) cookie.secure(true);
        });

        http.securityMatcher("/api/**")
                .authenticationProvider(provider)
                .headers(headers -> headers.referrerPolicy(policy -> policy.policy(ReferrerPolicy.NO_REFERRER)))
                .csrf(csrf -> csrf.spa().csrfTokenRepository(csrfCookies))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                        .sessionFixation(fixation -> fixation.changeSessionId()))
                .requestCache(cache -> cache.disable())
                .addFilterBefore(new ApiLoginFormFilter(), UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(new LoginAttemptFilter("/api/auth/login", true, limiter), ApiLoginFormFilter.class)
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint((request, response, failure) ->
                                ApiSecurityErrors.SESSION_REQUIRED.write(response))
                        .accessDeniedHandler((request, response, failure) ->
                                (failure instanceof CsrfException ? ApiSecurityErrors.CSRF_REJECTED
                                        : ApiSecurityErrors.ACCESS_DENIED).write(response)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/api/auth/csrf").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/auth/me").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/statistics/deliveries", "/api/statistics/revenue", "/api/statistics/analytics", "/api/statistics/analytics/export")
                        .hasAnyRole(MANAGEMENT)
                        .requestMatchers(HttpMethod.GET, "/api/dashboard/activity", "/api/dashboard/pulse", "/api/orders", "/api/orders/delayed", "/api/orders/summary", "/api/orders/{id}",
                                "/api/orders/{id}/tracking", "/api/orders/{id}/assignment-candidates", "/api/orders/{id}/incidents", "/api/clients", "/api/clients/{id}",
                                "/api/clients/summary", "/api/clients/{id}/metrics", "/api/clients/{id}/orders",
                                "/api/deliverers", "/api/deliverers/available", "/api/deliverers/summary", "/api/deliverers/{id}",
                                "/api/deliverers/{id}/orders", "/api/deliverers/{id}/performance", "/api/incidents", "/api/incidents/summary", "/api/incidents/{id}")
                        .hasAnyRole(OPERATIONS)
                        .requestMatchers(HttpMethod.POST, "/api/incidents/search", "/api/clients/search", "/api/orders/{id}/assign", "/api/orders/{id}/pickup",
                                "/api/orders/{id}/start", "/api/orders/{id}/deliver", "/api/orders/{id}/cancel",
                                "/api/orders/{id}/incidents").hasAnyRole(OPERATIONS)
                        .requestMatchers(HttpMethod.POST, "/api/orders", "/api/orders/estimate", "/api/orders/{id}/fail",
                                "/api/orders/{id}/return", "/api/clients", "/api/deliverers").hasAnyRole(MANAGEMENT)
                        .requestMatchers(HttpMethod.PUT, "/api/orders/{id}", "/api/clients/{id}",
                                "/api/deliverers/{id}", "/api/incidents/{id}/resolve").hasAnyRole(MANAGEMENT)
                        .requestMatchers(HttpMethod.DELETE, "/api/clients/{id}", "/api/deliverers/{id}")
                        .hasAnyRole(MANAGEMENT)
                        .anyRequest().denyAll())
                .formLogin(form -> form.loginProcessingUrl("/api/auth/login")
                        .successHandler((request, response, authentication) -> {
                            LoginAttemptFilter.authenticated(request);
                            response.setStatus(SC_NO_CONTENT);
                        })
                        .failureHandler((request, response, failure) ->
                                (failure instanceof InternalAuthenticationServiceException
                                        ? ApiSecurityErrors.AUTH_UNAVAILABLE : ApiSecurityErrors.INVALID_CREDENTIALS)
                                        .write(response)))
                .logout(logout -> logout.logoutUrl("/api/auth/logout").deleteCookies("JSESSIONID")
                        .logoutSuccessHandler((request, response, authentication) -> response.setStatus(SC_NO_CONTENT)));
        return http.build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain webFilterChain(HttpSecurity http, DaoAuthenticationProvider provider, LoginAttemptFilter.Limiter limiter) throws Exception {
        var loginSuccess = new SavedRequestAwareAuthenticationSuccessHandler();
        loginSuccess.setDefaultTargetUrl("/dashboard");
        loginSuccess.setAlwaysUseDefaultTargetUrl(true);
        http.authenticationProvider(provider)
                .addFilterBefore(new LoginAttemptFilter("/login", false, limiter), UsernamePasswordAuthenticationFilter.class)
                .headers(headers -> headers.referrerPolicy(policy -> policy.policy(ReferrerPolicy.NO_REFERRER)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/app", "/app/**", "/css/**", "/js/**", "/webjars/**", "/login")
                        .permitAll()
                        .requestMatchers(HttpMethod.GET, "/", "/dashboard").authenticated()
                        .requestMatchers(HttpMethod.GET, "/commandes/nouvelle", "/livreurs/**", "/statistiques")
                        .hasAnyRole(MANAGEMENT)
                        .requestMatchers(HttpMethod.GET, "/commandes", "/commandes/{id}", "/incidents")
                        .hasAnyRole(OPERATIONS)
                        .requestMatchers(HttpMethod.POST, "/commandes/{id}/assigner", "/commandes/{id}/pickup",
                                "/commandes/{id}/transit", "/commandes/{id}/livrer", "/commandes/{id}/annuler",
                                "/commandes/{id}/incident").hasAnyRole(OPERATIONS)
                        .requestMatchers(HttpMethod.POST, "/commandes", "/livreurs", "/livreurs/{id}",
                                "/livreurs/{id}/supprimer", "/incidents/{id}/resoudre").hasAnyRole(MANAGEMENT)
                        .anyRequest().denyAll())
                .formLogin(form -> form.loginPage("/login")
                        .successHandler((request, response, authentication) -> {
                            LoginAttemptFilter.authenticated(request);
                            loginSuccess.onAuthenticationSuccess(request, response, authentication);
                        }).permitAll())
                .logout(logout -> logout.deleteCookies("JSESSIONID", "XSRF-TOKEN")
                        .logoutSuccessUrl("/login?logout"));
        return http.build();
    }
}
