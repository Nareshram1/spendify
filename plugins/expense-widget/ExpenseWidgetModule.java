package com.spendify.widget;

import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.Promise;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;

public class ExpenseWidgetModule extends ReactContextBaseJavaModule {
  ExpenseWidgetModule(ReactApplicationContext context) { super(context); }
  @Override public String getName() { return "SpendifyExpenseWidgets"; }

  @ReactMethod public void configure(String user, String categories, String summary, Promise promise) {
    try {
      ReactApplicationContext c = getReactApplicationContext();
      SharedPreferences p = WidgetData.prefs(c);
      SharedPreferences.Editor edit = p.edit();
      if (!user.equals(p.getString("user", ""))) {
        for (String key : p.getAll().keySet()) {
          if (key.startsWith("amount_") || key.startsWith("index_") || key.startsWith("status_")) edit.remove(key);
        }
      }
      edit.putString("user", user).putString("categories", categories).putString("summary", summary).commit();
      WidgetData.refresh(c);
      promise.resolve(true);
    } catch (Exception e) { promise.reject("WIDGET_CONFIG", e); }
  }
  @ReactMethod public void pending(String user, Promise promise) {
    JSONArray result = new JSONArray();
    JSONArray queue = WidgetData.array(WidgetData.prefs(getReactApplicationContext()).getString("queue", "[]"));
    for (int i = 0; i < queue.length(); i++) {
      JSONObject item = queue.optJSONObject(i);
      if (item != null && user.equals(item.optString("user_id"))) result.put(item);
    }
    promise.resolve(result.toString());
  }
  @ReactMethod public void acknowledge(String id, Promise promise) {
    try {
      WidgetData.acknowledge(getReactApplicationContext(), id);
      promise.resolve(true);
    } catch (Exception e) { promise.reject("WIDGET_ACK", e); }
  }
  @ReactMethod public void clear(Promise promise) {
    try {
      ReactApplicationContext c = getReactApplicationContext();
      SharedPreferences p = WidgetData.prefs(c);
      SharedPreferences.Editor edit = p.edit().remove("user").remove("categories").remove("summary");
      for (String key : p.getAll().keySet()) {
        if (key.startsWith("amount_") || key.startsWith("index_") || key.startsWith("status_")) edit.remove(key);
      }
      edit.commit();
      WidgetData.refresh(c);
      promise.resolve(true);
    } catch (Exception e) { promise.reject("WIDGET_CLEAR", e); }
  }
}
