package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.StatutCommande;
import java.time.LocalDateTime;
import java.util.Map;

public record ClientMetrics(Map<StatutCommande, Long> byStatus, LocalDateTime lastOrder, Double orderValue) {}
