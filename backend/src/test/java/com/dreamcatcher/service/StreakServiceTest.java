package com.dreamcatcher.service;

import com.dreamcatcher.entity.Streak;
import com.dreamcatcher.repository.StreakRepository;
import com.dreamcatcher.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StreakServiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 14);
    private static final Long USER_ID = 1L;

    private final StreakRepository streakRepository = mock(StreakRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-14T09:00:00Z"), ZoneId.of("UTC"));
    private final StreakService service = new StreakService(streakRepository, mock(UserRepository.class), clock);

    private Streak streak;

    @BeforeEach
    void setUp() {
        streak = Streak.builder().currentStreak(0).longestStreak(0).build();
        when(streakRepository.findByUserId(USER_ID)).thenReturn(Optional.of(streak));
        when(streakRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private void given(int current, int longest, LocalDate last) {
        streak.setCurrentStreak(current);
        streak.setLongestStreak(longest);
        streak.setLastActivityDate(last);
    }

    @Test
    void firstActivityStartsAtOne() {
        service.recordActivity(USER_ID, TODAY);
        assertThat(streak.getCurrentStreak()).isEqualTo(1);
        assertThat(streak.getLongestStreak()).isEqualTo(1);
        assertThat(streak.getLastActivityDate()).isEqualTo(TODAY);
    }

    @Test
    void nextDayIncrements() {
        given(3, 3, TODAY.minusDays(1));
        service.recordActivity(USER_ID, TODAY);
        assertThat(streak.getCurrentStreak()).isEqualTo(4);
        assertThat(streak.getLongestStreak()).isEqualTo(4);
    }

    @Test
    void sameOrEarlierDayChangesNothing() {
        given(3, 5, TODAY);
        service.recordActivity(USER_ID, TODAY);
        service.recordActivity(USER_ID, TODAY.minusDays(4));
        assertThat(streak.getCurrentStreak()).isEqualTo(3);
        assertThat(streak.getLastActivityDate()).isEqualTo(TODAY);
    }

    @Test
    void gapResetsToOneAndKeepsLongest() {
        given(6, 6, TODAY.minusDays(3));
        service.recordActivity(USER_ID, TODAY);
        assertThat(streak.getCurrentStreak()).isEqualTo(1);
        assertThat(streak.getLongestStreak()).isEqualTo(6);
    }

    @Test
    void usesTheActivityDateNotTheServerDate() {
        service.recordActivity(USER_ID, TODAY.minusDays(2));
        service.recordActivity(USER_ID, TODAY.minusDays(1));
        service.recordActivity(USER_ID, TODAY);
        assertThat(streak.getCurrentStreak()).isEqualTo(3);
    }

    @Test
    void ignoresDatesFarInTheFuture() {
        given(2, 2, TODAY);
        service.recordActivity(USER_ID, TODAY.plusDays(5));
        assertThat(streak.getCurrentStreak()).isEqualTo(2);
        assertThat(streak.getLastActivityDate()).isEqualTo(TODAY);
    }

    @Test
    void reportsZeroForABrokenStreak() {
        given(6, 6, TODAY.minusDays(2));
        var response = service.getStreak(USER_ID);
        assertThat(response.currentStreak()).isZero();
        assertThat(response.longestStreak()).isEqualTo(6);
        assertThat(response.activeToday()).isFalse();
    }

    @Test
    void reportsALiveStreakWhenLastActivityWasYesterday() {
        given(6, 6, TODAY.minusDays(1));
        var response = service.getStreak(USER_ID);
        assertThat(response.currentStreak()).isEqualTo(6);
        assertThat(response.activeToday()).isFalse();
    }
}
