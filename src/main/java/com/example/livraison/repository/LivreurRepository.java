package com.example.livraison.repository;

import com.example.livraison.entity.Livreur;
import com.example.livraison.entity.enums.StatutLivreur;
import com.example.livraison.entity.enums.StatutCommande;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

public interface LivreurRepository extends JpaRepository<Livreur, Long>, JpaSpecificationExecutor<Livreur> {
    interface StatusCount {
        StatutLivreur getStatus();
        long getTotal();
    }

    @Query("select l.statut as status, count(l) as total from Livreur l group by l.statut")
    List<StatusCount> countGroupedByStatus();

    @Query("""
            select l from Livreur l
            where l.statut = :available and l.capaciteMaximale >= :weight
            and (:name = '' or locate(lower(:name), lower(l.nom)) > 0)
            and not exists (select c.id from Commande c where c.livreur.id = l.id
                and c.statut in :active and c.datePrevue = :scheduled)
            """)
    Page<Livreur> findCandidates(StatutLivreur available, double weight, String name,
                                 List<StatutCommande> active, LocalDateTime scheduled, Pageable page);

    List<Livreur> findByStatut(StatutLivreur statut);
    List<Livreur> findByZoneActiviteAndStatut(String zoneActivite, StatutLivreur statut);
}
