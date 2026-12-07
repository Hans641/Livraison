package com.example.livraison.dto.request;

import jakarta.validation.constraints.Size;

public record ClientSearchRequest(@Size(max = 255) String recherche, Boolean withOrders, Boolean withEmail) {}
