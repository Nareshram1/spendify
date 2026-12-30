const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

function registerWidgetPackage(source) {
  const widgetPackage = 'com.spendify.widget.ExpenseWidgetPackage';
  if (source.includes(widgetPackage)) return source;

  // Expo's Kotlin template commonly uses an expression-bodied getPackages.
  const packagesApply = /(PackageList\s*\(\s*this\s*\)\s*\.packages\s*\.apply\s*\{)/;
  if (packagesApply.test(source)) {
    return source.replace(packagesApply, '$1\n              add(' + widgetPackage + '())');
  }
  const packagesExpression = /(PackageList\s*\(\s*this\s*\)\s*\.packages)(?!\s*\.)/;
  if (packagesExpression.test(source) && !source.includes('return packages')) {
    return source.replace(packagesExpression, '$1.apply { add(' + widgetPackage + '()) }');
  }
  const returnPackages = /return\s+packages\s*;?/;
  if (returnPackages.test(source)) {
    return source.replace(returnPackages, (statement) => {
      const registration = statement.endsWith(';')
        ? 'packages.add(new ' + widgetPackage + '());'
        : 'packages.add(' + widgetPackage + '())';
      return registration + '\n          ' + statement;
    });
  }
  throw new Error('Could not register expense widget package in MainApplication');
}

module.exports = function withExpenseWidget(config) {
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application[0];
    const receivers = application.receiver || (application.receiver = []);
    for (const [name, label, info] of [
      ['ExpenseWidgetProvider', 'expense_widget_name', 'expense_widget_info'],
      ['TodayWidgetProvider', 'today_widget_name', 'today_widget_info'],
      ['BudgetWidgetProvider', 'budget_widget_name', 'budget_widget_info'],
    ]) {
      const fullName = 'com.spendify.widget.' + name;
      if (receivers.some((receiver) => receiver.$['android:name'] === fullName)) continue;
      receivers.push({
        $: { 'android:name': fullName, 'android:exported': 'true', 'android:label': '@string/' + label },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.appwidget.action.APPWIDGET_UPDATE' } }] }],
        'meta-data': [{ $: { 'android:name': 'android.appwidget.provider', 'android:resource': '@xml/' + info } }],
      });
    }
    return mod;
  });

  config = withMainApplication(config, (mod) => {
    mod.modResults.contents = registerWidgetPackage(mod.modResults.contents);
    return mod;
  });

  return withDangerousMod(config, ['android', async (mod) => {
    const root = path.join(mod.modRequest.platformProjectRoot, 'app', 'src', 'main');
    const templates = path.join(__dirname, 'expense-widget');
    const files = {
      'ExpenseWidgetProvider.java': 'java/com/spendify/widget/ExpenseWidgetProvider.java',
      'WidgetData.java': 'java/com/spendify/widget/WidgetData.java',
      'ExpenseWidgetPackage.java': 'java/com/spendify/widget/ExpenseWidgetPackage.java',
      'ExpenseWidgetModule.java': 'java/com/spendify/widget/ExpenseWidgetModule.java',
      'TodayWidgetProvider.java': 'java/com/spendify/widget/TodayWidgetProvider.java',
      'BudgetWidgetProvider.java': 'java/com/spendify/widget/BudgetWidgetProvider.java',
      'expense_widget.xml': 'res/layout/expense_widget.xml',
      'expense_widget_info.xml': 'res/xml/expense_widget_info.xml',
      'today_widget_info.xml': 'res/xml/today_widget_info.xml',
      'budget_widget_info.xml': 'res/xml/budget_widget_info.xml',
      'summary_widget.xml': 'res/layout/summary_widget.xml',
      'widget_key.xml': 'res/drawable/widget_key.xml',
      'expense_widget_background.xml': 'res/drawable/expense_widget_background.xml',
      'expense_widget_strings.xml': 'res/values/expense_widget_strings.xml',
    };
    for (const [source, destination] of Object.entries(files)) {
      const target = path.join(root, destination);
      await fs.promises.mkdir(path.dirname(target), { recursive: true });
      let content = await fs.promises.readFile(path.join(templates, source), 'utf8');
      if (source.endsWith('.java')) content = content.replaceAll('__APP_PACKAGE__', mod.android.package);
      await fs.promises.writeFile(target, content);
    }
    return mod;
  }]);
};

module.exports.registerWidgetPackage = registerWidgetPackage;
