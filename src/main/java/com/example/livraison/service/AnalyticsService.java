package com.example.livraison.service;

import com.example.livraison.dto.response.AnalyticsReport;
import com.example.livraison.dto.response.AnalyticsReport.Metric;
import com.example.livraison.dto.response.AnalyticsReport.Row;
import com.example.livraison.exception.InvalidOperationException;
import com.example.livraison.repository.IncidentRepository;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnalyticsService {
    public record Filters(String section, String period, LocalDate from, LocalDate to, String compare,
                          LocalDate refFrom, LocalDate refTo, String zone, Long driver, int page, String sort) {}

    private static final int PAGE_SIZE = 20;
    private static final String CREATED = "c.dateCreation";
    private static final String DELIVERED = "c.dateLivraisonEffective";
    private static final String REPORTED = "i.date";
    private static final String ORDERS = " from Commande c";
    private static final String INCIDENTS = " from Incident i join i.commande c";
    private static final String SUCCESS = "c.statut = LIVREE";
    private static final String TERMINAL = "c.statut in (LIVREE, ECHEC_LIVRAISON, RETOURNEE)";
    private static final String COST = "cast(c.prix as BigDecimal)";
    private final EntityManager entityManager;

    public AnalyticsReport report(Filters filter) {
        if (!List.of("overview", "orders", "deliveries", "drivers", "clients", "incidents", "finance").contains(filter.section)
                || filter.page < 0 || filter.page > 1000 || !List.of("volume", "label").contains(filter.sort)
                || filter.zone != null && filter.zone.length() > 255 || filter.driver != null && filter.driver < 1) {
            throw new InvalidOperationException("Filtres de rapport invalides.");
        }
        var today = LocalDate.now();
        var period = ReportingPeriod.select(filter.period, filter.from, filter.to, today, 366);
        var reference = period.reference(filter.compare, filter.refFrom, filter.refTo, today);
        if (reference != null && reference.from().getYear() < 1000) {
            throw new InvalidOperationException("La période de référence dépasse les dates prises en charge.");
        }
        boolean monthly = period.days() > 93 || reference != null && reference.days() > 93;
        var metrics = new ArrayList<Metric>();
        var current = new Slice(filter, period);
        var baseline = reference == null ? null : new Slice(filter, reference);
        String section = filter.section;
        if (List.of("overview", "orders").contains(section)) orders(metrics, current, baseline);
        if (List.of("overview", "deliveries", "drivers").contains(section)) deliveries(metrics, current, baseline);
        if (section.equals("clients")) clients(metrics, current, baseline);
        if (List.of("overview", "incidents").contains(section)) incidents(metrics, current, baseline);
        if (section.equals("finance")) finance(metrics, current, baseline);
        String dimension = switch (section) {
            case "drivers" -> "Livreurs · livraisons effectives";
            case "orders" -> "Zones · commandes créées";
            case "deliveries" -> "Zones · livraisons effectives";
            case "incidents" -> "Pareto · catégories d’incident";
            case "finance" -> "Zones · montants commandés";
            default -> "Statuts actuels des commandes créées";
        };
        var rows = current.breakdown();
        return new AnalyticsReport(section, period, reference, Instant.now(), filter.zone, filter.driver, metrics,
                current.series(monthly), baseline == null ? List.of() : baseline.series(monthly), dimension,
                rows.stream().limit(PAGE_SIZE).toList(), filter.page, rows.size() > PAGE_SIZE,
                section.equals("orders") ? current.heatmap() : List.of());
    }

    private void orders(List<Metric> out, Slice a, Slice b) {
        String fields = "count(c), " + countIf("c.statut = ANNULEE") + ", " + countIf(SUCCESS) + ", "
                + countIf(TERMINAL) + ", " + countIf("c.statut = CREEE");
        Object[] now = a.aggregate(fields, ORDERS, CREATED, "");
        Object[] ref = b == null ? null : b.aggregate(fields, ORDERS, CREATED, "");
        metric(out, "Commandes créées", "nombre", "Commandes dont la création appartient à la période.", number(now, 0), number(ref, 0));
        metric(out, "En attente d’attribution", "nombre", "Créations de la période actuellement au statut CREEE.", number(now, 4), number(ref, 4));
        metric(out, "Taux d’annulation", "%", "Commandes actuellement annulées ÷ créations de la période.", ratio(now, 1, 0), ratio(ref, 1, 0));
        metric(out, "Taux de réussite", "%", "Livrées ÷ (livrées + échec + retournées), parmi les créations de la période. Les commandes en cours et annulées sont exclues.", ratio(now, 2, 3), ratio(ref, 2, 3));
    }

    private void deliveries(List<Metric> out, Slice a, Slice b) {
        String fields = "count(c), " + countIf("c.datePrevue is not null") + ", "
                + countIf(DELIVERED + " <= c.datePrevue") + ", "
                + "avg(case when " + DELIVERED + " >= c.dateDebutTransit then timestampdiff(second, c.dateDebutTransit, "
                + DELIVERED + ") / 3600.0 else null end)";
        Object[] now = a.aggregate(fields, ORDERS, DELIVERED, SUCCESS);
        Object[] ref = b == null ? null : b.aggregate(fields, ORDERS, DELIVERED, SUCCESS);
        metric(out, "Livraisons terminées", "nombre", "Commandes LIVREE dont la date effective appartient à la période.", number(now, 0), number(ref, 0));
        metric(out, "Livraisons ponctuelles", "nombre", "Livraison effective au plus tard à la date prévue.", number(now, 2), number(ref, 2));
        metric(out, "Taux de ponctualité", "%", "Livraisons ponctuelles ÷ livraisons terminées avec date prévue.", ratio(now, 2, 1), ratio(ref, 2, 1));
        metric(out, "Temps moyen en transit", "h", "Moyenne entre le début de transit et la livraison effective. Dates manquantes ou inversées exclues.", number(now, 3), number(ref, 3));
    }

    private void clients(List<Metric> out, Slice a, Slice b) {
        Object[] now = a.aggregate("count(distinct c.client.id), count(c)", ORDERS, CREATED, "");
        Object[] ref = b == null ? null : b.aggregate("count(distinct c.client.id), count(c)", ORDERS, CREATED, "");
        metric(out, "Clients ayant commandé", "nombre", "Clients distincts ayant créé au moins une commande dans la période.", number(now, 0), number(ref, 0));
        metric(out, "Commandes par client", "moyenne", "Créations ÷ nombre de clients distincts ayant commandé.", divide(number(now, 1), number(now, 0), 1), divide(number(ref, 1), number(ref, 0), 1));
    }

    private void incidents(List<Metric> out, Slice a, Slice b) {
        String fields = "count(i), count(distinct c.id), " + countIf(IncidentRepository.OPEN);
        Object[] now = a.aggregate(fields, INCIDENTS, REPORTED, "");
        Object[] ref = b == null ? null : b.aggregate(fields, INCIDENTS, REPORTED, "");
        metric(out, "Signalements", "nombre", "Incidents dont la date de signalement appartient à la période.", number(now, 0), number(ref, 0));
        metric(out, "Commandes affectées", "nombre", "Commandes distinctes parmi ces signalements, quelle que soit leur date de création.", number(now, 1), number(ref, 1));
        metric(out, "Incidents ouverts", "nombre", "Signalements de la période dont la résolution reste absente ou vide.", number(now, 2), number(ref, 2));
        metric(out, "Incidents résolus", "nombre", "Signalements de la période ayant actuellement une résolution.", difference(now, 0, 2), difference(ref, 0, 2));
    }

    private void finance(List<Metric> out, Slice a, Slice b) {
        String fields = "sum(" + COST + "), count(c.prix)";
        Object[] now = a.aggregate(fields, ORDERS, CREATED, "");
        Object[] ref = b == null ? null : b.aggregate(fields, ORDERS, CREATED, "");
        metric(out, "Montant cumulé des commandes", "Ar", "Somme des prix renseignés des créations de la période.", number(now, 0), number(ref, 0));
        metric(out, "Montant moyen commandé", "Ar", "Somme des prix ÷ nombre de créations avec prix renseigné. Encaissements non suivis.", divide(number(now, 0), number(now, 1), 1), divide(number(ref, 0), number(ref, 1), 1));
    }

    private static void metric(List<Metric> list, String label, String unit, String definition, BigDecimal value, BigDecimal reference) {
        list.add(new Metric(label, unit, definition, value, reference));
    }

    private static String countIf(String condition) {
        return "count(case when " + condition + " then 1 else null end)";
    }

    private static BigDecimal number(Object[] row, int index) {
        return row == null || row[index] == null ? null : new BigDecimal(row[index].toString());
    }

    private static BigDecimal difference(Object[] row, int first, int second) {
        return row == null ? null : number(row, first).subtract(number(row, second));
    }

    private static BigDecimal ratio(Object[] row, int numerator, int denominator) {
        return divide(number(row, numerator), number(row, denominator), 100);
    }

    private static BigDecimal divide(BigDecimal value, BigDecimal denominator, int scale) {
        return value == null || denominator == null || denominator.signum() == 0 ? null
                : value.multiply(BigDecimal.valueOf(scale)).divide(denominator, 2, RoundingMode.HALF_UP);
    }

    private final class Slice {
        private final Filters filter;
        private final ReportingPeriod range;

        Slice(Filters filter, ReportingPeriod range) {
            this.filter = filter;
            this.range = range;
        }

        private List<Object[]> query(String select, String from, String date, String condition, String suffix, boolean page) {
            String hql = "select " + select + from + " where " + date + " >= :start and " + date + " < :end";
            Map<String, Object> params = new HashMap<>();
            params.put("start", range.start());
            params.put("end", range.end());
            if (!condition.isEmpty()) hql += " and " + condition;
            if (filter.zone != null && !filter.zone.isBlank()) {
                hql += " and lower(c.zone) = :zone";
                params.put("zone", filter.zone.strip().toLowerCase(Locale.ROOT));
            }
            if (filter.driver != null) {
                hql += " and c.livreur.id = :driver";
                params.put("driver", filter.driver);
            }
            var query = entityManager.createQuery(hql + suffix, Object[].class);
            params.forEach(query::setParameter);
            if (page) query.setFirstResult(filter.page * PAGE_SIZE).setMaxResults(PAGE_SIZE + 1);
            return query.getResultList();
        }

        private Object[] aggregate(String select, String from, String date, String condition) {
            return query(select, from, date, condition, "", false).getFirst();
        }

        private List<Row> series(boolean monthly) {
            boolean deliveries = List.of("deliveries", "drivers").contains(filter.section);
            boolean incidents = filter.section.equals("incidents");
            String date = deliveries ? DELIVERED : incidents ? REPORTED : CREATED;
            String year = "year(" + date + ")";
            String month = "month(" + date + ")";
            String day = "day(" + date + ")";
            String group = monthly ? year + ", " + month : year + ", " + month + ", " + day;
            String select = switch (filter.section) {
                case "finance" -> "sum(" + COST + ")";
                case "clients" -> "count(distinct c.client.id)";
                default -> "count(*)";
            };
            var rows = query(group + ", " + select, incidents ? INCIDENTS : ORDERS, date, deliveries ? SUCCESS : "",
                    " group by " + group + " order by " + group, false);
            if (rows.isEmpty()) return List.of();
            var byDate = new HashMap<LocalDate, BigDecimal>();
            for (var row : rows) {
                int value = row.length - 1;
                var dayBucket = LocalDate.of(((Number) row[0]).intValue(), ((Number) row[1]).intValue(),
                        monthly ? 1 : ((Number) row[2]).intValue());
                byDate.put(dayBucket, number(row, value));
            }
            var buckets = new ArrayList<Row>();
            var start = monthly ? range.from().withDayOfMonth(1) : range.from();
            var step = monthly ? ChronoUnit.MONTHS : ChronoUnit.DAYS;
            var fallback = filter.section.equals("finance") ? null : BigDecimal.ZERO;
            for (var bucket = start; !bucket.isAfter(range.to()); bucket = bucket.plus(1, step)) {
                String label = monthly ? bucket.toString().substring(0, 7) : bucket.toString();
                buckets.add(new Row(label, null, byDate.getOrDefault(bucket, fallback), null, null));
            }
            return buckets;
        }

        private List<Row> breakdown() {
            switch (filter.section) {
                case "incidents" -> {
                    var rows = query("i.type, count(i), " + countIf(IncidentRepository.OPEN), INCIDENTS, REPORTED, "",
                            " group by i.type order by count(i) desc, i.type", false);
                    long total = rows.stream().mapToLong(row -> number(row, 1).longValue()).sum();
                    var result = new ArrayList<Row>();
                    BigDecimal cumulative = BigDecimal.ZERO;
                    for (var row : rows) {
                        cumulative = cumulative.add(number(row, 1));
                        result.add(new Row(row[0].toString(), null, number(row, 1), number(row, 2),
                                divide(cumulative, BigDecimal.valueOf(total), 100)));
                    }
                    return result;
                }
                case "drivers" -> {
                    String order = filter.sort.equals("label") ? "l.nom, l.id" : "count(c) desc, l.id";
                    var rows = query("l.nom, l.id, count(c), " + countIf(DELIVERED + " <= c.datePrevue")
                                    + ", " + countIf("c.datePrevue is not null"),
                            ORDERS + " join c.livreur l", DELIVERED, SUCCESS, " group by l.nom, l.id order by " + order, true);
                    return rows.stream().map(row -> new Row(row[0].toString(), ((Number) row[1]).longValue(),
                            number(row, 2), number(row, 3), ratio(row, 3, 4))).toList();
                }
                case "orders", "deliveries", "finance" -> {
                    boolean delivered = filter.section.equals("deliveries");
                    String value = filter.section.equals("finance") ? "sum(" + COST + ")" : "count(c)";
                    String order = filter.sort.equals("label") ? "c.zone" : value + " desc, c.zone";
                    var rows = query("c.zone, " + value + ", count(c)", ORDERS, delivered ? DELIVERED : CREATED,
                            delivered ? SUCCESS : "", " group by c.zone order by " + order, true);
                    return rows.stream().map(row -> new Row(row[0].toString(), null, number(row, 1), number(row, 2), null)).toList();
                }
                default -> {
                    var rows = query("c.statut, count(c)", ORDERS, CREATED, "", " group by c.statut order by count(c) desc, c.statut", false);
                    return rows.stream().map(row -> new Row(row[0].toString(), null, number(row, 1), null, null)).toList();
                }
            }
        }

        private List<Row> heatmap() {
            String day = "extract(day of week from " + CREATED + ")";
            String hour = "hour(" + CREATED + ")";
            return query(day + ", " + hour + ", count(c)", ORDERS, CREATED, "", " group by " + day + ", " + hour, false)
                    .stream().map(row -> new Row(row[0] + "-" + row[1], null, number(row, 2), null, null)).toList();
        }
    }
}
