package com.example.ecommerce.service;

import com.example.ecommerce.dto.PipelineRunResponse;
import com.example.ecommerce.dto.PipelineStageResponse;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Runs one pipeline cycle on the Cloudera VM over SSH:
 * {@code ssh cloudera "bash ~/project/pipeline/run_cycle.sh"}.
 * The script prints one line per event ({@code @@BEGIN}, {@code @@STAGE}, ...),
 * which this class turns into the run status the Pipeline page polls.
 */
@Service
public class SshPipelineService implements PipelineService {
    private static final Logger log = LoggerFactory.getLogger(SshPipelineService.class);
    private static final List<String> STAGE_NAMES = List.of("mysql", "sqoop", "pig", "hive", "spark");
    private static final TypeReference<Map<String, Object>> JSON_MAP = new TypeReference<>() {
    };

    private final String sshHost;
    private final String command;
    private final ObjectMapper mapper;
    private final HiveResultsStore hiveResults;
    private final Map<String, Run> runs = new ConcurrentHashMap<>();
    private final AtomicInteger counter = new AtomicInteger();
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile Run latest;

    public SshPipelineService(
            @Value("${pipeline.ssh-host:cloudera}") String sshHost,
            @Value("${pipeline.command:bash ~/project/pipeline/run_cycle.sh}") String command,
            ObjectMapper mapper,
            HiveResultsStore hiveResults
    ) {
        this.sshHost = sshHost;
        this.command = command;
        this.mapper = mapper;
        this.hiveResults = hiveResults;
    }

    @Override
    public synchronized String startRun() {
        if (latest != null && latest.isRunning()) {
            throw new IllegalStateException("A pipeline run is already in progress (run " + latest.id + ").");
        }
        Run run = new Run(String.valueOf(counter.incrementAndGet()));
        runs.put(run.id, run);
        latest = run;
        executor.execute(() -> execute(run));
        return run.id;
    }

    @Override
    public PipelineRunResponse getRun(String runId) {
        Run run = runs.get(runId);
        if (run == null) {
            throw new NoSuchElementException("Pipeline run not found: " + runId);
        }
        return run.snapshot();
    }

    @Override
    public Optional<PipelineRunResponse> getLatestRun() {
        Run run = latest;
        return run == null ? Optional.empty() : Optional.of(run.snapshot());
    }

    private void execute(Run run) {
        ProcessBuilder builder = new ProcessBuilder(
                "ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", sshHost, command);
        log.info("Pipeline run {}: {}", run.id, String.join(" ", builder.command()));
        try {
            Process process = builder.start();
            Thread stderr = new Thread(() -> drain(process.getErrorStream(), run), "pipeline-stderr-" + run.id);
            stderr.setDaemon(true);
            stderr.start();
            try (BufferedReader reader = new BufferedReader(
                    new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    handle(run, line);
                }
            }
            int exitCode = process.waitFor();
            stderr.join(2000);
            run.finish(exitCode);
        } catch (IOException exception) {
            run.fail("mysql", "Could not start ssh: " + exception.getMessage());
            run.finish(-1);
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            run.fail(null, "Interrupted");
            run.finish(-1);
        }
        log.info("Pipeline run {} finished: {}", run.id, run.snapshot().status());
    }

    private void handle(Run run, String line) {
        try {
            if (line.startsWith("@@BEGIN ")) {
                run.begin(line.substring(8).trim());
            } else if (line.startsWith("@@STAGE ")) {
                run.stage(mapper.readValue(line.substring(8), JSON_MAP));
            } else if (line.startsWith("@@ANALYTICS ")) {
                hiveResults.update(mapper.readValue(line.substring(12), JSON_MAP));
            } else if (line.startsWith("@@INFO ")) {
                run.info(line.substring(7));
            } else if (line.startsWith("@@ERROR ")) {
                String rest = line.substring(8);
                int space = rest.indexOf(' ');
                run.fail(space < 0 ? rest : rest.substring(0, space), space < 0 ? "" : rest.substring(space + 1));
            } else if (line.startsWith("@@LOG ")) {
                run.log(line.substring(6));
            } else if (line.startsWith("@@DONE")) {
                run.markDone();
            }
        } catch (IOException exception) {
            log.warn("Unreadable pipeline line: {}", line, exception);
        }
    }

    private void drain(InputStream stream, Run run) {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (!line.contains("post-quantum") && !line.contains("store now") && !line.contains("pq.html")) {
                    run.stderr(line);
                }
            }
        } catch (IOException ignored) {
            // process ended
        }
    }

    @PreDestroy
    public void shutdown() {
        executor.shutdownNow();
    }

    private static final class Stage {
        final String name;
        String status = "idle";
        long startedAt;
        Long durationMs;
        Long rowsIn;
        Long rowsOut;
        List<String> notes = List.of();
        List<Map<String, Object>> before = List.of();
        List<Map<String, Object>> after = List.of();

        Stage(String name) {
            this.name = name;
        }

        PipelineStageResponse toResponse() {
            return new PipelineStageResponse(name, status, durationMs, rowsIn, rowsOut, notes, before, after);
        }
    }

    private static final class Run {
        final String id;
        final Instant startedAt = Instant.now();
        final Map<String, Stage> stages = new LinkedHashMap<>();
        final List<String> log = new ArrayList<>();
        final Deque<String> stderrTail = new ArrayDeque<>();
        Instant finishedAt;
        String status = "running";
        String error;
        Long newRows;
        boolean done;

        Run(String id) {
            this.id = id;
            STAGE_NAMES.forEach(name -> stages.put(name, new Stage(name)));
        }

        synchronized boolean isRunning() {
            return "running".equals(status);
        }

        synchronized void begin(String name) {
            Stage stage = stages.get(name);
            if (stage != null) {
                stage.status = "running";
                stage.startedAt = System.currentTimeMillis();
            }
        }

        @SuppressWarnings("unchecked")
        synchronized void stage(Map<String, Object> json) {
            Stage stage = stages.get(String.valueOf(json.get("name")));
            if (stage == null) {
                return;
            }
            stage.status = String.valueOf(json.getOrDefault("status", "done"));
            stage.durationMs = asLong(json.get("durationMs"));
            stage.rowsIn = asLong(json.get("rowsIn"));
            stage.rowsOut = asLong(json.get("rowsOut"));
            stage.notes = (List<String>) json.getOrDefault("notes", List.of());
            stage.before = (List<Map<String, Object>>) json.getOrDefault("sampleBefore", List.of());
            stage.after = (List<Map<String, Object>>) json.getOrDefault("sampleAfter", List.of());
        }

        synchronized void info(String text) {
            for (String part : text.split("\\s+")) {
                if (part.startsWith("newRows=")) {
                    newRows = asLong(part.substring(8));
                }
            }
        }

        synchronized void fail(String stageName, String message) {
            error = message;
            Stage stage = stageName == null ? null : stages.get(stageName);
            if (stage == null) {
                stage = stages.values().stream().filter(s -> "running".equals(s.status)).findFirst().orElse(null);
            }
            if (stage != null) {
                stage.status = "failed";
                if (stage.startedAt > 0) {
                    stage.durationMs = System.currentTimeMillis() - stage.startedAt;
                }
                stage.notes = List.of(message);
            }
        }

        synchronized void log(String line) {
            if (log.size() < 40) {
                log.add(line);
            }
        }

        synchronized void stderr(String line) {
            stderrTail.addLast(line);
            while (stderrTail.size() > 15) {
                stderrTail.removeFirst();
            }
        }

        synchronized void markDone() {
            done = true;
        }

        synchronized void finish(int exitCode) {
            finishedAt = Instant.now();
            if (error == null && exitCode == 0 && done) {
                status = "done";
                return;
            }
            status = "failed";
            if (error == null) {
                fail(null, "The pipeline stopped (exit code " + exitCode + ").");
            }
            if (log.isEmpty()) {
                log.addAll(stderrTail);
            }
        }

        synchronized PipelineRunResponse snapshot() {
            List<PipelineStageResponse> list = stages.values().stream().map(Stage::toResponse).toList();
            return new PipelineRunResponse(id, status, startedAt, finishedAt, newRows, error, List.copyOf(log), list);
        }

        private static Long asLong(Object value) {
            if (value instanceof Number number) {
                return number.longValue();
            }
            try {
                return value == null ? null : Long.parseLong(value.toString().trim());
            } catch (NumberFormatException exception) {
                return null;
            }
        }
    }
}
