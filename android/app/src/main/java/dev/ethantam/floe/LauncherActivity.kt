package dev.ethantam.floe

import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsCallback
import androidx.browser.customtabs.CustomTabsClient
import androidx.browser.customtabs.CustomTabsService
import androidx.browser.customtabs.CustomTabsServiceConnection
import androidx.browser.customtabs.CustomTabsSession
import androidx.browser.trusted.TrustedWebActivityIntentBuilder

// Opens Floe in Chrome as a Trusted Web Activity: full screen, the same sign-ins and data as the site in
// Chrome. Once Chrome has checked that this app belongs to the site (/.well-known/assetlinks.json), it opens a
// message port to the page, and the page sends a summary for the widgets after every change.
class LauncherActivity : Activity() {

    companion object {
        const val EXTRA_PATH = "floe.path"
        private const val HELLO = "floe-widgets"
    }

    private val site: Uri by lazy { Uri.parse(BuildConfig.FLOE_URL) }
    private val origin: Uri by lazy { Uri.parse("${site.scheme}://${site.host}") }
    private val main = Handler(Looper.getMainLooper())

    private var connection: CustomTabsServiceConnection? = null
    private var session: CustomTabsSession? = null
    private var validated = false
    private var channelAsked = false
    private var opened = false
    private var pending: Uri? = null

    private val callback = object : CustomTabsCallback() {
        override fun onRelationshipValidationResult(relation: Int, requestedOrigin: Uri, result: Boolean, extras: Bundle?) {
            validated = result
            main.post { openPending() }
        }

        override fun onNavigationEvent(navigationEvent: Int, extras: Bundle?) {
            when (navigationEvent) {
                NAVIGATION_STARTED -> channelAsked = false
                NAVIGATION_FINISHED -> if (validated && !channelAsked) {
                    channelAsked = session?.requestPostMessageChannel(origin, origin, Bundle()) == true
                }
            }
        }

        override fun onMessageChannelReady(extras: Bundle?) {
            session?.postMessage(HELLO, null)
        }

        override fun onPostMessage(message: String, extras: Bundle?) {
            Snapshot.save(applicationContext, message)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pending = target(intent)
        val chrome = CustomTabsClient.getPackageName(this, null)
        if (chrome == null) {
            // No browser that can host Floe: open it in whatever browser there is.
            startActivity(Intent(Intent.ACTION_VIEW, pending))
            finish()
            return
        }
        val conn = object : CustomTabsServiceConnection() {
            override fun onCustomTabsServiceConnected(name: ComponentName, client: CustomTabsClient) {
                client.warmup(0)
                val s = client.newSession(callback)
                if (s == null) {
                    startActivity(Intent(Intent.ACTION_VIEW, pending))
                    finish()
                    return
                }
                session = s
                // The check is what lets the page and the app talk. Open the page once it's done, or after a
                // second and a half without an answer, so a slow check never holds you up.
                if (!s.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, origin, null)) openPending()
                else main.postDelayed({ openPending() }, 1_500)
            }

            override fun onServiceDisconnected(name: ComponentName) {
                session = null
            }
        }
        connection = conn
        if (!CustomTabsClient.bindCustomTabsService(this, chrome, conn)) {
            startActivity(Intent(Intent.ACTION_VIEW, pending))
            finish()
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pending = target(intent)
        opened = false
        openPending()
    }

    override fun onRestart() {
        super.onRestart()
        // Back from Floe: nothing to show here, so close too (the widgets keep their last summary).
        if (opened) finish()
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        connection?.let { runCatching { unbindService(it) } }
        connection = null
        super.onDestroy()
    }

    private fun openPending() {
        val s = session ?: return
        val url = pending ?: return
        if (opened) return
        opened = true
        pending = null
        val colors = CustomTabColorSchemeParams.Builder()
            .setToolbarColor(0xFFE9F1F9.toInt())
            .setNavigationBarColor(0xFFE9F1F9.toInt())
            .build()
        TrustedWebActivityIntentBuilder(url)
            .setDefaultColorSchemeParams(colors)
            .build(s)
            .launchTrustedWebActivity(this)
    }

    // A link to Floe opens that page; a widget opens its screen; otherwise Home.
    private fun target(i: Intent?): Uri {
        val data = i?.data
        if (data != null && data.scheme == "https" && data.host == site.host) return data
        val path = i?.getStringExtra(EXTRA_PATH)
        return if (path != null && path.startsWith("#")) site.buildUpon().fragment(path.substring(1)).build() else site
    }
}
