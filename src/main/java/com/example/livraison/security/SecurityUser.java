package com.example.livraison.security;

import com.example.livraison.entity.Utilisateur;
import com.example.livraison.entity.enums.Role;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.io.Serial;
import java.util.Collection;
import java.util.List;

public final class SecurityUser implements UserDetails, CredentialsContainer {

    @Serial
    private static final long serialVersionUID = 1L;

    private final Long id;
    private final String username;
    private final Role role;
    private final boolean enabled;
    private transient String password;

    public SecurityUser(Utilisateur utilisateur) {
        id = utilisateur.getId();
        username = utilisateur.getUsername();
        role = utilisateur.getRole();
        enabled = utilisateur.isActif();
        password = utilisateur.getPassword();
    }

    public Long getId() { return id; }
    public Role getRole() { return role; }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public String getPassword() { return password; }

    @Override
    public String getUsername() { return username; }

    @Override
    public boolean isEnabled() { return enabled; }

    @Override
    public void eraseCredentials() { password = null; }
}
