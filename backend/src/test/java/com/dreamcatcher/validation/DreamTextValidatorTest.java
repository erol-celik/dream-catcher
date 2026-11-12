package com.dreamcatcher.validation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Contract test: the same inputs and codes are asserted on the client in
 * frontend/src/utils/InputValidator.test.js.
 */
class DreamTextValidatorTest {

    private final DreamTextValidator validator = new DreamTextValidator();

    @Test
    void acceptsTurkishNarrative() {
        var result = validator.validate(
                "Denizde yüzüyordum, köpekbalıkları etrafımı sarmıştı ve kıyıya doğru hızla kaçmaya çalışıyordum");
        assertThat(result.valid()).isTrue();
        assertThat(result.wordCount()).isEqualTo(11);
    }

    @Test
    void rejectsBlankText() {
        assertThat(validator.validate("   ").errorCode()).isEqualTo("EMPTY_TEXT");
    }

    @Test
    void rejectsNineWords() {
        assertThat(validator.validate("bir iki üç dört beş altı yedi sekiz dokuz").errorCode()).isEqualTo("TOO_SHORT");
    }

    @Test
    void rejectsKeyboardMashing() {
        assertThat(validator.validate("dün gece asdfasdf diye bir yerde yürüyordum ve sonra uyandım birden").errorCode())
                .isEqualTo("KEYBOARD_MASHING");
    }

    @Test
    void rejectsRepeatedCharacters() {
        assertThat(validator.validate("dün gece aaaaaaa diye bir yerde yürüyordum ve sonra uyandım birden").errorCode())
                .isEqualTo("REPETITIVE_PATTERN");
    }

    @Test
    void rejectsLowLetterVariety() {
        assertThat(validator.validate("ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba").valid()).isFalse();
    }

    @Test
    void acceptsTextWithNumbers() {
        assertThat(validator.validate("1234 yılında bir kalede nöbet tutuyordum ve uzaktan atlı askerler yaklaşıyordu").valid())
                .isTrue();
    }
}
