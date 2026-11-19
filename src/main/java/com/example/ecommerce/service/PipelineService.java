package com.example.ecommerce.service;

import com.example.ecommerce.dto.PipelineRunResponse;

public interface PipelineService {
    String startRun();

    PipelineRunResponse getRun(String runId);
}
