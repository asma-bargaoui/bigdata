package com.example.ecommerce.service;

import com.example.ecommerce.dto.FunnelItem;
import com.example.ecommerce.dto.PeakHourItem;
import com.example.ecommerce.dto.TopBrandItem;
import com.example.ecommerce.repository.EventRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Dashboard figures. They come from the Hive warehouse (results of the last
 * pipeline run) when a run has completed; before that, from MySQL directly.
 */
@Service
public class AnalyticsService {
    private final EventRepository eventRepository;
    private final HiveResultsStore hiveResults;

    public AnalyticsService(EventRepository eventRepository, HiveResultsStore hiveResults) {
        this.eventRepository = eventRepository;
        this.hiveResults = hiveResults;
    }

    @Transactional(readOnly = true)
    public List<FunnelItem> getFunnel() {
        List<Map<String, Object>> hive = hiveList("funnel");
        if (hive != null) {
            return hive.stream().map(r -> new FunnelItem(str(r.get("eventType")), lng(r.get("sessions")))).toList();
        }
        return eventRepository.countDistinctSessionsByEventType().stream()
                .map(row -> new FunnelItem((String) row[0], ((Number) row[1]).longValue()))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<TopBrandItem> getTopBrands() {
        List<Map<String, Object>> hive = hiveList("topBrands");
        if (hive != null) {
            return hive.stream().map(r -> new TopBrandItem(str(r.get("brand")), lng(r.get("purchases")),
                    new BigDecimal(String.valueOf(r.getOrDefault("revenue", 0))))).toList();
        }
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
        List<Map<String, Object>> hive = hiveList("peakHours");
        if (hive != null) {
            return hive.stream().map(r -> new PeakHourItem((int) lng(r.get("hour")), lng(r.get("views")))).toList();
        }
        return eventRepository.countViewsByHour().stream()
                .filter(row -> row[0] != null)
                .map(row -> new PeakHourItem(((Number) row[0]).intValue(), ((Number) row[1]).longValue()))
                .toList();
    }

    /** Where the figures come from, when they were computed, and the warehouse size. */
    public Map<String, Object> getSummary() {
        Map<String, Object> summary = new LinkedHashMap<>();
        hiveResults.results().ifPresentOrElse(results -> {
            summary.put("source", "hive");
            summary.put("updatedAt", hiveResults.updatedAt().map(Object::toString).orElse(null));
            for (String key : List.of("totalEvents", "days", "sessions", "purchasedSessions", "categories")) {
                summary.put(key, results.get(key));
            }
        }, () -> summary.put("source", "mysql"));
        return summary;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> hiveList(String key) {
        return hiveResults.results().map(r -> (List<Map<String, Object>>) r.get(key)).orElse(null);
    }

    private static String str(Object value) {
        return value == null ? null : value.toString();
    }

    private static long lng(Object value) {
        return value instanceof Number n ? n.longValue() : Long.parseLong(String.valueOf(value));
    }
}
