package com.example.livraison.service;

import com.example.livraison.exception.InvalidOperationException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;

public record ReportingPeriod(LocalDate from, LocalDate to) {
    public static ReportingPeriod select(String period, LocalDate from, LocalDate to, LocalDate today, int maximum) {
        var month = today.withDayOfMonth(1);
        var year = today.withDayOfYear(1);
        var range = switch (period) {
            case "today" -> new ReportingPeriod(today, today);
            case "yesterday" -> new ReportingPeriod(today.minusDays(1), today.minusDays(1));
            case "week" -> new ReportingPeriod(today.minusDays(6), today);
            case "days30" -> new ReportingPeriod(today.minusDays(29), today);
            case "month" -> new ReportingPeriod(month, today);
            case "lastMonth" -> new ReportingPeriod(month.minusMonths(1), month.minusDays(1));
            case "quarter" -> new ReportingPeriod(year.plusMonths((today.getMonthValue() - 1) / 3 * 3L), today);
            case "year" -> new ReportingPeriod(year, today);
            case "custom" -> new ReportingPeriod(from, to);
            default -> throw new InvalidOperationException("Période inconnue.");
        };
        if (range.from == null || range.to == null || range.from.isAfter(range.to)
                || range.from.getYear() < 1001 || range.to.isAfter(today) || range.days() > maximum) {
            throw new InvalidOperationException("Choisissez une période valide de " + maximum + " jours au maximum.");
        }
        return range;
    }

    public ReportingPeriod reference(String comparison, LocalDate from, LocalDate to, LocalDate today) {
        return switch (comparison) {
            case "none" -> null;
            case "previous" -> new ReportingPeriod(this.from.minusDays(days()), this.from.minusDays(1));
            case "month" -> new ReportingPeriod(this.from.withDayOfMonth(1).minusMonths(1),
                    this.from.withDayOfMonth(1).minusDays(1));
            case "year" -> new ReportingPeriod(this.from.minusYears(1), this.to.minusYears(1));
            case "custom" -> select("custom", from, to, today, 366);
            default -> throw new InvalidOperationException("Comparaison inconnue.");
        };
    }

    public long days() { return ChronoUnit.DAYS.between(from, to) + 1; }
    public LocalDateTime start() { return from.atStartOfDay(); }
    public LocalDateTime end() { return to.plusDays(1).atStartOfDay(); }
}
