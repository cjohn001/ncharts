import { describe, it, expect, vi } from 'vitest';
import { parseEasingIOS, parseLineChartModeIOS, parseScatterShapeIOS, toUIColor, toAndroidColor } from './utils';

vi.mock('@nativescript/core', () => {
  class MockColor {
    public ios: any;
    public android: number;
    constructor(value: string | number) {
      this.ios = { uiColor: value };
      this.android = typeof value === 'number' ? value : 0xff112233;
    }
  }

  class MockProperty {
    register(_target: any) {}
  }

  return {
    Color: MockColor,
    View: class {},
    Property: MockProperty,
    CSSType: () => (target: any) => target,
  };
});

// Values must match the iOS Charts ChartEasingOption enum order.
const EASING_IOS: Array<[string, number]> = [
  ['Linear', 0],
  ['EaseInQuad', 1],
  ['EaseOutQuad', 2],
  ['EaseInOutQuad', 3],
  ['EaseInCubic', 4],
  ['EaseOutCubic', 5],
  ['EaseInOutCubic', 6],
  ['EaseInQuart', 7],
  ['EaseOutQuart', 8],
  ['EaseInOutQuart', 9],
  ['EaseInQuint', 10],
  ['EaseOutQuint', 11],
  ['EaseInOutQuint', 12],
  ['EaseInSine', 13],
  ['EaseOutSine', 14],
  ['EaseInOutSine', 15],
  ['EaseInExpo', 16],
  ['EaseOutExpo', 17],
  ['EaseInOutExpo', 18],
  ['EaseInCirc', 19],
  ['EaseOutCirc', 20],
  ['EaseInOutCirc', 21],
  ['EaseInElastic', 22],
  ['EaseOutElastic', 23],
  ['EaseInOutElastic', 24],
  ['EaseInBack', 25],
  ['EaseOutBack', 26],
  ['EaseInOutBack', 27],
  ['EaseInBounce', 28],
  ['EaseOutBounce', 29],
  ['EaseInOutBounce', 30],
];

describe('parseEasingIOS', () => {
  it.each(EASING_IOS)('maps %s to %i', (easing, expected) => {
    expect(parseEasingIOS(easing)).toBe(expected);
  });

  it('falls back to Linear for unknown easing', () => {
    expect(parseEasingIOS('Unknown')).toBe(0);
  });
});

describe('parseLineChartModeIOS', () => {
  it.each([
    ['LINEAR', 0],
    ['STEPPED', 1],
    ['CUBIC_BEZIER', 2],
    ['HORIZONTAL_BEZIER', 3],
  ])('maps %s to %i', (mode, expected) => {
    expect(parseLineChartModeIOS(mode)).toBe(expected);
  });

  it('falls back to LINEAR for unknown mode', () => {
    expect(parseLineChartModeIOS('UNKNOWN')).toBe(0);
  });
});

describe('parseScatterShapeIOS', () => {
  it.each([
    ['SQUARE', 0],
    ['CIRCLE', 1],
    ['TRIANGLE', 2],
    ['CROSS', 3],
    ['X', 4],
  ])('maps %s to %i', (shape, expected) => {
    expect(parseScatterShapeIOS(shape)).toBe(expected);
  });

  it('falls back to SQUARE for unknown shape', () => {
    expect(parseScatterShapeIOS('UNKNOWN')).toBe(0);
  });
});

describe('toUIColor', () => {
  it("returns the parsed color's UIColor", () => {
    expect(toUIColor('#FF0000')).toEqual({ uiColor: '#FF0000' });
    expect(toUIColor(0xff00ff00)).toEqual({ uiColor: 0xff00ff00 });
  });

  it('returns undefined for a missing color', () => {
    expect(toUIColor(undefined)).toBeUndefined();
    expect(toUIColor(null as any)).toBeUndefined();
  });
});

describe('toAndroidColor', () => {
  it("returns the parsed color's ARGB int", () => {
    expect(toAndroidColor('#FF0000')).toBe(0xff112233);
    expect(toAndroidColor(0xff00ff00)).toBe(0xff00ff00);
  });

  it('returns undefined for a missing color', () => {
    expect(toAndroidColor(undefined)).toBeUndefined();
    expect(toAndroidColor(null as any)).toBeUndefined();
  });
});
