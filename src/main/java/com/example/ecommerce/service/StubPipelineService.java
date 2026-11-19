package com.example.ecommerce.service;

import com.example.ecommerce.dto.PipelineRunResponse;
import com.example.ecommerce.dto.PipelineStageResponse;
import jakarta.annotation.PreDestroy;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class StubPipelineService implements PipelineService {
    private static final List<String> STAGE_NAMES = List.of("mysql", "sqoop", "pig", "hive", "spark");
    private final Map<String, RunState> runs = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();

    @Override
    public String startRun() {
        String runId = UUID.randomUUID().toString();
        RunState state = new RunState();
        runs.put(runId, state);
        try {
            executor.execute(() -> runStages(state));
        } catch (RuntimeException exception) {
            runs.remove(runId);
            throw exception;
        }
        return runId;
    }

    @Override
    public PipelineRunResponse getRun(String runId) {
        RunState state = runs.get(runId);
        if (state == null) {
            throw new NoSuchElementException("Pipeline run not found: " + runId);
        }
        return state.snapshot();
    }

    private void runStages(RunState state) {
        try {
            for (int index = 0; index < STAGE_NAMES.size(); index++) {
                state.begin(index);
                long startedAt = System.nanoTime();
                Thread.sleep(ThreadLocalRandom.current().nextLong(1000, 2001));
                state.finish(index, (System.nanoTime() - startedAt) / 1_000_000);
            }
            state.setStatus("done");
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            state.setStatus("failed");
        }
    }

    @PreDestroy
    public void shutdown() {
        executor.shutdownNow();
    }

    private static final class RunState {
        private String status = "running";
        private final List<PipelineStageResponse> stages = new ArrayList<>();

        private RunState() {
            for (String name : STAGE_NAMES) {
                stages.add(new PipelineStageResponse(name, "idle", 0, 0, 0, List.of(), List.of()));
            }
        }

        private synchronized void begin(int index) {
            PipelineStageResponse stage = stages.get(index);
            stages.set(index, new PipelineStageResponse(
                    stage.name(), "running", 0, stage.rowsIn(), stage.rowsOut(),
                    stage.sampleBefore(), stage.sampleAfter()
            ));
        }

        private synchronized void finish(int index, long durationMs) {
            PipelineStageResponse stage = stages.get(index);
            long rowsIn = 100_000 - (index * 5_000L);
            long rowsOut = rowsIn - 5_000;
            List<Map<String, Object>> before = List.of(Map.of("eventType", "view", "rows", rowsIn));
            List<Map<String, Object>> after = List.of(Map.of("eventType", "purchase", "rows", rowsOut));
            stages.set(index, new PipelineStageResponse(
                    stage.name(), "done", durationMs,
                    rowsIn, rowsOut, before, after
            ));
        }

        private synchronized void setStatus(String status) {
            this.status = status;
        }

        private synchronized PipelineRunResponse snapshot() {
            return new PipelineRunResponse(status, List.copyOf(stages));
        }
    }
}
