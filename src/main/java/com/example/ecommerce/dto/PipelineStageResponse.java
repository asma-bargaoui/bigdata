package com.example.ecommerce.dto;

import java.util.List;
import java.util.Map;

public record PipelineStageResponse(
        String name,
        String status,
        long durationMs,
        long rowsIn,
        long rowsOut,
        List<Map<String, Object>> sampleBefore,
        List<Map<String, Object>> sampleAfter
) {
}
