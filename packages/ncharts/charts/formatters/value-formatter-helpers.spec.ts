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

  // Each case must give exactly what the same source gives as JavaScript.
  it.each([
    ['y => y * 2', [3, -1.5]],
    ['(y) => y * 2', [3]],
    ['(value) => { return value / 1000; }', [1234]],
    ['(y) => { return y + 1 }', [1]],
    ['function (v) { return v - 1; }', [10]],
    ['function scale(y) { return y * 3 }', [2]],
    ['((y) => y + 1)', [4]],
    ['(y => y + 1)', [4]],
    ['  (y) =>\n  y % 7  ', [23, -23]],
    ['(y) => 1_700_000_000_000 + y * 6e4', [2]],
    ['(y) => y * .5 + 1.25e-1 + 2.', [3]],
    ['(y) => 2 ** 3 ** 2 + y', [0]],
    ['(y) => (-y) ** 2', [3]],
    ['(y) => 2 ** -y', [2]],
    ['(y) => -y * -2 - +y', [5]],
    ['(y) => 10 - 4 - 3', [0]],
    ['(y) => 100 / 10 / 5 * y', [2]],
    ['(y) => 1 + 2 * 3 % 4', [0]],
    ['(y) => y > 0 ? y : -y', [-4, 4, 0]],
    ['(y) => y >= 10 && y <= 20 ? 1 : y === 0 || y !== y ? 2 : 3', [15, 0, 30]],
    ['(y) => !(y < 5) ? y : 0', [3, 7]],
    ['(y) => y ? 1 : 0', [0, 2]],
    ['(y) => y || 42', [0, 7]],
    ['(y) => y && 42', [0, 7]],
    ['(y) => (y == 1) != (y > 0) ? 1 : 0', [1, 2, -1]],
    ['(y) => Math.round(y * 100) / 100', [3.14159]],
    ['(y) => Math.max(0, Math.min(100, y))', [-5, 50, 500]],
    ['(y) => Math.abs(y) + Math.floor(y) + Math.ceil(y) + Math.trunc(y) + Math.sign(y)', [-2.5]],
    ['(y) => Math.sqrt(y) + Math.cbrt(y) + Math.pow(y, 3) + Math.hypot(y, 4)', [9]],
    ['(y) => Math.log(y) + Math.log10(y) + Math.log2(y) + Math.exp(1)', [8]],
    ['(y) => Math.sin(y * Math.PI / 180) + Math.cos(y) + Math.tan(y) + Math.atan2(y, 1)', [30]],
    ['(y) => y * Math.E + Math.LN2 + Math.SQRT2', [1]],
    ['(y) => Math.max() < 0 ? y : 0', [1]],
  ])('evaluates %s like JavaScript', (src, inputs) => {
    const transform = compileValueFormatterTransform(src);
    expect(transform).toBeTypeOf('function');
    const reference = new Function(`return (${src});`)() as (y: number) => number;
    for (const y of inputs) {
      expect(transform!(y)).toBe(reference(y));
    }
    expect(errorSpy).not.toHaveBeenCalled();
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
    ['a function returning a boolean', '(y) => y > 1'],
    ['a function returning NaN for 1', '(y) => Math.sqrt(-y)'],
    ['an unknown identifier', '(y) => y + x'],
    ['a global', '(y) => globalThis'],
    ['property access on the parameter', '(y) => y.toFixed(2)'],
    ['property access other than Math', '(y) => Number.MAX_VALUE'],
    ['computed access on Math', "(y) => Math['abs'](y)"],
    ['an unknown Math member', '(y) => Math.random()'],
    ['a Math constant called', '(y) => Math.PI(y)'],
    ['a Math function not called', '(y) => Math.abs'],
    ['a Math function with the wrong arity', '(y) => Math.pow(y)'],
    ['a call of a non-Math function', '(y) => parseFloat(y)'],
    ['a call of the parameter', '(y) => y(1)'],
    ['an assignment', '(y) => y = 2'],
    ['a compound assignment', '(y) => y += 2'],
    ['an increment', '(y) => y++'],
    ['a string literal', '(y) => "1"'],
    ['two parameters', '(y, z) => y'],
    ['no parameter', '() => 1'],
    ['a block without return', '(y) => { y * 2; }'],
    ['statements before return', '(y) => { const z = y; return z; }'],
    ['trailing input', '(y) => y; alert(1)'],
    ['a unary operand of **', '(y) => -y ** 2'],
    ['mixed boolean/number operands', '(y) => y > 0 && y'],
    ['arithmetic on a boolean', '(y) => (y > 0) + 1'],
    ['a malformed number', '(y) => 1e + y'],
  ])('rejects %s and reports it', (_case, src) => {
    expect(compileValueFormatterTransform(src)).toBeUndefined();
    expect(errorSpy).toHaveBeenCalled();
  });
});
