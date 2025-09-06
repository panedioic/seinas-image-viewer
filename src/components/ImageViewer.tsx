import { useCallback, useEffect, useState, useRef } from 'react'
import { type FsEntry, getObjectUrl } from '../features/fs'

type Props = {
  images: FsEntry[]
  startIndex: number
  onClose: () => void
  onDelete: (current: FsEntry) => Promise<void>
  onExitFullscreen?: () => void
  windowMode?: boolean
  onFullscreen?: () => void
}

export default function ImageViewer({ images, startIndex, onClose, onDelete, onExitFullscreen, windowMode = false, onFullscreen }: Props) {
  const [index, setIndex] = useState(startIndex)
  const [url, setUrl] = useState<string | null>(null)
  
  // 幻灯片播放相关状态
  const [isPlaying, setIsPlaying] = useState(false)
  const [playMode, setPlayMode] = useState<'sequential' | 'random'>('sequential')
  const [interval, setInterval] = useState(3) // 秒
  const [showSettings, setShowSettings] = useState(false)
  const intervalRef = useRef<number | null>(null)
  const playedIndicesRef = useRef<Set<number>>(new Set())

  const current = images[index]

  const go = useCallback((delta: number) => {
    setIndex(i => {
      const n = (i + delta + images.length) % images.length
      return n
    })
  }, [images.length])


  // 开始/停止幻灯片播放
  const toggleSlideshow = useCallback(() => {
    if (isPlaying) {
      // 停止播放
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current)
        intervalRef.current = null
      }
      setIsPlaying(false)
    } else {
      // 开始播放
      if (playMode === 'random') {
        playedIndicesRef.current.clear()
        playedIndicesRef.current.add(index)
      }
      setIsPlaying(true)
      
      intervalRef.current = window.setInterval(() => {
        setIndex(prevIndex => {
          if (playMode === 'random') {
            // 随机模式：如果所有图片都播放过了，重新开始
            if (playedIndicesRef.current.size >= images.length) {
              playedIndicesRef.current.clear()
            }
            
            let nextIndex
            do {
              nextIndex = Math.floor(Math.random() * images.length)
            } while (playedIndicesRef.current.has(nextIndex))
            
            playedIndicesRef.current.add(nextIndex)
            return nextIndex
          } else {
            // 顺序模式
            return (prevIndex + 1) % images.length
          }
        })
      }, interval * 1000)
    }
  }, [isPlaying, playMode, index, interval, images.length])

  // 清理定时器
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        window.clearInterval(intervalRef.current)
      }
    }
  }, [])

  const onKeyDown = useCallback((e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'ArrowRight') go(1)
    else if (e.key === ' ') {
      e.preventDefault() // 防止页面滚动
      toggleSlideshow()
    }
    else if (e.key === 'Escape') {
      if (onExitFullscreen) {
        onExitFullscreen()
      } else {
        onClose()
      }
    }
  }, [go, onClose, onExitFullscreen, toggleSlideshow])

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onKeyDown])

  useEffect(() => {
    let revoke: string | null = null
    async function load() {
      if (current?.fileHandle) {
        const u = await getObjectUrl(current.fileHandle)
        revoke = u
        setUrl(u)
      } else {
        setUrl(null)
      }
    }
    load()
    return () => {
      if (revoke) URL.revokeObjectURL(revoke)
    }
  }, [current?.name])

  if (windowMode) {
    // 窗口模式：简化的界面
    return (
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: 8, gap: 8, borderBottom: '1px solid #333' }}>
          <button onClick={() => go(-1)}>← 上一张</button>
          <button onClick={() => go(1)}>下一张 →</button>
          <button onClick={() => onDelete(current)} style={{ marginLeft: 8 }}>Del 移至回收站</button>
          <div style={{ flex: 1 }} />
          {onFullscreen && (
            <button 
              onClick={onFullscreen}
              style={{ 
                marginRight: 8, 
                background: 'none', 
                border: '1px solid #666', 
                color: '#fff', 
                padding: '4px 8px',
                cursor: 'pointer'
              }}
              title="全屏显示"
            >
              ⛶ 全屏
            </button>
          )}
          <span style={{ fontSize: '12px', color: '#999' }}>
            {index + 1} / {images.length} - {current?.name}
          </span>
        </div>
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 8, overflow: 'hidden' }}>
          {url ? (
            <img 
              src={url} 
              alt={current?.name} 
              style={{ 
                maxWidth: '100%', 
                maxHeight: '100%', 
                objectFit: 'contain',
                width: 'auto',
                height: 'auto',
                display: 'block'
              }} 
            />
          ) : null}
        </div>
      </div>
    )
  }

  // 全屏模式：原有的界面
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.9)', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: 8, gap: 8 }}>
        <button onClick={() => go(-1)}>← 上一张</button>
        <button onClick={() => go(1)}>下一张 →</button>
        <button onClick={() => onDelete(current)} style={{ marginLeft: 8 }}>Del 移至回收站</button>
        
        {/* 幻灯片播放控制 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 16, paddingLeft: 16, borderLeft: '1px solid #666' }}>
          <button 
            onClick={toggleSlideshow}
            style={{ 
              background: isPlaying ? '#ff4444' : '#4CAF50',
              border: 'none',
              color: 'white',
              padding: '6px 12px',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            {isPlaying ? '⏸️ 停止' : '▶️ 播放'}
          </button>
          
          <button 
            onClick={() => setShowSettings(!showSettings)}
            style={{ 
              background: showSettings ? '#666' : 'transparent',
              border: '1px solid #666',
              color: 'white',
              padding: '6px 8px',
              borderRadius: '4px',
              cursor: 'pointer'
            }}
          >
            ⚙️ 设置
          </button>
          
          {isPlaying && (
            <span style={{ fontSize: '12px', color: '#ccc' }}>
              {playMode === 'sequential' ? '顺序' : '随机'} - {interval}秒
            </span>
          )}
        </div>
        
        <div style={{ flex: 1 }} />
        {onExitFullscreen && (
          <button onClick={onExitFullscreen} style={{ marginRight: 8 }}>退出全屏</button>
        )}
        <button onClick={onClose}>关闭 Esc</button>
      </div>
      
      {/* 设置面板 */}
      {showSettings && (
        <div style={{ 
          position: 'absolute', 
          top: 50, 
          left: 20, 
          background: 'rgba(0,0,0,0.8)', 
          padding: 16, 
          borderRadius: 8,
          border: '1px solid #666',
          zIndex: 1000
        }}>
          <h4 style={{ margin: '0 0 12px 0', fontSize: '14px' }}>幻灯片设置</h4>
          
          <div style={{ marginBottom: 12 }}>
            <label style={{ display: 'block', marginBottom: 4, fontSize: '12px' }}>播放模式:</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', fontSize: '12px' }}>
                <input 
                  type="radio" 
                  name="playMode" 
                  value="sequential"
                  checked={playMode === 'sequential'}
                  onChange={(e) => setPlayMode(e.target.value as 'sequential')}
                  style={{ marginRight: 4 }}
                />
                顺序播放
              </label>
              <label style={{ display: 'flex', alignItems: 'center', fontSize: '12px' }}>
                <input 
                  type="radio" 
                  name="playMode" 
                  value="random"
                  checked={playMode === 'random'}
                  onChange={(e) => setPlayMode(e.target.value as 'random')}
                  style={{ marginRight: 4 }}
                />
                随机播放
              </label>
            </div>
          </div>
          
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: '12px' }}>切换间隔:</label>
            <input 
              type="range"
              min="0.5"
              max="10"
              step="0.5"
              value={interval}
              onChange={(e) => setInterval(Number(e.target.value))}
              style={{ width: '100%' }}
            />
            <div style={{ textAlign: 'center', fontSize: '12px', color: '#ccc', marginTop: 4 }}>
              {interval} 秒
            </div>
          </div>
        </div>
      )}
      
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', padding: '20px' }}>
        {url ? (
          <img 
            src={url} 
            alt={current?.name} 
            style={{ 
              maxWidth: '100%', 
              maxHeight: '100%', 
              objectFit: 'contain',
              width: 'auto',
              height: 'auto',
              display: 'block'
            }} 
          />
        ) : null}
      </div>
    </div>
  )
}


