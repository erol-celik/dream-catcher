package com.dreamcatcher.service;

import com.dreamcatcher.dto.request.CreateDreamRequest;
import com.dreamcatcher.dto.request.DailyActivityRequest;
import com.dreamcatcher.dto.request.SyncRequest;
import com.dreamcatcher.entity.DailyActivity;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.WeeklyReport;
import com.dreamcatcher.enums.ActivityType;
import com.dreamcatcher.enums.ReportStatus;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.repository.WeeklyReportRepository;
import com.dreamcatcher.service.DreamService.SyncedDream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SyncServiceTest {

    private static final Long USER_ID = 1L;
    // Saturday 14 Nov 2026 -> previous calendar week is Mon 2 Nov .. Sun 8 Nov
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 14);
    private static final LocalDate LAST_MONDAY = LocalDate.of(2026, 11, 2);
    private static final LocalDate LAST_SUNDAY = LocalDate.of(2026, 11, 8);

    private final DreamService dreamService = mock(DreamService.class);
    private final DailyActivityService activityService = mock(DailyActivityService.class);
    private final StreakService streakService = mock(StreakService.class);
    private final WeeklyReportRepository reportRepository = mock(WeeklyReportRepository.class);
    private final DreamRepository dreamRepository = mock(DreamRepository.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final WeeklyAnalysisService weeklyAnalysisService = mock(WeeklyAnalysisService.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-14T09:00:00Z"), ZoneId.of("UTC"));

    private final SyncService service = new SyncService(dreamService, activityService, streakService,
            reportRepository, dreamRepository, userRepository, weeklyAnalysisService, clock);

    @BeforeEach
    void setUp() {
        when(dreamService.upsertDreamForSync(eq(USER_ID), any())).thenAnswer(inv -> {
            Dream dream = new Dream();
            dream.setId(100L);
            return new SyncedDream(dream, true);
        });
        when(activityService.logActivityForSync(eq(USER_ID), any())).thenAnswer(inv -> {
            DailyActivity activity = new DailyActivity();
            activity.setId(200L);
            return activity;
        });
        when(reportRepository.existsByUserIdAndWeekStart(USER_ID, LAST_MONDAY)).thenReturn(true);
    }

    private static CreateDreamRequest dream(String clientId, LocalDate date) {
        return new CreateDreamRequest(clientId, "content", date, null);
    }

    @Test
    void recordsStreakForEachDistinctDayInChronologicalOrder() {
        var request = new SyncRequest(
                List.of(dream("d3", TODAY), dream("d1", TODAY.minusDays(2)), dream("d1b", TODAY.minusDays(2))),
                List.of(new DailyActivityRequest("a2", TODAY.minusDays(1), ActivityType.GOAL, null, "Spor")));

        service.syncData(USER_ID, request);

        InOrder order = inOrder(streakService);
        order.verify(streakService).recordActivity(USER_ID, TODAY.minusDays(2));
        order.verify(streakService).recordActivity(USER_ID, TODAY.minusDays(1));
        order.verify(streakService).recordActivity(USER_ID, TODAY);
        order.verifyNoMoreInteractions();
    }

    @Test
    void anEmptySyncDoesNotTouchTheStreak() {
        var response = service.syncData(USER_ID, new SyncRequest(List.of(), List.of()));

        verify(streakService, never()).recordActivity(anyLong(), any());
        assertThat(response.totalSynced()).isZero();
    }

    @Test
    void aFailedItemDoesNotCountAndDoesNotStopTheOthers() {
        when(dreamService.upsertDreamForSync(eq(USER_ID), eq(dream("bad", TODAY.minusDays(1)))))
                .thenThrow(new RuntimeException("boom"));

        var response = service.syncData(USER_ID,
                new SyncRequest(List.of(dream("bad", TODAY.minusDays(1)), dream("good", TODAY)), List.of()));

        assertThat(response.syncedDreams()).extracting("success").containsExactly(false, true);
        assertThat(response.syncedDreams().get(0).errorMessage()).isEqualTo("boom");
        assertThat(response.totalSynced()).isEqualTo(1);
        assertThat(response.totalFailed()).isEqualTo(1);
        verify(streakService).recordActivity(USER_ID, TODAY);
        verify(streakService, never()).recordActivity(USER_ID, TODAY.minusDays(1));
    }

    @Test
    void confirmsDeletionsAndLeavesOutTheOnesThatFailed() {
        doThrow(new RuntimeException("db down")).when(dreamService).deleteByClientId(USER_ID, "x2");

        var response = service.syncData(USER_ID, new SyncRequest(List.of(), List.of(), List.of("x1", "x2")));

        verify(dreamService).deleteByClientId(USER_ID, "x1");
        assertThat(response.deletedClientIds()).containsExactly("x1");
    }

    @Test
    void acceptsARequestWithoutDeletions() {
        var response = service.syncData(USER_ID, new SyncRequest(List.of(), List.of(), null));
        assertThat(response.deletedClientIds()).isEmpty();
    }

    @Test
    void startsTheWeeklyReportWhenLastWeekHasThreeValidDreams() {
        when(reportRepository.existsByUserIdAndWeekStart(USER_ID, LAST_MONDAY)).thenReturn(false);
        when(dreamRepository.countValidDreamsByUserIdAndDateRange(USER_ID, LAST_MONDAY, LAST_SUNDAY)).thenReturn(3L);
        when(reportRepository.save(any())).thenAnswer(inv -> {
            WeeklyReport report = inv.getArgument(0);
            report.setId(7L);
            return report;
        });

        var response = service.syncData(USER_ID, new SyncRequest(List.of(dream("d", TODAY)), List.of()));

        assertThat(response.newAnalysisTriggered()).isTrue();
        ArgumentCaptor<WeeklyReport> report = ArgumentCaptor.forClass(WeeklyReport.class);
        verify(reportRepository).save(report.capture());
        assertThat(report.getValue().getStatus()).isEqualTo(ReportStatus.PENDING);
        assertThat(report.getValue().getWeekEnd()).isEqualTo(LAST_SUNDAY);
        verify(weeklyAnalysisService).processReportAsync(7L, LAST_MONDAY, LAST_SUNDAY);
    }

    @Test
    void marksLastWeekAsInsufficientBelowThreeDreams() {
        when(reportRepository.existsByUserIdAndWeekStart(USER_ID, LAST_MONDAY)).thenReturn(false);
        when(dreamRepository.countValidDreamsByUserIdAndDateRange(USER_ID, LAST_MONDAY, LAST_SUNDAY)).thenReturn(2L);
        when(reportRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var response = service.syncData(USER_ID, new SyncRequest(List.of(dream("d", TODAY)), List.of()));

        assertThat(response.newAnalysisTriggered()).isFalse();
        verify(weeklyAnalysisService, never()).processReportAsync(anyLong(), any(), any());
    }
}
