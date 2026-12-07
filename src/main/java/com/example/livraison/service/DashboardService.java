package com.example.livraison.service;

import com.example.livraison.dto.request.IncidentSearch;
import com.example.livraison.dto.response.DashboardActivity;
import com.example.livraison.dto.response.DashboardPulse;
import com.example.livraison.entity.enums.StatutCommande;
import com.example.livraison.repository.ClientRepository;
import com.example.livraison.repository.CommandeRepository;
import com.example.livraison.repository.IncidentRepository;
import com.example.livraison.security.AccessPolicy;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.EnumMap;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DashboardService {
    private final CommandeRepository orders;
    private final ClientRepository clients;
    private final IncidentRepository incidents;
    private final OrderQueryService orderQueries;
    private final LivreurService deliverers;
    private final IncidentService incidentService;

    public DashboardActivity activity(String period, LocalDate customFrom, LocalDate customTo) {
        var today = LocalDate.now();
        var range = ReportingPeriod.select(period, customFrom, customTo, today, 93);
        var end = range.end();
        var start = range.start();
        var previousStart = range.reference("previous", null, null, today).from();
        var created = counts(orders.createdByDay(previousStart.atStartOfDay(), end));
        var delivered = counts(orders.deliveredByDay(previousStart.atStartOfDay(), end));
        var days = range.from().datesUntil(range.to().plusDays(1))
                .map(date -> new DashboardActivity.Day(date, created.getOrDefault(date, 0L), delivered.getOrDefault(date, 0L)))
                .toList();
        var statuses = new EnumMap<StatutCommande, Long>(StatutCommande.class);
        orders.countStatusesBetween(start, end).forEach(row -> statuses.put(row.getStatus(), row.getTotal()));
        DashboardActivity.Finance finance = null;
        if (AccessPolicy.canReadFinancials()) {
            var values = orders.orderValues(start, end);
            finance = new DashboardActivity.Finance(values.getTotal(), values.getAverage());
        }
        return new DashboardActivity(range.from(), range.to(), today, previousStart, range.from().minusDays(1), days, statuses,
                new DashboardActivity.Comparison(days.stream().mapToLong(DashboardActivity.Day::created).sum(),
                        days.stream().mapToLong(DashboardActivity.Day::delivered).sum()),
                new DashboardActivity.Comparison(before(created, range.from()), before(delivered, range.from())), finance);
    }

    public DashboardPulse pulse() {
        var orderSummary = orderQueries.summary();
        var recent = orderQueries.list(null, null, null, null, null, null,
                        PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "dateCreation", "id"))).getContent().stream()
                .map(order -> new DashboardPulse.RecentOrder(order.getId(), order.getNumero(), order.getNomClient(),
                        order.getZone(), order.getNomLivreur(), order.getDateCreation(), order.getStatut(), order.getPrix()))
                .toList();
        var attention = incidentService.search(new IncidentSearch(null, null, false, null, null, null, null, null),
                        PageRequest.of(0, 4, Sort.by("date", "id"))).getContent().stream()
                .map(item -> new DashboardPulse.OpenIncident(item.getId(), item.getType(), item.getNumeroCommande(), item.getDate()))
                .toList();
        return new DashboardPulse(deliverers.summary(), clients.count(), orderSummary.pending(), orderSummary.inProgress(),
                orders.countByStatutInAndDatePrevueBefore(StatutCommande.A_SUIVRE, LocalDateTime.now()),
                incidents.countOpen(), recent, attention);
    }

    private Map<LocalDate, Long> counts(java.util.List<CommandeRepository.DayCount> rows) {
        return rows.stream().collect(Collectors.toMap(CommandeRepository.DayCount::getDay, CommandeRepository.DayCount::getTotal));
    }

    private long before(Map<LocalDate, Long> counts, LocalDate start) {
        return counts.entrySet().stream().filter(entry -> entry.getKey().isBefore(start)).mapToLong(Map.Entry::getValue).sum();
    }

}
