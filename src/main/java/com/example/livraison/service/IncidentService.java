package com.example.livraison.service;

import com.example.livraison.dto.request.IncidentRequest;
import com.example.livraison.dto.request.IncidentSearch;
import com.example.livraison.dto.response.IncidentSummary;
import com.example.livraison.dto.response.IncidentResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface IncidentService {
    IncidentResponse signaler(Long commandeId, IncidentRequest req);
    Page<IncidentResponse> lister(Pageable pageable);
    Page<IncidentResponse> listerPourCommande(Long commandeId, Pageable pageable);
    Page<IncidentResponse> search(IncidentSearch search, Pageable pageable);
    IncidentResponse get(Long id);
    IncidentSummary summary();
    IncidentResponse resolveOpen(Long id, String resolution);
    IncidentResponse resoudre(Long incidentId, String resolution);
}
