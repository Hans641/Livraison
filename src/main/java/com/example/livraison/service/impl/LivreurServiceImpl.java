package com.example.livraison.service.impl;

import com.example.livraison.dto.request.LivreurRequest;
import com.example.livraison.dto.response.LivreurResponse;
import com.example.livraison.dto.response.DelivererSummary;
import com.example.livraison.dto.response.DelivererPerformance;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.exception.BusinessException;
import com.example.livraison.exception.ResourceNotFoundException;
import com.example.livraison.mapper.LivreurMapper;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.LivreurRepository;
import com.example.livraison.service.LivreurService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LivreurServiceImpl implements LivreurService {

    private static final List<StatutCommande> STATUTS_ACTIFS = List.of(
            StatutCommande.ASSIGNEE, StatutCommande.PRISE_EN_CHARGE, StatutCommande.EN_TRANSIT);

    private final LivreurRepository livreurRepository;
    private final CommandeRepository commandeRepository;
    private final IncidentRepository incidentRepository;
    private final LivreurMapper livreurMapper;

    @Override
    @Transactional
    public LivreurResponse creer(LivreurRequest req) {
        Livreur livreur = livreurMapper.toEntity(req);
        return toResponse(livreurRepository.save(livreur));
    }

    @Override
    @Transactional
    public LivreurResponse modifier(Long id, LivreurRequest req) {
        Livreur livreur = trouverPourModification(id);
        if (livreur.getStatut() == StatutLivreur.EN_LIVRAISON && req.getStatut() == StatutLivreur.INDISPONIBLE) {
            throw new BusinessException("Impossible de rendre indisponible un livreur en cours de livraison");
        }
        livreurMapper.updateEntity(livreur, req);
        return toResponse(livreurRepository.save(livreur));
    }

    @Override
    @Transactional(readOnly = true)
    public LivreurResponse obtenir(Long id) {
        return toResponse(trouver(id));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<LivreurResponse> lister(StatutLivreur statut, String recherche, String zone, String vehicule, Pageable pageable) {
        Specification<Livreur> spec = Specification.<Livreur>where((root, query, cb) ->
                statut == null ? cb.conjunction() : cb.equal(root.get("statut"), statut))
                .and(contains("nom", recherche)).and(contains("zoneActivite", zone)).and(contains("vehicule", vehicule));
        var page = livreurRepository.findAll(spec, pageable);
        var counts = counts(page.getContent());
        return page.map(livreur -> livreurMapper.toResponse(livreur, counts.getOrDefault(livreur.getId(), 0)));
    }

    private Specification<Livreur> contains(String field, String text) {
        return (root, query, cb) -> text.isBlank() ? cb.conjunction()
                : cb.gt(cb.locate(cb.lower(root.get(field)), text.strip().toLowerCase(java.util.Locale.ROOT)), 0);
    }

    @Override
    @Transactional(readOnly = true)
    public DelivererSummary summary() {
        var counts = new EnumMap<StatutLivreur, Long>(StatutLivreur.class);
        livreurRepository.countGroupedByStatus().forEach(item -> counts.put(item.getStatus(), item.getTotal()));
        return new DelivererSummary(counts.values().stream().mapToLong(Long::longValue).sum(),
                counts.getOrDefault(StatutLivreur.DISPONIBLE, 0L), counts.getOrDefault(StatutLivreur.EN_LIVRAISON, 0L),
                counts.getOrDefault(StatutLivreur.INDISPONIBLE, 0L), counts.getOrDefault(StatutLivreur.PAUSE, 0L));
    }

    @Override
    @Transactional(readOnly = true)
    public DelivererPerformance performance(Long id) {
        trouver(id);
        var statuses = new EnumMap<StatutCommande, Long>(StatutCommande.class);
        double activeWeight = 0;
        long dated = 0;
        long onTime = 0;
        for (var row : commandeRepository.delivererOutcomes(id)) {
            statuses.put(row.getStatus(), row.getTotal());
            if (STATUTS_ACTIFS.contains(row.getStatus())) activeWeight += row.getWeight();
            if (row.getStatus() == StatutCommande.LIVREE) {
                dated = row.getDated();
                onTime = row.getOnTime();
            }
        }
        return new DelivererPerformance(statuses, activeWeight, dated, onTime);
    }

    private Map<Long, Integer> counts(List<Livreur> couriers) {
        if (couriers.isEmpty()) return Map.of();
        return commandeRepository.activeCounts(couriers.stream().map(Livreur::getId).toList(), STATUTS_ACTIFS)
                .stream().collect(Collectors.toMap(CommandeRepository.DelivererCount::getDelivererId,
                        CommandeRepository.DelivererCount::getTotal));
    }

    @Override
    @Transactional(readOnly = true)
    public List<LivreurResponse> listerDisponibles() {
        var couriers = livreurRepository.findByStatut(StatutLivreur.DISPONIBLE);
        var counts = counts(couriers);
        return couriers.stream()
                .map(livreur -> livreurMapper.toResponse(livreur, counts.getOrDefault(livreur.getId(), 0)))
                .toList();
    }

    @Override
    @Transactional
    public void supprimer(Long id) {
        Livreur livreur = trouverPourModification(id);
        if (chargeActuelle(livreur) > 0) {
            throw new BusinessException("Impossible de supprimer un livreur ayant des livraisons en cours");
        }
        if (commandeRepository.existsByLivreurId(id) || incidentRepository.existsByLivreurId(id)) {
            throw new BusinessException("Impossible de supprimer un livreur lié à un historique de commandes ou d’incidents.");
        }
        livreurRepository.delete(livreur);
    }

    private LivreurResponse toResponse(Livreur livreur) {
        return livreurMapper.toResponse(livreur, chargeActuelle(livreur));
    }

    private int chargeActuelle(Livreur livreur) {
        return (int) commandeRepository.countByLivreurIdAndStatutIn(livreur.getId(), STATUTS_ACTIFS);
    }

    private Livreur trouverPourModification(Long id) {
        return livreurRepository.findForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Livreur introuvable : id=" + id));
    }

    private Livreur trouver(Long id) {
        return livreurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Livreur introuvable : id=" + id));
    }
}
