package com.example.livraison.security;

import org.springframework.security.core.context.SecurityContextHolder;

public final class AccessPolicy {
    public static final String[] MANAGEMENT = {"ADMIN", "MANAGER"};
    public static final String[] OPERATIONS = {"ADMIN", "MANAGER", "OPERATOR"};

    private AccessPolicy() {}

    public static boolean canReadFinancials() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_ADMIN")
                        || authority.getAuthority().equals("ROLE_MANAGER"));
    }
}
