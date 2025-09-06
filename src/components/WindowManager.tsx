import { type ReactNode, useMemo, useState } from 'react'
import Window, { type WindowState } from './Window'

export type WindowDescriptor = {
  id: string
  title: string
  state: WindowState
  x: number
  y: number
  width: number
  height: number
  headerDense?: boolean
  content: ReactNode
  headerButtons?: ReactNode
  onDropFile?: (file: any, targetDir: any) => Promise<void>
}

type WindowManagerProps = {
  windows: WindowDescriptor[]
  onChange: (wins: WindowDescriptor[]) => void
  onOpenFolder?: () => void
  onOpenWebDAV?: () => void
}

export default function WindowManager({ windows, onChange, onOpenFolder, onOpenWebDAV }: WindowManagerProps) {
  const [order, setOrder] = useState<string[]>([]) // z-order

  const zIndexMap = useMemo(() => {
    const ids = windows.map(w => w.id)
    const base = order.filter(id => ids.includes(id))
    const merged = [...new Set([...base, ...ids])]
    return new Map(merged.map((id, i) => [id, 100 + i]))
  }, [order, windows])

  function setState(id: string, state: WindowState) {
    onChange(windows.map(w => (w.id === id ? { ...w, state } : w)))
  }

  function close(id: string) {
    onChange(windows.filter(w => w.id !== id))
    setOrder(prev => prev.filter(x => x !== id))
  }

  function focus(id: string) {
    setOrder(prev => {
      const next = prev.filter(x => x !== id)
      next.push(id)
      return next
    })
  }

  function move(id: string, dx: number, dy: number) {
    onChange(windows.map(w => w.id === id ? { ...w, x: w.x + dx, y: w.y + dy } : w))
  }

  function resize(id: string, dw: number, dh: number) {
    onChange(windows.map(w => w.id === id ? { ...w, width: Math.max(360, w.width + dw), height: Math.max(240, w.height + dh) } : w))
  }

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {windows.map(w => (
        <Window
          key={w.id}
          id={w.id}
          title={w.title}
          zIndex={zIndexMap.get(w.id) ?? 0}
          state={w.state}
          x={w.x}
          y={w.y}
          width={w.width}
          height={w.height}
          headerDense={w.headerDense}
          headerButtons={w.headerButtons}
          onClose={close}
          onMinimize={(id) => setState(id, 'minimized')}
          onMaximize={(id) => setState(id, w.state === 'maximized' ? 'normal' : 'maximized')}
          onFocus={focus}
          onDrag={move}
          onResize={resize}
          onDropFile={w.onDropFile}
        >
          {w.content}
        </Window>
      ))}
      {/* taskbar for minimized */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, display: 'flex', gap: 8, padding: 8 }}>
        {/* 打开文件夹按钮 */}
        {onOpenFolder && (
          <button 
            onClick={onOpenFolder}
            style={{
              padding: '6px 12px',
              fontSize: '12px',
              background: '#007acc',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              minWidth: '120px',
              justifyContent: 'center'
            }}
            title="打开新文件夹"
          >
            📁 打开文件夹
          </button>
        )}
        
        {/* WebDAV 按钮 */}
        {onOpenWebDAV && (
          <button 
            onClick={onOpenWebDAV}
            style={{
              padding: '6px 12px',
              fontSize: '12px',
              background: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              minWidth: '120px',
              justifyContent: 'center'
            }}
            title="连接到 WebDAV 服务器"
          >
            🌐 WebDAV
          </button>
        )}
        
        {/* 最小化窗口按钮 */}
        {windows.filter(w => w.state === 'minimized').map(w => (
          <button 
            key={w.id} 
            onClick={() => setState(w.id, 'normal')}
            style={{
              padding: '6px 12px',
              fontSize: '12px',
              background: '#666',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              minWidth: '120px',
              textAlign: 'center'
            }}
          >
            {w.title}
          </button>
        ))}
      </div>
    </div>
  )
}


