package com.seslen.audio

import android.content.Context
import android.util.Log
import com.seslen.BuildConfig
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.Closeable
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.zip.ZipInputStream

/** Bir ismin modelde nasıl dinleneceği. */
data class NamePlan(
  /** Kullanıcının yazdığı isim (görüntüleme için). */
  val name: String,
  /** Sözlükteki karşılığı (ör. "baba" ya da sözlükte olmayan "oğuzhan" için "oğuz han"); null: sözlükte yok. */
  val phrase: String?,
  /** "İsmimi öğret" ile öğrenilen söylenişler (ör. modelin "oğuzhan"ı duyduğu hali: "olsan"). */
  val aliases: List<String> = emptyList(),
) {
  val usable get() = phrase != null || aliases.isNotEmpty()
}

/** Duyulan bir kelime ve modelin ondan ne kadar emin olduğu (0-1). */
data class HeardWord(val word: String, val conf: Double)

/**
 * libvosk'ta bulunan ama Java sarmalayıcısında olmayan sözlük sorgusu.
 * Dönüş: kelimenin sembol numarası, sözlükte yoksa -1.
 */
private object VoskVocabulary {
  init {
    com.sun.jna.Native.register(VoskVocabulary::class.java, "vosk")
  }

  @JvmStatic
  external fun vosk_model_find_word(model: com.sun.jna.Pointer, word: String): Int

  fun has(model: Model, word: String): Boolean = vosk_model_find_word(model.pointer, word) >= 0
}

/**
 * Vosk ile çevrimdışı isim algılama.
 *
 * Tanıyıcı serbest modda çalışır: modelin tüm Türkçe sözlüğü birbiriyle yarışır ve isim ancak
 * gerçekten en olası kelime olduğunda çıkar. (İlk sürümde yalnızca isimleri içeren kısıtlı bir
 * gramer kullanılıyordu; bu, her konuşmayı ismin içine "zorladığı" için sürekli yanlış alarm
 * veriyordu.) Yalnızca kesinleşmiş cümleler değerlendirilir; ara tahminler yok sayılır.
 *
 * Eşleşme kuralları (gerçek cihaz kayıtlarına göre ayarlandı):
 *  - Kısa seslenme (isim tek başına ya da en fazla bir kelimeyle): düşük güven yeter
 *    [SHORT_MIN_CONF]. İnsanlar birine seslenirken ismi genelde tek başına söyler.
 *  - Uzun cümlenin içinde geçen isim: çok yüksek güven gerekir [LONG_MIN_CONF]
 *    (TV/videodaki konuşmalarda yanlış alarmı önler).
 *  - Öğrenilmiş söylenişler yalnızca kısa seslenmede geçerlidir; "olsan" gibi gündelik
 *    kelimeler cümle içinde isim sayılmaz.
 *
 * Konuşmanın metni hiçbir yere kaydedilmez veya gönderilmez.
 */
class NameSpotter(modelPath: String, names: List<String>, aliases: Map<String, List<String>>) : Closeable {
  companion object {
    private val tr = Locale.forLanguageTag("tr")

    private const val SHORT_MIN_CONF = 0.2
    private const val LONG_MIN_CONF = 0.95
    /** Kısa seslenme: isimden en fazla bu kadar fazla kelime içeren cümle. */
    private const val SHORT_EXTRA_WORDS = 1

    fun normalize(s: String) = s.lowercase(tr).trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")

    fun plan(model: Model, names: List<String>, aliases: Map<String, List<String>> = emptyMap()): List<NamePlan> = names
      .map { it.trim() }
      .filter { it.isNotEmpty() }
      .map { name ->
        val parts = normalize(name).split(' ')
        val phrase = parts.map { part ->
          when {
            VoskVocabulary.has(model, part) -> part
            else -> (2..part.length - 2)
              .map { part.substring(0, it) to part.substring(it) }
              .firstOrNull { (a, b) -> VoskVocabulary.has(model, a) && VoskVocabulary.has(model, b) }
              ?.let { (a, b) -> "$a $b" }
          }
        }
        NamePlan(
          name,
          if (phrase.any { it == null }) null else phrase.joinToString(" "),
          aliases[name].orEmpty().map(::normalize).filter { it.isNotEmpty() }.distinct(),
        )
      }

    /** Modeli yükleyip isimlerin tanınabilirliğini kontrol eder (bloklayan çağrı). */
    fun check(modelPath: String, names: List<String>, aliases: Map<String, List<String>>): List<NamePlan> =
      Model(modelPath).use { plan(it, names, aliases) }

    /** "İsmimi öğret": kaydedilen sesi serbest tanımayla yazıya döker (bloklayan çağrı). */
    fun transcribe(modelPath: String, pcm: ShortArray): List<HeardWord> =
      Model(modelPath).use { model ->
        Recognizer(model, YamnetClassifier.SAMPLE_RATE.toFloat()).use { rec ->
          rec.setWords(true)
          val out = mutableListOf<HeardWord>()
          var i = 0
          while (i < pcm.size) {
            val n = minOf(4000, pcm.size - i)
            if (rec.acceptWaveForm(pcm.copyOfRange(i, i + n), n)) out += parse(rec.result)
            i += n
          }
          out += parse(rec.finalResult)
          out
        }
      }

    private fun parse(json: String): List<HeardWord> {
      val words = JSONObject(json).optJSONArray("result") ?: return emptyList()
      return (0 until words.length()).map {
        val w = words.getJSONObject(it)
        HeardWord(w.optString("word").lowercase(tr), w.optDouble("conf", 0.0))
      }
    }

    /** [heard] içinde [phrase] kelime dizisi, her kelimesi [minConf] üstünde olacak şekilde geçiyor mu? */
    private fun contains(heard: List<HeardWord>, phrase: String, minConf: Double): Boolean {
      val target = phrase.split(' ')
      for (i in 0..heard.size - target.size) {
        val window = heard.subList(i, i + target.size)
        if (window.map { it.word } == target && window.all { it.conf >= minConf }) return true
      }
      return false
    }

    /** Eşleşme kuralları; test edilebilmesi için saf fonksiyon. */
    fun match(plans: List<NamePlan>, heard: List<HeardWord>): String? {
      if (heard.isEmpty()) return null
      for (p in plans) {
        p.phrase?.let { phrase ->
          val short = heard.size <= phrase.split(' ').size + SHORT_EXTRA_WORDS
          if (contains(heard, phrase, if (short) SHORT_MIN_CONF else LONG_MIN_CONF)) return p.name
        }
        for (alias in p.aliases) {
          val short = heard.size <= alias.split(' ').size + SHORT_EXTRA_WORDS
          if (short && contains(heard, alias, 0.0)) return p.name
        }
      }
      return null
    }
  }

  private val model = Model(modelPath)
  val plans: List<NamePlan> = plan(model, names, aliases)
  private val usable = plans.filter { it.usable }
  private val recognizer = Recognizer(model, YamnetClassifier.SAMPLE_RATE.toFloat()).apply {
    setWords(true) // kelime başına güven puanı
  }

  /** PCM 16-bit örnekleri besler; bir cümle bitip içinde isim geçtiyse ismi döndürür. */
  fun accept(pcm: ShortArray, length: Int): String? {
    if (usable.isEmpty()) return null
    if (!recognizer.acceptWaveForm(pcm, length)) return null
    return evaluate(recognizer.result)
  }

  /** Konuşma bittiğinde yarım kalan cümleyi sonuçlandırıp kontrol eder, sonra sıfırlar. */
  fun flush(): String? {
    val hit = if (usable.isEmpty()) null else evaluate(recognizer.finalResult)
    recognizer.reset()
    return hit
  }

  private fun evaluate(json: String): String? {
    val heard = parse(json)
    if (heard.isEmpty()) return null
    if (BuildConfig.DEBUG) {
      Log.d("Seslen", "Duyulan: " + heard.joinToString(" ") { "%s(%.2f)".format(it.word, it.conf) })
    }
    return match(usable, heard)
  }

  override fun close() {
    recognizer.close()
    model.close()
  }
}

/** Türkçe Vosk modelini (yaklaşık 35 MB) ilk kullanımda indirir ve açar. */
object VoskModelManager {
  const val MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-tr-0.3.zip"
  private const val DIR = "vosk-tr"

  /** Modelin kök klasörü: final.mdl'yi (düz yapı) ya da am/final.mdl'yi (klasik yapı) içeren klasör. */
  private fun isModelRoot(dir: File) = File(dir, "final.mdl").isFile || File(dir, "am/final.mdl").isFile

  private fun findRoot(dir: File): File? =
    if (isModelRoot(dir)) dir else dir.listFiles()?.firstOrNull { it.isDirectory && isModelRoot(it) }

  /** Kullanılabilir model klasörü; yoksa null. */
  fun modelDir(ctx: Context): String? =
    SeslenStore.voskModelPath(ctx)?.let { findRoot(File(it)) }?.absolutePath

  fun isReady(ctx: Context): Boolean = modelDir(ctx) != null

  @Volatile
  var downloading = false
    private set

  /** Bloklayan çağrı: arka plan iş parçacığında çalıştırın. */
  fun download(ctx: Context) {
    if (downloading) return
    downloading = true
    val zip = File(ctx.cacheDir, "vosk-tr.zip")
    try {
      progress("downloading", 0.0)
      val conn = (URL(MODEL_URL).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15000
        readTimeout = 30000
        instanceFollowRedirects = true
      }
      val total = conn.contentLengthLong
      conn.inputStream.use { input ->
        zip.outputStream().use { out ->
          val buf = ByteArray(64 * 1024)
          var read = 0L
          var lastReport = 0L
          while (true) {
            val n = input.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            read += n
            if (total > 0 && read - lastReport > 512 * 1024) {
              lastReport = read
              progress("downloading", read.toDouble() / total)
            }
          }
        }
      }

      progress("extracting", 1.0)
      val target = File(ctx.filesDir, DIR)
      target.deleteRecursively()
      target.mkdirs()
      val canonicalTarget = target.canonicalPath + File.separator
      ZipInputStream(zip.inputStream().buffered()).use { zin ->
        while (true) {
          val entry = zin.nextEntry ?: break
          val out = File(target, entry.name)
          // Zip-slip koruması
          if (!out.canonicalPath.startsWith(canonicalTarget)) continue
          if (entry.isDirectory) out.mkdirs()
          else {
            out.parentFile?.mkdirs()
            out.outputStream().use { zin.copyTo(it) }
          }
        }
      }
      // Arşiv genelde tek bir üst klasör içerir (vosk-model-small-tr-0.3/)
      val root = findRoot(target) ?: error("Arşivde Vosk modeli bulunamadı")
      SeslenStore.setVoskModelPath(ctx, root.absolutePath)
      progress("ready", 1.0)
    } catch (e: Exception) {
      progress("error", 0.0, e.message ?: e.javaClass.simpleName)
    } finally {
      zip.delete()
      downloading = false
    }
  }

  fun delete(ctx: Context) {
    File(ctx.filesDir, DIR).deleteRecursively()
    SeslenStore.setVoskModelPath(ctx, null)
  }

  private fun progress(state: String, value: Double, error: String? = null) {
    SeslenBus.modelProgress(JSONObject().apply {
      put("state", state)
      put("progress", value)
      if (error != null) put("error", error)
    })
  }
}
