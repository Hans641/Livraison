package com.example.livraison.service;

import com.example.livraison.dto.response.CommandeResponse;
import com.example.livraison.dto.response.OrderSummary;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.enums.PrioriteCommande;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.mapper.CommandeMapper;
import com.example.livraison.repository.CommandeRepository;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Locale;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class OrderQueryService {
    private final CommandeRepository orders;
    private final CommandeMapper mapper;
    private final com.example.livraison.repository.IncidentRepository incidents;

    public Page<CommandeResponse> list(StatutCommande status, String zone, String reference, PrioriteCommande priority,
                                       LocalDate plannedFrom, LocalDate plannedTo, Pageable pageable) {
        return list(status, zone, reference, priority, plannedFrom, plannedTo, null, pageable);
    }

    public Page<CommandeResponse> list(StatutCommande status, String zone, String reference, PrioriteCommande priority,
                                       LocalDate plannedFrom, LocalDate plannedTo, LocalDateTime delayedBefore, Pageable pageable) {
        if (reference != null && !reference.matches("[A-Za-z0-9-]{1,64}")) {
            throw new InvalidOperationException("La référence accepte jusqu’à 64 lettres, chiffres ou tirets.");
        }
        if (plannedTo != null && (plannedTo.equals(LocalDate.MAX)
                || plannedFrom != null && plannedTo.isBefore(plannedFrom))) {
            throw new InvalidOperationException("La période de livraison prévue est invalide.");
        }

        Specification<Commande> spec = (root, query, cb) -> {
            // La requête de comptage ne doit pas porter les fetch joins de la page.
            if (query.getResultType() == Commande.class) {
                root.fetch("client", JoinType.INNER);
                root.fetch("livreur", JoinType.LEFT);
            }
            var filters = new ArrayList<Predicate>();
            if (delayedBefore != null) {
                filters.add(root.get("statut").in(StatutCommande.A_SUIVRE));
                filters.add(cb.lessThan(root.get("datePrevue"), delayedBefore));
            }
            if (status != null) filters.add(cb.equal(root.get("statut"), status));
            if (zone != null && !zone.isBlank()) {
                filters.add(cb.equal(cb.lower(root.get("zone")), zone.toLowerCase(Locale.ROOT)));
            }
            if (reference != null) {
                filters.add(cb.like(cb.upper(root.get("numero")), "%" + reference.toUpperCase(Locale.ROOT) + "%"));
            }
            if (priority != null) filters.add(cb.equal(root.get("priorite"), priority));
            if (plannedFrom != null) filters.add(cb.greaterThanOrEqualTo(root.get("datePrevue"), plannedFrom.atStartOfDay()));
            if (plannedTo != null) filters.add(cb.lessThan(root.get("datePrevue"), plannedTo.plusDays(1).atStartOfDay()));
            return cb.and(filters.toArray(Predicate[]::new));
        };
        var page = orders.findAll(spec, pageable);
        var ids = page.getContent().stream().map(Commande::getId).toList();
        var flagged = ids.isEmpty() ? java.util.Set.<Long>of() : new java.util.HashSet<>(incidents.openOrderIds(ids));
        return page.map(order -> {
            var dto = mapper.toResponse(order);
            dto.setHasOpenIncidents(flagged.contains(order.getId()));
            return dto;
        });
    }

    public Page<CommandeResponse> forClient(Long id, StatutCommande status, LocalDate from, LocalDate to, Pageable page) {
        if (to != null && (to.equals(LocalDate.MAX) || from != null && to.isBefore(from))) {
            throw new InvalidOperationException("La période de création des commandes est invalide.");
        }
        Specification<Commande> spec = (root, query, cb) -> {
            if (query.getResultType() == Commande.class) {
                root.fetch("client", JoinType.INNER);
                root.fetch("livreur", JoinType.LEFT);
            }
            var filters = new ArrayList<Predicate>();
            filters.add(cb.equal(root.get("client").get("id"), id));
            if (status != null) filters.add(cb.equal(root.get("statut"), status));
            if (from != null) filters.add(cb.greaterThanOrEqualTo(root.get("dateCreation"), from.atStartOfDay()));
            if (to != null) filters.add(cb.lessThan(root.get("dateCreation"), to.plusDays(1).atStartOfDay()));
            return cb.and(filters.toArray(Predicate[]::new));
        };
        return orders.findAll(spec, page).map(mapper::toResponse);
    }

    public Page<CommandeResponse> forDeliverer(Long id, boolean active, StatutCommande status,
                                              LocalDate from, LocalDate to, Pageable pageable) {
        if (to != null && (to.equals(LocalDate.MAX) || from != null && to.isBefore(from))) {
            throw new InvalidOperationException("La période de livraison effective est invalide.");
        }
        var operational = java.util.List.of(StatutCommande.ASSIGNEE, StatutCommande.PRISE_EN_CHARGE, StatutCommande.EN_TRANSIT);
        Specification<Commande> spec = (root, query, cb) -> {
            if (query.getResultType() == Commande.class) {
                root.fetch("client", JoinType.INNER);
                root.fetch("livreur", JoinType.INNER);
            }
            var filters = new ArrayList<Predicate>();
            filters.add(cb.equal(root.get("livreur").get("id"), id));
            var inProgress = root.get("statut").in(operational);
            filters.add(active ? inProgress : cb.not(inProgress));
            if (status != null) filters.add(cb.equal(root.get("statut"), status));
            if (from != null) filters.add(cb.greaterThanOrEqualTo(root.get("dateLivraisonEffective"), from.atStartOfDay()));
            if (to != null) filters.add(cb.lessThan(root.get("dateLivraisonEffective"), to.plusDays(1).atStartOfDay()));
            return cb.and(filters.toArray(Predicate[]::new));
        };
        return orders.findAll(spec, pageable).map(mapper::toResponse);
    }

    public OrderSummary summary() {
        long total = 0;
        long pending = 0;
        long delivered = 0;
        long assigned = 0;
        long moving = 0;
        for (var count : orders.countGroupedByStatus()) {
            total += count.getTotal();
            switch (count.getStatus()) {
                case CREEE -> pending += count.getTotal();
                case ASSIGNEE -> assigned += count.getTotal();
                case PRISE_EN_CHARGE, EN_TRANSIT -> moving += count.getTotal();
                case LIVREE -> delivered += count.getTotal();
                default -> { }
            }
        }
        return new OrderSummary(total, pending, assigned + moving, delivered, assigned, moving);
    }
}
