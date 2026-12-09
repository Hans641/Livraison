package com.example.livraison.controller.web;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.servlet.view.RedirectView;

@Controller
@Profile("angular-ui")
class AngularNavigationRedirects {

    @GetMapping({"/", "/login"})
    RedirectView entry(HttpServletRequest request) {
        return new RedirectView(request.getRequestURI().substring(request.getContextPath().length()).equals("/login") ? "/app/connexion" : "/app/", true);
    }

    @GetMapping({
            "/dashboard", "/commandes", "/commandes/nouvelle", "/commandes/{id:[0-9]+}",
            "/livreurs", "/livreurs/nouveau", "/livreurs/{id:[0-9]+}/modifier", "/incidents", "/statistiques"
    })
    RedirectView navigation(HttpServletRequest request) {
        var redirect = new RedirectView("/app" + request.getRequestURI().substring(request.getContextPath().length()), true);
        redirect.setPropagateQueryParams(true);
        return redirect;
    }
}
