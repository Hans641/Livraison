package com.example.livraison.security;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;

import java.io.IOException;

public enum ApiSecurityErrors {
    LOGIN_FORM_REQUIRED(400, "Envoyez les identifiants dans un formulaire URL-encodé."),
    SESSION_REQUIRED(401, "Une connexion est nécessaire."),
    INVALID_CREDENTIALS(401, "Identifiant ou mot de passe incorrect."),
    LOGIN_THROTTLED(429, "Trop de tentatives de connexion. Réessayez dans quelques instants."),
    AUTH_UNAVAILABLE(503, "Le service d’authentification est momentanément indisponible."),
    ACCESS_DENIED(403, "Vous n’avez pas accès à cette action."),
    CSRF_REJECTED(403, "La vérification de sécurité a échoué. Réessayez après actualisation.");

    private final int status;
    private final String message;

    ApiSecurityErrors(int status, String message) {
        this.status = status;
        this.message = message;
    }

    public void write(HttpServletResponse response) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.getWriter().write("{\"code\":\"" + name() + "\",\"message\":\"" + message + "\"}");
    }
}
