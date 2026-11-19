package com.example.ecommerce.dto;

import java.math.BigDecimal;

public record SegmentResponse(Long userId, Long recency, long frequency, BigDecimal monetary, String segment) {
}
