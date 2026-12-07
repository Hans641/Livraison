package com.example.livraison.controller.rest;

import com.example.livraison.dto.response.AnalyticsReport;
import com.example.livraison.service.AnalyticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/statistics/analytics")
@RequiredArgsConstructor
public class AnalyticsController {
    private final AnalyticsService analytics;

    public record Options(String section, String period, @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                          @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to, String compare,
                          @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate refFrom,
                          @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate refTo,
                          String zone, Long driver, Integer page, String sort) {
        AnalyticsService.Filters filters() {
            return new AnalyticsService.Filters(section == null ? "overview" : section, period == null ? "days30" : period,
                    from, to, compare == null ? "previous" : compare, refFrom, refTo,
                    zone == null || zone.isBlank() ? null : zone.strip(), driver,
                    page == null ? 0 : page, sort == null ? "volume" : sort);
        }
    }

    @GetMapping
    public ResponseEntity<AnalyticsReport> report(@ModelAttribute Options options) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(analytics.report(options.filters()));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    public ResponseEntity<String> export(@ModelAttribute Options options) {
        var report = analytics.report(options.filters());
        var csv = new StringBuilder("\uFEFF");
        line(csv, "Rapport", report.section(), report.generatedAt());
        line(csv, "Période", report.period().from(), report.period().to());
        if (report.reference() != null) line(csv, "Référence", report.reference().from(), report.reference().to());
        line(csv, "Zone", report.zone(), "Livreur", report.driver());
        line(csv, "Indicateur", "Unité", "Valeur", "Référence", "Définition");
        report.metrics().forEach(metric -> line(csv, metric.label(), metric.unit(), metric.value(), metric.reference(), metric.definition()));
        line(csv, "Série", "Période", "Valeur");
        report.series().forEach(row -> line(csv, "Activité", row.label(), row.value()));
        report.referenceSeries().forEach(row -> line(csv, "Référence", row.label(), row.value()));
        line(csv, report.breakdown(), "Valeur", "Détail", "Pourcentage", "Page", report.page() + 1);
        report.rows().forEach(row -> line(csv, row.label(), row.value(), row.detail(), row.share()));
        if (!report.heatmap().isEmpty()) {
            line(csv, "Jour de la semaine (dimanche = 1) et heure", "Créations");
            report.heatmap().forEach(row -> line(csv, row.label(), row.value()));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"livraison-" + report.section() + ".csv\"")
                .body(csv.toString());
    }

    private static void line(StringBuilder csv, Object... columns) {
        for (int i = 0; i < columns.length; i++) {
            if (i > 0) csv.append(';');
            Object column = columns[i];
            String value = column == null ? "" : column.toString();
            String head = value.stripLeading();
            if (column instanceof String && !head.isEmpty() && "=+-@\t\r\n".indexOf(head.charAt(0)) >= 0) {
                value = "'" + value;
            }
            csv.append('"').append(value.replace("\"", "\"\"")).append('"');
        }
        csv.append("\r\n");
    }
}
