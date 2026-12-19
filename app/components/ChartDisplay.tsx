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

  const chartConfig = {
    backgroundColor: '#171223',
    backgroundGradientFrom: '#171223',
    backgroundGradientTo: '#171223',
    color: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
    labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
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
        <ActivityIndicator size="large" color="#fff" />
      ) : (
        <>
          {isPieData ? (
            <>
              <View style={styles.toggleContainer}>
                <TouchableOpacity
                  style={[styles.toggleButton, chartType === 'pie' && styles.activeButton]}
                  onPress={() => setChartType('pie')}
                >
                  <Text style={styles.toggleButtonText}>Category Breakdown</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.toggleButton, chartType === 'line' && styles.activeButton]}
                  onPress={() => setChartType('line')}
                >
                  <Text style={styles.toggleButtonText}>Spending Dynamics</Text>
                </TouchableOpacity>
              </View>

              {chartType === 'pie' ? (
                <>
                  <Text style={styles.chartTitle}>Category wise expense</Text>
                  {data.pieData && data.pieData.length > 0 ? (
                    <CategoryBreakdownChart
                      categories={data.pieData}
                      totalSum={data.totalSum}
                      categoryDetails={data.categoryDetails}
                    />
                  ) : (
                    <View style={styles.noDataContainer}>
                      <Text style={styles.noDataText}>No category data available.</Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <Text style={styles.chartTitle}>Spending Dynamics</Text>
                  {data.dynamicsData && data.dynamicsData.length > 0 ? (
                    <SpendingDynamicsChart
                      points={data.dynamicsData}
                      period={selectOptions}
                    />
                  ) : (
                    <View style={styles.noDataContainer}>
                      <Text style={styles.noDataText}>No spending dynamics available.</Text>
                    </View>
                  )}
                </>
              )}
            </>
          ) : (
            <View style={styles.noDataContainer}>
              <Text style={styles.noDataText}>No expenses logged for this {selectOptions}.</Text>
              <Text style={styles.noDataSubText}>Try selecting a different date or add a new expense!</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
};

export default ChartDisplay;

const styles = StyleSheet.create({
  chartContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toggleContainer: {
    flexDirection: 'row',
    marginBottom: 20,
    backgroundColor: '#2c2c44',
    borderRadius: 10,
  },
  toggleButton: {
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 10,
  },
  activeButton: {
    backgroundColor: '#5A4E8E',
  },
  toggleButtonText: {
    color: 'white',
    fontFamily: 'InterSemiBold',
    fontSize: 14,
  },
  chartTitle: {
    color: 'white',
    fontSize: 18,
    marginBottom: 10,
    fontFamily: 'InterBold',
  },
  totalExpense: {
    color: 'white',
    fontSize: 18,
    marginTop: 10,
    fontFamily: 'cool',
  },
  noDataContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#2c2c44',
    borderRadius: 15,
  },
  noDataText: {
    color: 'white',
    fontSize: 18,
    fontFamily: 'InterSemiBold',
    textAlign: 'center',
  },
  noDataSubText: {
    color: '#a9a9a9',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
    marginTop: 10,
    textAlign: 'center',
  },
  legendContainer: {
    marginTop: 16,
    width: '100%',
    gap: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    width: '100%',
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 10,
  },
  legendName: {
    color: 'white',
    fontSize: 15,
    fontFamily: 'InterSemiBold',
    flexShrink: 1,
  },
  legendText: {
    color: 'white',
    fontSize: 14,
    fontFamily: 'InterSemiBold',
  },
  chartText: {
    borderRadius: 5,
    width: '100%',
  },
});