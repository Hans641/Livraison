package com.example.livraison.controller.rest;

import com.example.livraison.dto.request.ClientRequest;
import com.example.livraison.dto.request.ClientSearchRequest;
import com.example.livraison.dto.response.ClientMetrics;
import com.example.livraison.dto.response.ClientSummary;
import com.example.livraison.dto.response.CommandeResponse;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.service.OrderQueryService;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import java.util.Set;
import com.example.livraison.dto.response.ClientResponse;
import com.example.livraison.service.ClientService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/clients")
@RequiredArgsConstructor
public class ClientRestController {

    private final ClientService clientService;
    private final OrderQueryService orders;

    private static final Set<String> CLIENT_SORT = Set.of("nom", "id");
    private static final Set<String> ORDER_SORT = Set.of("numero", "dateCreation", "statut", "id");

    @PostMapping
    public ResponseEntity<ClientResponse> creer(@Valid @RequestBody ClientRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(clientService.creer(req));
    }

    @GetMapping
    public Page<ClientResponse> lister(@RequestParam(required = false) String recherche,
                                        @PageableDefault(size = 10) Pageable pageable) {
        return clientService.lister(recherche, validated(pageable, CLIENT_SORT));
    }

    @PostMapping("/search")
    public Page<ClientResponse> search(@Valid @RequestBody ClientSearchRequest criteria,
                                      @PageableDefault(size = 10, sort = "nom") Pageable pageable) {
        return clientService.rechercher(criteria, validated(pageable, CLIENT_SORT));
    }

    @GetMapping("/summary")
    public ClientSummary summary() {
        return clientService.summary();
    }

    @GetMapping("/{id}/metrics")
    public ClientMetrics metrics(@PathVariable Long id) {
        return clientService.metrics(id);
    }

    @GetMapping("/{id}/orders")
    public Page<CommandeResponse> history(@PathVariable Long id, @RequestParam(required = false) StatutCommande status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @PageableDefault(size = 10, sort = "dateCreation", direction = Sort.Direction.DESC) Pageable pageable) {
        clientService.obtenir(id);
        return orders.forClient(id, status, from, to, validated(pageable, ORDER_SORT));
    }

    private Pageable validated(Pageable page, Set<String> fields) {
        var sort = page.getSort();
        if (page.getPageSize() > 100 || page.getPageNumber() > 100_000
                || sort.stream().anyMatch(order -> !fields.contains(order.getProperty()))) {
            throw new InvalidOperationException("Tri ou pagination invalide.");
        }
        if (sort.getOrderFor("id") == null) sort = sort.and(Sort.by("id"));
        return PageRequest.of(page.getPageNumber(), page.getPageSize(), sort);
    }

    @GetMapping("/{id}")
    public ClientResponse obtenir(@PathVariable Long id) {
        return clientService.obtenir(id);
    }

    @PutMapping("/{id}")
    public ClientResponse modifier(@PathVariable Long id, @Valid @RequestBody ClientRequest req) {
        return clientService.modifier(id, req);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        clientService.supprimer(id);
        return ResponseEntity.noContent().build();
    }
}
