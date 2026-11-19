package com.example.ecommerce.dto;

import com.example.ecommerce.entity.Product;

import java.math.BigDecimal;

public record ProductResponse(
        Long productId,
        Long categoryId,
        String categoryCode,
        String brand,
        BigDecimal price,
        String name,
        String imageUrl
) {
    public static ProductResponse from(Product product) {
        return new ProductResponse(
                product.getProductId(), product.getCategoryId(), product.getCategoryCode(),
                product.getBrand(), product.getPrice(), product.getName(), product.getImageUrl()
        );
    }
}
