package com.example.ecommerce.controller;

import com.example.ecommerce.dto.BotResponse;
import com.example.ecommerce.dto.EventResponse;
import com.example.ecommerce.dto.SimulationRequest;
import com.example.ecommerce.entity.Product;
import com.example.ecommerce.repository.ProductRepository;
import com.example.ecommerce.service.EventService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@RestController
@RequestMapping("/api/simulate")
public class SimulationController {
    private final EventService eventService;
    private final ProductRepository productRepository;

    public SimulationController(EventService eventService, ProductRepository productRepository) {
        this.eventService = eventService;
        this.productRepository = productRepository;
    }

    @PostMapping("/session")
    public List<EventResponse> simulateSession(@Valid @RequestBody SimulationRequest request) {
        List<Product> products = productRepository.findAll();
        if (products.isEmpty()) {
            throw new IllegalStateException("No products are available for session simulation");
        }
        // looks at two products, puts the second in the cart and buys it
        Product first = products.get(ThreadLocalRandom.current().nextInt(products.size()));
        Product second = products.get(ThreadLocalRandom.current().nextInt(products.size()));
        return eventService.simulateSession(
                request.userId(),
                UUID.randomUUID().toString(),
                List.of("view", "view", "cart", "purchase"),
                List.of(first, second, second, second),
                25
        );
    }

    @PostMapping("/bot")
    public BotResponse simulateBot() {
        List<Product> products = productRepository.findAll();
        if (products.isEmpty()) {
            throw new IllegalStateException("No products are available for bot simulation");
        }
        String sessionId = UUID.randomUUID().toString();
        List<String> eventTypes = new ArrayList<>(600);
        List<Product> selected = new ArrayList<>(600);
        for (int i = 0; i < 600; i++) {
            eventTypes.add("view");
            selected.add(products.get(ThreadLocalRandom.current().nextInt(products.size())));
        }
        // a normal-looking user id, so that only Pig's "more than 500 events" rule removes it
        long botUserId = 600_000_000L + ThreadLocalRandom.current().nextInt(1_000_000);
        eventService.simulateSession(botUserId, sessionId, eventTypes, selected, 1);
        return new BotResponse(sessionId, 600);
    }
}
