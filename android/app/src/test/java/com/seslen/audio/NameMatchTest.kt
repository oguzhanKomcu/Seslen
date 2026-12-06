package com.seslen.audio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Gerçek cihaz kayıtlarından (S20 FE, 06.12.2026) alınan örneklerle eşleşme kuralları. */
class NameMatchTest {
  private val plans = listOf(
    NamePlan("Oğuzhan", "oğuzhan", aliases = listOf("olsan")),
    NamePlan("Baba", "baba"),
  )

  private fun heard(vararg w: Pair<String, Double>) = w.map { HeardWord(it.first, it.second) }

  @Test fun shortCallsAreAccepted() {
    assertEquals("Baba", NameSpotter.match(plans, heard("baba" to 1.0)))
    assertEquals("Baba", NameSpotter.match(plans, heard("baba" to 0.99)))
    assertEquals("Oğuzhan", NameSpotter.match(plans, heard("oğuzhan" to 0.23)))
  }

  @Test fun learnedAliasWorksOnlyWhenShort() {
    assertEquals("Oğuzhan", NameSpotter.match(plans, heard("olsan" to 0.63)))
    // Gündelik konuşmada "olsan" isim sayılmamalı
    assertNull(NameSpotter.match(plans, heard("keşke" to 0.9, "orada" to 0.8, "olsan" to 0.7)))
  }

  @Test fun nameInsideLongSpeechNeedsHighConfidence() {
    // Videodaki yanlış alarm: "mavi bu tarzda baba(0.92)"
    assertNull(NameSpotter.match(plans, heard("mavi" to 0.69, "bu" to 0.73, "tarzda" to 0.64, "baba" to 0.92)))
    assertEquals("Baba", NameSpotter.match(plans, heard("bak" to 0.9, "baba" to 0.97, "geldi" to 0.9)))
  }

  @Test fun unrelatedSpeechIsIgnored() {
    assertNull(NameSpotter.match(plans, heard("ballı" to 0.32)))
    assertNull(NameSpotter.match(plans, heard("bu" to 0.98, "araç" to 0.89)))
    assertNull(NameSpotter.match(plans, heard("olsun" to 0.46)))
  }

  @Test fun splitNamesMatchAsPhrase() {
    val split = listOf(NamePlan("Oğuzhan", "oğuz han"))
    assertEquals("Oğuzhan", NameSpotter.match(split, heard("oğuz" to 0.5, "han" to 0.4)))
  }
}
