import { describe, expect, it, vi } from 'vitest';

import { ERRORS } from './errors.ts';
import { friendly, ownWords } from './faults.ts';

function refusal(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

describe('friendly', () => {
  it("shows the recorder's own refusals in their own words", () => {
    expect(friendly(refusal('Location is turned off on this phone.', 'LOCATION_OFF'))).toBe(
      'Location is turned off on this phone.',
    );
  });

  it('never shows a raw exception, and keeps it in the console', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const raw = new TypeError("Cannot read properties of undefined (reading 'rateHz')");
    expect(friendly(raw)).toBe(ERRORS.screen.text);
    expect(friendly(refusal('java.io.IOException: EIO', 'SOMETHING_ELSE'))).toBe(ERRORS.screen.text);
    expect(friendly('a string thrown')).toBe(ERRORS.screen.text);
    // Where the failure has a name of its own, whoever asks says that instead.
    expect(ownWords(refusal("Couldn't create the recording's file.", 'OPEN_FAILED'))).toBeNull();
    expect(log).toHaveBeenCalledWith(raw);
    log.mockRestore();
  });
});
