package com.example.livraison.controller.rest;

import com.example.livraison.entity.enums.Role;
import com.example.livraison.security.SecurityUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthRestController {

    @GetMapping("/csrf")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void csrf() {
        // Spring Security's SPA CSRF handler materializes the token and writes its cookie.
    }

    @GetMapping("/me")
    public CurrentUser me(@AuthenticationPrincipal SecurityUser user) {
        return new CurrentUser(user.getId(), user.getUsername(), user.getRole());
    }

    public record CurrentUser(Long id, String username, Role role) {}
}
