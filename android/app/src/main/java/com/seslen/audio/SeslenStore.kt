package com.seslen.audio

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Kullanıcı ayarları. Servis JS katmanı çalışmıyorken de bu ayarları kullanır. */
data class SeslenConfig(
  val enabled: Map<String, Boolean>,
  /** YAMNet güven eşiği (0-1). */
  val threshold: Float,
  /** Bu seviyenin (dBFS) altındaki pencereler sınıflandırılmaz: rüzgar/uğultu filtresi. */
  val minDb: Float,
  val vibrate: Boolean,
  val flash: Boolean,
  val fullScreen: Boolean,
  val nameDetection: Boolean,
  val names: List<String>,
  /** İsim → öğrenilmiş söylenişler ("İsmimi öğret"). */
  val nameAliases: Map<String, List<String>>,
  /** Özel ses eşleşmesi için kosinüs benzerlik eşiği (0-1). */
  val customThreshold: Float,
  /** Aynı kategori için iki uyarı arasındaki en kısa süre (ms). */
  val cooldownMs: Long,
  /** Pil azaldığında yalnızca tehlike seslerini dinle; isim algılama ve flaş kapanır. */
  val batterySaver: Boolean,
  /** Pil tasarrufunun devreye girdiği seviye (%). */
  val lowBatteryLevel: Int,
  /** Telefonun kendi hoparlöründen çalan medya (Reels, video) sırasında algılamayı duraklat. */
  val ignoreSelfPlayback: Boolean,
) {
  fun isEnabled(c: SoundCategory) = enabled[c.id] ?: true

  fun toJson(): JSONObject = JSONObject().apply {
    put("enabled", JSONObject().apply { enabled.forEach { (k, v) -> put(k, v) } })
    put("threshold", threshold.toDouble())
    put("minDb", minDb.toDouble())
    put("vibrate", vibrate)
    put("flash", flash)
    put("fullScreen", fullScreen)
    put("nameDetection", nameDetection)
    put("names", JSONArray(names))
    put("nameAliases", JSONObject().apply { nameAliases.forEach { (k, v) -> put(k, JSONArray(v)) } })
    put("customThreshold", customThreshold.toDouble())
    put("cooldownMs", cooldownMs)
    put("batterySaver", batterySaver)
    put("lowBatteryLevel", lowBatteryLevel)
    put("ignoreSelfPlayback", ignoreSelfPlayback)
  }

  companion object {
    val DEFAULT = SeslenConfig(
      enabled = SoundCategory.entries.associate { it.id to true },
      threshold = 0.45f,
      // -45 dBFS: sessiz oda uğultusunu ve hafif ortam gürültüsünü sınıflandırmaya sokmaz (pil tasarrufu)
      minDb = -45f,
      vibrate = true,
      flash = true,
      fullScreen = true,
      nameDetection = false,
      names = emptyList(),
      nameAliases = emptyMap(),
      customThreshold = 0.88f,
      cooldownMs = 6000,
      batterySaver = true,
      lowBatteryLevel = 20,
      ignoreSelfPlayback = true,
    )

    fun fromJson(o: JSONObject): SeslenConfig {
      val d = DEFAULT
      val en = o.optJSONObject("enabled")
      val enabled = SoundCategory.entries.associate { c -> c.id to (en?.optBoolean(c.id, true) ?: true) }
      val namesArr = o.optJSONArray("names")
      val names = (0 until (namesArr?.length() ?: 0))
        .map { namesArr!!.optString(it).trim() }
        .filter { it.isNotEmpty() }
      val aliasObj = o.optJSONObject("nameAliases")
      val aliases = aliasObj?.keys()?.asSequence()
        ?.filter { it in names }
        ?.associateWith { k ->
          val arr = aliasObj.optJSONArray(k)
          (0 until (arr?.length() ?: 0)).map { arr!!.optString(it).trim() }.filter { it.isNotEmpty() }.take(8)
        }
        ?: emptyMap()
      return SeslenConfig(
        enabled = enabled,
        threshold = o.optDouble("threshold", d.threshold.toDouble()).toFloat().coerceIn(0.05f, 0.95f),
        minDb = o.optDouble("minDb", d.minDb.toDouble()).toFloat().coerceIn(-90f, 0f),
        vibrate = o.optBoolean("vibrate", d.vibrate),
        flash = o.optBoolean("flash", d.flash),
        fullScreen = o.optBoolean("fullScreen", d.fullScreen),
        nameDetection = o.optBoolean("nameDetection", d.nameDetection),
        names = names,
        nameAliases = aliases,
        customThreshold = o.optDouble("customThreshold", d.customThreshold.toDouble()).toFloat().coerceIn(0.5f, 0.99f),
        cooldownMs = o.optLong("cooldownMs", d.cooldownMs).coerceIn(1000, 60000),
        batterySaver = o.optBoolean("batterySaver", d.batterySaver),
        lowBatteryLevel = o.optInt("lowBatteryLevel", d.lowBatteryLevel).coerceIn(5, 50),
        ignoreSelfPlayback = o.optBoolean("ignoreSelfPlayback", d.ignoreSelfPlayback),
      )
    }
  }
}

/** Kullanıcının kaydettiği özel ses (ör. kendi kapı zili). [vector], YAMNet'in 521 sınıf skorunun ortalamasıdır. */
data class CustomSound(val id: String, val name: String, val vector: FloatArray, val createdAt: Long) {
  fun toJson(includeVector: Boolean = true): JSONObject = JSONObject().apply {
    put("id", id)
    put("name", name)
    put("createdAt", createdAt)
    if (includeVector) put("vector", JSONArray().apply { vector.forEach { put(it.toDouble()) } })
  }

  companion object {
    fun fromJson(o: JSONObject): CustomSound {
      val arr = o.getJSONArray("vector")
      return CustomSound(
        o.getString("id"),
        o.getString("name"),
        FloatArray(arr.length()) { arr.getDouble(it).toFloat() },
        o.optLong("createdAt"),
      )
    }
  }
}

data class Detection(
  val category: SoundCategory,
  val label: String,
  val score: Float,
  val timestamp: Long,
) {
  fun toJson(): JSONObject = JSONObject().apply {
    put("category", category.id)
    put("title", category.titleFor(label))
    put("emoji", category.emoji)
    put("label", label)
    put("score", score.toDouble())
    put("timestamp", timestamp)
    put("danger", category.danger)
  }
}

/** SharedPreferences tabanlı kalıcı depo. */
object SeslenStore {
  private const val PREFS = "seslen"
  private const val KEY_CONFIG = "config"
  private const val KEY_HISTORY = "history"
  private const val KEY_CUSTOM = "custom_sounds"
  private const val KEY_VOSK_PATH = "vosk_model_path"
  private const val MAX_HISTORY = 100

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun config(ctx: Context): SeslenConfig =
    prefs(ctx).getString(KEY_CONFIG, null)
      ?.let { runCatching { SeslenConfig.fromJson(JSONObject(it)) }.getOrNull() }
      ?: SeslenConfig.DEFAULT

  fun saveConfig(ctx: Context, config: SeslenConfig) {
    prefs(ctx).edit().putString(KEY_CONFIG, config.toJson().toString()).apply()
  }

  fun history(ctx: Context): JSONArray =
    prefs(ctx).getString(KEY_HISTORY, null)?.let { runCatching { JSONArray(it) }.getOrNull() } ?: JSONArray()

  @Synchronized
  fun addHistory(ctx: Context, d: Detection) {
    val old = history(ctx)
    val next = JSONArray().put(d.toJson())
    for (i in 0 until minOf(old.length(), MAX_HISTORY - 1)) next.put(old.get(i))
    prefs(ctx).edit().putString(KEY_HISTORY, next.toString()).apply()
  }

  fun clearHistory(ctx: Context) {
    prefs(ctx).edit().remove(KEY_HISTORY).apply()
  }

  fun customSounds(ctx: Context): List<CustomSound> {
    val raw = prefs(ctx).getString(KEY_CUSTOM, null) ?: return emptyList()
    return runCatching {
      val arr = JSONArray(raw)
      (0 until arr.length()).map { CustomSound.fromJson(arr.getJSONObject(it)) }
    }.getOrDefault(emptyList())
  }

  @Synchronized
  fun saveCustomSounds(ctx: Context, list: List<CustomSound>) {
    val arr = JSONArray().apply { list.forEach { put(it.toJson()) } }
    prefs(ctx).edit().putString(KEY_CUSTOM, arr.toString()).apply()
  }

  fun voskModelPath(ctx: Context): String? = prefs(ctx).getString(KEY_VOSK_PATH, null)

  fun setVoskModelPath(ctx: Context, path: String?) {
    prefs(ctx).edit().apply { if (path == null) remove(KEY_VOSK_PATH) else putString(KEY_VOSK_PATH, path) }.apply()
  }
}
