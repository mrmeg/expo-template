/**
 * Files dropped anywhere on the window. While the page is mounted, a drag
 * that carries files never falls through to the browser, which would open the
 * file in place of the app; `onDrop` gets the files only while `enabled`.
 * `dragging` is true from the moment files enter the window until they
 * leave it or drop, so the page can say where they will go.
 */
import { useEffect, useRef, useState } from 'react'

import { dragHasFiles } from './fileAssets'

export function useFileDrop({ enabled, onDrop }: { enabled: boolean; onDrop: (files: File[]) => void }): { dragging: boolean } {
  const [dragging, setDragging] = useState(false)
  const latest = useRef({ enabled, onDrop })
  useEffect(() => {
    latest.current = { enabled, onDrop }
  })

  useEffect(() => {
    // `dragenter` and `dragleave` fire for every element crossed; the depth says when the drag left the window.
    let depth = 0
    const enter = (event: DragEvent) => {
      if (!dragHasFiles(event)) return
      event.preventDefault()
      depth += 1
      if (latest.current.enabled) setDragging(true)
    }
    const over = (event: DragEvent) => {
      if (!dragHasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer !== null) event.dataTransfer.dropEffect = latest.current.enabled ? 'copy' : 'none'
    }
    const leave = (event: DragEvent) => {
      if (!dragHasFiles(event)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const drop = (event: DragEvent) => {
      if (!dragHasFiles(event)) return
      event.preventDefault()
      depth = 0
      setDragging(false)
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (latest.current.enabled && files.length > 0) latest.current.onDrop(files)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return { dragging: dragging && enabled }
}
