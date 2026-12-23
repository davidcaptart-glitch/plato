import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// React calls whatever an effect returns as its cleanup. An arrow effect
// without braces returns its expression (e.g. scrollTo() returns a Promise
// in newer browsers) → "n is not a function" when the component unmounts.

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(f) ? [path] : [];
  });

describe('effects', () => {
  it('never return a value unless it is a cleanup function', () => {
    const offenders = files(join(__dirname, '..')).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/use(Layout)?Effect\(\s*\(\)\s*=>(?!\s*(\{|\(\)\s*=>))[^\n]*/g)].map(
        (m) => `${file}: ${m[0].slice(0, 80)}`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});
