package com.seslen.audio

import android.media.AudioAttributes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SelfPlaybackGuardTest {
  private val media = AudioAttributes.USAGE_MEDIA
  private val ringtone = AudioAttributes.USAGE_NOTIFICATION_RINGTONE

  @Test
  fun reelsOnSpeakerMutes() {
    val (last, mute) = SelfPlaybackGuard.decide(listOf(media), musicActive = true, privateOutput = false, 0L, 1000L)
    assertTrue(mute)
    assertEquals(1000L, last)
  }

  @Test
  fun headphonesDoNotMute() {
    val (_, mute) = SelfPlaybackGuard.decide(listOf(media), musicActive = true, privateOutput = true, 0L, 1000L)
    assertFalse(mute)
  }

  @Test
  fun ringtoneAloneDoesNotMute() {
    val (_, mute) = SelfPlaybackGuard.decide(listOf(ringtone), musicActive = false, privateOutput = false, 0L, 1000L)
    assertFalse(mute)
  }

  @Test
  fun staysMutedBrieflyAfterVideoStops() {
    val (_, justAfter) = SelfPlaybackGuard.decide(emptyList(), false, false, lastPlayingAt = 1000L, now = 2000L)
    assertTrue(justAfter)
    val (_, later) = SelfPlaybackGuard.decide(emptyList(), false, false, lastPlayingAt = 1000L, now = 3000L)
    assertFalse(later)
  }

  @Test
  fun silentPhoneDoesNotMute() {
    val (_, mute) = SelfPlaybackGuard.decide(emptyList(), false, false, 0L, 1000L)
    assertFalse(mute)
  }
}
