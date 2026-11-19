package com.example.ecommerce.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

public record EventRequest(
        @NotNull @Positive Long userId,
        @NotBlank String sessionId,
        @NotBlank @Pattern(regexp = "view|cart|purchase") String eventType,
        @NotNull @Positive Long productId
) {
}
