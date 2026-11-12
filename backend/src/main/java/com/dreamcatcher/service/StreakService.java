package com.dreamcatcher.service;

import com.dreamcatcher.dto.response.StreakResponse;
import com.dreamcatcher.entity.Streak;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.repository.StreakRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;

/**
 * Service managing the gamified streak system.
 * Streak rules:
 * - The streak follows the date of the activity, not the time the server received it,
 *   so entries written offline and synced later still count for their own day.
 * - An activity on the day after the last one increments the streak.
 * - A gap resets the streak to 1.
 * - Activities on or before the last counted day change nothing.
 * - "I didn't dream" and "daily goal" activities also count for the streak.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class StreakService {

    private final StreakRepository streakRepository;
    private final UserRepository userRepository;
    private final Clock clock;

    /**
     * Records an activity that happened on the given day and updates the streak accordingly.
     * Call in chronological order when recording several days at once.
     */
    @Transactional
    public void recordActivity(Long userId, LocalDate activityDate) {
        // One day of tolerance for clients ahead of the server's timezone.
        if (activityDate.isAfter(LocalDate.now(clock).plusDays(1))) {
            log.warn("Ignoring future activity date {} for user={}", activityDate, userId);
            return;
        }

        Streak streak = getOrCreateStreak(userId);
        LocalDate lastActivity = streak.getLastActivityDate();

        if (lastActivity != null && !activityDate.isAfter(lastActivity)) {
            log.debug("Activity on {} already covered by streak for user={}", activityDate, userId);
            return;
        }

        if (lastActivity != null && activityDate.equals(lastActivity.plusDays(1))) {
            streak.setCurrentStreak(streak.getCurrentStreak() + 1);
        } else {
            streak.setCurrentStreak(1);
        }

        if (streak.getCurrentStreak() > streak.getLongestStreak()) {
            streak.setLongestStreak(streak.getCurrentStreak());
        }

        streak.setLastActivityDate(activityDate);
        streakRepository.save(streak);

        log.info("Streak updated for user={}: current={}, longest={}",
                userId, streak.getCurrentStreak(), streak.getLongestStreak());
    }

    /**
     * Retrieves the streak information for a user.
     * A streak whose last activity is older than yesterday is reported as 0.
     */
    @Transactional
    public StreakResponse getStreak(Long userId) {
        Streak streak = getOrCreateStreak(userId);
        LocalDate today = LocalDate.now(clock);
        LocalDate lastActivity = streak.getLastActivityDate();

        boolean activeToday = lastActivity != null && !lastActivity.isBefore(today);
        boolean alive = lastActivity != null && !lastActivity.isBefore(today.minusDays(1));

        return new StreakResponse(
                alive ? streak.getCurrentStreak() : 0,
                streak.getLongestStreak(),
                lastActivity,
                activeToday
        );
    }

    /**
     * Finds an existing streak or creates a new one for the user.
     */
    private Streak getOrCreateStreak(Long userId) {
        return streakRepository.findByUserId(userId)
                .orElseGet(() -> {
                    User user = userRepository.findById(userId)
                            .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
                    Streak newStreak = Streak.builder()
                            .user(user)
                            .currentStreak(0)
                            .longestStreak(0)
                            .build();
                    return streakRepository.save(newStreak);
                });
    }

}
