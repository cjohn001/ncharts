import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NCharts, nchartsLog, nchartsError, parseColor, toPlatformColor } from './common';

const platform = vi.hoisted(() => ({ hasIOS: true }));

vi.mock('@nativescript/core', () => {
  class MockColor {
    public ios: any;
    public android: number;

    constructor(public value: string | number) {
      this.ios = platform.hasIOS ? { uiColor: value } : undefined;
      this.android = 0xff112233;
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

describe('debug logging', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    NCharts.debug = false;
  });

  it('is silent by default', () => {
    nchartsLog('message');
    nchartsError('error');
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('forwards all arguments to the console when debug is enabled', () => {
    NCharts.debug = true;
    const err = new Error('test');
    nchartsLog('message', 123, { key: 'value' });
    nchartsError('error', err);
    expect(logSpy).toHaveBeenCalledWith('message', 123, { key: 'value' });
    expect(errorSpy).toHaveBeenCalledWith('error', err);
  });
});

describe('parseColor', () => {
  it('wraps string and ARGB number colors in a Color', () => {
    expect(parseColor('#FF0000')).toMatchObject({ value: '#FF0000' });
    expect(parseColor(0xffff0000)).toMatchObject({ value: 0xffff0000 });
  });

  it('returns undefined for a missing color', () => {
    expect(parseColor(undefined)).toBeUndefined();
    expect(parseColor(null as any)).toBeUndefined();
  });
});

describe('toPlatformColor', () => {
  afterEach(() => {
    platform.hasIOS = true;
  });

  it('returns the UIColor on iOS', () => {
    expect(toPlatformColor('#FF0000')).toEqual({ uiColor: '#FF0000' });
  });

  it('returns the ARGB int on Android', () => {
    platform.hasIOS = false;
    expect(toPlatformColor('#FF0000')).toBe(0xff112233);
  });

  it('returns undefined for a missing color', () => {
    expect(toPlatformColor(undefined)).toBeUndefined();
    expect(toPlatformColor(null as any)).toBeUndefined();
  });
});
