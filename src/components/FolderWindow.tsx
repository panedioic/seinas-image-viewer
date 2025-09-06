import FolderList, { type ViewMode } from './FolderList'
import { type DirectoryHandle, type FsEntry, readDirectoryEntries, readFileBasicInfo, moveFileToDirectory } from '../features/fs'
import RightPanel from './RightPanel'
import { type FolderSettings } from './SettingsPanel'
import { useCallback, useEffect, useRef, useState } from 'react'

type Props = {
  dir: DirectoryHandle
  entries: FsEntry[]
  setEntries: (e: FsEntry[], currentDir?: DirectoryHandle) => void
  viewMode: ViewMode
  query: string
  onOpenImage: (entry: FsEntry, index: number, images: FsEntry[]) => void
  onSelect: (entry: FsEntry | null) => void
  onOpenFolderInNewWindow: (entry: FsEntry) => void
  onRegisterSettingsButton?: (buttonCreator: () => React.ReactNode) => void
  onOpenSettingsWindow?: (settings: FolderSettings, onSettingsChange: (newSettings: FolderSettings) => void) => void
  windowId: string
  onWindowDropFile?: (file: any, targetDir: any) => Promise<void>
}



export default function FolderWindow({ dir, entries, setEntries, viewMode, query, onOpenImage, onSelect, onOpenFolderInNewWindow, onRegisterSettingsButton, onOpenSettingsWindow, windowId, onWindowDropFile }: Props) {
  const [localViewMode, setLocalViewMode] = useState<ViewMode>(viewMode)
  const [localQuery, setLocalQuery] = useState<string>(query)
  const [selected, setSelected] = useState<FsEntry | null>(null)
  const [previewWidth, setPreviewWidth] = useState<number>(320)
  const [currentDir, setCurrentDir] = useState<DirectoryHandle>(dir)
  const [pathHistory, setPathHistory] = useState<DirectoryHandle[]>([])
  const [settings, setSettings] = useState<FolderSettings>({
    thumbnailSize: 120,
    fileNameLength: 25,
    fileSpacing: 6,
    defaultPreviewWidth: 320
  })
  const dragState = useRef<{ startX: number; startWidth: number } | null>(null)

  const onOpenFolder = useCallback(async (entry: FsEntry) => {
    if (entry.kind !== 'directory' || !entry.directoryHandle) return
    setPathHistory(prev => [...prev, currentDir])
    setCurrentDir(entry.directoryHandle)
    // 重新读取目录内容
    const list = await readDirectoryEntries(entry.directoryHandle, { includeImagesOnly: false })
    const withBasic = await Promise.all(list.map(async (e) => {
      if (e.kind === 'file' && e.fileHandle) {
        const base = await readFileBasicInfo(e.fileHandle)
        return { ...e, ...base }
      }
      return e
    }))
    setEntries(withBasic, entry.directoryHandle)
  }, [currentDir, setEntries])

  const onGoBack = useCallback(async () => {
    if (pathHistory.length === 0) return
    const parentDir = pathHistory[pathHistory.length - 1]
    setPathHistory(prev => prev.slice(0, -1))
    setCurrentDir(parentDir)
    const list = await readDirectoryEntries(parentDir, { includeImagesOnly: false })
    const withBasic = await Promise.all(list.map(async (e) => {
      if (e.kind === 'file' && e.fileHandle) {
        const base = await readFileBasicInfo(e.fileHandle)
        return { ...e, ...base }
      }
      return e
    }))
    setEntries(withBasic, parentDir)
  }, [pathHistory, setEntries])

  const onGoUp = useCallback(async () => {
    try {
      // 尝试获取父目录
      const parentDir = await currentDir.getDirectoryHandle('..', { create: false })
      setPathHistory(prev => [...prev, currentDir])
      setCurrentDir(parentDir)
      const list = await readDirectoryEntries(parentDir, { includeImagesOnly: false })
      const withBasic = await Promise.all(list.map(async (e) => {
        if (e.kind === 'file' && e.fileHandle) {
          const base = await readFileBasicInfo(e.fileHandle)
          return { ...e, ...base }
        }
        return e
      }))
      setEntries(withBasic, parentDir)
    } catch {
      // 如果无法获取父目录，使用历史记录
      onGoBack()
    }
  }, [currentDir, setEntries, onGoBack])

  const handleSettingsChange = useCallback((newSettings: FolderSettings) => {
    setSettings(newSettings)
    setPreviewWidth(newSettings.defaultPreviewWidth)
  }, [])

  const handleDropFile = useCallback(async (file: FsEntry, targetDir: DirectoryHandle) => {
    if (file.kind !== 'file' || !file.fileHandle) return
    
    console.log('FolderWindow: handleDropFile 被调用', {
      fileName: file.name,
      windowId: windowId,
      targetDir: targetDir.name,
      sourceWindowId: (file as any).sourceWindowId
    })
    
    // 从拖拽数据中获取源文件夹，如果不存在则使用当前目录
    const sourceDir = (file as any).sourceDir || currentDir
    const sourceWindowId = (file as any).sourceWindowId
    
    // 检查是否是跨窗口的文件移动
    if (sourceWindowId && sourceWindowId !== windowId) {
      console.log('FolderWindow: 检测到跨窗口文件移动，使用窗口级别处理')
      if (onWindowDropFile) {
        await onWindowDropFile(file, targetDir)
        return
      }
    }
    
    // 检查源文件夹和目标文件夹是否相同
    if (sourceDir === targetDir) {
      console.log('源文件夹和目标文件夹相同，跳过移动操作')
      return
    }
    
    try {
      await moveFileToDirectory(file.fileHandle, sourceDir, targetDir)
      console.log('FolderWindow: 文件移动完成，刷新当前窗口')
      
      // 刷新当前目录
      const refreshed = await readDirectoryEntries(currentDir, { includeImagesOnly: false })
      const withBasic = await Promise.all(refreshed.map(async (e) => {
        if (e.kind === 'file' && e.fileHandle) {
          const info = await readFileBasicInfo(e.fileHandle)
          return { ...e, ...info }
        }
        return e
      }))
      setEntries(withBasic, currentDir)
      console.log('FolderWindow: 当前窗口刷新完成')
    } catch (error) {
      console.error('移动文件失败:', error)
      throw error
    }
  }, [currentDir, setEntries, windowId, onWindowDropFile])

  // 刷新当前目录
  const refreshCurrentDir = useCallback(async () => {
    try {
      console.log('FolderWindow: 手动刷新目录:', currentDir.name)
      const refreshed = await readDirectoryEntries(currentDir, { includeImagesOnly: false })
      const withBasic = await Promise.all(refreshed.map(async (e) => {
        if (e.kind === 'file' && e.fileHandle) {
          const info = await readFileBasicInfo(e.fileHandle)
          return { ...e, ...info }
        }
        return e
      }))
      setEntries(withBasic, currentDir)
      console.log('FolderWindow: 手动刷新完成，文件数量:', withBasic.length)
    } catch (error) {
      console.error('刷新目录失败:', error)
    }
  }, [currentDir, setEntries])

  // 注册设置按钮和刷新按钮
  useEffect(() => {
    if (onRegisterSettingsButton) {
      onRegisterSettingsButton(() => (
        <>
          <button 
            style={{ padding: '1px 3px', fontSize: 12, marginRight: 4 }} 
            onMouseDown={(e) => e.stopPropagation()} 
            onClick={(e) => {
              e.stopPropagation()
              refreshCurrentDir()
            }}
            title="刷新"
          >
            🔄
          </button>
          <button 
            style={{ padding: '1px 3px', fontSize: 12 }} 
            onMouseDown={(e) => e.stopPropagation()} 
            onClick={(e) => {
              e.stopPropagation()
              if (onOpenSettingsWindow) {
                onOpenSettingsWindow(settings, handleSettingsChange)
              }
            }}
            title="设置"
          >
            ⚙️
          </button>
        </>
      ))
    }
  }, [onRegisterSettingsButton, onOpenSettingsWindow, settings, handleSettingsChange, refreshCurrentDir])

  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!dragState.current) return
      const dx = e.clientX - dragState.current.startX
      // 反向：向右拖动减小预览区宽度，向左拖动增大
      const next = Math.min(640, Math.max(100, dragState.current.startWidth - dx))
      setPreviewWidth(next)
      e.preventDefault()
    }
    function onUp() {
      dragState.current = null
      // 恢复选择与光标
      try {
        document.body.style.userSelect = ''
        document.body.style.cursor = ''
      } catch {}
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [])

  return (
    <div style={{ display: 'flex', minHeight: 0, height: '100%' }}>
      <div style={{ flex: 1, padding: 12, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button onClick={onGoBack} disabled={pathHistory.length === 0} style={{ padding: '4px 8px' }}>
            ← 返回
          </button>
          <button onClick={onGoUp} style={{ padding: '4px 8px' }}>
            ↑ 上级
          </button>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            视图：
            <select value={localViewMode} onChange={e => setLocalViewMode(e.target.value as ViewMode)}>
              <option value="details">详细信息</option>
              <option value="thumbnails">缩略图</option>
            </select>
          </label>
          <input style={{ minWidth: 140 }} placeholder="搜索：文件名或 #标签（空格/逗号分隔）" value={localQuery} onChange={e => setLocalQuery(e.target.value)} />
          {localViewMode === 'thumbnails' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              缩略图大小：
              <select value={settings.thumbnailSize} onChange={e => setSettings(prev => ({ ...prev, thumbnailSize: parseInt(e.target.value) }))}>
                <option value={40}>最小 (40)</option>
                <option value={75}>较小 (75)</option>
                <option value={100}>小 (100)</option>
                <option value={120}>默认 (120)</option>
                <option value={160}>中 (160)</option>
                <option value={200}>大 (200)</option>
                <option value={240}>特大 (240)</option>
              </select>
            </label>
          )}
        </div>
        <FolderList
          dir={currentDir}
          entries={entries}
          setEntries={setEntries}
          viewMode={localViewMode}
          thumbSize={settings.thumbnailSize}
          query={localQuery}
          fileNameLength={settings.fileNameLength}
          fileSpacing={settings.fileSpacing}
          onOpenImage={onOpenImage}
          onSelect={(e) => { setSelected(e); onSelect(e) }}
          onOpenFolder={onOpenFolder}
          onOpenFolderInNewWindow={onOpenFolderInNewWindow}
          windowId={windowId}
          onDropFile={handleDropFile}
        />
      </div>
      {/* vertical resizer */}
      <div
        onMouseDown={(e) => {
          dragState.current = { startX: e.clientX, startWidth: previewWidth }
          try {
            document.body.style.userSelect = 'none'
            document.body.style.cursor = 'col-resize'
          } catch {}
          e.preventDefault()
        }}
        style={{ width: 6, cursor: 'col-resize', background: 'transparent', userSelect: 'none' }}
        title="拖动调整预览宽度"
      />
      <div style={{ width: previewWidth, minWidth: 100, maxWidth: 640 }}>
        <RightPanel selected={selected} />
      </div>
    </div>
  )
}


