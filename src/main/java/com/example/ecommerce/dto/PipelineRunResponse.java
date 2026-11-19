package com.example.ecommerce.dto;

import java.util.List;

public record PipelineRunResponse(String status, List<PipelineStageResponse> stages) {
}
