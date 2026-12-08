package com.example.livraison.repository;

import com.example.livraison.entity.Commande;
import com.example.livraison.entity.enums.StatutCommande;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface CommandeRepository extends JpaRepository<Commande, Long>, JpaSpecificationExecutor<Commande> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Commande c where c.id = :id")
    java.util.Optional<Commande> findForUpdate(Long id);

    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"client", "livreur"})
    List<Commande> findByStatutInAndDatePrevueBefore(List<StatutCommande> statuses, LocalDateTime deadline);

    interface StatusCount {
        StatutCommande getStatus();
        long getTotal();
    }

    @Query("select c.statut as status, count(c) as total from Commande c group by c.statut")
    List<StatusCount> countGroupedByStatus();

    interface DayCount {
        LocalDate getDay();
        long getTotal();
    }

    @Query("""
            select cast(c.dateCreation as LocalDate) as day, count(c) as total from Commande c
            where c.dateCreation >= :from and c.dateCreation < :to group by cast(c.dateCreation as LocalDate)
            """)
    List<DayCount> createdByDay(LocalDateTime from, LocalDateTime to);

    @Query("""
            select cast(c.dateLivraisonEffective as LocalDate) as day, count(c) as total from Commande c
            where c.statut = LIVREE and c.dateLivraisonEffective >= :from and c.dateLivraisonEffective < :to
            group by cast(c.dateLivraisonEffective as LocalDate)
            """)
    List<DayCount> deliveredByDay(LocalDateTime from, LocalDateTime to);

    @Query("""
            select c.statut as status, count(c) as total from Commande c
            where c.dateCreation >= :from and c.dateCreation < :to group by c.statut
            """)
    List<StatusCount> countStatusesBetween(LocalDateTime from, LocalDateTime to);

    interface ValueTotals {
        Double getTotal();
        Double getAverage();
    }

    @Query("""
            select sum(c.prix) as total, avg(c.prix) as average from Commande c
            where c.dateCreation >= :from and c.dateCreation < :to
            """)
    ValueTotals orderValues(LocalDateTime from, LocalDateTime to);

    long countByStatutInAndDatePrevueBefore(List<StatutCommande> statuses, LocalDateTime now);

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

    boolean existsByLivreurIdAndStatutInAndDatePrevue(Long livreurId, List<StatutCommande> statuts, LocalDateTime datePrevue);

    long countByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByStatut(StatutCommande statut);
}
