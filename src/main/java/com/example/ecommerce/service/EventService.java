package com.example.ecommerce.service;

import com.example.ecommerce.dto.EventRequest;
import com.example.ecommerce.dto.EventResponse;
import com.example.ecommerce.entity.ClickEvent;
import com.example.ecommerce.entity.Product;
import com.example.ecommerce.repository.EventRepository;
import com.example.ecommerce.repository.ProductRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.NoSuchElementException;

@Service
public class EventService {
    private static final DateTimeFormatter EVENT_TIME_FORMAT =
            DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss 'UTC'");

    private final EventRepository eventRepository;
    private final ProductRepository productRepository;
    private final ApplicationEventPublisher eventPublisher;

    public EventService(
            EventRepository eventRepository,
            ProductRepository productRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this.eventRepository = eventRepository;
        this.productRepository = productRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public EventResponse createEvent(EventRequest request) {
        Product product = productRepository.findById(request.productId())
                .orElseThrow(() -> new NoSuchElementException("Product not found: " + request.productId()));
        ClickEvent event = newEvent(request.eventType(), product, request.userId(), request.sessionId());
        ClickEvent saved = eventRepository.save(event);
        EventResponse response = EventResponse.from(saved);
        eventPublisher.publishEvent(new EventCreatedEvent(this, response));
        return response;
    }

    @Transactional(readOnly = true)
    public List<EventResponse> getEvents(int limit, Long afterId) {
        PageRequest page = PageRequest.of(0, limit);
        List<ClickEvent> events = afterId == null
                ? eventRepository.findAllByOrderByIdDesc(page)
                : eventRepository.findByIdLessThanOrderByIdDesc(afterId, page);
        return events.stream().map(EventResponse::from).toList();
    }

    /**
     * Inserts a whole session at once. Events are spaced {@code secondsBetween} apart and end now,
     * so the session has a realistic duration (Hive's duration_sec feature).
     */
    @Transactional
    public List<EventResponse> simulateSession(Long userId, String sessionId, List<String> eventTypes,
                                               List<Product> products, int secondsBetween) {
        List<ClickEvent> events = new java.util.ArrayList<>();
        LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
        int n = eventTypes.size();
        for (int i = 0; i < n; i++) {
            ClickEvent event = newEvent(eventTypes.get(i), products.get(i), userId, sessionId);
            event.setEventTime(EVENT_TIME_FORMAT.format(now.minusSeconds((long) (n - 1 - i) * secondsBetween)));
            events.add(event);
        }
        List<ClickEvent> saved = eventRepository.saveAll(events);
        List<EventResponse> responses = saved.stream().map(EventResponse::from).toList();
        responses.forEach(response -> eventPublisher.publishEvent(new EventCreatedEvent(this, response)));
        return responses;
    }

    private ClickEvent newEvent(String eventType, Product product, Long userId, String sessionId) {
        ClickEvent event = new ClickEvent();
        event.setEventTime(EVENT_TIME_FORMAT.format(LocalDateTime.now(ZoneOffset.UTC)));
        event.setEventType(eventType);
        event.setProductId(product.getProductId());
        event.setCategoryId(product.getCategoryId());
        event.setCategoryCode(product.getCategoryCode());
        event.setBrand(product.getBrand());
        event.setPrice(product.getPrice());
        event.setUserId(userId);
        event.setUserSession(sessionId);
        return event;
    }

    public record EventCreatedEvent(Object source, EventResponse event) {
    }
}
