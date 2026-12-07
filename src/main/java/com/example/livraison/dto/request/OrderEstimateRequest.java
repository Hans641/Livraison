package com.example.livraison.dto.request;

import com.example.livraison.entity.enums.PrioriteCommande;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record OrderEstimateRequest(
        @NotNull @Positive Double distance,
        @NotNull @Positive Double poids,
        @NotNull @Positive Double volume,
        @NotNull PrioriteCommande priorite) {
}
