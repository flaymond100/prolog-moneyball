import { useLayoutEffect, useState, type RefObject } from 'react'

/** The element's width, measured before the first paint and on every resize. */
export function useWidth(ref: RefObject<HTMLElement>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      setWidth(el.getBoundingClientRect().width)
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [ref])
  return width
}
