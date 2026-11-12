package com.dreamcatcher.service;

import com.dreamcatcher.ai.AiClient;
import com.dreamcatcher.ai.DreamAnalysisResult;
import com.dreamcatcher.ai.WeeklyAnalysisResult;
import com.dreamcatcher.dto.response.WeeklyReportResponse;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamTag;
import com.dreamcatcher.entity.WeeklyReport;
import com.dreamcatcher.enums.ReportStatus;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.WeeklyReportRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Service responsible for generating and serving the weekly psychological report.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class WeeklyAnalysisService {

    private final AiClient aiClient;
    private final DreamRepository dreamRepository;
    private final WeeklyReportRepository weeklyReportRepository;
    private final DreamAnalysisService dreamAnalysisService;
    private final ObjectMapper objectMapper;

    /**
     * Returns the user's most recent weekly report, if any.
     */
    @Transactional(readOnly = true)
    public Optional<WeeklyReportResponse> getLatestReport(Long userId) {
        return weeklyReportRepository.findFirstByUserIdOrderByWeekStartDesc(userId).map(this::toResponse);
    }

    /**
     * Processes a pending pattern analysis asynchronously.
     * Fetches dreams within the week's dates, calls the AI, and saves the output.
     */
    @Async
    @Transactional
    public void processReportAsync(Long reportId, LocalDate weekStart, LocalDate weekEnd) {
        log.info("Starting async pattern analysis for reportId={}", reportId);

        try {
            WeeklyReport report = weeklyReportRepository.findById(reportId).orElse(null);
            if (report == null || report.getStatus() != ReportStatus.PENDING) {
                log.warn("Report {} no longer exists or is not PENDING, aborting pattern analysis.", reportId);
                return;
            }

            Long userId = report.getUser().getId();

            List<Dream> validDreams = dreamRepository
                    .findByUserIdWithTagsAndSentimentAndDateRange(userId, weekStart, weekEnd)
                    .stream()
                    .filter(d -> Boolean.TRUE.equals(d.getIsValid()))
                    .toList();

            List<Map<String, Object>> minifiedDreams = new ArrayList<>();
            for (Dream dream : validDreams) {
                minifiedDreams.add(minify(dream));
            }
            minifiedDreams.removeIf(entry -> ((List<?>) entry.get("tags")).isEmpty());

            if (minifiedDreams.isEmpty()) {
                log.warn("No analyzable dreams found for reportId={}, marking as FAILED.", reportId);
                report.setStatus(ReportStatus.FAILED);
                weeklyReportRepository.save(report);
                return;
            }

            String tagsJson = objectMapper.writeValueAsString(minifiedDreams);
            log.debug("Sending minified dreams to AI for user={}: {}", userId, tagsJson);

            WeeklyAnalysisResult result = aiClient.generateWeeklyReport(tagsJson);

            report.setInputTags(tagsJson);
            report.setReportContent(objectMapper.writeValueAsString(result));
            report.setStatus(ReportStatus.COMPLETED);

            weeklyReportRepository.save(report);
            log.info("Subconscious pattern analysis completed successfully for reportId={}", reportId);

        } catch (Exception e) {
            log.error("Failed to generate weekly report for reportId={}: {}", reportId, e.getMessage());
            try {
                weeklyReportRepository.findById(reportId).ifPresent(r -> {
                    r.setStatus(ReportStatus.FAILED);
                    weeklyReportRepository.save(r);
                });
            } catch (Exception inner) {
                log.error("Failed to set status to FAILED for reportId={}", reportId);
            }
        }
    }

    /**
     * Token-optimized representation of one dream. Dreams whose background analysis
     * has not produced tags yet (e.g. synced moments ago) are analyzed here first.
     */
    private Map<String, Object> minify(Dream dream) {
        List<String> tags = dream.getTags() == null
                ? List.of()
                : dream.getTags().stream().map(DreamTag::getTag).toList();
        String sentiment = dream.getSentiment() != null && dream.getSentiment().getSentiment() != null
                ? dream.getSentiment().getSentiment().name()
                : "NEUTRAL";

        if (tags.isEmpty()) {
            DreamAnalysisResult analysis =
                    dreamAnalysisService.persistAnalysis(dream, aiClient.analyzeDream(dream.getContent()));
            tags = analysis.tags();
            sentiment = analysis.sentiment();
        }

        Map<String, Object> map = new LinkedHashMap<>();
        map.put("day", dream.getDreamDate().getDayOfMonth());
        map.put("tags", tags);
        map.put("sentiment", sentiment);
        return map;
    }

    private WeeklyReportResponse toResponse(WeeklyReport report) {
        WeeklyAnalysisResult content = parseContent(report);
        return new WeeklyReportResponse(
                report.getId(),
                report.getStatus(),
                report.getWeekStart(),
                report.getWeekEnd(),
                report.getDreamCount(),
                content != null ? content.title() : null,
                content != null ? content.summary() : null,
                content != null && content.recurringThemes() != null ? content.recurringThemes() : List.of()
        );
    }

    private WeeklyAnalysisResult parseContent(WeeklyReport report) {
        if (report.getReportContent() == null) {
            return null;
        }
        try {
            return objectMapper.readValue(report.getReportContent(), WeeklyAnalysisResult.class);
        } catch (JsonProcessingException e) {
            log.warn("Unreadable report content for reportId={}", report.getId());
            return null;
        }
    }

}
