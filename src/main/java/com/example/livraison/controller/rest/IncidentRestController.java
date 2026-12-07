package com.example.livraison.controller.rest;

import com.example.livraison.dto.response.IncidentResponse;
import com.example.livraison.dto.response.IncidentSummary;
import com.example.livraison.dto.request.IncidentSearch;
import com.example.livraison.exception.InvalidOperationException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import java.util.Set;
import com.example.livraison.service.IncidentService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/incidents")
@RequiredArgsConstructor
public class IncidentRestController {

    private final IncidentService incidentService;

    @GetMapping
    public Page<IncidentResponse> lister(@PageableDefault(size = 10) Pageable pageable) {
        return incidentService.lister(validated(pageable));
    }

    @PostMapping("/search")
    public Page<IncidentResponse> search(@Valid @RequestBody IncidentSearch criteria,
                                        @PageableDefault(size = 10) Pageable pageable) {
        return incidentService.search(criteria, validated(pageable));
    }

    @GetMapping("/summary")
    public IncidentSummary summary() { return incidentService.summary(); }

    @GetMapping("/{id}")
    public IncidentResponse get(@PathVariable Long id) { return incidentService.get(id); }

    public record Resolution(@NotBlank @Size(max = 255) String resolution) {}

    @PutMapping(path = "/{id}/resolve", consumes = "application/json", params = "!resolution")
    public IncidentResponse resolveOpen(@PathVariable Long id, @Valid @RequestBody Resolution body) {
        return incidentService.resolveOpen(id, body.resolution());
    }

    private Pageable validated(Pageable page) {
        var sort = page.getSort();
        var fields = Set.of("id", "date", "type");
        if (page.getPageSize() > 100 || page.getPageNumber() > 100_000
                || sort.stream().anyMatch(order -> !fields.contains(order.getProperty()))) {
            throw new InvalidOperationException("Tri ou pagination invalide.");
        }
        if (sort.isUnsorted()) sort = Sort.by(Sort.Direction.DESC, "date");
        if (sort.getOrderFor("id") == null) sort = sort.and(Sort.by(Sort.Direction.DESC, "id"));
        return PageRequest.of(page.getPageNumber(), page.getPageSize(), sort);
    }

    @PutMapping(path = "/{id}/resolve", params = "resolution")
    public IncidentResponse resoudre(@PathVariable Long id, @RequestParam String resolution) {
        return incidentService.resoudre(id, resolution);
    }
}
