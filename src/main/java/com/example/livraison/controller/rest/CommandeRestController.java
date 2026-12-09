package com.example.livraison.controller.rest;

import com.example.livraison.dto.request.AssignRequest;
import com.example.livraison.dto.request.CreateCommandeRequest;
import com.example.livraison.dto.request.IncidentRequest;
import com.example.livraison.dto.request.OrderEstimateRequest;
import com.example.livraison.dto.request.PreuveLivraisonRequest;
import com.example.livraison.dto.request.UpdateCommandeRequest;
import com.example.livraison.dto.response.AssignmentCandidate;
import com.example.livraison.dto.response.CommandeResponse;
import com.example.livraison.dto.response.OrderSummary;
import com.example.livraison.dto.response.IncidentResponse;
import com.example.livraison.dto.response.PreuveLivraisonResponse;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.security.AccessPolicy;
import com.example.livraison.service.CommandeService;
import com.example.livraison.service.IncidentService;
import com.example.livraison.service.OrderQueryService;
import com.example.livraison.util.PrixCalculator;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

/**
 * API REST pour la gestion des commandes de livraison.
 * Suit exactement les endpoints attendus par le cahier des charges (Projet 5).
 */
@RestController
@RequestMapping("/api/orders")
@RequiredArgsConstructor
public class CommandeRestController {

    private static final Set<String> OPERATIONAL_SORT_FIELDS =
            Set.of("id", "numero", "statut", "zone", "priorite", "datePrevue", "dateCreation");

    private final CommandeService commandeService;
    private final IncidentService incidentService;
    private final OrderQueryService orderQueries;
    private final PrixCalculator prixCalculator;

    public record EstimateResponse(double estimation) {}

    @PostMapping("/estimate")
    public EstimateResponse estimate(@Valid @RequestBody OrderEstimateRequest request) {
        return new EstimateResponse(prixCalculator.calculer(
                request.distance(), request.poids(), request.volume(), request.priorite()));
    }

    @PostMapping
    public ResponseEntity<CommandeResponse> creer(@Valid @RequestBody CreateCommandeRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(commandeService.creer(req));
    }

    @GetMapping
    public Page<CommandeResponse> lister(
            @RequestParam(required = false) StatutCommande status,
            @RequestParam(required = false) String zone,
            @RequestParam(required = false) String reference,
            @RequestParam(required = false) PrioriteCommande priority,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate plannedFrom,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate plannedTo,
            @RequestParam(defaultValue = "false") boolean delayed,
            @PageableDefault(size = 10, sort = {"datePrevue", "id"}, direction = Sort.Direction.DESC) Pageable pageable) {
        boolean financials = AccessPolicy.canReadFinancials();
        if (pageable.getPageSize() > 100 || pageable.getPageNumber() > 100_000) {
            throw new InvalidOperationException("La pagination dépasse les limites autorisées.");
        }
        Sort sort = pageable.getSort();
        if (sort.stream().anyMatch(order -> !OPERATIONAL_SORT_FIELDS.contains(order.getProperty())
                && !(financials && order.getProperty().equals("prix")))) {
            throw new InvalidOperationException("Ce critère de tri n’est pas disponible.");
        }
        if (sort.getOrderFor("id") == null) sort = sort.and(Sort.by(Sort.Direction.DESC, "id"));
        var stablePage = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), sort);
        return orderQueries.list(status, zone, reference, priority, plannedFrom, plannedTo, delayed ? LocalDateTime.now() : null, stablePage);
    }

    @GetMapping("/summary")
    public OrderSummary summary() {
        return orderQueries.summary();
    }

    @GetMapping("/{id}")
    public CommandeResponse obtenir(@PathVariable Long id) {
        return commandeService.obtenir(id);
    }

    @PutMapping("/{id}")
    public CommandeResponse modifier(@PathVariable Long id, @Valid @RequestBody UpdateCommandeRequest req) {
        return commandeService.modifier(id, req);
    }

    @GetMapping("/{id}/assignment-candidates")
    public Page<AssignmentCandidate> candidates(@PathVariable Long id,
                                               @RequestParam(defaultValue = "") String recherche,
                                               @PageableDefault(size = 5) Pageable pageable) {
        if (recherche.length() > 100 || pageable.getPageSize() > 50 || pageable.getPageNumber() > 100_000) {
            throw new InvalidOperationException("Paramètres de recherche des livreurs invalides.");
        }
        var page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by("nom", "id"));
        return commandeService.candidatsAttribution(id, recherche.strip(), page);
    }

    @GetMapping("/{id}/incidents")
    public Page<IncidentResponse> orderIncidents(@PathVariable Long id, @PageableDefault(size = 5) Pageable pageable) {
        if (pageable.getPageSize() > 50 || pageable.getPageNumber() > 100_000) {
            throw new InvalidOperationException("La pagination dépasse les limites autorisées.");
        }
        var page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by(Sort.Direction.DESC, "date", "id"));
        return incidentService.listerPourCommande(id, page);
    }

    @PostMapping("/{id}/assign")
    public CommandeResponse assigner(@PathVariable Long id, @RequestBody(required = false) AssignRequest req) {
        Long livreurId = req != null ? req.getLivreurId() : null;
        return commandeService.assigner(id, livreurId);
    }

    @PostMapping("/{id}/pickup")
    public CommandeResponse priseEnCharge(@PathVariable Long id) {
        return commandeService.priseEnCharge(id);
    }

    @PostMapping("/{id}/start")
    public CommandeResponse demarrer(@PathVariable Long id) {
        return commandeService.demarrerTransit(id);
    }

    @PostMapping("/{id}/deliver")
    public PreuveLivraisonResponse livrer(@PathVariable Long id, @Valid @RequestBody PreuveLivraisonRequest req) {
        return commandeService.livrer(id, req);
    }

    @PostMapping("/{id}/cancel")
    public CommandeResponse annuler(@PathVariable Long id) {
        return commandeService.annuler(id);
    }

    @PostMapping("/{id}/incidents")
    public ResponseEntity<IncidentResponse> signalerIncident(@PathVariable Long id, @Valid @RequestBody IncidentRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(incidentService.signaler(id, req));
    }

    @GetMapping("/{id}/tracking")
    public CommandeResponse suivi(@PathVariable Long id) {
        return commandeService.obtenir(id);
    }

    @GetMapping("/delayed")
    public List<CommandeResponse> enRetard() {
        return commandeService.listerEnRetard();
    }

    // Endpoints complementaires au workflow (echec de livraison / retour)
    @PostMapping("/{id}/fail")
    public CommandeResponse echec(@PathVariable Long id, @RequestParam(required = false) String motif) {
        return commandeService.echecLivraison(id, motif);
    }

    @PostMapping("/{id}/return")
    public CommandeResponse retourner(@PathVariable Long id) {
        return commandeService.retourner(id);
    }
}
