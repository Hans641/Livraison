package com.example.livraison.dto.response;

import com.example.livraison.entity.enums.StatutLivreur;

public record AssignmentCandidate(Long id, String nom, StatutLivreur statut, String zoneActivite,
                                  String vehicule, Double capaciteMaximale) {}
