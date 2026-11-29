package com.safe.exam

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.UserManager
import android.view.View

/**
 * Khoa cung thiet bi khi app la Device Owner (dat 1 lan bang adb, xem docs/android-kiosk.md).
 *
 * - Lock task THAT: khong Home, khong da nhiem, khong thanh thong bao, khong menu nguon,
 *   khong go ghim duoc. Khong phai Device Owner thi chi la "ghim man hinh" (go duoc).
 * - Han che thiet bi: cam Safe mode (app khong chay -> thoat duoc), cam khoi phuc cai dat goc
 *   tu Cai dat (se xoa quyen Device Owner), cam them nguoi dung.
 * - Dang thi ma may bi khoi dong lai -> BootReceiver mo lai app (wasActive).
 */
object KioskManager {
    private const val PREFS = "safe_exam_kiosk"
    private const val KEY_ACTIVE = "exam_active"

    private val RESTRICTIONS = listOf(
        UserManager.DISALLOW_SAFE_BOOT,
        UserManager.DISALLOW_FACTORY_RESET,
        UserManager.DISALLOW_ADD_USER
    )

    private fun dpm(context: Context): DevicePolicyManager =
        context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    private fun admin(context: Context) = ComponentName(context, AdminReceiver::class.java)

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isDeviceOwner(context: Context): Boolean = dpm(context).isDeviceOwnerApp(context.packageName)

    /** Goi khi app mo: cho phep app chay lock task that + bat cac han che thiet bi. */
    fun applyPolicies(context: Context) {
        if (!isDeviceOwner(context)) return
        val dpm = dpm(context)
        val admin = admin(context)
        dpm.setLockTaskPackages(admin, arrayOf(context.packageName))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            // Tat het: Home, da nhiem, thanh thong bao, menu giu nut nguon, man hinh khoa he thong
            dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_NONE)
        }
        RESTRICTIONS.forEach { dpm.addUserRestriction(admin, it) }
    }

    /**
     * Device Owner: dang thi cam app khac tao cua so noi (bong bong chat, cua so tren cung...) - ca Android cu
     * (setHideOverlayWindows chi co tu Android 12). Bat khi vao bai, tat khi ra.
     */
    private fun setBlockOverlays(context: Context, block: Boolean) {
        if (!isDeviceOwner(context)) return
        try {
            if (block) dpm(context).addUserRestriction(admin(context), UserManager.DISALLOW_CREATE_WINDOWS)
            else dpm(context).clearUserRestriction(admin(context), UserManager.DISALLOW_CREATE_WINDOWS)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /** Vao che do khoa. Device Owner: khoa that, khong hoi. Khong phai: Android hoi "Ghim ung dung?". */
    fun startLock(activity: Activity) {
        prefs(activity).edit().putBoolean(KEY_ACTIVE, true).apply()
        applySystemBars(activity)
        setBlockOverlays(activity, true)
        try {
            activity.startLockTask()
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    /** Ra khoi che do khoa (giam thi da nhap dung ma, server xac nhan). */
    fun stopLock(activity: Activity) {
        prefs(activity).edit().putBoolean(KEY_ACTIVE, false).apply()
        setBlockOverlays(activity, false)
        // Luu y: may cai thuong (ghim man hinh) ma bat "Yeu cau ma PIN truoc khi bo ghim" thi Android KHOA MAY
        // ngay khi bo ghim (ke ca khi app tu goi stopLockTask) -> trang tong ket bao truoc cho hoc sinh.
        // App khong doi duoc tuy chon nay (can quyen he thong), xem docs/android-kiosk.md.
        try {
            activity.stopLockTask()
        } catch (e: Exception) {
            e.printStackTrace()
        }
        applySystemBars(activity) // hien lai thanh dieu huong: co nut Home ngay tren trang tong ket
    }

    /**
     * Dang lam bai: an thanh trang thai + thanh dieu huong (toan man hinh).
     * Khong lam bai (dang nhap, danh sach de, tong ket sau khi nop): hien lai -> hoc sinh thay nut Home.
     */
    @Suppress("DEPRECATION")
    fun applySystemBars(activity: Activity) {
        activity.window.decorView.systemUiVisibility = if (wasActive(activity)) {
            (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
        } else {
            View.SYSTEM_UI_FLAG_VISIBLE
        }
    }

    /** Dang khoa thi may bi tat / khoi dong lai -> mo lai app khi khoi dong xong. */
    fun wasActive(context: Context): Boolean = prefs(context).getBoolean(KEY_ACTIVE, false)

    /** Go han Device Owner, tra dien thoai ve binh thuong (chi goi sau khi da xac thuc mat khau quan tri). */
    fun release(activity: Activity): Boolean {
        if (!isDeviceOwner(activity)) return false
        val dpm = dpm(activity)
        val admin = admin(activity)
        stopLock(activity)
        RESTRICTIONS.forEach { dpm.clearUserRestriction(admin, it) }
        dpm.setLockTaskPackages(admin, arrayOf<String>())
        @Suppress("DEPRECATION")
        dpm.clearDeviceOwnerApp(activity.packageName)
        return true
    }
}
