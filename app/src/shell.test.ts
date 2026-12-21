import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const TOKENS = read('../../design/tokens.css');
const RES = '../android/app/src/main/res';

/** What Android itself draws around the screens can't read the tokens, so it is held to them here. */
describe('the Android shell wears the design system', () => {
  const ground = (css: string) => /--ground: ([^;]+);/.exec(css)![1];
  const drawn = (folder: string) => /<color name="ground">([^<]+)<\/color>/.exec(read(`${RES}/${folder}/colors.xml`))![1];

  it('has the screens’ own ground, light and dark', () => {
    expect(drawn('values')).toBe(ground(TOKENS));
    expect(drawn('values-night')).toBe(ground(TOKENS.slice(TOKENS.indexOf('[data-theme="dark"]'))));
  });

  it('draws it behind the system bars and the splash', () => {
    const styles = read(`${RES}/values/styles.xml`);
    expect(styles).toContain('<item name="android:windowBackground">@color/ground</item>');
    expect(styles).toContain('<item name="windowSplashScreenBackground">@color/ground</item>');
  });
});
