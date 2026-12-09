package com.example.livraison.demo;

enum DemoVolume {
    PETIT(20, 8, 100, 10),
    STANDARD(150, 30, 1200, 80),
    MANUEL(150, 30, 1200, 45),
    PERFORMANCE(1000, 150, 20000, 1000);

    final int clients;
    final int couriers;
    final int orders;
    final int incidents;

    DemoVolume(int clients, int couriers, int orders, int incidents) {
        this.clients = clients;
        this.couriers = couriers;
        this.orders = orders;
        this.incidents = incidents;
    }
}
