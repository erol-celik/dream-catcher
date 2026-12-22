// Mirrors backend/src/main/java/com/dreamcatcher/validation/DreamTextValidator.java.
// Keep the rules and codes in sync with the server.

export const MIN_WORDS = 10;

const MIN_UNIQUE_CHAR_RATIO = 0.15;
// The alphabet is finite, so unique/total falls as any text grows. Longer texts are
// measured against this many letters, i.e. they need 15 different ones.
const DIVERSITY_LETTER_CAP = 100;
const REPETITIVE_PATTERN = /(.)\1{4,}|(.{1,3})\2{3,}/i;
const KEYBOARD_PATTERN = /(qwerty|asdf|zxcv|qazwsx|wasd|hjkl){2,}/i;
const NON_LETTERS = /[^a-zA-ZğüşıöçĞÜŞİÖÇ]/g;

const GIBBERISH_MESSAGE = 'Bu metni çözemedik. Rüyanı biraz daha açık anlatır mısın?';

export function countWords(text) {
  const trimmed = (text || '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export class InputValidator {
  /**
   * @returns {{ isValid: boolean, wordCount: number, code?: string, message?: string }}
   */
  static validateDreamInput(text) {
    const wordCount = countWords(text);

    if (wordCount === 0) {
      return fail('EMPTY_TEXT', 'Lütfen rüyanı yaz.', 0);
    }

    if (wordCount < MIN_WORDS) {
      return fail('TOO_SHORT', `En az ${MIN_WORDS} kelime yazmalısın (şu an ${wordCount}).`, wordCount);
    }

    const trimmed = text.trim();
    const letters = trimmed.replace(NON_LETTERS, '').toLocaleLowerCase('tr');
    const comparedLength = Math.min(letters.length, DIVERSITY_LETTER_CAP);
    if (comparedLength > 0 && new Set(letters).size / comparedLength < MIN_UNIQUE_CHAR_RATIO) {
      return fail('LOW_DIVERSITY', GIBBERISH_MESSAGE, wordCount);
    }

    if (REPETITIVE_PATTERN.test(trimmed)) {
      return fail('REPETITIVE_PATTERN', GIBBERISH_MESSAGE, wordCount);
    }

    if (KEYBOARD_PATTERN.test(trimmed)) {
      return fail('KEYBOARD_MASHING', GIBBERISH_MESSAGE, wordCount);
    }

    return { isValid: true, wordCount };
  }
}

function fail(code, message, wordCount) {
  return { isValid: false, code, message, wordCount };
}
