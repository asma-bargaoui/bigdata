package com.example.ecommerce.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * The latest analytics computed by Hive at the end of a pipeline run
 * (funnel, top brands, peak hours, categories, warehouse size).
 * Kept on disk so the dashboard still shows Hive figures after a backend restart.
 */
@Component
public class HiveResultsStore {
    private static final Logger log = LoggerFactory.getLogger(HiveResultsStore.class);

    private final Path file;
    private final ObjectMapper mapper;
    private volatile Map<String, Object> results;
    private volatile Instant updatedAt;

    public HiveResultsStore(@Value("${pipeline.hive-cache:data/hive-analytics.json}") String path, ObjectMapper mapper) {
        this.file = Path.of(path);
        this.mapper = mapper;
        load();
    }

    public synchronized void update(Map<String, Object> newResults) {
        results = newResults;
        updatedAt = Instant.now();
        try {
            Files.createDirectories(file.toAbsolutePath().getParent());
            Map<String, Object> saved = new LinkedHashMap<>();
            saved.put("updatedAt", updatedAt.toString());
            saved.put("results", newResults);
            mapper.writerWithDefaultPrettyPrinter().writeValue(file.toFile(), saved);
        } catch (IOException exception) {
            log.warn("Could not save Hive results to {}", file, exception);
        }
    }

    public Optional<Map<String, Object>> results() {
        return Optional.ofNullable(results);
    }

    public Optional<Instant> updatedAt() {
        return Optional.ofNullable(updatedAt);
    }

    private void load() {
        if (!Files.exists(file)) {
            return;
        }
        try {
            Map<String, Object> saved = mapper.readValue(file.toFile(), new TypeReference<>() {
            });
            @SuppressWarnings("unchecked")
            Map<String, Object> loaded = (Map<String, Object>) saved.get("results");
            results = loaded;
            updatedAt = Instant.parse(String.valueOf(saved.get("updatedAt")));
        } catch (IOException | RuntimeException exception) {
            log.warn("Could not read Hive results from {}", file, exception);
        }
    }
}
