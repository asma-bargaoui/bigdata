package com.example.ecommerce.dto;

import com.example.ecommerce.entity.ClickEvent;

import java.math.BigDecimal;

public record EventResponse(
        Long id,
        String eventTime,
        String eventType,
        Long productId,
        Long categoryId,
        String categoryCode,
        String brand,
        BigDecimal price,
        Long userId,
        String userSession
) {
    public static EventResponse from(ClickEvent event) {
        return new EventResponse(
                event.getId(), event.getEventTime(), event.getEventType(), event.getProductId(),
                event.getCategoryId(), event.getCategoryCode(), event.getBrand(), event.getPrice(),
                event.getUserId(), event.getUserSession()
        );
    }
}
