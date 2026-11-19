package com.example.ecommerce.dto;

import java.time.Instant;

public record ScoreResponse(String sessionId, double purchaseProbability, Instant updatedAt) {
}
