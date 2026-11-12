package com.dreamcatcher.service;

import com.dreamcatcher.dto.request.CreateDreamRequest;
import com.dreamcatcher.dto.request.DailyActivityRequest;
import com.dreamcatcher.dto.request.SyncRequest;
import com.dreamcatcher.dto.response.SyncResponse;
import com.dreamcatcher.dto.response.SyncResponse.SyncedItemResult;
import com.dreamcatcher.entity.DailyActivity;
import com.dreamcatcher.entity.WeeklyReport;
import com.dreamcatcher.enums.ReportStatus;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.repository.WeeklyReportRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.SortedSet;
import java.util.TreeSet;

/**
 * Service handling bulk sync operations from the mobile client.
 * Processes offline-stored dreams, activities and deletions.
 *
 * IMPORTANT: This orchestrator is intentionally NOT @Transactional.
 * Each item (dream/activity) is processed in its own transaction via
 * the downstream service methods. This ensures that a single item
 * failure does not roll back the entire batch.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class SyncService {

    private static final int MIN_DREAMS_FOR_WEEKLY_REPORT = 3;

    private final DreamService dreamService;
    private final DailyActivityService dailyActivityService;
    private final StreakService streakService;

    private final WeeklyReportRepository weeklyReportRepository;
    private final DreamRepository dreamRepository;
    private final UserRepository userRepository;
    private final WeeklyAnalysisService weeklyAnalysisService;
    private final Clock clock;

    /**
     * Processes a bulk sync request.
     * Dreams are synced first (since activities may reference them),
     * then daily activities, then deletions.
     *
     * NOT @Transactional — each item runs in its own transaction
     * to isolate failures.
     */
    public SyncResponse syncData(Long userId, SyncRequest request) {
        log.info("Starting sync for user={}, dreams={}, activities={}, deletions={}",
                userId, request.dreams().size(), request.activities().size(),
                request.deletedDreamClientIds().size());

        // Days that received a successfully synced entry, oldest first.
        SortedSet<LocalDate> activeDays = new TreeSet<>();

        List<SyncedItemResult> dreamResults = syncDreams(userId, request.dreams(), activeDays);
        List<SyncedItemResult> activityResults = syncActivities(userId, request.activities(), activeDays);
        List<String> deletedClientIds = deleteDreams(userId, request.deletedDreamClientIds());

        int totalSynced = (int) (dreamResults.stream().filter(SyncedItemResult::success).count()
                + activityResults.stream().filter(SyncedItemResult::success).count());
        int totalFailed = (dreamResults.size() + activityResults.size()) - totalSynced;

        try {
            for (LocalDate day : activeDays) {
                streakService.recordActivity(userId, day);
            }
        } catch (Exception e) {
            log.warn("Failed to update streak after sync for user={}: {}", userId, e.getMessage());
        }

        // Lazy evaluate previous calendar week
        boolean newAnalysisTriggered = false;
        try {
            newAnalysisTriggered = evaluatePreviousWeek(userId);
        } catch (Exception e) {
            log.error("Failed to evaluate previous week for user={}: {}", userId, e.getMessage());
        }

        log.info("Sync completed for user={}: synced={}, failed={}", userId, totalSynced, totalFailed);

        return new SyncResponse(dreamResults, activityResults, deletedClientIds,
                totalSynced, totalFailed, newAnalysisTriggered);
    }

    /**
     * Synchronously checks if a report exists for the previous Monday-Sunday week.
     * If not, counts dreams and saves either an INSUFFICIENT_DATA or PENDING report.
     * Only calls the async AI service if PENDING is saved.
     */
    private boolean evaluatePreviousWeek(Long userId) {
        LocalDate today = LocalDate.now(clock);
        LocalDate lastSunday = today.with(TemporalAdjusters.previous(DayOfWeek.SUNDAY));
        LocalDate lastMonday = lastSunday.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

        if (weeklyReportRepository.existsByUserIdAndWeekStart(userId, lastMonday)) {
            return false;
        }

        long validDreamsCount = dreamRepository.countValidDreamsByUserIdAndDateRange(userId, lastMonday, lastSunday);
        boolean enoughDreams = validDreamsCount >= MIN_DREAMS_FOR_WEEKLY_REPORT;

        WeeklyReport report = new WeeklyReport();
        report.setUser(userRepository.getReferenceById(userId));
        report.setWeekStart(lastMonday);
        report.setWeekEnd(lastSunday);
        report.setDreamCount((int) validDreamsCount);
        report.setStatus(enoughDreams ? ReportStatus.PENDING : ReportStatus.INSUFFICIENT_DATA);
        report = weeklyReportRepository.save(report);

        log.info("Created {} report for user={}, weekStart={}, count={}",
                report.getStatus(), userId, lastMonday, validDreamsCount);

        if (enoughDreams) {
            weeklyAnalysisService.processReportAsync(report.getId(), lastMonday, lastSunday);
        }
        return enoughDreams;
    }

    private List<SyncedItemResult> syncDreams(Long userId, List<CreateDreamRequest> dreams,
                                              SortedSet<LocalDate> activeDays) {
        List<SyncedItemResult> results = new ArrayList<>();

        for (CreateDreamRequest dreamReq : dreams) {
            try {
                Long dreamId = dreamService.upsertDreamForSync(userId, dreamReq).dream().getId();
                results.add(SyncedItemResult.success(dreamReq.clientId(), dreamId));
                activeDays.add(dreamReq.dreamDate());
            } catch (Exception e) {
                log.warn("Failed to sync dream clientId={}: {}", dreamReq.clientId(), e.getMessage());
                results.add(SyncedItemResult.failure(dreamReq.clientId(), e.getMessage()));
            }
        }

        return results;
    }

    private List<SyncedItemResult> syncActivities(Long userId, List<DailyActivityRequest> activities,
                                                  SortedSet<LocalDate> activeDays) {
        List<SyncedItemResult> results = new ArrayList<>();

        for (DailyActivityRequest activityReq : activities) {
            try {
                DailyActivity activity = dailyActivityService.logActivityForSync(userId, activityReq);
                results.add(SyncedItemResult.success(activityReq.clientId(), activity.getId()));
                activeDays.add(activityReq.activityDate());
            } catch (Exception e) {
                log.warn("Failed to sync activity clientId={}: {}", activityReq.clientId(), e.getMessage());
                results.add(SyncedItemResult.failure(activityReq.clientId(), e.getMessage()));
            }
        }

        return results;
    }

    /**
     * @return the client IDs whose deletion is confirmed; failed ones are retried by the client
     */
    private List<String> deleteDreams(Long userId, List<String> clientIds) {
        List<String> deleted = new ArrayList<>();

        for (String clientId : clientIds) {
            try {
                dreamService.deleteByClientId(userId, clientId);
                deleted.add(clientId);
            } catch (Exception e) {
                log.warn("Failed to delete dream clientId={}: {}", clientId, e.getMessage());
            }
        }

        return deleted;
    }

}
