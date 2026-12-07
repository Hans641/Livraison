package com.example.livraison.repository;

import com.example.livraison.entity.Incident;
import com.example.livraison.entity.enums.TypeIncident;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface IncidentRepository extends JpaRepository<Incident, Long>, JpaSpecificationExecutor<Incident> {
    String OPEN = "(i.resolution is null or trim(i.resolution) = '')";

    interface TypeCount {
        TypeIncident getType();
        long getTotal();
    }

    @Query("select i.type as type, count(i) as total from Incident i group by i.type")
    List<TypeCount> countByType();

    @Query("select count(i) from Incident i where " + OPEN)
    long countOpen();

    @Query("select count(distinct i.commande.id) from Incident i")
    long countAffectedOrders();

    @Query("select distinct i.commande.id from Incident i where i.commande.id in :ids and " + OPEN)
    List<Long> openOrderIds(List<Long> ids);

    @EntityGraph(attributePaths = {"commande", "livreur"})
    Optional<Incident> findOneById(Long id);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update Incident i set i.resolution = :resolution where i.id = :id and " + OPEN)
    int resolveOpen(Long id, String resolution);

    boolean existsByLivreurId(Long livreurId);

    @EntityGraph(attributePaths = {"commande", "livreur"})
    Page<Incident> findByCommandeId(Long commandeId, Pageable pageable);
}
