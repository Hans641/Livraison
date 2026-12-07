package com.example.livraison.repository;

import com.example.livraison.entity.Incident;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface IncidentRepository extends JpaRepository<Incident, Long>, JpaSpecificationExecutor<Incident> {
    boolean existsByLivreurId(Long livreurId);

    @EntityGraph(attributePaths = {"commande", "livreur"})
    Page<Incident> findByCommandeId(Long commandeId, Pageable pageable);
}
