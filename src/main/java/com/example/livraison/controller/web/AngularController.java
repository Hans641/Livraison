package com.example.livraison.controller.web;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
@Profile("angular-ui & !legacy-ui")
public class AngularController {

    @GetMapping({
            "/app", "/app/", "/app/connexion", "/app/dashboard",
            "/app/commandes", "/app/commandes/nouvelle", "/app/commandes/{id:[0-9]+}",
            "/app/commandes/{id:[0-9]+}/modifier", "/app/suivi", "/app/suivi/{id:[0-9]+}", "/app/clients", "/app/clients/nouveau", "/app/clients/{id:[0-9]+}", "/app/clients/{id:[0-9]+}/modifier",
            "/app/livreurs", "/app/livreurs/nouveau", "/app/livreurs/{id:[0-9]+}", "/app/livreurs/{id:[0-9]+}/modifier",
            "/app/incidents", "/app/incidents/nouveau", "/app/incidents/{id:[0-9]+}", "/app/statistiques", "/app/acces-refuse"
    })
    public String angular() {
        return "forward:/app/index.html";
    }
}
