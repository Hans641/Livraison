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

    boolean existsByClientId(Long clientId);

    Optional<Commande> findByNumero(String numero);

    List<Commande> findByStatutAndDatePrevueBefore(StatutCommande statut, LocalDateTime dateLimite);

    List<Commande> findByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByLivreurIdAndStatutIn(Long livreurId, List<StatutCommande> statuts);

    long countByStatut(StatutCommande statut);
}
