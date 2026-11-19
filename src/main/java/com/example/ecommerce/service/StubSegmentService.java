package com.example.ecommerce.service;

import com.example.ecommerce.dto.SegmentResponse;
import com.example.ecommerce.entity.ClickEvent;
import com.example.ecommerce.repository.EventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

@Service
public class StubSegmentService implements SegmentService {
    private static final DateTimeFormatter EVENT_TIME_FORMAT =
            DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss 'UTC'");

    private final EventRepository eventRepository;

    public StubSegmentService(EventRepository eventRepository) {
        this.eventRepository = eventRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public SegmentResponse getSegment(Long userId) {
        long frequency = eventRepository.countByUserId(userId);
        BigDecimal monetary = eventRepository.sumPurchasesByUserId(userId);
        Long recency = null;
        ClickEvent latest = eventRepository.findTopByUserIdOrderByIdDesc(userId).orElse(null);
        if (latest != null) {
            LocalDateTime lastSeen = LocalDateTime.parse(latest.getEventTime(), EVENT_TIME_FORMAT);
            recency = Math.max(0, Duration.between(lastSeen, LocalDateTime.now(ZoneOffset.UTC)).toDays());
        }
        if (monetary == null) {
            monetary = BigDecimal.ZERO;
        }
        String segment = frequency == 0 ? "new"
                : monetary.signum() > 0 ? "customer"
                : frequency >= 10 ? "active" : "visitor";
        return new SegmentResponse(userId, recency, frequency, monetary, segment);
    }
}
