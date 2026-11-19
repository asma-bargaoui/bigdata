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

    @GetMapping("/runs/{runId}")
    public PipelineRunResponse getRun(@PathVariable String runId) {
        return pipelineService.getRun(runId);
    }
}
