package com.ridepilot.driver

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.ridepilot.driver.alert.Alerts
import com.ridepilot.driver.bridge.RidePilotPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          add(RidePilotPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    Alerts.ensureChannels(this)
    loadReactNative(this)
  }
}
