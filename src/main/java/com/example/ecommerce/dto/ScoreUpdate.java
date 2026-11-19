package com.example.ecommerce.dto;

import java.time.Instant;

public record ScoreUpdate(String sessionId, double purchaseProbability, Instant ts) {
}
