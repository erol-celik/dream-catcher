package com.dreamcatcher.controller;

import com.dreamcatcher.ai.DreamAnalysisResult;
import com.dreamcatcher.service.DreamAnalysisService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST controller for on-demand AI analysis of a dream.
 */
@RestController
@RequestMapping("/api/v1/dreams")
@RequiredArgsConstructor
public class DreamAnalysisController {

    private final DreamAnalysisService dreamAnalysisService;

    /**
     * Analyzes the stored text of the dream and returns its tags and sentiment.
     * POST /api/v1/dreams/{dreamId}/analyze
     *
     * Returns 404 if the dream does not exist or belongs to another user.
     */
    @PostMapping("/{dreamId}/analyze")
    public ResponseEntity<DreamAnalysisResult> analyzeDream(
            @AuthenticationPrincipal Long userId,
            @PathVariable Long dreamId) {
        return ResponseEntity.ok(dreamAnalysisService.analyzeNow(userId, dreamId));
    }

}
