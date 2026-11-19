package com.example.ecommerce.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "events")
@Getter
@Setter
@NoArgsConstructor
public class ClickEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "event_time", nullable = false, length = 30)
    private String eventTime;

    @Column(name = "event_type", nullable = false, length = 20)
    private String eventType;

    @Column(name = "product_id")
    private Long productId;

    @Column(name = "category_id")
    private Long categoryId;

    @Column(name = "category_code", length = 100)
    private String categoryCode;

    @Column(length = 50)
    private String brand;

    @Column(precision = 10, scale = 2)
    private BigDecimal price;

    @Column(name = "user_id")
    private Long userId;

    @Column(name = "user_session", length = 50)
    private String userSession;
}
