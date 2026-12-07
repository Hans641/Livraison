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

    interface ClientOrderCount {
        Long getClientId();
        long getTotal();
        LocalDateTime getLastOrder();
    }

    interface ClientStatusCount extends StatusCount {
        Double getOrderValue();
        LocalDateTime getLastOrder();
    }

    @Query("""
            select c.client.id as clientId, count(c) as total, max(c.dateCreation) as lastOrder
            from Commande c where c.client.id in :ids group by c.client.id
            """)
    List<ClientOrderCount> clientOrderCounts(List<Long> ids);

    @Query("""
            select c.statut as status, count(c) as total, sum(c.prix) as orderValue, max(c.dateCreation) as lastOrder
            from Commande c where c.client.id = :id group by c.statut
            """)
    List<ClientStatusCount> clientOutcomes(Long id);

    @Query("select count(distinct c.client.id) from Commande c")
    long countClientsWithOrders();

    @Query("select count(distinct c.client.id) from Commande c where c.dateCreation between :from and :to")
    long countClientsWithOrdersBetween(LocalDateTime from, LocalDateTime to);

    boolean existsByClientId(Long clientId);

    Optional<Commande> findByNumero(String numero);

    List<Commande> findByStatutAndDatePrevueBefore(StatutCommande statut, LocalDateTime dateLimite);

    List<Commande> findByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByStatut(StatutCommande statut);
}
