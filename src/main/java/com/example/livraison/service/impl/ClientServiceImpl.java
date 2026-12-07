package com.example.livraison.service.impl;

import com.example.livraison.dto.request.ClientRequest;
import com.example.livraison.dto.response.ClientResponse;
import com.example.livraison.entity.Client;
import com.example.livraison.entity.Commande;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.dto.request.ClientSearchRequest;
import com.example.livraison.dto.response.ClientSummary;
import com.example.livraison.dto.response.ClientMetrics;
import com.example.livraison.security.AccessPolicy;
import java.time.LocalDateTime;
import java.util.EnumMap;
import java.util.Locale;
import java.util.stream.Collectors;
import com.example.livraison.exception.ResourceNotFoundException;
import com.example.livraison.exception.ConflictException;
import com.example.livraison.mapper.ClientMapper;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.service.ClientService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ClientServiceImpl implements ClientService {

    private final ClientRepository clientRepository;
    private final CommandeRepository commandeRepository;
    private final ClientMapper clientMapper;

    @Override
    @Transactional
    public ClientResponse creer(ClientRequest req) {
        Client client = clientMapper.toEntity(req);
        return clientMapper.toResponse(clientRepository.save(client));
    }

    @Override
    @Transactional
    public ClientResponse modifier(Long id, ClientRequest req) {
        Client client = trouver(id);
        clientMapper.updateEntity(client, req);
        return clientMapper.toResponse(clientRepository.save(client));
    }

    @Override
    public ClientResponse obtenir(Long id) {
        return clientMapper.toResponse(trouver(id));
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ClientResponse> lister(String recherche, Pageable pageable) {
        return rechercher(new ClientSearchRequest(recherche, null, null), pageable);
    }

    @Override
    @Transactional(readOnly = true)
    public Page<ClientResponse> rechercher(ClientSearchRequest criteria, Pageable pageable) {
        Specification<Client> specification = (root, query, cb) -> {
            var result = cb.conjunction();
            if (criteria.recherche() != null && !criteria.recherche().isBlank()) {
                String text = criteria.recherche().strip().toLowerCase(Locale.ROOT);
                result = cb.and(result, cb.or(cb.gt(cb.locate(cb.lower(root.get("nom")), text), 0),
                        cb.gt(cb.locate(root.get("telephone"), text), 0),
                        cb.gt(cb.locate(cb.lower(root.get("email")), text), 0)));
            }
            if (criteria.withOrders() != null) {
                var associated = query.subquery(Long.class);
                var order = associated.from(Commande.class);
                associated.select(order.get("id")).where(cb.equal(order.get("client"), root));
                var exists = cb.exists(associated);
                result = cb.and(result, criteria.withOrders() ? exists : cb.not(exists));
            }
            if (criteria.withEmail() != null) {
                var email = cb.and(cb.isNotNull(root.get("email")), cb.notEqual(cb.trim(root.get("email")), ""));
                result = cb.and(result, criteria.withEmail() ? email : cb.not(email));
            }
            return result;
        };
        var page = clientRepository.findAll(specification, pageable);
        if (page.isEmpty()) return page.map(clientMapper::toResponse);
        var counts = commandeRepository.clientOrderCounts(page.getContent().stream().map(Client::getId).toList())
                .stream().collect(Collectors.toMap(CommandeRepository.ClientOrderCount::getClientId, value -> value));
        return page.map(client -> {
            var dto = clientMapper.toResponse(client);
            var aggregate = counts.get(client.getId());
            dto.setOrderCount(aggregate == null ? 0L : aggregate.getTotal());
            if (aggregate != null) dto.setLastOrder(aggregate.getLastOrder());
            return dto;
        });
    }

    @Override
    @Transactional(readOnly = true)
    public ClientSummary summary() {
        var now = LocalDateTime.now();
        return new ClientSummary(clientRepository.count(), commandeRepository.countClientsWithOrders(),
                commandeRepository.countClientsWithOrdersBetween(now.minusDays(30), now), commandeRepository.count());
    }

    @Override
    @Transactional(readOnly = true)
    public ClientMetrics metrics(Long id) {
        trouver(id);
        var counts = new EnumMap<StatutCommande, Long>(StatutCommande.class);
        LocalDateTime last = null;
        Double total = null;
        boolean finance = AccessPolicy.canReadFinancials();
        for (var row : commandeRepository.clientOutcomes(id)) {
            counts.put(row.getStatus(), row.getTotal());
            var date = row.getLastOrder();
            if (date != null && (last == null || last.isBefore(date))) last = date;
            if (finance && row.getOrderValue() != null) total = (total == null ? 0 : total) + row.getOrderValue();
        }
        return new ClientMetrics(counts, last, total);
    }

    @Override
    @Transactional
    public void supprimer(Long id) {
        Client client = trouver(id);
        if (commandeRepository.existsByClientId(id)) {
            throw new ConflictException("Impossible de supprimer un client lié à des commandes.");
        }
        clientRepository.delete(client);
    }

    private Client trouver(Long id) {
        return clientRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Client introuvable : id=" + id));
    }
}
