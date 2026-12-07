package com.example.livraison.dto.response;

public record OrderSummary(long total, long pending, long inProgress, long delivered, long assigned, long moving) {}
