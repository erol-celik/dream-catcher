package com.dreamcatcher.service;

import com.dreamcatcher.ai.AiClient;
import com.dreamcatcher.ai.DreamAnalysisResult;
import com.dreamcatcher.entity.Dream;
import com.dreamcatcher.entity.DreamSentiment;
import com.dreamcatcher.entity.DreamTag;
import com.dreamcatcher.entity.User;
import com.dreamcatcher.enums.Sentiment;
import com.dreamcatcher.event.DreamContentChangedEvent;
import com.dreamcatcher.exception.ResourceNotFoundException;
import com.dreamcatcher.repository.DreamRepository;
import com.dreamcatcher.repository.DreamSentimentRepository;
import com.dreamcatcher.repository.DreamTagRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DreamAnalysisServiceTest {

    private static final Long OWNER = 1L;
    private static final Long DREAM_ID = 10L;

    private final AiClient aiClient = mock(AiClient.class);
    private final DreamRepository dreamRepository = mock(DreamRepository.class);
    private final DreamTagRepository tagRepository = mock(DreamTagRepository.class);
    private final DreamSentimentRepository sentimentRepository = mock(DreamSentimentRepository.class);

    private final DreamAnalysisService service = new DreamAnalysisService(
            aiClient, dreamRepository, tagRepository, sentimentRepository,
            new TransactionTemplate(mock(PlatformTransactionManager.class)));

    private Dream dream;

    @BeforeEach
    void setUp() {
        User owner = new User();
        owner.setId(OWNER);
        dream = Dream.builder().user(owner).content("stored dream text").isValid(true).build();
        dream.setId(DREAM_ID);
        when(dreamRepository.findById(DREAM_ID)).thenReturn(Optional.of(dream));
        when(sentimentRepository.findByDream(dream)).thenReturn(Optional.empty());
        when(aiClient.analyzeDream(anyString()))
                .thenReturn(new DreamAnalysisResult(Arrays.asList(" Deniz ", "KORKU", "deniz", " ", null), "negative"));
    }

    @SuppressWarnings("unchecked")
    private List<DreamTag> savedTags() {
        ArgumentCaptor<List<DreamTag>> captor = ArgumentCaptor.forClass(List.class);
        verify(tagRepository).saveAll(captor.capture());
        return captor.getValue();
    }

    @Test
    void analyzesTheStoredContentAndSavesNormalizedTags() {
        DreamAnalysisResult result = service.analyzeNow(OWNER, DREAM_ID);

        verify(aiClient).analyzeDream("stored dream text");
        assertThat(savedTags()).extracting(DreamTag::getTag).containsExactly("deniz", "korku");
        assertThat(result.tags()).containsExactly("deniz", "korku");
        assertThat(result.sentiment()).isEqualTo("NEGATIVE");
    }

    @Test
    void replacesTagsFromAnEarlierAnalysis() {
        service.analyzeNow(OWNER, DREAM_ID);

        InOrder order = inOrder(tagRepository);
        order.verify(tagRepository).deleteByDream(dream);
        order.verify(tagRepository).saveAll(any());
    }

    @Test
    void savesTheSentiment() {
        service.analyzeNow(OWNER, DREAM_ID);

        ArgumentCaptor<DreamSentiment> captor = ArgumentCaptor.forClass(DreamSentiment.class);
        verify(sentimentRepository).save(captor.capture());
        assertThat(captor.getValue().getSentiment()).isEqualTo(Sentiment.NEGATIVE);
        assertThat(captor.getValue().getDream()).isSameAs(dream);
    }

    @Test
    void hidesDreamsOfOtherUsers() {
        assertThatThrownBy(() -> service.analyzeNow(2L, DREAM_ID)).isInstanceOf(ResourceNotFoundException.class);
        verify(aiClient, never()).analyzeDream(anyString());
    }

    @Test
    void reportsAMissingDream() {
        when(dreamRepository.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.analyzeNow(OWNER, 99L)).isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void analyzesInTheBackgroundWhenContentChanges() {
        service.onDreamContentChanged(new DreamContentChangedEvent(DREAM_ID));

        verify(aiClient).analyzeDream("stored dream text");
        assertThat(savedTags()).hasSize(2);
    }

    @Test
    void backgroundAnalysisSwallowsAiFailures() {
        when(aiClient.analyzeDream(anyString())).thenThrow(new RuntimeException("AI down"));

        assertThatCode(() -> service.onDreamContentChanged(new DreamContentChangedEvent(DREAM_ID)))
                .doesNotThrowAnyException();
        verify(tagRepository, never()).saveAll(any());
    }

    @Test
    void backgroundAnalysisSkipsADeletedDream() {
        when(dreamRepository.findById(99L)).thenReturn(Optional.empty());
        service.onDreamContentChanged(new DreamContentChangedEvent(99L));
        verify(aiClient, never()).analyzeDream(anyString());
    }
}
