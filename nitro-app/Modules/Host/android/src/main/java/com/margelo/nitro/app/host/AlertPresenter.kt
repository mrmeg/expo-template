package com.margelo.nitro.app.host

import android.app.AlertDialog
import com.margelo.nitro.renderer.AndroidHost

/**
 * Shows a platform alert. Android dialogs have three button slots: cancel goes to the negative slot,
 * destructive to the neutral slot when free, the rest fill positive, then neutral, then negative.
 * More than three buttons are shown as a list. Dismissing with Back or a tap outside picks the cancel
 * button when there is one; without one the alert can't be dismissed that way.
 */
internal object AlertPresenter {
  fun present(options: AlertOptions, completion: (Int) -> Unit) {
    require(options.buttons.isNotEmpty()) { "showAlert needs at least one button." }
    val builder = AlertDialog.Builder(AndroidHost.activity)
    options.title?.let { builder.setTitle(it) }
    val cancelIndex = options.buttons.indexOfFirst { it.style == AlertButtonStyle.CANCEL }
    var finished = false
    val finish = { index: Int ->
      if (!finished) {
        finished = true
        completion(index)
      }
    }
    if (options.buttons.size > 3) {
      // A dialog can't show both a message and a list, so the message becomes part of the title.
      val title = listOfNotNull(options.title, options.message).joinToString("\n\n")
      if (title.isNotEmpty()) builder.setTitle(title)
      builder.setItems(options.buttons.map { it.text }.toTypedArray()) { _, which -> finish(which) }
    } else {
      options.message?.let { builder.setMessage(it) }
      val slots = assignSlots(options.buttons)
      slots.positive?.let { index -> builder.setPositiveButton(options.buttons[index].text) { _, _ -> finish(index) } }
      slots.negative?.let { index -> builder.setNegativeButton(options.buttons[index].text) { _, _ -> finish(index) } }
      slots.neutral?.let { index -> builder.setNeutralButton(options.buttons[index].text) { _, _ -> finish(index) } }
    }
    builder.setCancelable(cancelIndex >= 0)
    builder.setOnCancelListener { if (cancelIndex >= 0) finish(cancelIndex) }
    builder.show()
  }

  private class Slots(var positive: Int? = null, var negative: Int? = null, var neutral: Int? = null)

  private fun assignSlots(buttons: Array<AlertButton>): Slots {
    val slots = Slots()
    val remaining = buttons.indices.toMutableList()
    buttons.indexOfFirst { it.style == AlertButtonStyle.CANCEL }.takeIf { it >= 0 }?.let {
      slots.negative = it
      remaining.remove(it)
    }
    buttons.indexOfFirst { it.style == AlertButtonStyle.DESTRUCTIVE }.takeIf { it >= 0 && remaining.size > 1 }?.let {
      slots.neutral = it
      remaining.remove(it)
    }
    for (index in remaining) {
      when {
        slots.positive == null -> slots.positive = index
        slots.neutral == null -> slots.neutral = index
        else -> slots.negative = index
      }
    }
    return slots
  }
}
