package com.example.ecommerce.controller;

import com.example.ecommerce.dto.EventRequest;
import com.example.ecommerce.dto.EventResponse;
import com.example.ecommerce.service.EventService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Validated
@RestController
@RequestMapping("/api/events")
public class EventController {
    private final EventService eventService;

    public EventController(EventService eventService) {
        this.eventService = eventService;
    }

    @PostMapping
    public EventResponse createEvent(@Valid @RequestBody EventRequest request) {
        return eventService.createEvent(request);
    }

    @GetMapping
    public List<EventResponse> getEvents(
            @RequestParam(defaultValue = "50") @Min(1) int limit,
            @RequestParam(required = false) @Positive Long afterId
    ) {
        if (limit > 1000) {
            throw new IllegalArgumentException("limit must not exceed 1000");
        }
        return eventService.getEvents(limit, afterId);
    }
}
