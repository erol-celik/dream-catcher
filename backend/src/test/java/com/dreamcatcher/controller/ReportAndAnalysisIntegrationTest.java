package com.dreamcatcher.controller;

import com.dreamcatcher.BaseWebIntegrationTest;
import com.dreamcatcher.ai.WeeklyAnalysisResult;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.entity.WeeklyReport;
import com.dreamcatcher.enums.ReportStatus;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.DreamTagRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.repository.WeeklyReportRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * GET /api/v1/reports/latest, POST /api/v1/dreams/{id}/analyze.
 * The AI client is mocked in {@link BaseWebIntegrationTest}.
 */
class ReportAndAnalysisIntegrationTest extends BaseWebIntegrationTest {

    private static final LocalDate WEEK_START = LocalDate.of(2026, 11, 2);
    private static final LocalDate WEEK_END = LocalDate.of(2026, 11, 8);

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DreamRepository dreamRepository;

    @Autowired
    private DreamTagRepository dreamTagRepository;

    @Autowired
    private WeeklyReportRepository weeklyReportRepository;

    private User user;
    private String token;

    @BeforeEach
    void setupUser() {
        user = newUser();
        token = getBearerToken(user.getId());
    }

    private User newUser() {
        return userRepository.save(User.builder().isGuest(true).guestToken(UUID.randomUUID().toString()).build());
    }

    private Dream saveDream(User owner, LocalDate date, boolean valid) {
        return dreamRepository.saveAndFlush(Dream.builder()
                .clientId(UUID.randomUUID().toString())
                .user(owner)
                .content("Denizde yüzüyordum ve kıyıya doğru hızla kaçmaya çalışıyordum sonra birden uyandım")
                .wordCount(11)
                .isValid(valid)
                .dreamDate(date)
                .build());
    }

    private WeeklyReport saveReport(User owner, ReportStatus status, LocalDate weekStart) throws Exception {
        WeeklyReport report = WeeklyReport.builder()
                .user(owner)
                .weekStart(weekStart)
                .weekEnd(weekStart.plusDays(6))
                .dreamCount(3)
                .status(status)
                .build();
        if (status == ReportStatus.COMPLETED) {
            report.setReportContent(objectMapper.writeValueAsString(
                    new WeeklyAnalysisResult("Kaçış Haftası", "Bu hafta kaçış teması öne çıktı.", List.of("deniz", "kaçış"))));
        }
        return weeklyReportRepository.saveAndFlush(report);
    }

    @Test
    void latestReport_WhenUserHasNone_Returns204() throws Exception {
        mockMvc.perform(get("/api/v1/reports/latest").header("Authorization", token))
                .andExpect(status().isNoContent());
    }

    @Test
    void latestReport_ReturnsTheNewestWeekWithItsContent() throws Exception {
        saveReport(user, ReportStatus.INSUFFICIENT_DATA, WEEK_START.minusWeeks(1));
        WeeklyReport newest = saveReport(user, ReportStatus.COMPLETED, WEEK_START);

        mockMvc.perform(get("/api/v1/reports/latest").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(newest.getId()))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.weekStart").value("2026-11-02"))
                .andExpect(jsonPath("$.weekEnd").value("2026-11-08"))
                .andExpect(jsonPath("$.dreamCount").value(3))
                .andExpect(jsonPath("$.title").value("Kaçış Haftası"))
                .andExpect(jsonPath("$.summary").value("Bu hafta kaçış teması öne çıktı."))
                .andExpect(jsonPath("$.recurringThemes[1]").value("kaçış"));
    }

    @Test
    void latestReport_WhilePending_HasNoContentYet() throws Exception {
        saveReport(user, ReportStatus.PENDING, WEEK_START);

        mockMvc.perform(get("/api/v1/reports/latest").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.title").doesNotExist())
                .andExpect(jsonPath("$.recurringThemes").isEmpty());
    }

    @Test
    void latestReport_DoesNotExposeOtherUsersReports() throws Exception {
        saveReport(newUser(), ReportStatus.COMPLETED, WEEK_START);

        mockMvc.perform(get("/api/v1/reports/latest").header("Authorization", token))
                .andExpect(status().isNoContent());
    }

    @Test
    void latestReport_WithoutAuth_IsRejected() throws Exception {
        mockMvc.perform(get("/api/v1/reports/latest")).andExpect(status().isUnauthorized());
    }

    @Test
    void validDreamsWithoutTags_CountTowardsTheWeeklyReport() {
        saveDream(user, WEEK_START, true);
        saveDream(user, WEEK_START.plusDays(2), true);
        saveDream(user, WEEK_END, true);
        saveDream(user, WEEK_START.plusDays(3), false);
        saveDream(user, WEEK_END.plusDays(1), true);

        assertThat(dreamRepository.countValidDreamsByUserIdAndDateRange(user.getId(), WEEK_START, WEEK_END))
                .isEqualTo(3);
    }

    @Test
    void analyzeDream_ByOwner_ReturnsAndStoresTags() throws Exception {
        Dream dream = saveDream(user, LocalDate.now(), true);

        mockMvc.perform(post("/api/v1/dreams/" + dream.getId() + "/analyze").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags[0]").value("test-tag-1"))
                .andExpect(jsonPath("$.sentiment").value("POSITIVE"));

        assertThat(dreamTagRepository.findByDreamId(dream.getId())).hasSize(2);
    }

    @Test
    void analyzeDream_OfAnotherUser_Returns404() throws Exception {
        Dream foreign = saveDream(newUser(), LocalDate.now(), true);

        mockMvc.perform(post("/api/v1/dreams/" + foreign.getId() + "/analyze").header("Authorization", token))
                .andExpect(status().isNotFound());
    }

    @Test
    void analyzeDream_ThatDoesNotExist_Returns404() throws Exception {
        mockMvc.perform(post("/api/v1/dreams/999999/analyze").header("Authorization", token))
                .andExpect(status().isNotFound());
    }

    @Test
    void analyzeDream_WhenTheAiServiceFails_Returns503() throws Exception {
        Dream dream = saveDream(user, LocalDate.now(), true);
        org.mockito.Mockito.when(aiClient.analyzeDream(org.mockito.ArgumentMatchers.anyString()))
                .thenThrow(new com.dreamcatcher.exception.AiServiceException("AI request failed"));

        mockMvc.perform(post("/api/v1/dreams/" + dream.getId() + "/analyze").header("Authorization", token))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.errorCode").value("AI_UNAVAILABLE"));

        assertThat(dreamTagRepository.findByDreamId(dream.getId())).isEmpty();
    }
}
