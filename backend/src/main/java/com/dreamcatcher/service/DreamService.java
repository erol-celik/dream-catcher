package com.dreamcatcher.service;

import com.dreamcatcher.dto.request.CreateDreamRequest;
import com.dreamcatcher.dto.response.DreamResponse;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamSentiment;
import com.dreamcatcher.entity.DreamTag;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.enums.Sentiment;
import com.dreamcatcher.event.DreamContentChangedEvent;
import com.dreamcatcher.exception.DreamValidationException;
import com.dreamcatcher.exception.DuplicateResourceException;
import com.dreamcatcher.exception.ResourceNotFoundException;
import com.dreamcatcher.repository.DailyActivityRepository;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.DreamSentimentRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.validation.DreamTextValidator;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

/**
 * Service handling dream CRUD operations and heuristic validation.
 * AI analysis is requested through {@link DreamContentChangedEvent}, which is
 * handled after the transaction commits.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class DreamService {

    private static final BigDecimal USER_PROVIDED_CONFIDENCE = new BigDecimal("1.00");

    private final DreamRepository dreamRepository;
    private final UserRepository userRepository;
    private final DreamSentimentRepository dreamSentimentRepository;
    private final DailyActivityRepository dailyActivityRepository;
    private final DreamTextValidator textValidator;
    private final StreakService streakService;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;

    /**
     * Result of syncing one dream.
     *
     * @param dream          the persisted dream
     * @param contentChanged true when the dream is new or its text was edited
     */
    public record SyncedDream(Dream dream, boolean contentChanged) {
    }

    /**
     * Creates a new dream entry after heuristic validation.
     *
     * @param userId  The owner's user ID.
     * @param request The dream creation payload.
     * @return DreamResponse with the saved dream data.
     */
    @Transactional
    public DreamResponse createDream(Long userId, CreateDreamRequest request) {
        log.info("Creating dream for user={}, clientId={}", userId, request.clientId());

        // Idempotency check: skip if already synced
        if (dreamRepository.existsByClientId(request.clientId())) {
            throw new DuplicateResourceException("Dream", "clientId", request.clientId());
        }

        // Heuristic validation before any LLM call
        DreamTextValidator.ValidationResult validation = textValidator.validate(request.content());
        if (!validation.valid()) {
            throw new DreamValidationException(validation.errorMessage(), validation.errorCode());
        }

        User user = userService.findUserById(userId);
        Dream dream = saveNewDream(user, request);

        streakService.recordActivity(userId, request.dreamDate());
        eventPublisher.publishEvent(new DreamContentChangedEvent(dream.getId()));

        log.info("Dream created: id={}, wordCount={}", dream.getId(), dream.getWordCount());
        return toResponse(dream);
    }

    /**
     * Creates or updates a dream during bulk sync. The client ID identifies the dream,
     * so re-sending an edited dream updates the stored one.
     * Runs in its own transaction so a failing item does not roll back the batch.
     * Text that fails validation is still stored, flagged as invalid.
     *
     * @param userId  The owner's user ID.
     * @param request The dream payload.
     */
    @Transactional
    public SyncedDream upsertDreamForSync(Long userId, CreateDreamRequest request) {
        Optional<Dream> existing = dreamRepository.findByClientIdAndUserId(request.clientId(), userId);

        if (existing.isEmpty()) {
            User user = userRepository.findById(userId)
                    .orElseThrow(() -> new ResourceNotFoundException("User", "id", userId));
            Dream dream = saveNewDream(user, request);
            requestAnalysisIfValid(dream);
            return new SyncedDream(dream, true);
        }

        Dream dream = existing.get();
        boolean contentChanged = !dream.getContent().equals(request.content());

        if (contentChanged) {
            applyContent(dream, request.content());
            dream = dreamRepository.save(dream);
        }
        if (request.sentiment() != null) {
            saveUserSentiment(dream, request.sentiment());
        }
        if (contentChanged) {
            requestAnalysisIfValid(dream);
        }

        return new SyncedDream(dream, contentChanged);
    }

    /**
     * Deletes the user's dream with the given client ID. Unknown IDs are ignored,
     * which keeps repeated deletions idempotent.
     */
    @Transactional
    public void deleteByClientId(Long userId, String clientId) {
        dreamRepository.findByClientIdAndUserId(clientId, userId).ifPresent(dream -> {
            dailyActivityRepository.clearDreamReference(dream);
            dreamRepository.delete(dream);
            log.info("Dream deleted: id={}, user={}", dream.getId(), userId);
        });
    }

    /**
     * Retrieves all dreams for a user, ordered by date descending.
     * Uses JOIN FETCH to eagerly load tags and sentiment (prevents N+1).
     */
    @Transactional(readOnly = true)
    public List<DreamResponse> getDreamsByUser(Long userId) {
        return dreamRepository.findByUserIdWithTagsAndSentiment(userId, Pageable.unpaged())
                .stream()
                .map(this::toResponse)
                .toList();
    }

    /**
     * Retrieves a single dream by its server-side ID.
     * Uses JOIN FETCH to eagerly load tags and sentiment.
     * Verifies that the dream belongs to the authenticated user.
     */
    @Transactional(readOnly = true)
    public DreamResponse getDreamById(Long userId, Long dreamId) {
        Dream dream = dreamRepository.findByIdWithTagsAndSentiment(dreamId)
                .orElseThrow(() -> new ResourceNotFoundException("Dream", "id", dreamId));
        if (!dream.getUser().getId().equals(userId)) {
            throw new ResourceNotFoundException("Dream", "id", dreamId);
        }
        return toResponse(dream);
    }

    private Dream saveNewDream(User user, CreateDreamRequest request) {
        Dream dream = Dream.builder()
                .clientId(request.clientId())
                .user(user)
                .dreamDate(request.dreamDate())
                .build();
        applyContent(dream, request.content());
        dream = dreamRepository.save(dream);

        if (request.sentiment() != null) {
            saveUserSentiment(dream, request.sentiment());
        }
        return dream;
    }

    private void applyContent(Dream dream, String content) {
        dream.setContent(content);
        dream.setWordCount(content.trim().split("\\s+").length);
        dream.setIsValid(textValidator.validate(content).valid());
    }

    private void saveUserSentiment(Dream dream, String sentiment) {
        Sentiment value = Sentiment.fromString(sentiment);
        DreamSentiment stored = dreamSentimentRepository.findByDream(dream).orElseGet(DreamSentiment::new);
        if (value == stored.getSentiment()) {
            return;
        }
        stored.setDream(dream);
        stored.setSentiment(value);
        stored.setConfidence(USER_PROVIDED_CONFIDENCE);
        dream.setSentiment(dreamSentimentRepository.save(stored));
    }

    private void requestAnalysisIfValid(Dream dream) {
        if (Boolean.TRUE.equals(dream.getIsValid())) {
            eventPublisher.publishEvent(new DreamContentChangedEvent(dream.getId()));
        }
    }

    /**
     * Converts a Dream entity to a DreamResponse DTO.
     */
    private DreamResponse toResponse(Dream dream) {
        List<String> tags = dream.getTags() != null
                ? dream.getTags().stream().map(DreamTag::getTag).toList()
                : Collections.emptyList();

        String sentiment = dream.getSentiment() != null
                ? dream.getSentiment().getSentiment().name()
                : null;

        return new DreamResponse(
                dream.getId(),
                dream.getClientId(),
                dream.getContent(),
                dream.getWordCount(),
                dream.getIsValid(),
                dream.getDreamDate(),
                tags,
                sentiment,
                dream.getCreatedAt()
        );
    }

}
