import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
// ChartDisplay.tsx
import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import CategoryBreakdownChart, { CategoryDetail } from './CategoryBreakdownChart';
import SpendingDynamicsChart, { DynamicsPoint } from './SpendingDynamicsChart';

interface ChartDisplayProps {
  loading: boolean;
  isPieData: boolean;
  data: {
    pieData?: { name: string; amount: number; color: string; legendFontColor: string; legendFontSize: number; }[];
    dynamicsData?: DynamicsPoint[];
    categoryDetails?: Record<string, CategoryDetail>;
    totalSum: number;
  };
  selectOptions: string;
  chartType: 'pie' | 'line';
  setChartType: (type: 'pie' | 'line') => void;
}

const ChartDisplay: React.FC<ChartDisplayProps> = ({ loading, isPieData, data, selectOptions, chartType, setChartType }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);


  const chartConfig = {
    backgroundColor: stylePalette.surface,
    backgroundGradientFrom: stylePalette.surface,
    backgroundGradientTo: stylePalette.surface,
    color: () => stylePalette.textPrimary,
    labelColor: () => stylePalette.textSecondary,
    style: {
      borderRadius: 16,
    },
    propsForDots: {
      r: '6',
      strokeWidth: '2',
      stroke: '#ffa726',
    },
  };

  return (
    <View style={styles.chartContainer}>
      {loading ? (
        <ActivityIndicator size="large" color={stylePalette.textPrimary} />
      ) : (
        <>
          {isPieData ? (
            <>
              <View style={styles.toggleContainer}>
                <TouchableOpacity
                  style={[styles.toggleButton, chartType === 'pie' && styles.activeButton]}
                  onPress={() => setChartType('pie')}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      chartType === 'pie' && styles.activeButtonText,
                    ]}
                  >
                    Breakdown
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.toggleButton, chartType === 'line' && styles.activeButton]}
                  onPress={() => setChartType('line')}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      chartType === 'line' && styles.activeButtonText,
                    ]}
                  >
                    Trends
                  </Text>
                </TouchableOpacity>
              </View>

              {chartType === 'pie' ? (
                <>
                  {data.pieData && data.pieData.length > 0 ? (
                    <CategoryBreakdownChart
                      categories={data.pieData}
                      totalSum={data.totalSum}
                      categoryDetails={data.categoryDetails}
                    />
                  ) : (
                    <View style={styles.noDataContainer}>
                      <Text style={styles.noDataText}>No category data available</Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  {data.dynamicsData && data.dynamicsData.length > 0 ? (
                    <SpendingDynamicsChart
                      points={data.dynamicsData}
                      period={selectOptions}
                    />
                  ) : (
                    <View style={styles.noDataContainer}>
                      <Text style={styles.noDataText}>No spending trends available</Text>
                    </View>
                  )}
                </>
              )}
            </>
          ) : (
            <View style={styles.noDataContainer}>
              <Text style={styles.noDataText}>No expenses for this {selectOptions}</Text>
              <Text style={styles.noDataSubText}>Try picking another date or logging a new expense.</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
};

export default ChartDisplay;

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
  chartContainer: {
    flex: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 6,
  },
  toggleContainer: {
    flexDirection: 'row',
    width: '100%',
    marginBottom: 16,
    backgroundColor: palette.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  activeButton: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.separator,
  },
  toggleButtonText: {
    color: palette.textSecondary,
    fontFamily: 'InterSemiBold',
    fontSize: 13,
  },
  activeButtonText: {
    color: palette.textPrimary,
  },
  chartTitle: {
    color: palette.textPrimary,
    fontSize: 16,
    marginBottom: 10,
    fontFamily: 'InterBold',
  },
  noDataContainer: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: palette.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.separator,
    marginTop: 12,
  },
  noDataText: {
    color: palette.textPrimary,
    fontSize: 15,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
  },
  noDataSubText: {
    color: palette.textMuted,
    fontSize: 13,
    fontFamily: 'InterRegular',
    marginTop: 6,
    textAlign: 'center',
  },
}));
