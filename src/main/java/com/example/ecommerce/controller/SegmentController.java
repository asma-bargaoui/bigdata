package com.example.ecommerce.controller;

import com.example.ecommerce.dto.SegmentResponse;
import com.example.ecommerce.service.SegmentService;
import jakarta.validation.constraints.Positive;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping("/api/users")
public class SegmentController {
    private final SegmentService segmentService;

    public SegmentController(SegmentService segmentService) {
        this.segmentService = segmentService;
    }

    @GetMapping("/{userId}/segment")
    public SegmentResponse getSegment(@PathVariable @Positive Long userId) {
        return segmentService.getSegment(userId);
    }
}
