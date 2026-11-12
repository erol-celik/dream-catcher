package com.dreamcatcher.dto.response;

import com.dreamcatcher.enums.ReportStatus;

import java.time.LocalDate;
import java.util.List;

/**
 * Weekly subconscious report as shown to the user.
 * title, summary and recurringThemes are only filled for COMPLETED reports.
 */
public record WeeklyReportResponse(
        Long id,
        ReportStatus status,
        LocalDate weekStart,
        LocalDate weekEnd,
        int dreamCount,
        String title,
        String summary,
        List<String> recurringThemes
) {
}
