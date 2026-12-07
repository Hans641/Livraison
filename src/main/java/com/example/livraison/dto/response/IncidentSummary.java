package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.TypeIncident;
import java.util.Map;

public record IncidentSummary(long total, long open, long resolved, long affectedOrders, Map<TypeIncident, Long> byType) {}
