package com.dreamcatcher.event;

/**
 * Published when a valid dream is created or its text changes.
 * Listeners run after the surrounding transaction commits.
 */
public record DreamContentChangedEvent(Long dreamId) {
}
