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

  it('has the logo for its icon, on the home screen and at the start', () => {
    const logo = read('../../logo/icon.svg').toUpperCase();
    const colors = (xml: string) => [...xml.matchAll(/#[0-9A-F]{6}/gi)].map((m) => m[0].toUpperCase());
    for (const file of ['values/ic_launcher_background.xml', 'drawable/ic_launcher_foreground.xml'])
      for (const color of colors(read(`${RES}/${file}`))) expect(logo).toContain(color);
    for (const name of ['ic_launcher', 'ic_launcher_round']) {
      const icon = read(`${RES}/mipmap-anydpi-v26/${name}.xml`);
      for (const part of ['@color/ic_launcher_background', '@drawable/ic_launcher_foreground', '@drawable/ic_launcher_monochrome']) expect(icon).toContain(part);
    }
    expect(read(`${RES}/values/styles.xml`)).toContain('<item name="windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>');
  });
});
