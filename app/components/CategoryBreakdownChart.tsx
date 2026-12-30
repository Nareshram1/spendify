import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

export interface CategorySlice {
  name: string;
  amount: number;
  color: string;
}

export interface CategoryDetail {
  count: number;
  avg: number;
  methods: { method: string; amount: number; count: number }[];
  topItems: { label: string; amount: number; method: string; date: string }[];
}

interface CategoryBreakdownChartProps {
  categories: CategorySlice[];
  totalSum: number;
  categoryDetails?: Record<string, CategoryDetail>;
}

const MAX_VISIBLE_DEFAULT = 5;
const DONUT_SIZE = 168;
const STROKE_WIDTH = 22;
const RADIUS = (DONUT_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const OTHERS_COLOR = '#6E6A86';

const formatCurrency = (value: number) =>
  `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

const CategoryBreakdownChart: React.FC<CategoryBreakdownChartProps> = ({
  categories,
  totalSum,
  categoryDetails,
}) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

  const [expanded, setExpanded] = useState(false);
  const [openCategory, setOpenCategory] = useState<string | null>(null);

  const sorted = [...categories]
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  if (sorted.length === 0 || totalSum <= 0) {
    return null;
  }

  // Group tail categories into "Others" on the donut so slices stay readable
  const donutSlices: CategorySlice[] =
    sorted.length > 6
      ? [
          ...sorted.slice(0, 5),
          {
            name: 'Others',
            amount: sorted.slice(5).reduce((sum, item) => sum + item.amount, 0),
            color: OTHERS_COLOR,
          },
        ]
      : sorted;

  const hasMore = sorted.length > MAX_VISIBLE_DEFAULT;
  const visibleRows = expanded ? sorted : sorted.slice(0, MAX_VISIBLE_DEFAULT);
  const hiddenCount = sorted.length - MAX_VISIBLE_DEFAULT;
  const hiddenSum = sorted
    .slice(MAX_VISIBLE_DEFAULT)
    .reduce((sum, item) => sum + item.amount, 0);

  const gap = donutSlices.length > 1 ? 3 : 0;
  let cumulativeLength = 0;

  return (
    <View style={styles.wrapper}>
      {/* Modern SVG Donut with Center Total */}
      <View style={styles.donutContainer}>
        <Svg width={DONUT_SIZE} height={DONUT_SIZE}>
          <G rotation="-90" origin={`${DONUT_SIZE / 2}, ${DONUT_SIZE / 2}`}>
            <Circle
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={RADIUS}
              stroke={stylePalette.surface}
              strokeWidth={STROKE_WIDTH}
              fill="transparent"
            />
            {donutSlices.map((slice, index) => {
              const rawLength = (slice.amount / totalSum) * CIRCUMFERENCE;
              const segmentLength = Math.max(0, rawLength - gap);
              const dashOffset = -cumulativeLength;
              cumulativeLength += rawLength;

              if (segmentLength <= 0) return null;

              return (
                <Circle
                  key={`${slice.name}-${index}`}
                  cx={DONUT_SIZE / 2}
                  cy={DONUT_SIZE / 2}
                  r={RADIUS}
                  stroke={slice.color}
                  strokeWidth={STROKE_WIDTH}
                  strokeDasharray={`${segmentLength} ${CIRCUMFERENCE}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  fill="transparent"
                />
              );
            })}
          </G>
        </Svg>
        <View style={styles.centerOverlay} pointerEvents="none">
          <Text style={styles.centerLabel}>TOTAL</Text>
          <Text style={styles.centerAmount} numberOfLines={1} adjustsFontSizeToFit>
            {formatCurrency(totalSum)}
          </Text>
          <Text style={styles.centerSub}>
            {sorted.length} {sorted.length === 1 ? 'category' : 'categories'}
          </Text>
        </View>
      </View>

      {/* Compact Ranked Progress Bars */}
      <View style={styles.listContainer}>
        {visibleRows.map((item, index) => {
          const pct = (item.amount / totalSum) * 100;
          const detail = categoryDetails?.[item.name];
          const isRowOpen = openCategory === item.name && Boolean(detail);
          return (
            <TouchableOpacity
              key={`${item.name}-${index}`}
              style={styles.row}
              activeOpacity={detail ? 0.78 : 1}
              onPress={() => {
                if (!detail) return;
                setOpenCategory((prev) => (prev === item.name ? null : item.name));
              }}
            >
              <View style={styles.rowHeader}>
                <View style={styles.rowLeft}>
                  <View style={[styles.dot, { backgroundColor: item.color }]} />
                  <Text style={styles.categoryName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {detail && (
                    <Text style={styles.txnBadge}>
                      {detail.count}
                    </Text>
                  )}
                </View>
                <View style={styles.rowRight}>
                  <Text style={styles.amountText}>{formatCurrency(item.amount)}</Text>
                  <Text style={styles.pctText}>{pct.toFixed(1)}%</Text>
                  {detail && (
                    <Ionicons
                      name={isRowOpen ? 'chevron-up' : 'chevron-down'}
                      size={14}
                      color={stylePalette.textSecondary}
                    />
                  )}
                </View>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.max(pct, 2)}%`,
                      backgroundColor: item.color,
                    },
                  ]}
                />
              </View>

              {isRowOpen && detail && (
                <View style={styles.detailBox}>
                  <View style={styles.detailMetaRow}>
                    <Text style={styles.detailMetaText}>
                      {detail.count} {detail.count === 1 ? 'transaction' : 'transactions'} · Avg {formatCurrency(detail.avg)}
                    </Text>
                  </View>

                  {detail.methods.length > 0 && (
                    <View style={styles.methodPillsRow}>
                      {detail.methods.map((m) => (
                        <View key={m.method} style={styles.methodPill}>
                          <Text style={styles.methodPillText}>
                            {m.method}: {formatCurrency(m.amount)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}

                  {detail.topItems.length > 0 && (
                    <View style={styles.topItemsList}>
                      {detail.topItems.map((entry, idx) => (
                        <View key={`${entry.label}-${idx}`} style={styles.topItemRow}>
                          <Text style={styles.topItemLabel} numberOfLines={1}>
                            • {entry.label}
                          </Text>
                          <Text style={styles.topItemAmount}>{formatCurrency(entry.amount)}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })}

        {hasMore && (
          <TouchableOpacity
            style={styles.toggleBtn}
            onPress={() => setExpanded((prev) => !prev)}
            activeOpacity={0.75}
          >
            <Text style={styles.toggleBtnText}>
              {expanded
                ? 'Show less'
                : `Show ${hiddenCount} more (${formatCurrency(hiddenSum)})`}
            </Text>
            <Ionicons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={stylePalette.textPrimary}
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

export default CategoryBreakdownChart;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
  },
  donutContainer: {
    width: DONUT_SIZE,
    height: DONUT_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 8,
  },
  centerOverlay: {
    position: 'absolute',
    width: DONUT_SIZE - STROKE_WIDTH * 2 - 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabel: {
    color: palette.textMuted,
    fontSize: 10,
    letterSpacing: 1.2,
    fontFamily: 'InterSemiBold',
  },
  centerAmount: {
    color: palette.textPrimary,
    fontSize: 20,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  centerSub: {
    color: palette.textMuted,
    fontSize: 11,
    fontFamily: 'InterSemiBold',
    marginTop: 2,
  },
  listContainer: {
    width: '100%',
    marginTop: 14,
    gap: 8,
  },
  row: {
    backgroundColor: palette.surface,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 8,
  },
  categoryName: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterSemiBold',
    flexShrink: 1,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  amountText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontFamily: 'InterBold',
    fontVariant: ['tabular-nums'],
  },
  pctText: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    minWidth: 42,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: palette.surfaceElevated,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 2,
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.separator,
    marginTop: 2,
  },
  toggleBtnText: {
    color: palette.textPrimary,
    fontSize: 13,
    fontFamily: 'InterSemiBold',
  },
  txnBadge: {
    marginLeft: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: palette.surface,
    color: palette.textSecondary,
    fontSize: 11,
    fontFamily: 'InterSemiBold',
    overflow: 'hidden',
  },
  detailBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: palette.separator,
    gap: 8,
  },
  detailMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailMetaText: {
    color: palette.textSecondary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
  },
  methodPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  methodPill: {
    backgroundColor: palette.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  methodPillText: {
    color: palette.textPrimary,
    fontSize: 11,
    fontFamily: 'InterSemiBold',
  },
  topItemsList: {
    gap: 4,
  },
  topItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  topItemLabel: {
    color: palette.textSecondary,
    fontSize: 12,
    flex: 1,
  },
  topItemAmount: {
    color: palette.textPrimary,
    fontSize: 12,
    fontFamily: 'InterSemiBold',
    fontVariant: ['tabular-nums'],
  },
}));
