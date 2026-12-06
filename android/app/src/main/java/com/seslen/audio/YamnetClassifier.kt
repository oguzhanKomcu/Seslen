package com.seslen.audio

import android.content.Context
import com.google.mediapipe.tasks.components.containers.AudioData
import com.google.mediapipe.tasks.audio.audioclassifier.AudioClassifier
import com.google.mediapipe.tasks.audio.core.RunningMode
import com.google.mediapipe.tasks.core.BaseOptions
import java.io.Closeable

/**
 * MediaPipe AudioClassifier + YAMNet (cihaz üzerinde, internet gerekmez).
 * Giriş: 16 kHz mono, 15600 örnek (0.975 sn). Çıkış: 521 AudioSet sınıfının skorları.
 */
class YamnetClassifier(context: Context) : Closeable {
  companion object {
    const val SAMPLE_RATE = 16000
    const val WINDOW = 15600
    const val MODEL_ASSET = "yamnet.tflite"
  }

  private val classifier: AudioClassifier = AudioClassifier.createFromOptions(
    context,
    AudioClassifier.AudioClassifierOptions.builder()
      .setBaseOptions(BaseOptions.builder().setModelAssetPath(MODEL_ASSET).build())
      .setRunningMode(RunningMode.AUDIO_CLIPS)
      .build(),
  )

  private val format = AudioData.AudioDataFormat.builder()
    .setNumOfChannels(1)
    .setSampleRate(SAMPLE_RATE.toFloat())
    .build()

  /** index -> AudioSet sınıf adı (küçük harf). İlk sınıflandırmada doldurulur. */
  var labels: Array<String> = emptyArray()
    private set

  /** [samples] (-1..1 aralığında) için tüm sınıf skorlarını döndürür. */
  fun classify(samples: FloatArray): FloatArray {
    val data = AudioData.create(format, samples.size)
    data.load(samples)
    val result = classifier.classify(data)
    val categories = result.classificationResults().firstOrNull()
      ?.classifications()?.firstOrNull()
      ?.categories()
      ?: return FloatArray(0)

    val size = (categories.maxOfOrNull { it.index() } ?: -1) + 1
    if (labels.size != size) {
      val names = Array(size) { "" }
      categories.forEach { names[it.index()] = it.categoryName().lowercase() }
      labels = names
    }
    val scores = FloatArray(size)
    categories.forEach { scores[it.index()] = it.score() }
    return scores
  }

  override fun close() = classifier.close()
}
