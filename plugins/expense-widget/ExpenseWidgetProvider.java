package com.spendify.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;
import __APP_PACKAGE__.R;

public class ExpenseWidgetProvider extends AppWidgetProvider {
  private static final String ACTION = "com.spendify.widget.KEY";
  private static final int[] KEYS = { R.id.key1, R.id.key2, R.id.key3, R.id.key4, R.id.key5,
      R.id.key6, R.id.key7, R.id.key8, R.id.key9, R.id.key0, R.id.keydot, R.id.keyback,
      R.id.prev_category, R.id.next_category, R.id.save_expense };
  private static final String[] VALUES = { "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", ".", "back", "prev", "next", "save" };
  static void render(Context c, AppWidgetManager manager, int id) {
    SharedPreferences p = WidgetData.prefs(c);
    JSONArray cats = WidgetData.array(p.getString("categories", "[]"));
    int index = p.getInt("index_" + id, 0);
    if (index < 0 || index >= cats.length()) index = 0;
    JSONObject cat = cats.optJSONObject(index);
    boolean ready = !p.getString("user", "").isEmpty() && cat != null;
    RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.expense_widget);
    views.setTextViewText(R.id.widget_amount, "₹" + p.getString("amount_" + id, "0"));
    views.setTextViewText(R.id.widget_category, ready ? cat.optString("name") : "Open Spendify to set up");
    views.setTextViewText(R.id.widget_status, p.getString("status_" + id, ready ? "Select category and enter amount" : "Sign in and create a category"));
    for (int i = 0; i < KEYS.length; i++) {
      Intent intent = new Intent(c, ExpenseWidgetProvider.class).setAction(ACTION)
          .setData(Uri.parse("spendify-widget://key/" + id + "/" + i))
          .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("key", VALUES[i]);
      PendingIntent action = PendingIntent.getBroadcast(c, 0, intent,
          PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      views.setOnClickPendingIntent(KEYS[i], action);
    }
    manager.updateAppWidget(id, views);
  }
  @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
    for (int id : ids) render(c, manager, id);
  }
  @Override public void onDeleted(Context c, int[] ids) {
    SharedPreferences.Editor edit = WidgetData.prefs(c).edit();
    for (int id : ids) edit.remove("amount_" + id).remove("index_" + id).remove("status_" + id);
    edit.apply();
  }
  @Override public void onReceive(Context c, Intent intent) {
    super.onReceive(c, intent);
    if (!ACTION.equals(intent.getAction())) return;
    int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1);
    if (id < 0) return;
    SharedPreferences p = WidgetData.prefs(c);
    JSONArray cats = WidgetData.array(p.getString("categories", "[]"));
    int index = p.getInt("index_" + id, 0);
    if (index < 0 || index >= cats.length()) index = 0;
    String amount = p.getString("amount_" + id, "0");
    String key = intent.getStringExtra("key");
    String status = "";
    if ("next".equals(key) || "prev".equals(key)) {
      if (cats.length() > 0) index = (index + ("next".equals(key) ? 1 : cats.length() - 1)) % cats.length();
    } else if ("back".equals(key)) {
      amount = amount.length() > 1 ? amount.substring(0, amount.length() - 1) : "0";
    } else if ("save".equals(key)) {
      JSONObject cat = cats.optJSONObject(index);
      String user = p.getString("user", "");
      try {
        double value = Double.parseDouble(amount);
        if (value <= 0 || cat == null || user.isEmpty()) throw new IllegalArgumentException();
        JSONObject expense = new JSONObject();
        expense.put("_widgetId", UUID.randomUUID().toString());
        expense.put("user_id", user);
        expense.put("category_id", cat.get("id"));
        expense.put("amount", value);
        expense.put("expense_method", "upi");
        expense.put("expense_date", WidgetData.date());
        expense.put("created_at", WidgetData.date());
        WidgetData.enqueue(c, expense);
        amount = "0";
        status = "Saved · sync when app opens";
        WidgetData.refresh(c);
      } catch (Exception e) { status = "Select a category and valid amount"; }
    } else if (key != null && key.length() == 1 && "0123456789.".contains(key)) {
      if (".".equals(key)) {
        if (!amount.contains(".")) amount += ".";
      } else if (amount.length() < 12 && (!amount.contains(".") || amount.length() - amount.indexOf('.') <= 2)) {
        amount = "0".equals(amount) ? key : amount + key;
      }
    }
    p.edit().putString("amount_" + id, amount).putInt("index_" + id, index)
        .putString("status_" + id, status.isEmpty() ? "Select category and enter amount" : status).apply();
    render(c, AppWidgetManager.getInstance(c), id);
  }
}
