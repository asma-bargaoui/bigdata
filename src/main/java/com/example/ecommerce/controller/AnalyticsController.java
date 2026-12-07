package com.example.ecommerce.controller;

import com.example.ecommerce.dto.FunnelItem;
import com.example.ecommerce.dto.PeakHourItem;
import com.example.ecommerce.dto.TopBrandItem;
import com.example.ecommerce.service.AnalyticsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {
    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/funnel")
    public List<FunnelItem> getFunnel() {
        return analyticsService.getFunnel();
    }

    @GetMapping("/top-brands")
    public List<TopBrandItem> getTopBrands() {
        return analyticsService.getTopBrands();
    }

    @GetMapping("/summary")
    public java.util.Map<String, Object> getSummary() {
        return analyticsService.getSummary();
    }

    @GetMapping("/peak-hours")
    public List<PeakHourItem> getPeakHours() {
        return analyticsService.getPeakHours();
    }
}
