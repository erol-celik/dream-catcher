import { describe, it, expect } from 'vitest';
import { InputValidator, MIN_WORDS, countWords } from './InputValidator';

const validate = (text) => InputValidator.validateDreamInput(text);

describe('InputValidator', () => {
  it('requires ten words', () => {
    expect(MIN_WORDS).toBe(10);
  });

  it('counts words separated by any whitespace', () => {
    expect(countWords('  bir  iki\nüç ')).toBe(3);
    expect(countWords('')).toBe(0);
  });

  it('accepts a Turkish dream without any dictionary words', () => {
    const result = validate(
      'Denizde yüzüyordum, köpekbalıkları etrafımı sarmıştı ve kıyıya doğru hızla kaçmaya çalışıyordum'
    );
    expect(result.isValid).toBe(true);
    expect(result.wordCount).toBe(11);
  });

  it('rejects empty text', () => {
    expect(validate('   ')).toMatchObject({ isValid: false, code: 'EMPTY_TEXT' });
  });

  it('rejects nine words with a Turkish message', () => {
    const result = validate('bir iki üç dört beş altı yedi sekiz dokuz');
    expect(result).toMatchObject({
      isValid: false,
      code: 'TOO_SHORT',
      message: 'En az 10 kelime yazmalısın (şu an 9).',
      wordCount: 9,
    });
  });

  it('rejects keyboard mashing', () => {
    const result = validate('dün gece asdfasdf diye bir yerde yürüyordum ve sonra uyandım birden');
    expect(result).toMatchObject({ isValid: false, code: 'KEYBOARD_MASHING' });
  });

  it('rejects repeated characters', () => {
    const result = validate('dün gece aaaaaaa diye bir yerde yürüyordum ve sonra uyandım birden');
    expect(result).toMatchObject({ isValid: false, code: 'REPETITIVE_PATTERN' });
  });

  it('rejects text with almost no letter variety', () => {
    const result = validate('ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba ab ba');
    expect(result.isValid).toBe(false);
  });

  it('accepts text that contains numbers', () => {
    const result = validate('1234 yılında bir kalede nöbet tutuyordum ve uzaktan atlı askerler yaklaşıyordu');
    expect(result.isValid).toBe(true);
  });

  it('accepts a long dream', () => {
    // An alphabet has ~30 letters, so unique/total falls as any text grows.
    const result = validate(
      'Dün gece rüyamda eski evimizin bahçesinde yürüyordum. Hava kararmak üzereydi ve uzaktan bir tren sesi geliyordu. Annem pencereden bana el sallıyor, içeri gelmemi istiyordu ama kapıyı bir türlü bulamıyordum. Sonra bahçedeki ağaçlar denize dönüştü, küçük bir kayıkla karşı kıyıya geçtim ve orada çocukluk arkadaşımla karşılaştım.'
    );
    expect(result.isValid).toBe(true);
  });

  it('rejects long text with low letter variety', () => {
    expect(validate('kedi deki kide edik '.repeat(30)).isValid).toBe(false);
  });
});
