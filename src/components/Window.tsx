import { type ReactNode, useCallback, useEffect, useRef } from 'react'
import { useDrag } from '../contexts/DragContext'

export type WindowState = 'normal' | 'minimized' | 'maximized'

export type WindowProps = {
  id: string
  title: string
  zIndex: number
  state: WindowState
  x: number
  y: number
  width: number
  height: number
  headerDense?: boolean
  onClose: (id: string) => void
  onMinimize: (id: string) => void
  onMaximize: (id: string) => void
  onFocus: (id: string) => void
  onDrag: (id: string, dx: number, dy: number) => void
  onResize: (id: string, dw: number, dh: number) => void
  children: ReactNode
  headerButtons?: ReactNode
  onDropFile?: (file: any, targetDir: any) => Promise<void>
}

export default function Window({ id, title, zIndex, state, x, y, width, height, headerDense, onClose, onMinimize, onMaximize, onFocus, onDrag, onResize, children, headerButtons, onDropFile }: WindowProps) {
  const isMin = state === 'minimized'
  const isMax = state === 'maximized'
  const dragRef = useRef<{ startX: number; startY: number } | null>(null)
  const resizeRef = useRef<{ startX: number; startY: number } | null>(null)
  const { dragData } = useDrag()
  const onMouseMove = useCallback((e: MouseEvent) => {
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.startX
      const dy = e.clientY - dragRef.current.startY
      dragRef.current.startX = e.clientX
      dragRef.current.startY = e.clientY
      onDrag(id, dx, dy)
    } else if (resizeRef.current) {
      const dw = e.clientX - resizeRef.current.startX
      const dh = e.clientY - resizeRef.current.startY
      resizeRef.current.startX = e.clientX
      resizeRef.current.startY = e.clientY
      onResize(id, dw, dh)
    }
  }, [id, onDrag, onResize])
  const endAll = useCallback(() => { dragRef.current = null; resizeRef.current = null }, [])
  useEffect(() => {
    function onUp() { endAll() }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [onMouseMove, endAll])
  return (
    <div
      onMouseDown={() => onFocus(id)}
      style={{
        position: 'absolute',
        top: isMax ? 0 : y,
        left: isMax ? 0 : x,
        right: isMax ? 0 : undefined,
        bottom: isMax ? 0 : undefined,
        width: isMax ? undefined : width,
        height: isMax ? undefined : height,
        display: isMin ? 'none' : 'flex',
        flexDirection: 'column',
        background: '#fff',
        border: '1px solid #ddd',
        borderRadius: 8,
        overflow: 'hidden',
        boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
        zIndex,
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', padding: headerDense ? '4px 8px' : '6px 10px', background: '#f6f6f6', borderBottom: '1px solid #eee', gap: 8, cursor: 'move', userSelect: 'none' }}
        onMouseDown={(e) => { if (!isMax) { onFocus(id); dragRef.current = { startX: e.clientX, startY: e.clientY } } }}
      >
        <div style={{ fontWeight: 600, fontSize: headerDense ? 12 : 14 }}>{title}</div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
          {headerButtons}
          <button style={{ padding: headerDense ? '1px 3px' : undefined }} onMouseDown={(e) => e.stopPropagation()} onClick={() => onMinimize(id)}>—</button>
          <button style={{ padding: headerDense ? '1px 3px' : undefined }} onMouseDown={(e) => e.stopPropagation()} onClick={() => onMaximize(id)}>{isMax ? '▭' : '▢'}</button>
          <button style={{ padding: headerDense ? '1px 3px' : undefined }} onMouseDown={(e) => e.stopPropagation()} onClick={() => onClose(id)}>✕</button>
        </div>
      </div>
      <div 
        style={{ flex: 1, minHeight: 0, background: '#fff' }}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
        }}
        onDrop={async (e) => {
          e.preventDefault()
          console.log('Window: 拖拽放置事件', {
            hasDragData: !!dragData,
            dragData: dragData,
            hasEntry: !!(dragData && dragData.entry),
            hasSourceDir: !!(dragData && dragData.sourceDir),
            hasOnDropFile: !!onDropFile
          })
          
          if (onDropFile && dragData && dragData.entry) {
            try {
              // 将 sourceDir 和 sourceWindowId 添加到 entry 对象中，以便 onDropFile 可以访问
              const entryWithSourceDir = {
                ...dragData.entry,
                sourceDir: dragData.sourceDir,
                sourceWindowId: dragData.sourceWindowId
              }
              console.log('Window: 调用窗口级别的 onDropFile', {
                fileName: entryWithSourceDir.name,
                sourceWindowId: dragData.sourceWindowId
              })
              await onDropFile(entryWithSourceDir, null) // null 表示当前窗口的目录
              console.log('Window: 窗口级别的 onDropFile 调用完成')
            } catch (error) {
              console.error('处理拖拽到窗口失败:', error)
            }
          }
        }}
      >
        {children}
      </div>
      {!isMax && (
        <div
          onMouseDown={(e) => { onFocus(id); resizeRef.current = { startX: e.clientX, startY: e.clientY }; e.stopPropagation() }}
          style={{ position: 'absolute', width: 12, height: 12, right: 2, bottom: 2, cursor: 'nwse-resize', background: 'transparent' }}
          title="拖拽调整大小"
        />
      )}
    </div>
  )
}


