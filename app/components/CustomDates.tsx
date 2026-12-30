import { useAppTheme as useStyleTheme, cachePaletteStyles, type AppPalette } from '@/hooks/useAppTheme';
import React, { useState } from 'react';
import { StyleSheet, View, Text, Pressable, ActivityIndicator, ScrollView } from 'react-native';
import DatePickerModal from './DatePickerModal';
import { fetchExpensesBetweenDates } from '@/utils/database';
import { MaterialIcons } from '@expo/vector-icons';
import CategoryBreakdownChart from './CategoryBreakdownChart';

const CustomDate = ({ userID }: { userID: string }) => {
  const { palette: stylePalette } = useStyleTheme();
  const styles = getStyles(stylePalette);

    const [isLoading, setIsLoading] = useState(false);
    const [showPie, setShowPie] = useState<boolean>(false);
    const [total, setTotal] = useState<number>(0);
    const [data, setData] = useState<any>();
    const [selectedDateSt, setSelectedDateSt] = useState<string>(() => {
        const istOffset = 5.5 * 60 * 60000;
        return new Date(new Date().getTime() + istOffset).toISOString().split('T')[0];
    });
    const [selectedDateEnd, setSelectedDateEnd] = useState<string>(() => {
        const istOffset = 5.5 * 60 * 60000;
        return new Date(new Date().getTime() + istOffset).toISOString().split('T')[0];
    });
    const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
    const [stEnd, setStEnd] = useState<string>('st');

    const handleDateChangeSt = (selectedDateSt: string) => {
        setSelectedDateSt(selectedDateSt);
        setShowPie(false);
    };
    
    const handleDateChangeEnd = (selectedDateEnd: string) => {
        setSelectedDateEnd(selectedDateEnd);
        setShowPie(false);
    };

    // Color palette remains the same
    const usedColors = new Set();
    const getRandomColor = () => {
        const colors = [
            '#FF66D4', '#FEAE65', '#E6F690', '#AADEA7', '#64C2A6', '#2D87BB',
            '#fd7f6f', '#7eb0d5', '#b2e061', '#bd7ebe', '#ffb55a', '#ffee65',
            '#beb9db', '#fdcce5', '#8bd3c7'
        ];

        const availableColors = colors.filter(color => !usedColors.has(color));
        if (availableColors.length === 0) {
            usedColors.clear();
            availableColors.push(...colors);
        }
        const randomIndex = Math.floor(Math.random() * availableColors.length);
        const selectedColor = availableColors[randomIndex];
        usedColors.add(selectedColor);
        return selectedColor;
    };

    const handleCustomDate = async () => {
    const startDate = new Date(selectedDateSt);
    const endDate = new Date(selectedDateEnd);

    if (endDate <= startDate) {
        alert('End date must be after start date');
        return;
    }

    setIsLoading(true);
    try {
        const expenseData = await fetchExpensesBetweenDates(userID, selectedDateSt, selectedDateEnd);

        if (!expenseData || expenseData.length === 0) {
        alert('No expenses found for the selected date range');
        setShowPie(false);
        return;
        }

        let sum = 0;
        const categorizedExpensesPieData = expenseData.reduce((acc, expense) => {
        //@ts-ignore
        const categoryName = expense.category.name.trim();
        const existingCategory = acc.find(item => item.name === categoryName);

        if (existingCategory) {
            existingCategory.amount += expense.amount;
        } else {
            acc.push({
            name: categoryName,
            amount: expense.amount,
            color: getRandomColor(),
            legendFontColor: stylePalette.textPrimary,
            legendFontSize: 12,
            });
        }
        sum += expense.amount;
        return acc;
        }, [] as any[]);

        categorizedExpensesPieData.sort((a, b) => b.amount - a.amount);
        setTotal(sum);
        setData(categorizedExpensesPieData);
        setShowPie(true);
    } catch (error) {
        alert('Error fetching expense data');
        console.error(error);
    } finally {
        setIsLoading(false);
    }
    };

    return (
        <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
                <Text style={styles.headerSubtitle}>Select date range to analyze expenses</Text>
            </View>

            <View style={styles.datePickerContainer}>
                <DatePickerModal
                    openModal={showDatePicker}
                    setOpenModal={setShowDatePicker}
                    selectedDate={stEnd === 'st' ? selectedDateSt : selectedDateEnd}
                    handleDateChange={stEnd === 'st' ? handleDateChangeSt : handleDateChangeEnd}
                />

                <View style={styles.dateRangeContainer}>
                    <Pressable
                        style={styles.dateButton}
                        onPress={() => {
                            setStEnd('st');
                            setShowDatePicker(true);
                        }}
                    >
                        <MaterialIcons name="calendar-today" size={20} color={stylePalette.textPrimary} />
                        <Text style={styles.dateText}>{selectedDateSt}</Text>
                    </Pressable>

                    <View style={styles.dateRangeDivider}>
                        <Text style={styles.dividerText}>to</Text>
                    </View>

                    <Pressable
                        style={styles.dateButton}
                        onPress={() => {
                            setStEnd('end');
                            setShowDatePicker(true);
                        }}
                    >
                        <MaterialIcons name="calendar-today" size={20} color={stylePalette.textPrimary} />
                        <Text style={styles.dateText}>{selectedDateEnd}</Text>
                    </Pressable>
                </View>

                <Pressable
                    style={[styles.analyzeButton, isLoading && styles.analyzeButtonDisabled]}
                    onPress={handleCustomDate}
                    disabled={isLoading}
                >
                    {isLoading ? (
                        <ActivityIndicator color={stylePalette.textPrimary} />
                    ) : (
                        <Text style={styles.analyzeButtonText}>Analyze Expenses</Text>
                    )}
                </Pressable>
            </View>

            <View style={styles.chartContainer}>
                {showPie ? (
                    <CategoryBreakdownChart
                        categories={Array.isArray(data) ? data : []}
                        totalSum={total}
                    />
                ) : (
                    <View style={styles.emptyState}>
                        <MaterialIcons name="pie-chart" size={48} color="#666" />
                        <Text style={styles.emptyStateText}>Select a date range to view expense analysis</Text>
                    </View>
                )}
            </View>
        </ScrollView>
    );
};

const getStyles = cachePaletteStyles((palette: AppPalette) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: palette.bg,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 32,
    },
    header: {
        marginBottom: 24,
    },
    headerTitle: {
        fontSize: 28,
        fontWeight: 'bold',
        color: palette.textPrimary,
        marginBottom: 4,
    },
    headerSubtitle: {
        fontSize: 16,
        color: palette.textSecondary,
    },
    datePickerContainer: {
        marginBottom: 24,
    },
    dateRangeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    dateButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: palette.surfaceElevated,
        padding: 12,
        borderRadius: 12,
        gap: 8,
    },
    dateText: {
        color: palette.textPrimary,
        fontSize: 16,
    },
    dateRangeDivider: {
        paddingHorizontal: 12,
    },
    dividerText: {
        color: palette.textSecondary,
        fontSize: 16,
    },
    analyzeButton: {
        backgroundColor: palette.primary,
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
    },
    analyzeButtonDisabled: {
        opacity: 0.6,
    },
    analyzeButtonText: {
        color: palette.onPrimary,
        fontSize: 16,
        fontWeight: '600',
    },
    chartContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    totalContainer: {
        marginTop: 24,
        alignItems: 'center',
    },
    totalLabel: {
        fontSize: 16,
        color: palette.textSecondary,
        marginBottom: 4,
    },
    totalAmount: {
        fontSize: 32,
        fontWeight: 'bold',
        color: palette.textPrimary,
    },
    emptyState: {
        alignItems: 'center',
        gap: 12,
    },
    emptyStateText: {
        color: palette.textSecondary,
        fontSize: 16,
        textAlign: 'center',
    },
    legendContainer: {
        marginTop: 20,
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
        color: palette.textPrimary,
        fontSize: 15,
        fontWeight: '600',
        flexShrink: 1,
    },
    legendValue: {
        color: palette.textPrimary,
        fontSize: 14,
        fontWeight: '600',
    },
}));

export default CustomDate;
