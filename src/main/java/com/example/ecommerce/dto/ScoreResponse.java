package com.example.ecommerce.dto;

import java.time.Instant;

public record ScoreResponse(String sessionId, double purchaseProbability, long views, long carts, Instant updatedAt) {
}
