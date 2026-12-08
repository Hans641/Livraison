package com.example.livraison.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpMethod;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Clock;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public final class LoginAttemptFilter extends OncePerRequestFilter {
    private static final String RESERVATION = LoginAttemptFilter.class.getName() + ".reservation";
    private final RequestMatcher login;
    private final boolean api;
    private final Limiter limiter;

    public LoginAttemptFilter(String path, boolean api, Limiter limiter) {
        this.login = PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.POST, path);
        this.api = api;
        this.limiter = limiter;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !login.matches(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        var admission = limiter.reserve(request.getRemoteAddr(), request.getParameter("username"));
        if (admission.retryAfter() == 0) {
            request.setAttribute(RESERVATION, admission);
            chain.doFilter(request, response);
            return;
        }
        response.setHeader("Retry-After", Long.toString(admission.retryAfter()));
        if (api) {
            ApiSecurityErrors.LOGIN_THROTTLED.write(response);
        } else {
            response.setStatus(429);
            response.setContentType("text/plain;charset=UTF-8");
            response.getWriter().write("Trop de tentatives de connexion. Réessayez dans quelques instants.");
        }
    }

    public static void authenticated(HttpServletRequest request) {
        if (request.getAttribute(RESERVATION) instanceof Admission admission) {
            request.removeAttribute(RESERVATION);
            admission.limiter().release(admission);
        }
    }

    record Admission(Limiter limiter, String address, String account, long window, long retryAfter) {}

    public static final class Limiter {
        private static final long WINDOW_SECONDS = 60;
        private static final int MAX_KEYS = 4096;
        private final Map<String, Integer> addresses = new HashMap<>();
        private final Map<String, Integer> accounts = new HashMap<>();
        private final Clock clock;
        private long window = Long.MIN_VALUE;

        public Limiter(Clock clock) {
            this.clock = clock;
        }

        synchronized Admission reserve(String address, String username) {
            long now = clock.instant().getEpochSecond();
            long currentWindow = Math.floorDiv(now, WINDOW_SECONDS);
            if (currentWindow != window) {
                addresses.clear();
                accounts.clear();
                window = currentWindow;
            }
            String account = username == null ? "" : username.strip().toLowerCase(Locale.ROOT);
            if (account.length() > 255) account = "";
            if (!available(addresses, address, 30) || !available(accounts, account, 10)) {
                return new Admission(this, address, account, window, WINDOW_SECONDS - Math.floorMod(now, WINDOW_SECONDS));
            }
            addresses.merge(address, 1, Integer::sum);
            accounts.merge(account, 1, Integer::sum);
            return new Admission(this, address, account, window, 0);
        }

        private synchronized void release(Admission admission) {
            if (window != admission.window()) return;
            addresses.computeIfPresent(admission.address(), (key, count) -> count == 1 ? null : count - 1);
            accounts.computeIfPresent(admission.account(), (key, count) -> count == 1 ? null : count - 1);
        }

        private boolean available(Map<String, Integer> counters, String key, int limit) {
            Integer count = counters.get(key);
            return count == null ? counters.size() < MAX_KEYS : count < limit;
        }
    }
}
