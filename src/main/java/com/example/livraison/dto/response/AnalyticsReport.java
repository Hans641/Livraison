package com.example.livraison.dto.response;

import com.example.livraison.service.ReportingPeriod;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record AnalyticsReport(String section, ReportingPeriod period, ReportingPeriod reference, Instant generatedAt,
                              String zone, Long driver, List<Metric> metrics, List<Row> series, List<Row> referenceSeries,
                              String breakdown, List<Row> rows, int page, boolean hasNext, List<Row> heatmap) {
    public record Metric(String label, String unit, String definition, BigDecimal value, BigDecimal reference) {}
    public record Row(String label, Long id, BigDecimal value, BigDecimal detail, BigDecimal share) {}
}
