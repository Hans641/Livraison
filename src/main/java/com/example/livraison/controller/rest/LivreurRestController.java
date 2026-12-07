package com.example.livraison.controller.rest;

import com.example.livraison.dto.request.LivreurRequest;
import com.example.livraison.dto.response.LivreurResponse;
import com.example.livraison.dto.response.DelivererSummary;
import com.example.livraison.dto.response.DelivererPerformance;
import com.example.livraison.dto.response.CommandeResponse;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.service.OrderQueryService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

import java.time.LocalDate;
import java.util.Set;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.service.LivreurService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class LivreurRestController {

    private static final Set<String> SORT_FIELDS = Set.of("id", "nom", "statut", "vehicule", "zoneActivite", "capaciteMaximale");

    private final LivreurService livreurService;
    private final OrderQueryService orders;

    @PostMapping("/api/deliverers")
    public ResponseEntity<LivreurResponse> creer(@Valid @RequestBody LivreurRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(livreurService.creer(req));
    }

    @GetMapping("/api/deliverers")
    public Page<LivreurResponse> lister(@RequestParam(required = false) StatutLivreur statut,
                                         @RequestParam(defaultValue = "") String recherche,
                                         @RequestParam(defaultValue = "") String zone,
                                         @RequestParam(defaultValue = "") String vehicule,
                                         @PageableDefault(size = 10, sort = "nom") Pageable pageable) {
        validatePage(pageable);
        if (recherche.length() > 100 || zone.length() > 100 || vehicule.length() > 100
                || pageable.getSort().stream().anyMatch(order -> !SORT_FIELDS.contains(order.getProperty()))) {
            throw new InvalidOperationException("Critères de recherche des livreurs invalides.");
        }
        var sort = pageable.getSort();
        if (sort.getOrderFor("id") == null) sort = sort.and(Sort.by("id"));
        return livreurService.lister(statut, recherche, zone, vehicule,
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort));
    }

    @GetMapping("/api/deliverers/summary")
    public DelivererSummary summary() {
        return livreurService.summary();
    }

    @GetMapping("/api/deliverers/{id}/performance")
    public DelivererPerformance performance(@PathVariable Long id) {
        return livreurService.performance(id);
    }

    @GetMapping("/api/deliverers/{id}/orders")
    public Page<CommandeResponse> assignments(@PathVariable Long id,
            @RequestParam(defaultValue = "true") boolean active,
            @RequestParam(required = false) StatutCommande status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 10) Pageable pageable) {
        validatePage(pageable);
        livreurService.obtenir(id);
        var sort = active ? Sort.by("datePrevue").and(Sort.by("id"))
                : Sort.by(Sort.Direction.DESC, "dateLivraisonEffective", "datePrevue", "id");
        return orders.forDeliverer(id, active, status, from, to,
                PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort));
    }

    private void validatePage(Pageable pageable) {
        if (pageable.getPageNumber() > 100_000 || pageable.getPageSize() > 100) {
            throw new InvalidOperationException("Pagination invalide.");
        }
    }

    @GetMapping("/api/deliverers/available")
    public List<LivreurResponse> disponibles() {
        return livreurService.listerDisponibles();
    }

    @GetMapping("/api/deliverers/{id}")
    public LivreurResponse obtenir(@PathVariable Long id) {
        return livreurService.obtenir(id);
    }

    @PutMapping("/api/deliverers/{id}")
    public LivreurResponse modifier(@PathVariable Long id, @Valid @RequestBody LivreurRequest req) {
        return livreurService.modifier(id, req);
    }

    @DeleteMapping("/api/deliverers/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        livreurService.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}
