package com.spendify.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class TodayWidgetProvider extends AppWidgetProvider {
  @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
    for (int id : ids) WidgetData.summary(c, manager, id, false);
  }
}
