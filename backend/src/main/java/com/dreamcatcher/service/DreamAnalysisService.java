package com.dreamcatcher.service;

import com.dreamcatcher.ai.AiClient;
import com.dreamcatcher.ai.DreamAnalysisResult;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamSentiment;
import com.dreamcatcher.entity.DreamTag;
import com.dreamcatcher.enums.Sentiment;
import com.dreamcatcher.event.DreamContentChangedEvent;
import com.dreamcatcher.exception.ResourceNotFoundException;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.DreamSentimentRepository;
import com.dreamcatcher.repository.DreamTagRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Locale;
import java.util.Objects;

/**
 * Extracts tags and sentiment from dreams with the AI client and stores the result.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DreamAnalysisService {

    private final AiClient aiClient;
    private final DreamRepository dreamRepository;
    private final DreamTagRepository dreamTagRepository;
    private final DreamSentimentRepository dreamSentimentRepository;
    private final TransactionTemplate transactionTemplate;

    /**
     * Analyzes a dream in the background once the transaction that created or edited it
     * has committed, so the dream is guaranteed to be visible. The AI call runs outside
     * any transaction to avoid holding a database connection while waiting for it.
     */
    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onDreamContentChanged(DreamContentChangedEvent event) {
        Long dreamId = event.dreamId();
        try {
            String content = transactionTemplate.execute(status ->
                    dreamRepository.findById(dreamId).map(Dream::getContent).orElse(null));
            if (content == null) {
                log.warn("Dream {} no longer exists, skipping analysis.", dreamId);
                return;
            }

            DreamAnalysisResult result = aiClient.analyzeDream(content);

            transactionTemplate.executeWithoutResult(status ->
                    dreamRepository.findById(dreamId).ifPresent(dream -> persistAnalysis(dream, result)));
            log.info("Background analysis stored for dreamId={}", dreamId);
        } catch (Exception e) {
            log.error("Background AI analysis failed for dreamId={}: {}", dreamId, e.getMessage());
        }
    }

    /**
     * Analyzes the stored text of a dream on behalf of its owner and returns the result.
     *
     * @throws ResourceNotFoundException when the dream does not exist or belongs to someone else
     */
    @Transactional
    public DreamAnalysisResult analyzeNow(Long userId, Long dreamId) {
        Dream dream = dreamRepository.findById(dreamId)
                .filter(d -> d.getUser().getId().equals(userId))
                .orElseThrow(() -> new ResourceNotFoundException("Dream", "id", dreamId));

        return persistAnalysis(dream, aiClient.analyzeDream(dream.getContent()));
    }

    /**
     * Replaces the dream's tags and sentiment with the AI result.
     * Must be called inside a transaction.
     *
     * @return the result as stored: normalized tags and the sentiment enum name
     */
    public DreamAnalysisResult persistAnalysis(Dream dream, DreamAnalysisResult result) {
        List<String> tags = normalizeTags(result.tags());

        dreamTagRepository.deleteByDream(dream);
        dreamTagRepository.saveAll(tags.stream()
                .map(tag -> DreamTag.builder().dream(dream).tag(tag).build())
                .toList());

        Sentiment sentiment = Sentiment.fromString(result.sentiment());
        DreamSentiment stored = dreamSentimentRepository.findByDream(dream).orElseGet(DreamSentiment::new);
        stored.setDream(dream);
        stored.setSentiment(sentiment);
        dream.setSentiment(dreamSentimentRepository.save(stored));

        return new DreamAnalysisResult(tags, sentiment.name());
    }

    private static List<String> normalizeTags(List<String> tags) {
        if (tags == null) {
            return List.of();
        }
        return tags.stream()
                .filter(Objects::nonNull)
                .map(tag -> tag.trim().toLowerCase(Locale.ROOT))
                .filter(tag -> !tag.isEmpty())
                .distinct()
                .toList();
    }

}
