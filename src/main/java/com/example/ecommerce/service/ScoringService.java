package com.example.ecommerce.service;

import com.example.ecommerce.dto.ScoreResponse;

public interface ScoringService {
    ScoreResponse getScore(String sessionId);

    double calculatePurchaseProbability(String sessionId);
}
