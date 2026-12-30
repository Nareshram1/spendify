# Spendify

Spendify is an expense tracker app that allows you to monitor your daily expenses category-wise. The app provides a detailed breakdown of your expenses and insights to help you manage your budget better.

Download the latest version at [Fuck playstore](https://fuck-playstore.vercel.app/)
## Screenshots

![App Screenshot](./screenshots/spendify_sc.png)

## Features

- Track expenses by category
- View total monthly expenses
- Add new expenses with ease
- Visual insights with pie charts
- Android home-screen widget for quick expense entry

## Installation

1. Clone the repository:
    ```bash
    git clone https://github.com/Nareshram1/spendify.git
    ```
2. Navigate to the project directory:
    ```bash
    cd spendify
    ```
3. Install dependencies:
    ```bash
    npm install
    ```
4. Start the application:
    ```bash
    npm start
    ```

## Usage

1. Open the app and log in.
2. Navigate to the "Add Expense" section to add a new expense.
3. View your total and category-wise expenses in the "Insights" section.

### Android widgets

Build and install a native Android development or release build after adding the widget. Expo Go cannot load the native widget. For a local build, run `npx expo run:android` from the project root with the Android build tools installed. The Expo config plugin generates the widget files during prebuild.

Sign in and create at least one category in Spendify, then long-press the Android home screen and open **Widgets**. Add any of these widgets

- **Spendify Expense Keypad** lets you enter an amount, cycle through categories and save directly on the home screen. Entries use today's date and UPI as the payment method.
- **Spendify Spent Today** shows the daily total.
- **Spendify Budget Remaining** shows the remaining monthly budget.

Keypad entries are stored on the device and transferred to Spendify's expense queue when the app next opens or resumes. Summary widgets refresh when Spendify opens or expense data changes. Open Spendify to refresh stale totals after a date change.

## Contributing

1. Fork the repository.
2. Create your feature branch:
    ```bash
    git checkout -b feature/YourFeature
    ```
3. Commit your changes:
    ```bash
    git commit -m 'Add some feature'
    ```
4. Push to the branch:
    ```bash
    git push origin feature/YourFeature
    ```
5. Open a pull request.

## Node version
This project is built with Node.js 18.16.0

## License

This project is licensed under the MIT License.
