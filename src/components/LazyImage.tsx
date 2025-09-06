import { useEffect, useRef, useState } from 'react'
import { type FileHandle, getObjectUrl } from '../features/fs'

type Props = {
  fileHandle: FileHandle
  alt?: string
  className?: string
  style?: React.CSSProperties
}

export default function LazyImage({ fileHandle, alt, className, style }: Props) {
  const ref = useRef<HTMLImageElement | null>(null)
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    let observer: IntersectionObserver | null = null
    let revokedUrl: string | null = null
    const el = ref.current
    if (!el) return
    observer = new IntersectionObserver(async (entries) => {
      for (const e of entries) {
        if (e.isIntersecting && !src) {
          const url = await getObjectUrl(fileHandle)
          revokedUrl = url
          setSrc(url)
          observer?.disconnect()
        }
      }
    })
    observer.observe(el)
    return () => {
      observer?.disconnect()
      if (revokedUrl) URL.revokeObjectURL(revokedUrl)
    }
  }, [fileHandle, src])

  return <img ref={ref} src={src ?? undefined} alt={alt} className={className} style={style} />
}


