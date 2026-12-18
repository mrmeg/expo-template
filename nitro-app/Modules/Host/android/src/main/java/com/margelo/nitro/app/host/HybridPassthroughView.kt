package com.margelo.nitro.app.host

import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

/** A plain NitroUI view that never takes a touch itself. Its children lay out and take touches as usual. */
class HybridPassthroughView
private constructor(
  override val nativeState: ViewState,
) : HybridPassthroughViewSpec(), NativeView, ViewOperations by nativeState {
  init {
    nativeState.bind(this)
  }

  companion object : HybridPassthroughViewSpec.Companion {
    override fun constructor(): HybridPassthroughView {
      val view = PassthroughViewGroup(AndroidHost.context)
      return HybridPassthroughView(ViewState(view))
    }
  }
}
