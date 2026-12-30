package com.spendify.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import __APP_PACKAGE__.R;

final class WidgetData {
  static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences("spendify_widgets", Context.MODE_PRIVATE);
  }
  static JSONArray array(String value) {
    try { return new JSONArray(value == null ? "[]" : value); }
    catch (Exception e) { return new JSONArray(); }
  }
  static JSONObject object(String value) {
    try { return new JSONObject(value == null ? "{}" : value); }
    catch (Exception e) { return new JSONObject(); }
  }
  static String date() {
    SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
    format.setTimeZone(TimeZone.getTimeZone("Asia/Kolkata"));
    return format.format(new Date());
  }
  static String money(double value) {
    NumberFormat format = NumberFormat.getNumberInstance(new Locale("en", "IN"));
    format.setMaximumFractionDigits(2);
    return "₹" + format.format(value);
  }
  static synchronized void enqueue(Context c, JSONObject expense) throws Exception {
    SharedPreferences p = prefs(c);
    JSONArray queue = array(p.getString("queue", "[]"));
    queue.put(expense);
    if (!p.edit().putString("queue", queue.toString()).commit()) throw new Exception("Could not save");
  }
  static synchronized void acknowledge(Context c, String id) {
    SharedPreferences p = prefs(c);
    JSONArray queue = array(p.getString("queue", "[]"));
    JSONArray remaining = new JSONArray();
    for (int i = 0; i < queue.length(); i++) {
      JSONObject item = queue.optJSONObject(i);
      if (item != null && !id.equals(item.optString("_widgetId"))) remaining.put(item);
    }
    p.edit().putString("queue", remaining.toString()).commit();
  }
  static void refresh(Context c) {
    AppWidgetManager manager = AppWidgetManager.getInstance(c);
    for (Class<?> provider : new Class<?>[] { ExpenseWidgetProvider.class, TodayWidgetProvider.class, BudgetWidgetProvider.class }) {
      int[] ids = manager.getAppWidgetIds(new ComponentName(c, provider));
      for (int id : ids) {
        if (provider == ExpenseWidgetProvider.class) ExpenseWidgetProvider.render(c, manager, id);
        else summary(c, manager, id, provider == BudgetWidgetProvider.class);
      }
    }
  }
  static void summary(Context c, AppWidgetManager manager, int id, boolean budget) {
    SharedPreferences p = prefs(c);
    JSONObject snapshot = object(p.getString("summary", "{}"));
    String today = date();
    String stamp = snapshot.optString("date");
    String user = p.getString("user", "");
    RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.summary_widget);
    views.setTextViewText(R.id.summary_title, budget ? "Monthly budget" : "Spent today");
    boolean valid = !user.isEmpty() && (budget
        ? stamp.length() >= 7 && stamp.substring(0, 7).equals(today.substring(0, 7))
        : stamp.equals(today));
    if (!valid) {
      views.setTextViewText(R.id.summary_value, "Open Spendify");
      views.setTextViewText(R.id.summary_hint, "Refresh your totals");
    } else {
      double extra = 0;
      JSONArray queue = array(p.getString("queue", "[]"));
      for (int i = 0; i < queue.length(); i++) {
        JSONObject item = queue.optJSONObject(i);
        if (item == null || !user.equals(item.optString("user_id"))) continue;
        String day = item.optString("expense_date");
        if (budget ? day.startsWith(today.substring(0, 7)) : day.equals(today)) extra += item.optDouble("amount", 0);
      }
      if (budget) {
        double limit = snapshot.optDouble("budget", 0);
        double spent = snapshot.optDouble("month", 0) + extra;
        views.setTextViewText(R.id.summary_value, limit > 0 ? money(limit - spent) : "No budget set");
        views.setTextViewText(R.id.summary_hint, limit > 0 ? "Remaining this month" : "Set a budget in Spendify");
      } else {
        views.setTextViewText(R.id.summary_value, money(snapshot.optDouble("today", 0) + extra));
        views.setTextViewText(R.id.summary_hint, "Daily spending");
      }
    }
    android.content.Intent launch = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
    if (launch != null) {
      android.app.PendingIntent open = android.app.PendingIntent.getActivity(c, 0, launch,
          android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
      views.setOnClickPendingIntent(R.id.summary_root, open);
    }
    manager.updateAppWidget(id, views);
  }
}
