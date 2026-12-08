package com.example.livraison.security;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertEquals;

class LoginAttemptLimiterTests {
    @Test
    void ipLimitSpansAccountsAndExpires() {
        var clock = new TestClock();
        var limiter = new LoginAttemptFilter.Limiter(clock);

        for (int attempt = 0; attempt < 30; attempt++) {
            assertEquals(0, limiter.reserve("192.0.2.1", "test-" + attempt).retryAfter());
        }
        assertEquals(60, limiter.reserve("192.0.2.1", "another").retryAfter());
        assertEquals(0, limiter.reserve("192.0.2.2", "another").retryAfter());
        clock.now = clock.now.plusSeconds(60);
        assertEquals(0, limiter.reserve("192.0.2.1", "another").retryAfter());
    }

    private static final class TestClock extends Clock {
        private Instant now = Instant.EPOCH;

        @Override public Instant instant() { return now; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(now, zone); }
    }
}
