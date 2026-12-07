package com.example.ecommerce.dto;

import java.time.Instant;
import java.util.List;

/** status: running, done or failed. error and log are set when the run failed. */
public record PipelineRunResponse(
        String runId,
        String status,
        Instant startedAt,
        Instant finishedAt,
        Long newRows,
        String error,
        List<String> log,
        List<PipelineStageResponse> stages
) {
}
