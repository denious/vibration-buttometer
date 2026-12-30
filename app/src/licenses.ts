/**
 * The libraries in the app and their licenses, as Settings leads to them (design blocker B73). The list is made from
 * what ships (`npm run notices`); the screens draw what it holds, in its order. Also here is where an address or a
 * library's name may break (B73, B76).
 */
import list from './notices.json';

export interface Library {
  name: string;
  version: string;
  /** Its license's name: a key of the texts. */
  license: string;
  /** Its copyright lines. */
  notice: string;
}

export interface Notices {
  libraries: readonly Library[];
  /** Each license's whole text once, by its name. */
  licenses: Readonly<Record<string, string>>;
}

export const NOTICES: Notices = list;

/** The words of the way in, in Settings, and the title of the page it leads to. */
export const LICENSES_TITLE = 'Open-source licenses';

/** The line under a library's name: its version and its license's name. */
export function libraryLine(library: Library): string {
  return `Version ${library.version}, ${library.license}`;
}

const FULL_LINE = 56;
/** A line that begins with a bullet, a number or a letter in brackets. */
const LISTED = /^([*•-]|\d{1,2}[.)]|\([a-z0-9]{1,3}\))\s/i;

/**
 * A license's text as paragraphs that fill the screen's own width. A license comes in lines of up to 80 characters: a
 * line that reaches `FULL_LINE`, its indent counted, runs on into the next, and a shorter one, such as a title's,
 * keeps its end. An empty line starts a paragraph, and so does a line that begins with a bullet or a number. A line of
 * dashes alone is a rule across a page of 80 characters: it ends a paragraph and isn't drawn.
 */
export function licenseParagraphs(text: string): string[] {
  const paragraphs: string[] = [];
  let reached = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const hasWords = /[\p{L}\p{N}]/u.test(line);
    if (hasWords && reached && !LISTED.test(line)) paragraphs[paragraphs.length - 1] += (reached >= FULL_LINE ? ' ' : '\n') + line;
    else if (hasWords) paragraphs.push(line);
    reached = hasWords ? raw.trimEnd().length : 0;
  }
  return paragraphs;
}

/** Where a screen opens: at its top, but the list of libraries, on the way back from one of them, where it was left. */
export function opensScrolledTo(from: string, to: string, listLeftAt: number): number {
  return from === 'license' && to === 'licenses' ? listLeftAt : 0;
}

/**
 * A text in the pieces it may break between: an address, or a library's name, breaks right after a dot, a slash or a
 * colon, and at a hyphen as any text does. The screen puts a `<wbr>` between the pieces, so that a copied address has
 * nothing added to it.
 */
export function breakAfterMarks(text: string): string[] {
  return text.split(/(?<=[./:])(?=\w)/);
}

/** A sentence that ends in an address, in two: its words, and the address in the pieces it may break between. The address stands whole on a line of the sentence where it fits. */
export function withAddress(sentence: string): { words: string; address: string[] } {
  const at = sentence.search(/\S+\/\S*$/);
  return { words: sentence.slice(0, at), address: breakAfterMarks(sentence.slice(at)) };
}
