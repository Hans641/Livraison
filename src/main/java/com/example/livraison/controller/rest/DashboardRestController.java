package com.example.livraison.controller.rest;

import com.example.livraison.dto.response.DashboardActivity;
import com.example.livraison.dto.response.DashboardPulse;
import com.example.livraison.service.DashboardService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardRestController {
    private final DashboardService dashboard;

    @GetMapping("/activity")
    public DashboardActivity activity(@RequestParam(defaultValue = "week") String period,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return dashboard.activity(period, from, to);
    }

    @GetMapping("/pulse")
    public DashboardPulse pulse() { return dashboard.pulse(); }
}
