package com.dreamcatcher.controller;

import com.dreamcatcher.dto.response.WeeklyReportResponse;
import com.dreamcatcher.service.WeeklyAnalysisService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for weekly subconscious reports.
 */
@RestController
@RequestMapping("/api/v1/reports")
@RequiredArgsConstructor
public class ReportController {

    private final WeeklyAnalysisService weeklyAnalysisService;

    /**
     * Retrieves the authenticated user's most recent weekly report.
     * GET /api/v1/reports/latest
     *
     * Returns 204 when the user has no report yet. The client polls this
     * endpoint while a report is PENDING.
     */
    @GetMapping("/latest")
    public ResponseEntity<WeeklyReportResponse> getLatestReport(@AuthenticationPrincipal Long userId) {
        return weeklyAnalysisService.getLatestReport(userId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

}
