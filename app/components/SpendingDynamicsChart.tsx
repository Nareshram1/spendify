import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity } from 'react-native';
import Svg, { Rect, Line, G, Text as SvgText } from 'react-native-svg';

export interface DynamicsPoint {
  label: string;
  fullLabel: string;
  amount: number;
  isSelected?: boolean;
}

interface SpendingDynamicsChartProps {
  points: DynamicsPoint[];
  period: string;
}

const formatCompact = (value: number): string => {
  if (value >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
};

const formatFull = (value: number): string =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const SpendingDynamicsChart: React.FC<SpendingDynamicsChartProps> = ({ points, period }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  // Default highlight to selected day or peak bucket
  useEffect(() => {
    if (!points || points.length === 0) {
      setActiveIndex(null);
      return;
    }
    const selectedIdx = points.findIndex((p) => p.isSelected);
    if (selectedIdx !== -1) {
      setActiveIndex(selectedIdx);
      return;
    }
    let maxIdx = 0;
    points.forEach((p, idx) => {
      if (p.amount > points[maxIdx].amount) maxIdx = idx;
    });
    setActiveIndex(maxIdx);
  }, [points]);

  if (!points || points.length === 0) {
    return null;
  }

  const total = points.reduce((sum, p) => sum + p.amount, 0);
  const avg = total / points.length;
  const peak = points.reduce((best, p) => (p.amount > best.amount ? p : best), points[0]);
  const activeDays = points.filter((p) => p.amount > 0).length;
  const maxVal = Math.max(...points.map((p) => p.amount), 1);

  const chartWidth = Dimensions.get('window').width - 32;
  const chartHeight = 190;
  const leftPad = 44;
  const rightPad = 10;
  const topPad = 16;
  const bottomPad = 28;
  const plotWidth = chartWidth - leftPad - rightPad;
  const plotHeight = chartHeight - topPad - bottomPad;

  const slotWidth = plotWidth / points.length;
  const barWidth = Math.min(28, Math.max(10, slotWidth * 0.56));
  const avgY = topPad + plotHeight - (avg / maxVal) * plotHeight;

  const activePoint =
    activeIndex !== null && points[activeIndex] ? points[activeIndex] : peak;

  const unitLabel =
    period === 'year'
      ? 'mo'
      : period === 'month'
      ? 'wk'
      : period === 'day'
      ? 'txn'
      : 'day';

  return (
    <View style={styles.container}>
      {/* Summary Metrics Strip */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>PEAK</Text>
          <Text style={styles.metricValue} numberOfLines={1}>
            {formatFull(peak.amount)}
          </Text>
          <Text style={styles.metricSub} numberOfLines={1}>
            {peak.label}
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>AVG / {unitLabel.toUpperCase()}</Text>
          <Text style={styles.metricValue} numberOfLines={1}>
            {formatFull(avg)}
          </Text>
          <Text style={styles.metricSub}>
            {period === 'day'
              ? `${points.length} ${points.length === 1 ? 'entry' : 'entries'}`
              : `${activeDays}/${points.length} active`}
          </Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>TOTAL</Text>
          <Text style={styles.metricValue} numberOfLines={1}>
            {formatFull(total)}
          </Text>
          <Text style={styles.metricSub}>
            {period === 'day' ? 'Selected day' : `This ${period}`}
          </Text>
        </View>
      </View>

      {/* Active Bar Inspection Pill */}
      <View style={styles.inspectorPill}>
        <Text style={styles.inspectorLabel}>{activePoint.fullLabel}</Text>
        <Text style={styles.inspectorAmount}>{formatFull(activePoint.amount)}</Text>
      </View>

      {/* Clean SVG Bar Chart */}
      <View style={styles.svgWrapper}>
        <Svg width={chartWidth} height={chartHeight}>
          {/* Horizontal Gridlines & Y-Axis Labels */}
          {[0, 0.5, 1].map((ratio, idx) => {
            const y = topPad + plotHeight * (1 - ratio);
            const val = maxVal * ratio;
            return (
              <G key={idx}>
                <Line
                  x1={leftPad}
                  y1={y}
                  x2={chartWidth - rightPad}
                  y2={y}
                  stroke={stylePalette.separator}
                  strokeWidth={1}
                />
                <SvgText
                  x={leftPad - 6}
                  y={y + 4}
                  fill={stylePalette.textSecondary}
                  fontSize={10}
                  textAnchor="end"
                >
                  {ratio === 0 ? '₹0' : formatCompact(val)}
                </SvgText>
              </G>
            );
          })}

          {/* Average Dashed Line */}
          {avg > 0 && (
            <Line
              x1={leftPad}
              y1={avgY}
              x2={chartWidth - rightPad}
              y2={avgY}
              stroke="#FEAE65"
              strokeWidth={1.2}
              strokeDasharray="4, 4"
              opacity={0.75}
            />
          )}

          {/* Bars */}
          {points.map((point, index) => {
            const barHeight =
              point.amount > 0 ? Math.max(4, (point.amount / maxVal) * plotHeight) : 0;
            const x = leftPad + index * slotWidth + (slotWidth - barWidth) / 2;
            const y = topPad + plotHeight - barHeight;
            const isActive = activeIndex === index;
            const barColor = isActive
              ? stylePalette.primary
              : point.isSelected
              ? stylePalette.primary
              : stylePalette.textMuted;

            return (
              <G key={`${point.label}-${index}`}>
                {/* Subtle Background Track */}
                <Rect
                  x={x}
                  y={topPad}
                  width={barWidth}
                  height={plotHeight}
                  rx={5}
                  fill={stylePalette.surfaceElevated}
                />
                {/* Actual Value Bar */}
                {barHeight > 0 && (
                  <Rect
                    x={x}
                    y={y}
                    width={barWidth}
                    height={barHeight}
                    rx={5}
                    fill={barColor}
                    opacity={isActive ? 1 : 0.85}
                  />
                )}
                {/* X-Axis Label */}
                <SvgText
                  x={x + barWidth / 2}
                  y={chartHeight - 8}
                  fill={isActive ? stylePalette.textPrimary : stylePalette.textSecondary}
                  fontSize={points.length > 8 ? 10 : 11}
                  fontWeight={isActive ? 'bold' : 'normal'}
                  textAnchor="middle"
                >
                  {point.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>

        {/* Transparent Touch Targets Over Each Bar */}
        <View
          style={[
            styles.touchOverlay,
            { left: leftPad, width: plotWidth, height: chartHeight },
          ]}
        >
          {points.map((_, index) => (
            <TouchableOpacity
              key={index}
              style={{ flex: 1, height: '100%' }}
              onPress={() => setActiveIndex(index)}
              activeOpacity={1}
            />
          ))}
        </View>
      </View>

      <Text style={styles.hintText}>
        Tap any bar to inspect · Dashed line = average
      </Text>
    </View>
  );
};

export default SpendingDynamicsChart;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
  },
  metricsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
    marginBottom: 12,
  },
  metricCard: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  metricLabel: {
    color: palette.textMuted,
    fontSize: 10,
    fontFamily: 'InterSemiBold',
    letterSpacing: 0.7,
  },
  metricValue: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
    marginTop: 3,
  },
  metricSub: {
    color: palette.textSecondary,
    fontSize: 11,
    fontFamily: 'InterRegular',
    marginTop: 2,
  },
  inspectorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    backgroundColor: palette.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  inspectorLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  inspectorAmount: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  svgWrapper: {
    position: 'relative',
    width: '100%',
    alignItems: 'center',
  },
  touchOverlay: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
  },
  hintText: {
    color: palette.textMuted,
    fontSize: 11,
    fontFamily: 'InterRegular',
    marginTop: 4,
  },
}));
