package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.StatutCommande;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public record DashboardActivity(LocalDate from, LocalDate to, LocalDate today, LocalDate previousFrom, LocalDate previousTo,
                                List<Day> days, Map<StatutCommande, Long> statuses, Comparison current, Comparison previous,
                                @JsonInclude(JsonInclude.Include.NON_NULL) Finance finance) {
    public record Day(LocalDate date, long created, long delivered) {}
    public record Comparison(long created, long delivered) {}
    public record Finance(Double orderValue, Double averageOrderValue) {}
}
