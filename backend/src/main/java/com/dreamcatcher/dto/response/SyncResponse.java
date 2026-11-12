package com.dreamcatcher.dto.response;

import java.util.List;

/**
 * Response DTO for the bulk sync operation.
 * Reports per-item results so the client can update its local sync flags,
 * and the client IDs of deletions the server has applied.
 */
public record SyncResponse(
        List<SyncedItemResult> syncedDreams,
        List<SyncedItemResult> syncedActivities,
        List<String> deletedClientIds,
        int totalSynced,
        int totalFailed,
        boolean newAnalysisTriggered
) {

    /**
     * Result of syncing an individual item.
     */
    public record SyncedItemResult(
            String clientId,
            Long serverId,
            boolean success,
            String errorMessage
    ) {
        public static SyncedItemResult success(String clientId, Long serverId) {
            return new SyncedItemResult(clientId, serverId, true, null);
        }

        public static SyncedItemResult failure(String clientId, String errorMessage) {
            return new SyncedItemResult(clientId, null, false, errorMessage);
        }
    }
}
