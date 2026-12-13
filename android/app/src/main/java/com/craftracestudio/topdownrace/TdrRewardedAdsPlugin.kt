package com.craftracestudio.topdownrace

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.content.Intent
import android.net.Uri
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.admob.enableRewardVerification
import com.revenuecat.purchases.admob.loadAndTrackRewardedAd
import com.revenuecat.purchases.admob.show
import java.security.MessageDigest
import java.util.UUID

@CapacitorPlugin(name = "TdrRewardedAds")
class TdrRewardedAdsPlugin : Plugin() {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var activeAttempt: Attempt? = null
    private var lastDiagnostic: JSObject? = null

    private data class Attempt(
        val id: String,
        val placement: String,
        val claimHash: String,
        val call: PluginCall,
        var verificationStarted: Boolean = false,
        var dismissed: Boolean = false,
        var watchdog: Runnable? = null,
        val startedAtMs: Long = SystemClock.elapsedRealtime(),
        var loadedAtMs: Long? = null,
        var shownAtMs: Long? = null,
        var responseId: String? = null,
        var adapterClass: String? = null,
        var adSourceName: String? = null,
    )

    @PluginMethod
    fun getStatus(call: PluginCall) {
        val consent = consentManager().snapshot()
        val result = JSObject()
        result.put("applicationId", BuildConfig.APPLICATION_ID)
        result.put("adsSuspended", BuildConfig.TDR_ADS_SUSPENDED)
        result.put("bridgeReady", true)
        result.put("configured", BuildConfig.TDR_REWARDED_CONFIGURED)
        result.put("releaseBuild", BuildConfig.BUILD_TYPE == "release")
        result.put("placementCount", RewardedRequestPolicy.placements().size)
        result.put("versionName", BuildConfig.VERSION_NAME)
        result.put("versionCode", BuildConfig.VERSION_CODE)
        result.put("diagnosticBuild", BuildConfig.FLAVOR != "production")
        result.put("googleSampleAdMode", BuildConfig.FLAVOR != "production")
        lastDiagnostic?.let { result.put("lastRewardedDiagnostic", it) }
        activeAttempt?.let { attempt ->
            val live = JSObject()
            live.put("attempt", attempt.id.take(8))
            live.put("placement", attempt.placement)
            live.put("state", if (attempt.shownAtMs != null) "showing" else if (attempt.loadedAtMs != null) "loaded" else "loading")
            live.put("responseId", attempt.responseId ?: "none")
            live.put("adapterClass", attempt.adapterClass ?: "none")
            live.put("adSourceName", attempt.adSourceName ?: "none")
            live.put("elapsedMs", elapsed(attempt.startedAtMs))
            live.put("verificationStarted", attempt.verificationStarted)
            live.put("dismissed", attempt.dismissed)
            result.put("activeRewardedDiagnostic", live)
        }
        result.put("consentUpdateCompleted", consent.updateCompleted)
        result.put("consentCanRequestAds", consent.canRequestAds)
        result.put("privacyOptionsRequired", consent.privacyOptionsRequired)
        result.put("adsInitialized", consent.adsInitialized)
        if (consent.reason != null) result.put("consentReason", consent.reason)
        Log.i(
            TAG,
            "bridge_status ready=true configured=${BuildConfig.TDR_REWARDED_CONFIGURED} " +
                "release=${BuildConfig.BUILD_TYPE == "release"} placements=${RewardedRequestPolicy.placements().size} " +
                "consent_complete=${consent.updateCompleted} can_request_ads=${consent.canRequestAds} " +
                "ads_initialized=${consent.adsInitialized}",
        )
        call.resolve(result)
    }

    // Ask Play whether this installed production app can actually be upgraded.
    // QA/debug sideloads must never claim a Play update is available.
    @PluginMethod
    fun checkForPlayUpdate(call: PluginCall) {
        if (BuildConfig.FLAVOR != "production") {
            val result = JSObject()
            result.put("checked", false)
            result.put("available", false)
            call.resolve(result)
            return
        }
        try {
            AppUpdateManagerFactory.create(activity).appUpdateInfo
                .addOnSuccessListener { info ->
                    val available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                    val result = JSObject()
                    result.put("checked", true)
                    result.put("available", available)
                    result.put("availableVersionCode", if (available) info.availableVersionCode() else 0)
                    call.resolve(result)
                }
                .addOnFailureListener {
                    val result = JSObject()
                    result.put("checked", false)
                    result.put("available", false)
                    call.resolve(result)
                }
        } catch (_: Exception) {
            val result = JSObject()
            result.put("checked", false)
            result.put("available", false)
            call.resolve(result)
        }
    }

    // User-initiated, fixed-package Play link. Do not navigate the game WebView.
    @PluginMethod
    fun openPlayStore(call: PluginCall) {
        val appId = "com.craftracestudio.topdownrace"
        try {
            activity.startActivity(Intent(Intent.ACTION_VIEW,
                Uri.parse("market://details?id=" + appId)))
            call.resolve()
        } catch (_: Exception) {
            try {
                activity.startActivity(Intent(Intent.ACTION_VIEW,
                    Uri.parse("https://play.google.com/store/apps/details?id=" + appId)))
                call.resolve()
            } catch (_: Exception) {
                call.reject("No se pudo abrir Google Play")
            }
        }
    }

    @PluginMethod
    fun showPrivacyOptions(call: PluginCall) {
        consentManager().showPrivacyOptions(activity) { consent ->
            val result = JSObject()
            result.put("shown", consent.reason == null)
            result.put("canRequestAds", consent.canRequestAds)
            result.put("privacyOptionsRequired", consent.privacyOptionsRequired)
            if (consent.reason != null) result.put("reason", consent.reason)
            call.resolve(result)
        }
    }

    @PluginMethod
    fun show(call: PluginCall) {
        if (BuildConfig.TDR_ADS_SUSPENDED) {
            resolveFailure(call, "ads_suspended")
            return
        }
        val placement = call.getString("placement")?.trim()
        val claimId = call.getString("claimId")?.trim()
        val validation = RewardedRequestPolicy.validate(placement, claimId)
        if (!validation.accepted) {
            resolveFailure(call, validation.reason ?: "invalid_request")
            return
        }
        // ALL non-production flavors (including minified QA release) must use
        // Google's official sample unit. Never request paid inventory in QA.
        if (BuildConfig.FLAVOR != "production") {
            if (BuildConfig.TDR_REWARDED_AD_UNIT_ID != GOOGLE_DEMO_REWARDED_UNIT_ID ||
                BuildConfig.TDR_REWARDED_CONFIGURED
            ) {
                resolveFailure(call, "qa_ad_config_unsafe")
                return
            }
            showGoogleSampleAd(call, placement!!, claimId!!)
            return
        }
        if (!BuildConfig.TDR_REWARDED_CONFIGURED) {
            resolveFailure(call, "native_rewarded_not_configured")
            return
        }

        synchronized(this) {
            if (activeAttempt != null) {
                resolveFailure(call, "rewarded_already_active")
                return
            }
            call.setKeepAlive(true)
            activeAttempt = Attempt(
                id = UUID.randomUUID().toString(),
                placement = placement!!,
                claimHash = shortHash(claimId!!),
                call = call,
            )
        }

        val attempt = activeAttempt ?: return
        Log.i(TAG, "attempt=${attempt.id.take(8)} placement=${attempt.placement} claim=${attempt.claimHash} load")
        consentManager().prepare(activity) { consent ->
            if (!isActive(attempt)) return@prepare
            if (!consent.canRequestAds || !consent.adsInitialized) {
                finish(attempt, false, false, consent.reason ?: "ads_consent_unavailable")
                return@prepare
            }
            activity.runOnUiThread {
                val watchdog = Runnable { finish(attempt, false, false, "native_watchdog_timeout") }
                attempt.watchdog = watchdog
                mainHandler.postDelayed(watchdog, WATCHDOG_MS)
                loadAndShow(attempt)
            }
        }
    }

    private fun consentManager(): TdrAdsConsentManager =
        TdrAdsConsentManager.get(activity.application)

    // Physical device playback diagnostics using Google's official sample rewarded
    // ad unit. Never simulates RevenueCat SSV or grants an in-game reward.
    private fun showGoogleSampleAd(call: PluginCall, placement: String, claimId: String) {
        val attempt = synchronized(this) {
            if (activeAttempt != null) {
                resolveFailure(call, "rewarded_already_active")
                return
            }
            call.setKeepAlive(true)
            Attempt(
                id = UUID.randomUUID().toString(),
                placement = placement,
                claimHash = shortHash(claimId),
                call = call,
            ).also { activeAttempt = it }
        }
        Log.i(TAG, "attempt=${attempt.id.take(8)} sample_mode=true placement=${attempt.placement} preparing")
        consentManager().prepare(activity) { consent ->
            if (!isActive(attempt)) return@prepare
            if (!consent.canRequestAds || !consent.adsInitialized) {
                finish(attempt, false, false, consent.reason ?: "ads_consent_unavailable")
                return@prepare
            }
            activity.runOnUiThread {
                if (!isActive(attempt)) return@runOnUiThread
                val watchdog = Runnable { finish(attempt, false, false, "sample_ad_watchdog_timeout") }
                attempt.watchdog = watchdog
                mainHandler.postDelayed(watchdog, WATCHDOG_MS)
                try {
                    RewardedAd.load(
                        activity,
                        BuildConfig.TDR_REWARDED_AD_UNIT_ID,
                        AdRequest.Builder().build(),
                        object : RewardedAdLoadCallback() {
                            override fun onAdLoaded(ad: RewardedAd) {
                                if (!isActive(attempt)) return
                                attempt.loadedAtMs = SystemClock.elapsedRealtime()
                                val info = ad.responseInfo
                                attempt.responseId = info.responseId
                                attempt.adapterClass = info.loadedAdapterResponseInfo?.adapterClassName
                                attempt.adSourceName = info.loadedAdapterResponseInfo?.adSourceName
                                Log.i(TAG, "attempt=${attempt.id.take(8)} sample_loaded latency_ms=${elapsed(attempt.startedAtMs, attempt.loadedAtMs)}")
                                ad.fullScreenContentCallback = object : FullScreenContentCallback() {
                                    override fun onAdShowedFullScreenContent() {
                                        attempt.shownAtMs = SystemClock.elapsedRealtime()
                                        notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", true) })
                                        Log.i(TAG, "attempt=${attempt.id.take(8)} sample_shown elapsed_ms=${elapsed(attempt.startedAtMs)}")
                                    }
                                    override fun onAdImpression() {
                                        Log.i(TAG, "attempt=${attempt.id.take(8)} sample_impression elapsed_ms=${elapsed(attempt.startedAtMs)}")
                                    }
                                    override fun onAdClicked() {
                                        Log.i(TAG, "attempt=${attempt.id.take(8)} sample_clicked elapsed_ms=${elapsed(attempt.startedAtMs)}")
                                    }
                                    override fun onAdFailedToShowFullScreenContent(error: AdError) {
                                        notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", false) })
                                        finish(attempt, false, false, "sample_show_failed_${error.code}")
                                    }
                                    override fun onAdDismissedFullScreenContent() {
                                        attempt.dismissed = true
                                        notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", false) })
                                        Log.i(TAG, "attempt=${attempt.id.take(8)} sample_dismissed visible_ms=${elapsed(attempt.shownAtMs)}")
                                        finish(attempt, false, false, "google_sample_ad_no_revenuecat_verification")
                                    }
                                }
                                ad.show(activity) { rewardItem ->
                                    // Callback is logged but NEVER translated into completed=true.
                                    Log.i(TAG, "attempt=${attempt.id.take(8)} sample_reward_callback amount=${rewardItem.amount}")
                                }
                            }
                            override fun onAdFailedToLoad(error: LoadAdError) {
                                Log.w(TAG, "attempt=${attempt.id.take(8)} sample_load_failed code=${error.code} domain=${error.domain}")
                                finish(attempt, false, false, "sample_load_failed_${error.code}")
                            }
                        },
                    )
                } catch (error: Throwable) {
                    Log.e(TAG, "attempt=${attempt.id.take(8)} sample_error=${error.javaClass.simpleName}")
                    finish(attempt, false, false, "sample_native_error")
                }
            }
        }
    }

    private fun loadAndShow(attempt: Attempt) {
        try {
            if (!(activity.application as TdrApplication).ensureRewardedSdk()) {
                finish(attempt, false, false, "revenuecat_unavailable")
                return
            }
            val lifecycleCallback = object : FullScreenContentCallback() {
                override fun onAdShowedFullScreenContent() {
                    attempt.shownAtMs = SystemClock.elapsedRealtime()
                    notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", true) })
                    Log.i(TAG, "attempt=${attempt.id.take(8)} shown response=${attempt.responseId ?: "none"} adapter=${attempt.adapterClass ?: "none"} source=${attempt.adSourceName ?: "none"} load_ms=${elapsed(attempt.startedAtMs, attempt.loadedAtMs)}")
                }

                override fun onAdFailedToShowFullScreenContent(error: AdError) {
                    notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", false) })
                    Log.w(TAG, "attempt=${attempt.id.take(8)} show_failed code=${error.code} domain=${error.domain}")
                    finish(attempt, false, false, "show_failed_${error.code}")
                }

                override fun onAdDismissedFullScreenContent() {
                    attempt.dismissed = true
                    notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", false) })
                    Log.i(TAG, "attempt=${attempt.id.take(8)} dismissed verification_started=${attempt.verificationStarted} response=${attempt.responseId ?: "none"} adapter=${attempt.adapterClass ?: "none"} source=${attempt.adSourceName ?: "none"} visible_ms=${elapsed(attempt.shownAtMs)} total_ms=${elapsed(attempt.startedAtMs)}")
                    if (!attempt.verificationStarted) {
                        finish(attempt, false, false, "ad_incomplete")
                    }
                }
            }
            Purchases.sharedInstance.adTracker.loadAndTrackRewardedAd(
                context = activity,
                adUnitId = BuildConfig.TDR_REWARDED_AD_UNIT_ID,
                adRequest = AdRequest.Builder().build(),
                placement = attempt.placement,
                fullScreenContentCallback = lifecycleCallback,
                loadCallback = object : RewardedAdLoadCallback() {
                    override fun onAdLoaded(ad: RewardedAd) {
                        if (!isActive(attempt)) return
                        attempt.loadedAtMs = SystemClock.elapsedRealtime()
                        val responseInfo = ad.responseInfo
                        attempt.responseId = responseInfo.responseId
                        val adapterInfo = responseInfo.loadedAdapterResponseInfo
                        attempt.adapterClass = adapterInfo?.adapterClassName
                        attempt.adSourceName = adapterInfo?.adSourceName
                        Log.i(TAG, "attempt=${attempt.id.take(8)} loaded response=${attempt.responseId ?: "none"} adapter=${attempt.adapterClass ?: "none"} source=${attempt.adSourceName ?: "none"} latency_ms=${elapsed(attempt.startedAtMs, attempt.loadedAtMs)}")
                        ad.enableRewardVerification()
                        ad.show(
                            activity = activity,
                            rewardVerificationStarted = {
                                attempt.verificationStarted = true
                                Log.i(TAG, "attempt=${attempt.id.take(8)} reward_callback_received")
                                Log.i(TAG, "attempt=${attempt.id.take(8)} ssv_started response=${attempt.responseId ?: "none"} source=${attempt.adSourceName ?: "none"} visible_ms=${elapsed(attempt.shownAtMs)}")
                            },
                            rewardVerificationCompleted = { verification ->
                                val verified = verification.verifiedReward != null
                                Log.i(TAG, "attempt=${attempt.id.take(8)} ssv_completed verified=$verified additional=${verification.moreRewards.size} response=${attempt.responseId ?: "none"} source=${attempt.adSourceName ?: "none"} visible_ms=${elapsed(attempt.shownAtMs)} total_ms=${elapsed(attempt.startedAtMs)}")
                                finish(
                                    attempt,
                                    completed = verified,
                                    verified = verified,
                                    reason = if (verified) null else "ssv_not_verified",
                                )
                            },
                        )
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        Log.w(TAG, "attempt=${attempt.id.take(8)} load_failed code=${error.code} domain=${error.domain}")
                        finish(attempt, false, false, "load_failed_${error.code}")
                    }
                },
            )
        } catch (error: Throwable) {
            Log.e(TAG, "attempt=${attempt.id.take(8)} native_error=${error.javaClass.simpleName}")
            finish(attempt, false, false, "native_error")
        }
    }

    @Synchronized
    private fun isActive(attempt: Attempt): Boolean = activeAttempt === attempt

    @Synchronized
    private fun finish(
        attempt: Attempt,
        completed: Boolean,
        verified: Boolean,
        reason: String?,
    ) {
        if (activeAttempt !== attempt) return
        activeAttempt = null
        attempt.watchdog?.let { mainHandler.removeCallbacks(it) }
        notifyListeners("rewardedFullscreen", JSObject().apply { put("visible", false) })
        val result = JSObject()
        result.put("completed", completed && verified)
        result.put("verified", verified)
        result.put("source", "native")
        result.put("rewardId", "native-${attempt.id}")
        if (reason != null) result.put("reason", reason)
        val totalMs = elapsed(attempt.startedAtMs)
        val diagnostic = JSObject()
        diagnostic.put("attempt", attempt.id.take(8))
        diagnostic.put("placement", attempt.placement)
        diagnostic.put("completed", completed && verified)
        diagnostic.put("verified", verified)
        diagnostic.put("reason", reason ?: "none")
        diagnostic.put("responseId", attempt.responseId ?: "none")
        diagnostic.put("adapterClass", attempt.adapterClass ?: "none")
        diagnostic.put("adSourceName", attempt.adSourceName ?: "none")
        diagnostic.put("verificationStarted", attempt.verificationStarted)
        diagnostic.put("dismissed", attempt.dismissed)
        diagnostic.put("loadMs", elapsed(attempt.startedAtMs, attempt.loadedAtMs))
        diagnostic.put("visibleMs", elapsed(attempt.shownAtMs))
        diagnostic.put("totalMs", totalMs)
        lastDiagnostic = diagnostic
        Log.i(TAG, "attempt=${attempt.id.take(8)} final completed=${completed && verified} verified=$verified reason=${reason ?: "none"} response=${attempt.responseId ?: "none"} adapter=${attempt.adapterClass ?: "none"} source=${attempt.adSourceName ?: "none"} total_ms=$totalMs")
        attempt.call.setKeepAlive(false)
        attempt.call.resolve(result)
    }

    private fun resolveFailure(call: PluginCall, reason: String) {
        val result = JSObject()
        result.put("completed", false)
        result.put("verified", false)
        result.put("source", "native")
        result.put("reason", reason)
        call.resolve(result)
    }

    override fun handleOnDestroy() {
        activeAttempt?.let { finish(it, false, false, "activity_destroyed") }
        super.handleOnDestroy()
    }

    private fun elapsed(startMs: Long?, endMs: Long = SystemClock.elapsedRealtime()): Long =
        if (startMs == null) -1L else (endMs - startMs).coerceAtLeast(0L)

    private fun elapsed(startMs: Long, endMs: Long?): Long =
        if (endMs == null) -1L else (endMs - startMs).coerceAtLeast(0L)

    private fun shortHash(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return digest.take(6).joinToString("") { "%02x".format(it) }
    }

    private companion object {
        private const val GOOGLE_DEMO_REWARDED_UNIT_ID = "ca-app-pub-3940256099942544/5224354917"
        const val TAG = "TDR_REWARDED"
        const val WATCHDOG_MS = 170_000L
    }
}
