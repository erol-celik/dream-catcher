package com.dreamcatcher.service;

import com.dreamcatcher.dto.request.CreateDreamRequest;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamSentiment;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.enums.Sentiment;
import com.dreamcatcher.event.DreamContentChangedEvent;
import com.dreamcatcher.repository.DailyActivityRepository;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.DreamSentimentRepository;
import com.dreamcatcher.repository.UserRepository;
import com.dreamcatcher.validation.DreamTextValidator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DreamServiceSyncTest {

    private static final Long USER_ID = 1L;
    private static final LocalDate DAY = LocalDate.of(2026, 11, 14);
    private static final String VALID = "Denizde yüzüyordum, köpekbalıkları etrafımı sarmıştı ve kıyıya doğru hızla kaçmaya çalışıyordum";
    private static final String VALID_EDITED = VALID + " ama sonra bir gemi beni kurtardı";

    private final DreamRepository dreamRepository = mock(DreamRepository.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final DreamSentimentRepository sentimentRepository = mock(DreamSentimentRepository.class);
    private final DailyActivityRepository activityRepository = mock(DailyActivityRepository.class);
    private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);

    private final DreamService service = new DreamService(
            dreamRepository, userRepository, sentimentRepository, activityRepository,
            new DreamTextValidator(), mock(StreakService.class), mock(UserService.class), events);

    @BeforeEach
    void setUp() {
        User user = new User();
        user.setId(USER_ID);
        when(userRepository.findById(USER_ID)).thenReturn(Optional.of(user));
        when(dreamRepository.save(any())).thenAnswer(inv -> {
            Dream dream = inv.getArgument(0);
            if (dream.getId() == null) dream.setId(10L);
            return dream;
        });
        when(sentimentRepository.findByDream(any())).thenReturn(Optional.empty());
    }

    private Dream existing(String content) {
        Dream dream = Dream.builder().clientId("c-1").content(content).wordCount(11).isValid(true).dreamDate(DAY).build();
        dream.setId(10L);
        when(dreamRepository.findByClientIdAndUserId("c-1", USER_ID)).thenReturn(Optional.of(dream));
        return dream;
    }

    @Test
    void createsANewDreamAndRequestsAnalysis() {
        when(dreamRepository.findByClientIdAndUserId("c-1", USER_ID)).thenReturn(Optional.empty());

        var synced = service.upsertDreamForSync(USER_ID, new CreateDreamRequest("c-1", VALID, DAY, "GREAT"));

        assertThat(synced.contentChanged()).isTrue();
        assertThat(synced.dream().getIsValid()).isTrue();
        assertThat(synced.dream().getWordCount()).isEqualTo(11);
        verify(events).publishEvent(new DreamContentChangedEvent(10L));
        ArgumentCaptor<DreamSentiment> sentiment = ArgumentCaptor.forClass(DreamSentiment.class);
        verify(sentimentRepository).save(sentiment.capture());
        assertThat(sentiment.getValue().getSentiment()).isEqualTo(Sentiment.GREAT);
    }

    @Test
    void marksGibberishAsInvalidAndSkipsAnalysis() {
        when(dreamRepository.findByClientIdAndUserId("c-1", USER_ID)).thenReturn(Optional.empty());

        var synced = service.upsertDreamForSync(USER_ID,
                new CreateDreamRequest("c-1", "dün gece asdfasdf diye bir yerde yürüyordum ve sonra uyandım birden", DAY, null));

        assertThat(synced.dream().getIsValid()).isFalse();
        verify(events, never()).publishEvent(any());
    }

    @Test
    void updatesAnEditedDreamAndRequestsAnalysisAgain() {
        Dream dream = existing(VALID);

        var synced = service.upsertDreamForSync(USER_ID, new CreateDreamRequest("c-1", VALID_EDITED, DAY, "NIGHTMARE"));

        assertThat(synced.contentChanged()).isTrue();
        assertThat(dream.getContent()).isEqualTo(VALID_EDITED);
        assertThat(dream.getWordCount()).isEqualTo(17);
        verify(events).publishEvent(new DreamContentChangedEvent(10L));
    }

    @Test
    void leavesAnUnchangedDreamAlone() {
        existing(VALID);

        var synced = service.upsertDreamForSync(USER_ID, new CreateDreamRequest("c-1", VALID, DAY, null));

        assertThat(synced.contentChanged()).isFalse();
        verify(events, never()).publishEvent(any());
        verify(dreamRepository, never()).save(any());
    }

    @Test
    void updatesOnlyTheSentimentWithoutReanalysis() {
        Dream dream = existing(VALID);
        DreamSentiment stored = DreamSentiment.builder().dream(dream).sentiment(Sentiment.NEUTRAL).build();
        when(sentimentRepository.findByDream(dream)).thenReturn(Optional.of(stored));

        var synced = service.upsertDreamForSync(USER_ID, new CreateDreamRequest("c-1", VALID, DAY, "GREAT"));

        assertThat(synced.contentChanged()).isFalse();
        assertThat(stored.getSentiment()).isEqualTo(Sentiment.GREAT);
        verify(events, never()).publishEvent(any());
    }

    @Test
    void deletesOnlyTheDreamOfTheOwner() {
        Dream dream = existing(VALID);
        when(dreamRepository.findByClientIdAndUserId("other", USER_ID)).thenReturn(Optional.empty());

        service.deleteByClientId(USER_ID, "c-1");
        service.deleteByClientId(USER_ID, "other");

        verify(activityRepository).clearDreamReference(dream);
        verify(dreamRepository).delete(dream);
    }
}
