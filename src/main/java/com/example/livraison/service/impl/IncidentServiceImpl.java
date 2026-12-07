package com.example.livraison.service.impl;

import com.example.livraison.dto.request.IncidentRequest;
import com.example.livraison.dto.request.IncidentSearch;
import com.example.livraison.dto.response.IncidentSummary;
import com.example.livraison.entity.enums.TypeIncident;
import com.example.livraison.exception.ConflictException;
import com.example.livraison.exception.InvalidOperationException;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.Locale;
import com.example.livraison.dto.response.IncidentResponse;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.Incident;
import com.example.livraison.exception.ResourceNotFoundException;
import com.example.livraison.mapper.IncidentMapper;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.service.IncidentService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class IncidentServiceImpl implements IncidentService {

    private final IncidentRepository incidentRepository;
    private final CommandeRepository commandeRepository;
    private final IncidentMapper incidentMapper;

    @Override
    @Transactional
    public IncidentResponse signaler(Long commandeId, IncidentRequest req) {
        Commande commande = commandeRepository.findById(commandeId)
                .orElseThrow(() -> new ResourceNotFoundException("Commande introuvable : id=" + commandeId));

        Incident incident = Incident.builder()
                .type(req.getType())
                .date(LocalDateTime.now())
                .description(req.getDescription())
                .commande(commande)
                .livreur(commande.getLivreur())
                .resolution(req.getResolution())
                .build();

        return incidentMapper.toResponse(incidentRepository.save(incident));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<IncidentResponse> lister(Pageable pageable) {
        return search(new IncidentSearch(null, null, null, null, null, null, null, null), pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<IncidentResponse> search(IncidentSearch search, Pageable pageable) {
        if (search.to() != null && (search.to().equals(java.time.LocalDate.MAX)
                || search.from() != null && search.from().isAfter(search.to()))) {
            throw new InvalidOperationException("La période de signalement est invalide.");
        }
        Specification<Incident> filters = (root, query, cb) -> {
            if (query.getResultType() == Incident.class) {
                root.fetch("commande", JoinType.INNER);
                root.fetch("livreur", JoinType.LEFT);
            }
            var matches = new ArrayList<Predicate>();
            if (search.type() != null) matches.add(cb.equal(root.get("type"), search.type()));
            if (search.orderId() != null) matches.add(cb.equal(root.get("commande").get("id"), search.orderId()));
            if (search.clientId() != null) matches.add(cb.equal(root.get("commande").get("client").get("id"), search.clientId()));
            if (search.delivererId() != null) matches.add(cb.equal(root.get("livreur").get("id"), search.delivererId()));
            if (search.from() != null) matches.add(cb.greaterThanOrEqualTo(root.get("date"), search.from().atStartOfDay()));
            if (search.to() != null) matches.add(cb.lessThan(root.get("date"), search.to().plusDays(1).atStartOfDay()));
            if (search.resolved() != null) {
                var open = cb.or(cb.isNull(root.get("resolution")), cb.equal(cb.trim(root.get("resolution")), ""));
                matches.add(search.resolved() ? cb.not(open) : open);
            }
            if (search.reference() != null && !search.reference().isBlank()) {
                String term = search.reference().strip().toLowerCase(Locale.ROOT);
                var reference = cb.gt(cb.locate(cb.lower(root.get("commande").get("numero")), term), 0);
                String digits = term.startsWith("inc-") ? term.substring(4) : term;
                matches.add(digits.matches("[0-9]{1,18}")
                        ? cb.or(reference, cb.equal(root.get("id"), Long.parseLong(digits))) : reference);
            }
            return cb.and(matches.toArray(Predicate[]::new));
        };
        return incidentRepository.findAll(filters, pageable).map(incidentMapper::toResponse);
    }

    @Override
    @Transactional(readOnly = true)
    public IncidentSummary summary() {
        var types = new EnumMap<TypeIncident, Long>(TypeIncident.class);
        incidentRepository.countByType().forEach(row -> types.put(row.getType(), row.getTotal()));
        long total = types.values().stream().mapToLong(Long::longValue).sum();
        long open = incidentRepository.countOpen();
        return new IncidentSummary(total, open, total - open, incidentRepository.countAffectedOrders(), types);
    }

    @Override
    @Transactional(readOnly = true)
    public IncidentResponse get(Long id) {
        return incidentRepository.findOneById(id).map(incidentMapper::toResponse)
                .orElseThrow(() -> new ResourceNotFoundException("Incident introuvable."));
    }

    @Override
    @Transactional
    public IncidentResponse resolveOpen(Long id, String resolution) {
        if (incidentRepository.resolveOpen(id, resolution.strip()) == 0) {
            if (!incidentRepository.existsById(id)) throw new ResourceNotFoundException("Incident introuvable.");
            throw new ConflictException("Cet incident est déjà résolu.");
        }
        return get(id);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<IncidentResponse> listerPourCommande(Long commandeId, Pageable pageable) {
        if (!commandeRepository.existsById(commandeId)) {
            throw new ResourceNotFoundException("Commande introuvable : id=" + commandeId);
        }
        return incidentRepository.findByCommandeId(commandeId, pageable).map(incidentMapper::toResponse);
    }

    @Override
    @Transactional
    public IncidentResponse resoudre(Long incidentId, String resolution) {
        Incident incident = incidentRepository.findById(incidentId)
                .orElseThrow(() -> new ResourceNotFoundException("Incident introuvable : id=" + incidentId));
        incident.setResolution(resolution);
        return incidentMapper.toResponse(incidentRepository.save(incident));
    }
}
