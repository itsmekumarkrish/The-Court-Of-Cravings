package com.myfoodcart.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.Executors

class MyfoodcartPrinterBridge(
    private val activity: MainActivity,
    private val webView: WebView,
    private val requestBluetoothPermission: ((Boolean) -> Unit) -> Unit
) {
    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        private const val PREFS_NAME = "myfoodcart_printer_prefs"
        private const val KEY_ADDRESS = "printer_address"
        private const val KEY_NAME = "printer_name"
    }

    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile
    private var activeSocket: BluetoothSocket? = null

    @Volatile
    private var activeDeviceName: String = ""

    @Volatile
    private var activeDeviceAddress: String = ""

    private fun getBluetoothAdapter(): BluetoothAdapter? {
        val manager = activity.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return manager?.adapter
    }

    private fun hasBluetoothPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                activity,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun ensureBluetoothReady(onReady: (BluetoothAdapter) -> Unit, onError: (String) -> Unit) {
        val adapter = getBluetoothAdapter()
        if (adapter == null) {
            onError("This device does not support Bluetooth.")
            return
        }
        if (!adapter.isEnabled) {
            onError("Please turn ON Bluetooth in Android Settings and pair your 58mm printer.")
            return
        }
        if (hasBluetoothPermission()) {
            onReady(adapter)
            return
        }
        activity.runOnUiThread {
            requestBluetoothPermission { granted ->
                if (granted) {
                    onReady(adapter)
                } else {
                    onError("Bluetooth permission is required to connect and print to your thermal printer.")
                }
            }
        }
    }

    private fun sendCallback(requestId: String, ok: Boolean, result: String?, errorMsg: String?) {
        val js = buildString {
            append("window.__myfoodcartAndroidPrinterCallback && window.__myfoodcartAndroidPrinterCallback(")
            append(JSONObject.quote(requestId))
            append(", ")
            append(if (ok) "true" else "false")
            append(", ")
            append(if (result != null) JSONObject.quote(result) else "null")
            append(", ")
            append(if (errorMsg != null) JSONObject.quote(errorMsg) else "null")
            append(");")
        }
        activity.runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    @SuppressLint("MissingPermission")
    private fun connectDeviceSocket(adapter: BluetoothAdapter, device: BluetoothDevice): BluetoothSocket {
        try {
            adapter.cancelDiscovery()
        } catch (_: Exception) {
        }

        closeActiveSocket()

        var socket: BluetoothSocket? = null
        try {
            socket = device.createRfcommSocketToServiceRecord(SPP_UUID)
            socket.connect()
            return socket
        } catch (primaryErr: IOException) {
            try {
                socket?.close()
            } catch (_: Exception) {
            }
            try {
                val method = device.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType)
                val fallback = method.invoke(device, 1) as BluetoothSocket
                fallback.connect()
                return fallback
            } catch (fallbackErr: Exception) {
                throw IOException(
                    "Could not connect to ${device.name ?: device.address}. Ensure printer is ON and paired.",
                    primaryErr
                )
            }
        }
    }

    private fun closeActiveSocket() {
        try {
            activeSocket?.close()
        } catch (_: Exception) {
        }
        activeSocket = null
    }

    @SuppressLint("MissingPermission")
    private fun savePrinter(device: BluetoothDevice) {
        val name = device.name?.takeIf { it.isNotBlank() } ?: "Bluetooth Printer"
        activeDeviceName = name
        activeDeviceAddress = device.address
        prefs.edit()
            .putString(KEY_ADDRESS, device.address)
            .putString(KEY_NAME, name)
            .apply()
    }

    @SuppressLint("MissingPermission")
    private fun showPrinterPicker(
        adapter: BluetoothAdapter,
        onPicked: (BluetoothDevice) -> Unit,
        onCancel: () -> Unit
    ) {
        val bonded = adapter.bondedDevices?.toList().orEmpty()
        if (bonded.isEmpty()) {
            onCancel()
            AlertDialog.Builder(activity)
                .setTitle("No Paired Printers Found")
                .setMessage("Open Android Bluetooth Settings, pair your 58mm thermal printer (e.g., SEZNIK Veer) first, then tap Connect Printer again.")
                .setPositiveButton("OK", null)
                .show()
            return
        }

        val labels = bonded.map { dev ->
            val devName = dev.name?.takeIf { it.isNotBlank() } ?: "Bluetooth Device"
            "$devName\n${dev.address}"
        }.toTypedArray()

        AlertDialog.Builder(activity)
            .setTitle("Select Thermal Printer")
            .setItems(labels) { _, idx ->
                onPicked(bonded[idx])
            }
            .setNegativeButton("Cancel") { _, _ ->
                onCancel()
            }
            .setOnCancelListener {
                onCancel()
            }
            .show()
    }

    @SuppressLint("MissingPermission")
    private fun connectAndRemember(adapter: BluetoothAdapter, device: BluetoothDevice): String {
        val socket = connectDeviceSocket(adapter, device)
        activeSocket = socket
        savePrinter(device)
        return "$activeDeviceName (Android BT)"
    }

    @SuppressLint("MissingPermission")
    private fun writeBytesInternal(adapter: BluetoothAdapter, bytes: ByteArray): String {
        var socket = activeSocket
        val savedAddr = activeDeviceAddress.ifBlank { prefs.getString(KEY_ADDRESS, "").orEmpty() }
        val savedName = activeDeviceName.ifBlank { prefs.getString(KEY_NAME, "Bluetooth Printer").orEmpty() }

        if (socket == null || !socket.isConnected) {
            if (savedAddr.isBlank()) {
                throw IOException("NO_SAVED_PRINTER")
            }
            val device = adapter.getRemoteDevice(savedAddr)
            socket = connectDeviceSocket(adapter, device)
            activeSocket = socket
            activeDeviceAddress = savedAddr
            activeDeviceName = device.name?.takeIf { it.isNotBlank() } ?: savedName
        }

        try {
            val out = socket.outputStream
            var offset = 0
            val chunkSize = 512
            while (offset < bytes.size) {
                val len = minOf(chunkSize, bytes.size - offset)
                out.write(bytes, offset, len)
                out.flush()
                offset += len
                Thread.sleep(15)
            }
            return "Printed to $activeDeviceName (Android BT)"
        } catch (writeErr: Exception) {
            // Retry once with a fresh socket in case printer woke from sleep
            closeActiveSocket()
            if (savedAddr.isNotBlank()) {
                val device = adapter.getRemoteDevice(savedAddr)
                val retrySocket = connectDeviceSocket(adapter, device)
                activeSocket = retrySocket
                val out = retrySocket.outputStream
                var offset = 0
                val chunkSize = 512
                while (offset < bytes.size) {
                    val len = minOf(chunkSize, bytes.size - offset)
                    out.write(bytes, offset, len)
                    out.flush()
                    offset += len
                    Thread.sleep(15)
                }
                return "Printed to $activeDeviceName (Android BT)"
            }
            throw writeErr
        }
    }

    @JavascriptInterface
    fun isConnected(): Boolean {
        val socket = activeSocket
        if (socket != null && socket.isConnected) return true
        return prefs.getString(KEY_ADDRESS, "").orEmpty().isNotBlank() && hasBluetoothPermission()
    }

    @JavascriptInterface
    fun disconnectPrinter() {
        ioExecutor.execute {
            closeActiveSocket()
            activeDeviceAddress = ""
            activeDeviceName = ""
            prefs.edit().remove(KEY_ADDRESS).remove(KEY_NAME).apply()
        }
    }

    @JavascriptInterface
    fun pickAndConnectPrinter(requestId: String) {
        ensureBluetoothReady(
            onReady = { adapter ->
                activity.runOnUiThread {
                    showPrinterPicker(
                        adapter = adapter,
                        onPicked = { device ->
                            ioExecutor.execute {
                                try {
                                    val label = connectAndRemember(adapter, device)
                                    sendCallback(requestId, true, label, null)
                                } catch (err: Exception) {
                                    sendCallback(requestId, false, null, err.message ?: "Could not connect to printer.")
                                }
                            }
                        },
                        onCancel = {
                            sendCallback(requestId, false, null, "User cancelled printer selection.")
                        }
                    )
                }
            },
            onError = { errMsg ->
                sendCallback(requestId, false, null, errMsg)
            }
        )
    }

    @JavascriptInterface
    fun reconnectSavedPrinter(requestId: String) {
        val savedAddr = prefs.getString(KEY_ADDRESS, "").orEmpty()
        val savedName = prefs.getString(KEY_NAME, "Bluetooth Printer").orEmpty()
        if (savedAddr.isBlank()) {
            sendCallback(requestId, true, "", null)
            return
        }
        ensureBluetoothReady(
            onReady = { adapter ->
                ioExecutor.execute {
                    try {
                        val device = adapter.getRemoteDevice(savedAddr)
                        val label = connectAndRemember(adapter, device)
                        sendCallback(requestId, true, label, null)
                    } catch (_: Exception) {
                        activeDeviceAddress = savedAddr
                        activeDeviceName = savedName
                        sendCallback(requestId, true, "", null)
                    }
                }
            },
            onError = {
                sendCallback(requestId, true, "", null)
            }
        )
    }

    @JavascriptInterface
    fun printEscPosBase64(requestId: String, base64Data: String) {
        val bytes = try {
            Base64.decode(base64Data, Base64.DEFAULT)
        } catch (err: Exception) {
            sendCallback(requestId, false, null, "Invalid print payload.")
            return
        }

        ensureBluetoothReady(
            onReady = { adapter ->
                ioExecutor.execute {
                    try {
                        val msg = writeBytesInternal(adapter, bytes)
                        sendCallback(requestId, true, msg, null)
                    } catch (err: IOException) {
                        if (err.message == "NO_SAVED_PRINTER") {
                            activity.runOnUiThread {
                                showPrinterPicker(
                                    adapter = adapter,
                                    onPicked = { device ->
                                        ioExecutor.execute {
                                            try {
                                                connectAndRemember(adapter, device)
                                                val msg = writeBytesInternal(adapter, bytes)
                                                sendCallback(requestId, true, msg, null)
                                            } catch (innerErr: Exception) {
                                                sendCallback(requestId, false, null, innerErr.message ?: "Bluetooth print failed.")
                                            }
                                        }
                                    },
                                    onCancel = {
                                        sendCallback(requestId, false, null, "User cancelled printer selection.")
                                    }
                                )
                            }
                        } else {
                            sendCallback(requestId, false, null, err.message ?: "Bluetooth print failed.")
                        }
                    } catch (err: Exception) {
                        sendCallback(requestId, false, null, err.message ?: "Bluetooth print failed.")
                    }
                }
            },
            onError = { errMsg ->
                sendCallback(requestId, false, null, errMsg)
            }
        )
    }

    fun destroy() {
        closeActiveSocket()
        ioExecutor.shutdownNow()
    }
}
