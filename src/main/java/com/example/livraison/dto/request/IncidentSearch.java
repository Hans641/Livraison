package com.example.livraison.dto.request;

import com.example.livraison.entity.enums.TypeIncident;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record IncidentSearch(@Size(max = 120) String reference, TypeIncident type, Boolean resolved,
                             LocalDate from, LocalDate to, Long orderId, Long clientId, Long delivererId) {}
