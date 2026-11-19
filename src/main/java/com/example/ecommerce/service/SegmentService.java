package com.example.ecommerce.service;

import com.example.ecommerce.dto.SegmentResponse;

public interface SegmentService {
    SegmentResponse getSegment(Long userId);
}
