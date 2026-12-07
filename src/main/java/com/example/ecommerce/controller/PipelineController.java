package com.example.ecommerce.controller;

import com.example.ecommerce.dto.PipelineRunResponse;
import com.example.ecommerce.dto.PipelineStartResponse;
import com.example.ecommerce.service.PipelineService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/pipeline")
public class PipelineController {
    private final PipelineService pipelineService;

    public PipelineController(PipelineService pipelineService) {
        this.pipelineService = pipelineService;
    }

    @PostMapping("/sync")
    public PipelineStartResponse startSync() {
        return new PipelineStartResponse(pipelineService.startRun());
    }

    /** The most recent run (also while it is running); 404 if none since the backend started. */
    @GetMapping("/latest")
    public PipelineRunResponse getLatest() {
        return pipelineService.getLatestRun()
                .orElseThrow(() -> new java.util.NoSuchElementException("No pipeline run yet"));
    }

    @GetMapping("/runs/{runId}")
    public PipelineRunResponse getRun(@PathVariable String runId) {
        return pipelineService.getRun(runId);
    }
}
