package com.myfoodcart.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var loadingOverlay: FrameLayout
    private lateinit var offlineOverlay: LinearLayout
    private lateinit var printerBridge: MyfoodcartPrinterBridge

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBtPermissionCallback: ((Boolean) -> Unit)? = null

    private val allowedInAppHosts = setOf(
        "myfoodcart-hub.vercel.app",
        "the-court-of-cravings.vercel.app",
        "hoas-hub.vercel.app"
    )

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(uris)
    }

    private val bluetoothPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val cb = pendingBtPermissionCallback
        pendingBtPermissionCallback = null
        val granted = grants.values.all { it }
        cb?.invoke(granted)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#1C1714"))
        }

        webView = WebView(this)
        setupWebView(webView)

        loadingOverlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#1C1714"))
            val box = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                val spinner = ProgressBar(this@MainActivity)
                val label = TextView(this@MainActivity).apply {
                    text = BuildConfig.APP_LOADING_TEXT
                    setTextColor(Color.parseColor("#E5D5B8"))
                    textSize = 15f
                    setPadding(0, 28, 0, 0)
                }
                addView(spinner)
                addView(label)
            }
            addView(
                box,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.CENTER
                )
            )
        }

        offlineOverlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            visibility = View.GONE
            setBackgroundColor(Color.parseColor("#1C1714"))
            setPadding(64, 64, 64, 64)

            val title = TextView(this@MainActivity).apply {
                text = "Connection Issue"
                setTextColor(Color.WHITE)
                textSize = 20f
                gravity = Gravity.CENTER
            }
            val msg = TextView(this@MainActivity).apply {
                text = "Could not reach Myfoodcart servers. Please check your internet connection and tap Retry."
                setTextColor(Color.parseColor("#D6CFC7"))
                textSize = 14f
                gravity = Gravity.CENTER
                setPadding(0, 18, 0, 36)
            }
            val retryBtn = Button(this@MainActivity).apply {
                text = "Retry"
                setOnClickListener {
                    offlineOverlay.visibility = View.GONE
                    loadingOverlay.visibility = View.VISIBLE
                    webView.loadUrl(BuildConfig.APP_BASE_URL)
                }
            }
            addView(title)
            addView(msg)
            addView(retryBtn)
        }

        root.addView(
            webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        root.addView(
            loadingOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        root.addView(
            offlineOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        setContentView(root)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        webView.loadUrl(BuildConfig.APP_BASE_URL)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView(wv: WebView) {
        wv.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            allowContentAccess = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
        }

        printerBridge = MyfoodcartPrinterBridge(this, wv) { onResult ->
            pendingBtPermissionCallback = onResult
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                bluetoothPermissionLauncher.launch(
                    arrayOf(
                        Manifest.permission.BLUETOOTH_CONNECT,
                        Manifest.permission.BLUETOOTH_SCAN
                    )
                )
            } else {
                pendingBtPermissionCallback = null
                onResult(true)
            }
        }
        wv.addJavascriptInterface(printerBridge, "MyfoodcartAndroidPrinter")
        wv.addJavascriptInterface(object {
            @JavascriptInterface
            fun clearCacheAndReload() {
                runOnUiThread {
                    wv.clearCache(true)
                    val current = wv.url?.takeIf { it.startsWith("http") } ?: BuildConfig.APP_BASE_URL
                    val cleaned = Uri.parse(current).buildUpon()
                        .appendQueryParameter("_sync", System.currentTimeMillis().toString())
                        .build()
                        .toString()
                    wv.loadUrl(cleaned)
                }
            }
        }, "MyfoodcartAndroidApp")

        wv.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/*"
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = null
                    false
                }
            }
        }

        wv.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                loadingOverlay.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    loadingOverlay.visibility = View.GONE
                    offlineOverlay.visibility = View.VISIBLE
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase().orEmpty()
                val host = uri.host?.lowercase().orEmpty()

                if (scheme == "http" || scheme == "https") {
                    if (allowedInAppHosts.contains(host) || host.endsWith(".firebaseapp.com")) {
                        return false
                    }
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                        true
                    } catch (_: Exception) {
                        false
                    }
                }

                // External intents: rawbt:, tel:, mailto:, whatsapp:, etc.
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                    true
                } catch (_: Exception) {
                    true
                }
            }
        }
    }

    override fun onDestroy() {
        printerBridge.destroy()
        webView.destroy()
        super.onDestroy()
    }
}
