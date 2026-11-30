import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyNoDataTextColorIOS, applyLegendIOS, applyXAxisIOS, applyYAxisDualIOS, applyDescriptionIOS, resolveAxisValueFormatterIOS } from './style-helpers.ios';

vi.mock('@nativescript/core', () => {
  class MockColor {
    public ios: any;
    public android: number;

    constructor(value: string | number) {
      this.ios = { uiColor: value };
      this.android = 0xff000000;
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

// These modules subclass native classes at load time, which needs the iOS runtime.
vi.mock('./default-marker.ios', () => ({ NChartsDefaultMarker: {} }));
vi.mock('./formatters/date-formatters.ios', () => ({ NSDateAxisValueFormatter: { initWithPattern: (...args: unknown[]) => ({ args }) } }));
vi.mock('./formatters/custom-labels-array-formatter.ios', () => ({
  NSCustomLabelsArrayAxisValueFormatter: { initWithLabels: (labels: string[]) => ({ labels }) },
}));
vi.mock('./formatters/suffix-value-formatter.ios', () => ({ NSSuffixValueFormatter: { initWithPattern: (...args: unknown[]) => ({ args }) } }));

/** A native object that records property writes and answers any method call with a vi.fn(). */
function fakeNative(props: Record<string, any> = {}): any {
  return new Proxy(props, {
    get(target, key) {
      if (typeof key === 'string' && !(key in target)) target[key] = vi.fn();
      return target[key as any];
    },
  });
}

const fakeFont = () => ({ fontWithSize: (size: number) => ({ size }) });

function captureFormatterBlocks(): Array<(v: number) => string> {
  const blocks: Array<(v: number) => string> = [];
  (globalThis as any).ChartDefaultAxisValueFormatter = {
    alloc: () => ({
      initWithBlock: (block: (v: number) => string) => {
        blocks.push(block);
        return { block };
      },
    }),
  };
  return blocks;
}

describe('style-helpers iOS', () => {
  beforeEach(() => {
    (globalThis as any).ChartLegendHorizontalAlignment = { Left: 0, Center: 1, Right: 2 };
    (globalThis as any).ChartLegendVerticalAlignment = { Top: 0, Center: 1, Bottom: 2 };
    (globalThis as any).ChartLegendOrientation = { Horizontal: 0, Vertical: 1 };
    (globalThis as any).ChartLegendDirection = { LeftToRight: 0, RightToLeft: 1 };
    (globalThis as any).ChartLegendForm = { None: 0, Empty: 1, Default: 2, Square: 3, Circle: 4, Line: 5 };
    (globalThis as any).XAxisLabelPosition = { Top: 0, Bottom: 1, BothSided: 2, TopInside: 3, BottomInside: 4 };
    (globalThis as any).YAxisLabelPosition = { OutsideChart: 0, InsideChart: 1 };
    (globalThis as any).ChartIndexAxisValueFormatter = {
      alloc: () => ({ initWithValues: (labels: unknown) => ({ indexLabels: labels }) }),
    };
  });

  it('applies no data text color', () => {
    const nativeChart: any = {};
    applyNoDataTextColorIOS(nativeChart, '#FFFFFF');
    expect(nativeChart.noDataTextColor).toEqual({ uiColor: '#FFFFFF' });
  });

  it('applies legend styling and mappings', () => {
    const nativeLegend = fakeNative({ font: fakeFont() });

    applyLegendIOS(fakeNative({ legend: nativeLegend }), {
      enabled: true,
      textColor: '#FFFFFF',
      textSize: 14,
      horizontalAlignment: 'RIGHT',
      verticalAlignment: 'TOP',
      orientation: 'VERTICAL',
      direction: 'RIGHT_TO_LEFT',
      form: 'CIRCLE',
    });

    expect(nativeLegend.enabled).toBe(true);
    expect(nativeLegend.textColor).toEqual({ uiColor: '#FFFFFF' });
    expect(nativeLegend.font).toEqual({ size: 14 });
    expect(nativeLegend.horizontalAlignment).toBe(2);
    expect(nativeLegend.verticalAlignment).toBe(0);
    expect(nativeLegend.orientation).toBe(1);
    expect(nativeLegend.direction).toBe(1);
    expect(nativeLegend.form).toBe(4);
  });

  it('applies x axis styling and position mapping', () => {
    const nativeXAxis = fakeNative({ labelFont: fakeFont() });

    applyXAxisIOS(fakeNative({ xAxis: nativeXAxis }), {
      enabled: true,
      textColor: '#FFFFFF',
      textSize: 12,
      position: 'TOP_INSIDE',
      labelCount: 6,
      labelCountForce: true,
    });

    expect(nativeXAxis.enabled).toBe(true);
    expect(nativeXAxis.labelTextColor).toEqual({ uiColor: '#FFFFFF' });
    expect(nativeXAxis.labelFont).toEqual({ size: 12 });
    expect(nativeXAxis.labelPosition).toBe(3);
    expect(nativeXAxis.setLabelCountForce).toHaveBeenCalledWith(6, true);
  });

  it('labels the x axis by index from a string[] valueFormatter and retains the formatter', () => {
    const nativeXAxis = fakeNative({ labelFont: fakeFont() });
    const retainedChartObjects: any[] = [];

    applyXAxisIOS(fakeNative({ xAxis: nativeXAxis }), { valueFormatter: ['Personal Injury Risk', 'Line of Fire'] }, retainedChartObjects);

    expect(nativeXAxis.valueFormatter).toEqual({ labels: ['Personal Injury Risk', 'Line of Fire'] });
    expect(retainedChartObjects).toContain(nativeXAxis.valueFormatter);
  });

  it('passes valueFormatterTransform and its expression form to the date and suffix formatters', () => {
    captureFormatterBlocks();
    (globalThis as any).NSDateFormatter = { alloc: () => ({ init: () => ({}) }) };
    const transform = (y: number) => y * 60000;
    const nativeXAxis = fakeNative({ labelFont: fakeFont() });
    const leftAxis = fakeNative({ labelFont: fakeFont() });
    const retainedChartObjects: any[] = [];

    applyXAxisIOS(fakeNative({ xAxis: nativeXAxis }), { valueFormatter: 'date', valueFormatterPattern: 'MMM dd', valueFormatterTransformExpression: '(y) => y', valueFormatterTransform: transform }, retainedChartObjects);
    applyYAxisDualIOS(fakeNative({ leftAxis, rightAxis: fakeNative() }), { left: { valueFormatter: 'suffix', valueFormatterPattern: '0.0 kg', valueFormatterTransform: transform } }, retainedChartObjects);

    expect(nativeXAxis.valueFormatter).toEqual({ args: ['MMM dd', '(y) => y', transform] });
    expect(leftAxis.valueFormatter).toEqual({ args: ['0.0 kg', undefined, transform] });
    expect(retainedChartObjects).toEqual([nativeXAxis.valueFormatter, leftAxis.valueFormatter]);
  });

  it('resolveAxisValueFormatterIOS returns undefined for missing/unknown formatter', () => {
    expect(resolveAxisValueFormatterIOS({})).toBeUndefined();
    expect(resolveAxisValueFormatterIOS({ valueFormatter: 'unknown-formatter' as any })).toBeUndefined();
  });

  it('formats largeValue as K/M/B', () => {
    const blocks = captureFormatterBlocks();
    resolveAxisValueFormatterIOS({ valueFormatter: 'largeValue' });

    const fn = blocks[0];
    expect(fn(500)).toBe('500');
    expect(fn(1500)).toBe('1.5K');
    expect(fn(2_000_000)).toBe('2M');
    expect(fn(3_400_000_000)).toBe('3.4B');
    expect(fn(-1500)).toBe('-1.5K');
  });

  it('formats percent by treating the value as hundredths', () => {
    const blocks = captureFormatterBlocks();
    (globalThis as any).NSNumber = {
      numberWithDouble: (value: number) => ({ value }),
    };
    (globalThis as any).NSNumberFormatter = {
      alloc: () => ({
        init: () => ({
          stringFromNumber: (numberWrapper: { value: number }) => `${Math.round(numberWrapper.value * 100)}%`,
        }),
      }),
    };

    resolveAxisValueFormatterIOS({ valueFormatter: 'percent' });
    expect(blocks[0](50)).toBe('50%');
  });

  it('formats date values as epoch seconds with valueFormatterPattern', () => {
    const blocks = captureFormatterBlocks();
    let capturedPattern = '';
    (globalThis as any).NSDate = {
      dateWithTimeIntervalSince1970: (seconds: number) => ({ seconds }),
    };
    (globalThis as any).NSDateFormatter = {
      alloc: () => ({
        init: () => ({
          set dateFormat(pattern: string) {
            capturedPattern = pattern;
          },
          stringFromDate: (date: { seconds: number }) => `formatted(${date.seconds})`,
        }),
      }),
    };

    resolveAxisValueFormatterIOS({ valueFormatter: 'date', valueFormatterPattern: 'yyyy-MM-dd' });
    expect(capturedPattern).toBe('yyyy-MM-dd');
    expect(blocks[0](1_700_000_000)).toBe('formatted(1700000000)');
  });

  it('formats labelByXValue with sparse valueFormatterLabels, falling back to the raw value', () => {
    const blocks = captureFormatterBlocks();

    resolveAxisValueFormatterIOS({
      valueFormatter: 'labelByXValue',
      valueFormatterLabels: [
        { x: 0, label: 'Start' },
        { x: 10, label: 'End' },
      ],
    });

    const fn = blocks[0];
    expect(fn(0)).toBe('Start');
    expect(fn(10)).toBe('End');
    expect(fn(5)).toBe('5');
  });

  it('applies dual y-axis styling including zero line', () => {
    const leftAxis = fakeNative({ labelFont: fakeFont() });
    const rightAxis = fakeNative({ labelFont: fakeFont() });

    applyYAxisDualIOS(
      fakeNative({ leftAxis, rightAxis }),
      {
        left: {
          textColor: '#FFFFFF',
          textSize: 11,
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

    expect(leftAxis.labelTextColor).toEqual({ uiColor: '#FFFFFF' });
    expect(leftAxis.labelFont).toEqual({ size: 11 });
    expect(leftAxis.labelPosition).toBe(1);
    expect(leftAxis.drawZeroLineEnabled).toBe(true);
    expect(leftAxis.zeroLineWidth).toBe(2);
    expect(leftAxis.zeroLineColor).toEqual({ uiColor: '#00FF00' });

    expect(rightAxis.labelTextColor).toEqual({ uiColor: '#FF00FF' });
    expect(rightAxis.labelPosition).toBe(0);
  });

  it('applies description styling', () => {
    const chartDescription = fakeNative({ font: fakeFont() });

    applyDescriptionIOS(fakeNative({ chartDescription }), {
      text: 'Sample',
      textColor: '#FFFFFF',
      textSize: 16,
    });

    expect(chartDescription.text).toBe('Sample');
    expect(chartDescription.textColor).toEqual({ uiColor: '#FFFFFF' });
    expect(chartDescription.font).toEqual({ size: 16 });
  });
});
