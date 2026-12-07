package com.example.livraison.entity.enums;

public enum StatutCommande {
    CREEE,
    ASSIGNEE,
    PRISE_EN_CHARGE,
    EN_TRANSIT,
    LIVREE,
    ANNULEE,
    ECHEC_LIVRAISON,
    RETOURNEE;

    public static final java.util.List<StatutCommande> A_SUIVRE =
            java.util.List.of(CREEE, ASSIGNEE, PRISE_EN_CHARGE, EN_TRANSIT);
}
