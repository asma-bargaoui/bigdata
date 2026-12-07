package com.example.ecommerce.service;

import com.example.ecommerce.dto.ScoreResponse;
import com.example.ecommerce.repository.EventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Service
public class StubScoringService implements ScoringService {
    private final EventRepository eventRepository;

    public StubScoringService(EventRepository eventRepository) {
        this.eventRepository = eventRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public ScoreResponse getScore(String sessionId) {
        long views = eventRepository.countByUserSessionAndEventType(sessionId, "view");
        long carts = eventRepository.countByUserSessionAndEventType(sessionId, "cart");
        return new ScoreResponse(sessionId, calculatePurchaseProbability(sessionId), views, carts, Instant.now());
    }

    @Override
    @Transactional(readOnly = true)
    public double calculatePurchaseProbability(String sessionId) {
        long views = eventRepository.countByUserSessionAndEventType(sessionId, "view");
        long carts = eventRepository.countByUserSessionAndEventType(sessionId, "cart");
        return Math.min(0.95, Math.round((0.05 + views * 0.05 + carts * 0.25) * 100.0) / 100.0);
    }
}
