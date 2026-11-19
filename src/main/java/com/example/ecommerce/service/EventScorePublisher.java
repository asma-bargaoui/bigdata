package com.example.ecommerce.service;

import com.example.ecommerce.dto.ScoreResponse;
import com.example.ecommerce.dto.ScoreUpdate;
import com.example.ecommerce.websocket.ScoreWebSocketHandler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;

@Component
public class EventScorePublisher {
    private final ScoringService scoringService;
    private final ScoreWebSocketHandler webSocketHandler;

    public EventScorePublisher(ScoringService scoringService, ScoreWebSocketHandler webSocketHandler) {
        this.scoringService = scoringService;
        this.webSocketHandler = webSocketHandler;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onEventCreated(EventService.EventCreatedEvent event) {
        String sessionId = event.event().userSession();
        ScoreResponse score = scoringService.getScore(sessionId);
        webSocketHandler.broadcast(new ScoreUpdate(sessionId, score.purchaseProbability(), Instant.now()));
    }
}
