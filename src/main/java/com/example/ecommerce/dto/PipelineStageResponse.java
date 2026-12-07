package com.example.ecommerce.dto;

import java.util.List;
import java.util.Map;

/**
 * One layer of a pipeline run. status: idle, running, done, failed or skipped.
 * Counts and duration are null until the stage has finished.
 */
public record PipelineStageResponse(
        String name,
        String status,
        Long durationMs,
        Long rowsIn,
        Long rowsOut,
        List<String> notes,
        List<Map<String, Object>> sampleBefore,
        List<Map<String, Object>> sampleAfter
) {
}
