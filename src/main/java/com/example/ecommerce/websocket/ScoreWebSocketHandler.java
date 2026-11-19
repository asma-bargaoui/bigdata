package com.example.ecommerce.websocket;

import com.example.ecommerce.dto.ScoreUpdate;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class ScoreWebSocketHandler extends TextWebSocketHandler {
    private static final Logger logger = LoggerFactory.getLogger(ScoreWebSocketHandler.class);

    private final ObjectMapper objectMapper;
    private final Set<WebSocketSession> sessions = ConcurrentHashMap.newKeySet();

    public ScoreWebSocketHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) {
        sessions.add(session);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
    }

    public void broadcast(ScoreUpdate update) {
        final String payload;
        try {
            payload = objectMapper.writeValueAsString(update);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize score update", exception);
        }
        TextMessage message = new TextMessage(payload);
        for (WebSocketSession session : sessions) {
            synchronized (session) {
                if (!session.isOpen()) {
                    sessions.remove(session);
                    continue;
                }
                try {
                    session.sendMessage(message);
                } catch (IOException exception) {
                    logger.warn("Could not send score update to websocket session {}", session.getId(), exception);
                    sessions.remove(session);
                }
            }
        }
    }
}
