import { useState, useCallback } from 'react'
import ImageViewer from './ImageViewer'
import { type FsEntry } from '../features/fs'

type Props = {
  images: FsEntry[]
  startIndex: number
  onClose: () => void
  onDelete: (current: FsEntry) => Promise<void>
  windowId: string
  title: string
  onFullscreen?: () => void
}

export default function ImageWindow({ images, startIndex, onClose, onDelete }: Props) {
  const [isFullscreen, setIsFullscreen] = useState(false)

  const handleFullscreen = useCallback(() => {
    setIsFullscreen(true)
  }, [])

  const handleCloseFullscreen = useCallback(() => {
    setIsFullscreen(false)
  }, [])

  // 全屏模式
  if (isFullscreen) {
    return (
      <ImageViewer 
        images={images} 
        startIndex={startIndex} 
        onClose={onClose} 
        onDelete={onDelete}
        onExitFullscreen={handleCloseFullscreen}
      />
    )
  }

  // 窗口模式：返回内容，由 WindowManager 管理窗口
  return (
    <div style={{ height: '100%', background: '#000', color: '#fff' }}>
      <ImageViewer 
        images={images} 
        startIndex={startIndex} 
        onClose={onClose} 
        onDelete={onDelete}
        windowMode={true}
        onFullscreen={handleFullscreen}
      />
    </div>
  )
}


