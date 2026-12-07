package com.example.livraison.repository;

import com.example.livraison.entity.Commande;
import com.example.livraison.entity.enums.StatutCommande;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface CommandeRepository extends JpaRepository<Commande, Long>, JpaSpecificationExecutor<Commande> {

    interface StatusCount {
        StatutCommande getStatus();
        long getTotal();
    }

    @Query("select c.statut as status, count(c) as total from Commande c group by c.statut")
    List<StatusCount> countGroupedByStatus();

    interface DelivererCount {
        Long getDelivererId();
        int getTotal();
    }

    interface DelivererOutcome extends StatusCount {
        double getWeight();
        long getDated();
        long getOnTime();
    }

    @Query("""
            select c.livreur.id as delivererId, count(c) as total from Commande c
            where c.livreur.id in :ids and c.statut in :statuses group by c.livreur.id
            """)
    List<DelivererCount> activeCounts(List<Long> ids, List<StatutCommande> statuses);

    @Query("""
            select c.statut as status, count(c) as total, sum(c.poids) as weight,
                sum(case when c.dateLivraisonEffective is not null and c.datePrevue is not null then 1 else 0 end) as dated,
                sum(case when c.dateLivraisonEffective <= c.datePrevue then 1 else 0 end) as onTime
            from Commande c where c.livreur.id = :id group by c.statut
            """)
    List<DelivererOutcome> delivererOutcomes(Long id);

    boolean existsByLivreurId(Long livreurId);

    boolean existsByClientId(Long clientId);

    Optional<Commande> findByNumero(String numero);

    List<Commande> findByStatutAndDatePrevueBefore(StatutCommande statut, LocalDateTime dateLimite);

    List<Commande> findByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByStatut(StatutCommande statut);
}
