package com.seslen.audio

import android.animation.ArgbEvaluator
import android.animation.ValueAnimator
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import com.seslen.R

/**
 * Kilit ekranının üzerinde bile açılan, yüksek kontrastlı tam ekran uyarı.
 * React Native başlatılmasını beklemeden anında görünmesi için yerel (native) yazılmıştır.
 *
 * Titreşim ve flaş, kullanıcı TAMAM'a (ya da geri tuşuna) basana kadar sürer.
 */
class AlertActivity : Activity() {
  companion object {
    const val ACTION_CLOSE = "com.seslen.CLOSE_ALERT"

    fun titleFor(c: SoundCategory, label: String): String =
      if (c == SoundCategory.CUSTOM && label.isNotEmpty()) label else c.titleFor(label)

    /** Uygulamadaki (lucide) ikonların yerel karşılıkları: scripts/gen-alert-icons.mjs. */
    fun iconFor(c: SoundCategory): Int = when (c) {
      SoundCategory.DOOR -> R.drawable.ic_alert_door
      SoundCategory.HORN -> R.drawable.ic_alert_horn
      SoundCategory.SIREN -> R.drawable.ic_alert_siren
      SoundCategory.ALARM -> R.drawable.ic_alert_alarm
      SoundCategory.BABY -> R.drawable.ic_alert_baby
      SoundCategory.DOG -> R.drawable.ic_alert_dog
      SoundCategory.PHONE -> R.drawable.ic_alert_phone
      SoundCategory.GLASS -> R.drawable.ic_alert_glass
      SoundCategory.NAME -> R.drawable.ic_alert_name
      SoundCategory.CUSTOM -> R.drawable.ic_alert_custom
    }

    fun intent(ctx: Context, d: Detection): Intent =
      Intent(ctx, AlertActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        .putDetection(d)
  }

  private var pulse: ValueAnimator? = null
  private lateinit var root: LinearLayout
  private lateinit var icon: ImageView
  private lateinit var ok: Button
  private lateinit var title: TextView
  private lateinit var detail: TextView

  /** Bildirimdeki TAMAM'a basılırsa bu ekran da kapansın. */
  private val closer = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = finish()
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    // Kilidi açtırmıyoruz: uyarı kilit ekranının üstünde görünür, TAMAM ile kilit ekranına dönülür.
    setShowWhenLocked(true)
    setTurnScreenOn(true)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

    root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setPadding(dp(32), dp(48), dp(32), dp(48))
    }
    // İkon: yarı saydam beyaz halkalar içinde büyük çizgi ikon
    icon = ImageView(this).apply { importantForAccessibility = ImageView.IMPORTANT_FOR_ACCESSIBILITY_NO }
    val iconSize = dp(184)
    val halo = FrameLayout(this).apply {
      background = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(0x1FFFFFFF)
        setStroke(dp(2), 0x33FFFFFF)
      }
      val inner = FrameLayout(context).apply {
        background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0x2EFFFFFF) }
        addView(icon, FrameLayout.LayoutParams(dp(88), dp(88), Gravity.CENTER))
      }
      addView(inner, FrameLayout.LayoutParams(dp(140), dp(140), Gravity.CENTER))
    }
    title = text(34f, bold = true).apply { setLineSpacing(0f, 1.05f) }
    detail = text(20f, bold = false).apply { alpha = 0.9f; setLineSpacing(dp(4).toFloat(), 1f) }
    ok = Button(this).apply {
      text = "TAMAM"
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 28f)
      setTypeface(typeface, Typeface.BOLD)
      letterSpacing = 0.06f
      stateListAnimator = null
      elevation = 0f
      setPadding(dp(24), dp(26), dp(24), dp(26))
      contentDescription = "Tamam, uyarıyı kapat"
      setOnClickListener { acknowledge() }
    }
    root.addView(halo, LinearLayout.LayoutParams(iconSize, iconSize))
    root.addView(title, spaced(28))
    root.addView(detail, spaced())
    root.addView(
      ok,
      LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(56) },
    )
    setContentView(root)
    bind(intent)

    val filter = IntentFilter(ACTION_CLOSE)
    if (Build.VERSION.SDK_INT >= 33) {
      registerReceiver(closer, filter, RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      registerReceiver(closer, filter)
    }
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    bind(intent)
  }

  /** TAMAM: titreşimi, flaşı ve bildirimi durdurup ekranı kapatır. */
  private fun acknowledge() {
    AlertDispatcher.dismiss(this)
    finish()
  }

  @Deprecated("Geri tuşu da TAMAM gibi davranır")
  @Suppress("DEPRECATION")
  override fun onBackPressed() = acknowledge()

  private fun bind(i: Intent) {
    val c = SoundCategory.fromId(i.getStringExtra("category")) ?: SoundCategory.CUSTOM
    val label = i.getStringExtra("label").orEmpty()
    val ts = i.getLongExtra("timestamp", System.currentTimeMillis())
    icon.setImageResource(iconFor(c))
    ok.background = GradientDrawable().apply { cornerRadius = dp(28).toFloat(); setColor(Color.WHITE) }
    ok.setTextColor(darken(c.color))
    title.text = titleFor(c, label)
    val time = SimpleDateFormat("HH:mm:ss", Locale.forLanguageTag("tr")).format(Date(ts))
    detail.text = when (c) {
      SoundCategory.NAME -> "“$label” diye seslenildi\n$time"
      // Diğer seslerde modelin (İngilizce) etiketi gösterilmez; başlık zaten Türkçe.
      else -> time
    }

    pulse?.cancel()
    val dark = darken(c.color)
    pulse = ValueAnimator.ofObject(ArgbEvaluator(), c.color, dark).apply {
      duration = if (c.danger) 350 else 900
      repeatMode = ValueAnimator.REVERSE
      repeatCount = ValueAnimator.INFINITE
      addUpdateListener { root.setBackgroundColor(it.animatedValue as Int) }
      start()
    }
  }

  override fun onDestroy() {
    runCatching { unregisterReceiver(closer) }
    pulse?.cancel()
    super.onDestroy()
  }

  private fun darken(color: Int): Int =
    Color.rgb((Color.red(color) * 0.45).toInt(), (Color.green(color) * 0.45).toInt(), (Color.blue(color) * 0.45).toInt())

  private fun text(sp: Float, bold: Boolean) = TextView(this).apply {
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
    setTextColor(Color.WHITE)
    gravity = Gravity.CENTER
    if (bold) setTypeface(typeface, Typeface.BOLD)
  }

  private fun spaced(top: Int = 16) = LinearLayout.LayoutParams(
    LinearLayout.LayoutParams.MATCH_PARENT,
    LinearLayout.LayoutParams.WRAP_CONTENT,
  ).apply { topMargin = dp(top) }

  private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}
