package com.dreamcatcher.service;

import com.dreamcatcher.ai.AiClient;
import com.dreamcatcher.ai.DreamAnalysisResult;
import com.dreamcatcher.ai.WeeklyAnalysisResult;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamTag;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.entity.WeeklyReport;
import com.dreamcatcher.enums.ReportStatus;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.WeeklyReportRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeeklyAnalysisServiceTest {

    private static final Long USER_ID = 1L;
    private static final Long REPORT_ID = 7L;
    private static final LocalDate WEEK_START = LocalDate.of(2026, 11, 2);
    private static final LocalDate WEEK_END = LocalDate.of(2026, 11, 8);

    private final AiClient aiClient = mock(AiClient.class);
    private final DreamRepository dreamRepository = mock(DreamRepository.class);
    private final WeeklyReportRepository reportRepository = mock(WeeklyReportRepository.class);
    private final DreamAnalysisService dreamAnalysisService = mock(DreamAnalysisService.class);

    private final WeeklyAnalysisService service = new WeeklyAnalysisService(
            aiClient, dreamRepository, reportRepository, dreamAnalysisService, new ObjectMapper());

    private WeeklyReport report;

    @BeforeEach
    void setUp() {
        User user = new User();
        user.setId(USER_ID);
        report = WeeklyReport.builder().user(user).weekStart(WEEK_START).weekEnd(WEEK_END)
                .dreamCount(3).status(ReportStatus.PENDING).build();
        report.setId(REPORT_ID);
        when(reportRepository.findById(REPORT_ID)).thenReturn(Optional.of(report));
        when(aiClient.generateWeeklyReport(anyString()))
                .thenReturn(new WeeklyAnalysisResult("Kaçış Haftası", "Özet", List.of("deniz")));
    }

    private static Dream dream(int day, boolean valid, String... tags) {
        Dream dream = Dream.builder().content("dream " + day).isValid(valid)
                .dreamDate(LocalDate.of(2026, 11, day)).build();
        dream.setId((long) day);
        List<DreamTag> list = new ArrayList<>();
        for (String tag : tags) {
            list.add(DreamTag.builder().dream(dream).tag(tag).build());
        }
        dream.setTags(list);
        return dream;
    }

    private void givenDreams(Dream... dreams) {
        when(dreamRepository.findByUserIdWithTagsAndSentimentAndDateRange(USER_ID, WEEK_START, WEEK_END))
                .thenReturn(List.of(dreams));
    }

    private String aiInput() {
        ArgumentCaptor<String> captor = ArgumentCaptor.forClass(String.class);
        verify(aiClient).generateWeeklyReport(captor.capture());
        return captor.getValue();
    }

    @Test
    void completesTheReportFromTaggedDreams() {
        givenDreams(dream(2, true, "deniz"), dream(3, true, "orman"));

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        assertThat(report.getStatus()).isEqualTo(ReportStatus.COMPLETED);
        assertThat(report.getReportContent()).contains("Kaçış Haftası").contains("recurring_themes");
        assertThat(aiInput()).isEqualTo(
                "[{\"day\":2,\"tags\":[\"deniz\"],\"sentiment\":\"NEUTRAL\"},"
                        + "{\"day\":3,\"tags\":[\"orman\"],\"sentiment\":\"NEUTRAL\"}]");
        verify(aiClient, never()).analyzeDream(anyString());
    }

    @Test
    void analyzesDreamsThatHaveNoTagsYet() {
        Dream untagged = dream(4, true);
        givenDreams(untagged);
        DreamAnalysisResult raw = new DreamAnalysisResult(List.of("Uçmak"), "positive");
        when(aiClient.analyzeDream("dream 4")).thenReturn(raw);
        when(dreamAnalysisService.persistAnalysis(untagged, raw))
                .thenReturn(new DreamAnalysisResult(List.of("uçmak"), "POSITIVE"));

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        assertThat(aiInput()).isEqualTo("[{\"day\":4,\"tags\":[\"uçmak\"],\"sentiment\":\"POSITIVE\"}]");
        assertThat(report.getStatus()).isEqualTo(ReportStatus.COMPLETED);
    }

    @Test
    void leavesInvalidDreamsOut() {
        givenDreams(dream(2, true, "deniz"), dream(3, false, "asdf"));

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        assertThat(aiInput()).doesNotContain("asdf");
    }

    @Test
    void failsTheReportWhenNothingCanBeAnalyzed() {
        givenDreams(dream(3, false));

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        assertThat(report.getStatus()).isEqualTo(ReportStatus.FAILED);
        verify(aiClient, never()).generateWeeklyReport(anyString());
    }

    @Test
    void failsTheReportWhenTheAiCallFails() {
        givenDreams(dream(2, true, "deniz"));
        when(aiClient.generateWeeklyReport(anyString())).thenThrow(new RuntimeException("AI down"));

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        assertThat(report.getStatus()).isEqualTo(ReportStatus.FAILED);
    }

    @Test
    void ignoresAReportThatIsNotPending() {
        report.setStatus(ReportStatus.COMPLETED);

        service.processReportAsync(REPORT_ID, WEEK_START, WEEK_END);

        verify(aiClient, never()).generateWeeklyReport(anyString());
        verify(reportRepository, never()).save(any());
    }
}
