import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { compileValueFormatterTransform } from './value-formatter-helpers';

describe('compileValueFormatterTransform', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it('compiles an arrow function expression', () => {
    const transform = compileValueFormatterTransform('(y) => 1700000000000 + y * 60000');
    expect(transform?.(2)).toBe(1700000120000);
  });

  it('compiles a function expression', () => {
    const transform = compileValueFormatterTransform('function (y) { return y / 100; }');
    expect(transform?.(250)).toBe(2.5);
  });

  it.each([undefined, '', '   '])('returns undefined without logging for an empty expression (%j)', (src) => {
    expect(compileValueFormatterTransform(src)).toBeUndefined();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['a syntax error', '(y) =>'],
    ['a non-function', '42'],
    ['a function returning a non-number', '(y) => String(y)'],
    ['a function returning NaN', '(y) => y / 0 - Infinity'],
    ['a function returning Infinity', '(y) => y / 0'],
    ['a function that throws', '(y) => { throw new Error("boom"); }'],
  ])('rejects %s and reports it', (_case, src) => {
    expect(compileValueFormatterTransform(src)).toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });
});
