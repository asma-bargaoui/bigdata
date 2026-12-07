package com.example.ecommerce.service;

import com.example.ecommerce.dto.PipelineRunResponse;

import java.util.Optional;

public interface PipelineService {
    String startRun();

    PipelineRunResponse getRun(String runId);

    Optional<PipelineRunResponse> getLatestRun();
}
