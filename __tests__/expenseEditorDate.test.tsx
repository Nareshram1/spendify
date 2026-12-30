import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import ExpenseActionModal from '../app/components/ExpenseActionModal';
import { AppThemeProvider, cachePaletteStyles, useAppTheme } from '../hooks/useAppTheme';
import DatePicker from 'react-native-modern-datepicker';

jest.mock('@/utils/database', () => ({
  getCategoriesForUser: jest.fn(async () => [{ id: '1', name: 'Food' }]),
}));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-modern-datepicker', () => {
  const React = require('react');
  return function MockCalendar(props: any) {
    React.useEffect(() => {
      props.onSelectedChange(props.selected);
    }, []);
    return null;
  };
});

it('applies a newly selected expense date after the calendar initializes', async () => {
  const onUpdate = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(
      <AppThemeProvider>
        <ExpenseActionModal
          visible
          expense={{ id: 'e1', amount: 25, category_id: '1', expense_date: '2025-01-10T10:00:00Z' }}
          userID="user"
          onClose={jest.fn()}
          onDelete={jest.fn()}
          onUpdate={onUpdate}
        />
      </AppThemeProvider>
    );
  });
  const pressLabel = (label: string) => {
    const button = tree.root.findAllByType(TouchableOpacity).find(node =>
      node.findAllByType(Text).some(text => text.props.children === label)
    );
    expect(button).toBeDefined();
    act(() => button!.props.onPress());
  };
  pressLabel('Date');
  const calendar = tree.root.findByType(DatePicker);
  act(() => calendar.props.onSelectedChange('2025/02/14'));
  pressLabel('Done');
  pressLabel('Save');
  expect(onUpdate).toHaveBeenCalledWith(expect.objectContaining({
    expense_date: '2025-02-14T10:00:00.000Z',
  }));
  act(() => tree.unmount());
}, 60000);

it('updates cached screen styles when the app theme changes', async () => {
  const getStyles = cachePaletteStyles(palette => StyleSheet.create({
    screen: { backgroundColor: palette.bg },
  }));
  function ThemeProbe() {
    const { setMode, palette } = useAppTheme();
    return <Text style={getStyles(palette).screen} onPress={() => setMode('light')}>Theme</Text>;
  }
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<AppThemeProvider><ThemeProbe /></AppThemeProvider>);
  });
  act(() => tree.root.findByType(Text).props.onPress());
  expect(StyleSheet.flatten(tree.root.findByType(Text).props.style).backgroundColor).toBe('#F2F2F7');
  act(() => tree.unmount());
}, 60000);
