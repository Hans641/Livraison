package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.entity.enums.TypeIncident;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDateTime;
import java.util.List;

public record DashboardPulse(DelivererSummary couriers, long clients, long pending, long moving, long delayed,
                             long openIncidents, List<RecentOrder> recentOrders, List<OpenIncident> attention) {
    public record RecentOrder(Long id, String numero, String client, String zone, String livreur,
                              LocalDateTime date, StatutCommande statut,
                              @JsonInclude(JsonInclude.Include.NON_NULL) Double prix) {}
    public record OpenIncident(Long id, TypeIncident type, String numeroCommande, LocalDateTime date) {}
}
