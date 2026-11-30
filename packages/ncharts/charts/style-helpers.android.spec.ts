import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyNoDataTextColorAndroid, applyLegendAndroid, applyXAxisAndroid, applyYAxisDualAndroid, applyDescriptionAndroid, resolveAxisValueFormatterAndroid } from './style-helpers.android';

vi.mock('@nativescript/core', () => {
  class MockColor {
    public ios: any;
    public android: number;

    constructor(value: string | number) {
      this.ios = undefined;
      this.android = typeof value === 'number' ? value : parseInt(value.replace('#', ''), 16);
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

// These modules subclass native classes at load time, which needs the Android runtime.
vi.mock('./default-marker.android', () => ({ NChartsDefaultMarker: {} }));
vi.mock('./formatters/date-formatters.android', () => ({ NSDateAxisValueFormatter: { initWithPattern: (...args: unknown[]) => ({ args }) } }));
vi.mock('./formatters/custom-labels-array-formatter.android', () => ({
  NSCustomLabelsArrayFormatter: class {
    constructor(public labels: string[]) {}
  },
}));
vi.mock('./formatters/suffix-value-formatter.android', () => ({ NSSuffixValueFormatter: { initWithPattern: (...args: unknown[]) => ({ args }) } }));

/** A native object that answers any method call with a vi.fn(). */
function fakeNative(props: Record<string, any> = {}): any {
  return new Proxy(props, {
    get(target, key) {
      if (typeof key === 'string' && !(key in target)) target[key] = vi.fn();
      return target[key as any];
    },
  });
}

/** Stands in for MPAndroidChart's abstract ValueFormatter, which NativeScript subclasses from an implementation object. */
class FakeValueFormatter {
  constructor(public impl: any) {}
}

describe('style-helpers Android', () => {
  let formatterPkg: Record<string, any>;

  beforeEach(() => {
    const javaArrays = new WeakSet<object>();
    (Array as any).create = (_type: string, length: number) => {
      const array = new Array(length).fill(null);
      javaArrays.add(array);
      return array;
    };
    formatterPkg = {
      IndexAxisValueFormatter: class {
        constructor(public indexLabels: unknown) {
          if (!javaArrays.has(indexLabels as object)) throw new Error('Cannot marshal JavaScript argument to Java type String[]');
        }
      },
      LargeValueFormatter: class {},
      PercentFormatter: class {},
      ValueFormatter: FakeValueFormatter,
    };
    (globalThis as any).com = {
      github: {
        mikephil: {
          charting: {
            formatter: formatterPkg,
            components: {
              Legend: {
                LegendHorizontalAlignment: { LEFT: 'LEFT', CENTER: 'CENTER', RIGHT: 'RIGHT' },
                LegendVerticalAlignment: { TOP: 'TOP', CENTER: 'CENTER', BOTTOM: 'BOTTOM' },
                LegendOrientation: { HORIZONTAL: 'HORIZONTAL', VERTICAL: 'VERTICAL' },
                LegendDirection: { LEFT_TO_RIGHT: 'LTR', RIGHT_TO_LEFT: 'RTL' },
                LegendForm: { NONE: 'NONE', EMPTY: 'EMPTY', DEFAULT: 'DEFAULT', SQUARE: 'SQUARE', CIRCLE: 'CIRCLE', LINE: 'LINE' },
              },
              XAxis: {
                XAxisPosition: {
                  TOP: 'TOP',
                  BOTTOM: 'BOTTOM',
                  BOTH_SIDED: 'BOTH_SIDED',
                  TOP_INSIDE: 'TOP_INSIDE',
                  BOTTOM_INSIDE: 'BOTTOM_INSIDE',
                },
              },
              YAxis: {
                YAxisLabelPosition: { OUTSIDE_CHART: 'OUTSIDE', INSIDE_CHART: 'INSIDE' },
              },
            },
          },
        },
      },
    };
  });

  it('applies no data text color', () => {
    const nativeChart = fakeNative();
    applyNoDataTextColorAndroid(nativeChart, '#FFFFFF');
    expect(nativeChart.setNoDataTextColor).toHaveBeenCalledWith(0xffffff);
  });

  it('applies legend styling and mappings', () => {
    const nativeLegend = fakeNative();

    applyLegendAndroid(fakeNative({ getLegend: () => nativeLegend }), {
      enabled: true,
      textColor: '#FFFFFF',
      textSize: 14,
      horizontalAlignment: 'RIGHT',
      verticalAlignment: 'TOP',
      orientation: 'VERTICAL',
      direction: 'RIGHT_TO_LEFT',
      form: 'CIRCLE',
    });

    expect(nativeLegend.setEnabled).toHaveBeenCalledWith(true);
    expect(nativeLegend.setTextColor).toHaveBeenCalledWith(0xffffff);
    expect(nativeLegend.setTextSize).toHaveBeenCalledWith(14);
    expect(nativeLegend.setHorizontalAlignment).toHaveBeenCalledWith('RIGHT');
    expect(nativeLegend.setVerticalAlignment).toHaveBeenCalledWith('TOP');
    expect(nativeLegend.setOrientation).toHaveBeenCalledWith('VERTICAL');
    expect(nativeLegend.setDirection).toHaveBeenCalledWith('RTL');
    expect(nativeLegend.setForm).toHaveBeenCalledWith('CIRCLE');
  });

  it('applies x axis styling and position mapping', () => {
    const nativeXAxis = fakeNative();

    applyXAxisAndroid(fakeNative({ getXAxis: () => nativeXAxis }), {
      enabled: true,
      textColor: '#FFFFFF',
      textSize: 12,
      position: 'TOP_INSIDE',
      labelCount: 5,
      labelCountForce: true,
    });

    expect(nativeXAxis.setEnabled).toHaveBeenCalledWith(true);
    expect(nativeXAxis.setTextColor).toHaveBeenCalledWith(0xffffff);
    expect(nativeXAxis.setTextSize).toHaveBeenCalledWith(12);
    expect(nativeXAxis.setPosition).toHaveBeenCalledWith('TOP_INSIDE');
    expect(nativeXAxis.setLabelCount).toHaveBeenCalledWith(5, true);
  });

  it('labels the x axis by index from a string[] valueFormatter and retains the formatter', () => {
    const nativeXAxis = fakeNative();
    const retainedChartObjects: any[] = [];

    applyXAxisAndroid(fakeNative({ getXAxis: () => nativeXAxis }), { valueFormatter: ['Personal Injury Risk', 'Line of Fire', 'Work Practices'] }, retainedChartObjects);

    const applied = nativeXAxis.setValueFormatter.mock.lastCall[0];
    expect(applied.labels).toEqual(['Personal Injury Risk', 'Line of Fire', 'Work Practices']);
    expect(retainedChartObjects).toContain(applied);
  });

  it('labels a y axis by index from a string[] valueFormatter', () => {
    const leftAxis = fakeNative();

    applyYAxisDualAndroid(fakeNative({ getAxisLeft: () => leftAxis, getAxisRight: () => fakeNative() }), { left: { valueFormatter: ['Low', 'Medium', 'High'] } }, []);

    const applied = leftAxis.setValueFormatter.mock.lastCall[0];
    expect(applied).toBeInstanceOf(formatterPkg.IndexAxisValueFormatter);
    expect([...applied.indexLabels]).toEqual(['Low', 'Medium', 'High']);
  });

  it('resolveAxisValueFormatterAndroid passes string[] labels to IndexAxisValueFormatter as a Java String[]', () => {
    const formatter = resolveAxisValueFormatterAndroid({ valueFormatter: ['a', 'b'] });
    expect(formatter).toBeInstanceOf(formatterPkg.IndexAxisValueFormatter);
    expect([...formatter.indexLabels]).toEqual(['a', 'b']);
  });

  it('passes valueFormatterTransform and its expression form to the date and suffix formatters', () => {
    (globalThis as any).java = { text: { SimpleDateFormat: class {} }, util: { Locale: { getDefault: () => 'en' } } };
    const transform = (y: number) => y * 60000;
    const nativeXAxis = fakeNative();
    const leftAxis = fakeNative();
    const retainedChartObjects: any[] = [];

    applyXAxisAndroid(fakeNative({ getXAxis: () => nativeXAxis }), { valueFormatter: 'date', valueFormatterPattern: 'MMM dd', valueFormatterTransformExpression: '(y) => y', valueFormatterTransform: transform }, retainedChartObjects);
    applyYAxisDualAndroid(fakeNative({ getAxisLeft: () => leftAxis, getAxisRight: () => fakeNative() }), { left: { valueFormatter: 'suffix', valueFormatterPattern: '0.0 kg', valueFormatterTransform: transform } }, retainedChartObjects);

    expect(nativeXAxis.setValueFormatter.mock.lastCall[0]).toEqual({ args: ['MMM dd', '(y) => y', transform] });
    expect(leftAxis.setValueFormatter.mock.lastCall[0]).toEqual({ args: ['0.0 kg', undefined, transform] });
    expect(retainedChartObjects).toHaveLength(2);
  });

  it('resolveAxisValueFormatterAndroid returns undefined for missing/unknown formatter', () => {
    expect(resolveAxisValueFormatterAndroid({})).toBeUndefined();
    expect(resolveAxisValueFormatterAndroid({ valueFormatter: 'unknown' as any })).toBeUndefined();
  });

  it("resolves 'largeValue' and 'percent' to MPAndroidChart's built-in formatters", () => {
    expect(resolveAxisValueFormatterAndroid({ valueFormatter: 'largeValue' })).toBeInstanceOf(formatterPkg.LargeValueFormatter);
    expect(resolveAxisValueFormatterAndroid({ valueFormatter: 'percent' })).toBeInstanceOf(formatterPkg.PercentFormatter);
  });

  it("resolves 'date' to a formatter that formats epoch millis with valueFormatterPattern", () => {
    let lastPattern = '';
    (globalThis as any).java = {
      text: {
        SimpleDateFormat: class {
          constructor(pattern: string) {
            lastPattern = pattern;
          }
          format(date: { time: number }) {
            return `[${date.time}]`;
          }
        },
      },
      util: {
        Date: class {
          constructor(public time: number) {}
        },
        Locale: { getDefault: () => 'en-US' },
      },
    };

    const formatter = resolveAxisValueFormatterAndroid({
      valueFormatter: 'date',
      valueFormatterPattern: 'yyyy-MM-dd',
    });

    expect(lastPattern).toBe('yyyy-MM-dd');
    expect(formatter.impl.getAxisLabel(1_700_000_000_000)).toBe('[1700000000000]');
  });

  it("resolves 'labelByXValue' with sparse valueFormatterLabels, falling back to the raw value", () => {
    const formatter = resolveAxisValueFormatterAndroid({
      valueFormatter: 'labelByXValue',
      valueFormatterLabels: [
        { x: 0, label: 'Start' },
        { x: 10, label: 'End' },
      ],
    });

    expect(formatter.impl.getAxisLabel(0)).toBe('Start');
    expect(formatter.impl.getAxisLabel(10)).toBe('End');
    expect(formatter.impl.getAxisLabel(5)).toBe('5');
  });

  it('applies dual y-axis styling including zero line and position mapping', () => {
    const leftAxis = fakeNative();
    const rightAxis = fakeNative();

    applyYAxisDualAndroid(
      fakeNative({ getAxisLeft: () => leftAxis, getAxisRight: () => rightAxis }),
      {
        left: {
          textColor: '#FFFFFF',
          position: 'INSIDE_CHART',
          zeroLine: { enabled: true, lineWidth: 2, lineColor: '#00FF00' },
        },
        right: {
          textColor: '#FF00FF',
          position: 'OUTSIDE_CHART',
        },
      },
      [],
    );

    expect(leftAxis.setTextColor).toHaveBeenCalledWith(0xffffff);
    expect(leftAxis.setPosition).toHaveBeenCalledWith('INSIDE');
    expect(leftAxis.setDrawZeroLine).toHaveBeenCalledWith(true);
    expect(leftAxis.setZeroLineWidth).toHaveBeenCalledWith(2);
    expect(leftAxis.setZeroLineColor).toHaveBeenCalledWith(0x00ff00);

    expect(rightAxis.setTextColor).toHaveBeenCalledWith(0xff00ff);
    expect(rightAxis.setPosition).toHaveBeenCalledWith('OUTSIDE');
  });

  it('applies description styling and optional position', () => {
    const nativeDescription = fakeNative();

    applyDescriptionAndroid(fakeNative({ getDescription: () => nativeDescription }), {
      text: 'Sample',
      textColor: '#FFFFFF',
      textSize: 16,
      positionX: 10,
      positionY: 20,
    });

    expect(nativeDescription.setText).toHaveBeenCalledWith('Sample');
    expect(nativeDescription.setTextColor).toHaveBeenCalledWith(0xffffff);
    expect(nativeDescription.setTextSize).toHaveBeenCalledWith(16);
    expect(nativeDescription.setPosition).toHaveBeenCalledWith(10, 20);
  });
});
