const { registerWidgetPackage } = require('../plugins/withExpenseWidget');

describe('expense widget package registration', () => {
  const examples = [
    'override fun getPackages(): List<ReactPackage> = PackageList(this).packages.apply {\n // packages\n }',
    'override fun getPackages(): List<ReactPackage> = PackageList(this).packages',
    'override fun getPackages(): List<ReactPackage> {\n val packages = PackageList(this).packages\n return packages\n }',
    'protected List<ReactPackage> getPackages() {\n List<ReactPackage> packages = new PackageList(this).getPackages();\n return packages;\n }',
  ];

  it.each(examples)('registers once in a generated application', (source) => {
    const updated = registerWidgetPackage(source);
    expect(updated).toContain('com.spendify.widget.ExpenseWidgetPackage');
    expect(registerWidgetPackage(updated)).toBe(updated);
  });
});
