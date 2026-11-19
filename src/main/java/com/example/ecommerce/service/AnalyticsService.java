package com.example.ecommerce.service;

import com.example.ecommerce.dto.FunnelItem;
import com.example.ecommerce.dto.PeakHourItem;
import com.example.ecommerce.dto.TopBrandItem;
import com.example.ecommerce.repository.EventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
public class AnalyticsService {
    private final EventRepository eventRepository;

    public AnalyticsService(EventRepository eventRepository) {
        this.eventRepository = eventRepository;
    }

    @Transactional(readOnly = true)
    public List<FunnelItem> getFunnel() {
        return eventRepository.countDistinctSessionsByEventType().stream()
                .map(row -> new FunnelItem((String) row[0], ((Number) row[1]).longValue()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<TopBrandItem> getTopBrands() {
        return eventRepository.findTopPurchaseBrands().stream()
                .map(row -> new TopBrandItem(
                        (String) row[0],
                        ((Number) row[1]).longValue(),
                        row[2] == null ? BigDecimal.ZERO : new BigDecimal(row[2].toString())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PeakHourItem> getPeakHours() {
        return eventRepository.countViewsByHour().stream()
                .filter(row -> row[0] != null)
                .map(row -> new PeakHourItem(((Number) row[0]).intValue(), ((Number) row[1]).longValue()))
                .toList();
    }
}
