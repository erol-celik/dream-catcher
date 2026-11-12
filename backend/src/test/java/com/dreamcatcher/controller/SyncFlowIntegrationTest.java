package com.dreamcatcher.controller;

import com.dreamcatcher.BaseWebIntegrationTest;
import com.dreamcatcher.dto.request.CreateDreamRequest;
import com.dreamcatcher.dto.request.DailyActivityRequest;
import com.dreamcatcher.dto.request.SyncRequest;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.enums.ActivityType;
import com.dreamcatcher.repository.DailyActivityRepository;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.StreakRepository;
import com.dreamcatcher.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * End-to-end behaviour of POST /api/v1/sync as the offline-first client uses it:
 * focus entries, edits, deletions and streaks.
 */
class SyncFlowIntegrationTest extends BaseWebIntegrationTest {

    private static final String VALID_DREAM =
            "Denizde yüzüyordum, köpekbalıkları etrafımı sarmıştı ve kıyıya doğru hızla kaçmaya çalışıyordum";

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private DreamRepository dreamRepository;

    @Autowired
    private DailyActivityRepository dailyActivityRepository;

    @Autowired
    private StreakRepository streakRepository;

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

    private ResultActions sync(String bearer, SyncRequest request) throws Exception {
        return mockMvc.perform(post("/api/v1/sync")
                .header("Authorization", bearer)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)));
    }

    private static CreateDreamRequest dream(String clientId, String content, LocalDate date, String sentiment) {
        return new CreateDreamRequest(clientId, content, date, sentiment);
    }

    @Test
    void goalActivity_IsStoredWithItsText() throws Exception {
        String clientId = UUID.randomUUID().toString();
        DailyActivityRequest focus =
                new DailyActivityRequest(clientId, LocalDate.now(), ActivityType.GOAL, null, "Spor yapmak");

        sync(token, new SyncRequest(List.of(), List.of(focus)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.syncedActivities[0].success").value(true));

        assertThat(dailyActivityRepository.findByClientIdAndUserId(clientId, user.getId()))
                .get().extracting("goalText").isEqualTo("Spor yapmak");
    }

    @Test
    void unknownActivityType_RejectsTheBatch() throws Exception {
        String body = "{\"dreams\":[],\"activities\":[{\"clientId\":\"x\","
                + "\"activityType\":\"DUMMY_FOCUS\",\"activityDate\":\"2026-11-13\"}]}";

        mockMvc.perform(post("/api/v1/sync")
                        .header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is4xxClientError());
    }

    @Test
    void resendingAnEditedDream_UpdatesTheStoredDream() throws Exception {
        String clientId = UUID.randomUUID().toString();
        sync(token, new SyncRequest(List.of(dream(clientId, VALID_DREAM, LocalDate.now(), "NEUTRAL")), List.of()))
                .andExpect(jsonPath("$.syncedDreams[0].success").value(true));

        String edited = VALID_DREAM + " ama sonra bir gemi beni kurtardı";
        sync(token, new SyncRequest(List.of(dream(clientId, edited, LocalDate.now(), "GREAT")), List.of()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.syncedDreams[0].success").value(true));

        Dream stored = dreamRepository.findByClientIdAndUserId(clientId, user.getId()).orElseThrow();
        assertThat(stored.getContent()).isEqualTo(edited);
        assertThat(stored.getWordCount()).isEqualTo(17);
        assertThat(stored.getIsValid()).isTrue();
        assertThat(dreamRepository.countByUserId(user.getId())).isEqualTo(1);

        mockMvc.perform(get("/api/v1/dreams/" + stored.getId()).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sentiment").value("GREAT"));
    }

    @Test
    void shortDream_IsStoredAsInvalid() throws Exception {
        String clientId = UUID.randomUUID().toString();
        sync(token, new SyncRequest(List.of(dream(clientId, "çok kısa bir rüya", LocalDate.now(), null)), List.of()))
                .andExpect(jsonPath("$.syncedDreams[0].success").value(true));

        assertThat(dreamRepository.findByClientIdAndUserId(clientId, user.getId()))
                .get().extracting("isValid").isEqualTo(false);
    }

    @Test
    void deletedClientId_RemovesTheDreamAndIsConfirmed() throws Exception {
        String clientId = UUID.randomUUID().toString();
        sync(token, new SyncRequest(List.of(dream(clientId, VALID_DREAM, LocalDate.now(), "GREAT")), List.of()));

        sync(token, new SyncRequest(List.of(), List.of(), List.of(clientId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deletedClientIds[0]").value(clientId));

        assertThat(dreamRepository.findByClientIdAndUserId(clientId, user.getId())).isEmpty();
    }

    @Test
    void anotherUsersClientId_CannotDeleteTheirDream() throws Exception {
        String clientId = UUID.randomUUID().toString();
        sync(token, new SyncRequest(List.of(dream(clientId, VALID_DREAM, LocalDate.now(), null)), List.of()));

        String intruderToken = getBearerToken(newUser().getId());
        sync(intruderToken, new SyncRequest(List.of(), List.of(), List.of(clientId)))
                .andExpect(status().isOk());

        assertThat(dreamRepository.findByClientIdAndUserId(clientId, user.getId())).isPresent();
    }

    @Test
    void requestWithoutDeletionsField_IsAccepted() throws Exception {
        mockMvc.perform(post("/api/v1/sync")
                        .header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"dreams\":[],\"activities\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deletedClientIds").isEmpty());
    }

    @Test
    void entriesOnThreeConsecutiveDays_BuildAThreeDayStreak() throws Exception {
        LocalDate today = LocalDate.now();
        sync(token, new SyncRequest(
                List.of(
                        dream(UUID.randomUUID().toString(), VALID_DREAM, today, null),
                        dream(UUID.randomUUID().toString(), VALID_DREAM, today.minusDays(2), null)),
                List.of(new DailyActivityRequest(
                        UUID.randomUUID().toString(), today.minusDays(1), ActivityType.GOAL, null, "Spor"))))
                .andExpect(status().isOk());

        assertThat(streakRepository.findByUserId(user.getId())).get()
                .extracting("currentStreak").isEqualTo(3);

        mockMvc.perform(get("/api/v1/streaks").header("Authorization", token))
                .andExpect(jsonPath("$.currentStreak").value(3))
                .andExpect(jsonPath("$.activeToday").value(true));
    }

    @Test
    void emptySync_DoesNotStartAStreak() throws Exception {
        sync(token, new SyncRequest(List.of(), List.of())).andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/streaks").header("Authorization", token))
                .andExpect(jsonPath("$.currentStreak").value(0));
    }
}
