package com.example.ecommerce.controller;

import com.example.ecommerce.dto.ScoreResponse;
import com.example.ecommerce.service.ScoringService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/sessions")
public class ScoringController {
    private final ScoringService scoringService;

    public ScoringController(ScoringService scoringService) {
        this.scoringService = scoringService;
    }

    @GetMapping("/{sessionId}/score")
    public ScoreResponse getScore(@PathVariable String sessionId) {
        return scoringService.getScore(sessionId);
    }
}
