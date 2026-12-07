package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.StatutCommande;
import java.util.Map;

public record DelivererPerformance(Map<StatutCommande, Long> byStatus, double activeWeightKg,
                                   long deliveredWithDates, long onTime) {}
