package com.seslen.audio

import org.json.JSONObject
import java.util.concurrent.CopyOnWriteArraySet

/** Servis ile React Native köprüsü arasındaki basit olay yolu. */
object SeslenBus {
  interface Listener {
    /** Algılanan ve uyarı tetikleyen ses. */
    fun onDetection(detection: JSONObject) {}

    /** Canlı dinleme durumu: ses seviyesi ve en olası etiketler (yaklaşık 2 kez/sn). */
    fun onLevel(level: JSONObject) {}

    fun onStateChanged(running: Boolean, error: String?) {}

    fun onModelProgress(progress: JSONObject) {}

    /** Pil tasarruf modu açıldı/kapandı. */
    fun onPower(power: JSONObject) {}
  }

  /**
   * Uygulama ekranı görünür mü? Değilse servis canlı seviye verisini hiç hesaplamaz/göndermez
   * (arka planda gereksiz iş ve köprü trafiği olmasın).
   */
  @Volatile
  var uiVisible = false

  /** Son bilinen güç durumu; JS açıldığında sorgulanır. */
  @Volatile
  var lastPower: JSONObject = JSONObject().put("saver", false)

  private val listeners = CopyOnWriteArraySet<Listener>()

  fun add(l: Listener) = listeners.add(l)
  fun remove(l: Listener) = listeners.remove(l)

  fun detection(o: JSONObject) = listeners.forEach { runCatching { it.onDetection(o) } }
  fun level(o: JSONObject) = listeners.forEach { runCatching { it.onLevel(o) } }
  fun state(running: Boolean, error: String? = null) =
    listeners.forEach { runCatching { it.onStateChanged(running, error) } }
  fun modelProgress(o: JSONObject) = listeners.forEach { runCatching { it.onModelProgress(o) } }
  fun power(o: JSONObject) {
    lastPower = o
    listeners.forEach { runCatching { it.onPower(o) } }
  }
}
