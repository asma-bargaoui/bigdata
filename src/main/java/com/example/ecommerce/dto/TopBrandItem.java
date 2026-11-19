package com.example.ecommerce.dto;

import java.math.BigDecimal;

public record TopBrandItem(String brand, long purchases, BigDecimal revenue) {
}
