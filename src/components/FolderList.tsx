import { useEffect, useMemo, useState } from 'react'
import LazyImage from './LazyImage'
import { type DirectoryHandle, type FsEntry, readDirectoryEntries, moveFileToDirectory, createFolder, createTextFile, renameEntry, moveToRecycleBin, moveFolderToRecycleBin } from '../features/fs'
import { useDrag } from '../contexts/DragContext'
import { useClipboard } from '../contexts/ClipboardContext'
import InputDialog from './InputDialog'

export type ViewMode = 'details' | 'thumbnails'

type Props = {
  dir: DirectoryHandle
  entries: FsEntry[]
  setEntries: (e: FsEntry[]) => void
  viewMode: ViewMode
  thumbSize?: number
  fileNameLength?: number
  fileSpacing?: number
  onOpenImage: (entry: FsEntry, index: number, images: FsEntry[]) => void
  onSelect: (entry: FsEntry | null) => void
  query: string
  onOpenFolder: (entry: FsEntry) => void
  onOpenFolderInNewWindow: (entry: FsEntry) => void
  windowId: string
  onDropFile?: (file: FsEntry, targetDir: DirectoryHandle) => Promise<void>
}

export default function FolderList({ dir, entries, setEntries, viewMode, thumbSize = 120, fileNameLength = 25, fileSpacing = 6, onOpenImage, onSelect, query, onOpenFolder, onOpenFolderInNewWindow, windowId, onDropFile }: Props) {
  const [loading, setLoading] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; entry: FsEntry | 'EMPTY_AREA' | null } | null>(null)
  const [dragOverEntry, setDragOverEntry] = useState<FsEntry | null>(null)
  const [showInputDialog, setShowInputDialog] = useState(false)
  const [inputDialogConfig, setInputDialogConfig] = useState<{
    title: string
    label: string
    placeholder: string
    initialValue: string
    action: 'createFolder' | 'createFile' | 'rename'
    entry?: FsEntry
  } | null>(null)
  const { dragData, setDragData, setIsDragging } = useDrag()
  const { clipboard, copy, cut, clear, canPaste } = useClipboard()

  function charUnitLength(text: string): number {
    let total = 0
    for (const ch of text) {
      // 基本中日韩统一表意文字范围与扩展常用范围近似判断
      if (/^[\u3400-\u9FFF\uF900-\uFAFF]$/.test(ch)) total += 2
      else total += 1
    }
    return total
  }

  function sliceByUnits(text: string, maxUnits: number): string {
    let units = 0
    let out = ''
    for (const ch of text) {
      const add = /^[\u3400-\u9FFF\uF900-\uFAFF]$/.test(ch) ? 2 : 1
      if (units + add > maxUnits) break
      out += ch
      units += add
      if (units >= maxUnits) break
    }
    return out
  }

  function formatDisplayName(name: string): string {
    const maxUnits = fileNameLength
    if (charUnitLength(name) <= maxUnits) return name
    const half = Math.floor(maxUnits / 2) - 1
    const left = sliceByUnits(name, half)
    // 右侧从末尾开始截取按单位计数
    let units = 0
    let right = ''
    for (let i = name.length - 1; i >= 0; i--) {
      const ch = name[i]
      const add = /^[\u3400-\u9FFF\uF900-\uFAFF]$/.test(ch) ? 2 : 1
      if (units + add > half) break
      right = ch + right
      units += add
      if (units >= half) break
    }
    return `${left}...${right}`
  }

  // 拖拽处理函数
  const handleDragStart = (e: React.DragEvent, entry: FsEntry) => {
    if (entry.kind !== 'file') return
    const dragInfo = { entry, sourceWindowId: windowId, sourceDir: dir }
    
    console.log('开始拖拽，设置拖拽数据:', {
      fileName: entry.name,
      sourceWindowId: windowId,
      sourceDir: dir,
      hasSourceDir: !!dir
    })
    
    setDragData(dragInfo)
    setIsDragging(true)
    e.dataTransfer.effectAllowed = 'move'
    // 注意：不能序列化 FileHandle，所以只传递基本信息
    e.dataTransfer.setData('text/plain', JSON.stringify({
      entryName: entry.name,
      entryKind: entry.kind,
      sourceWindowId: windowId,
      sourceDir: null // DirectoryHandle 也不能序列化
    }))
  }

  const handleDragEnd = () => {
    setDragData(null)
    setIsDragging(false)
    setDragOverEntry(null)
  }

  const handleDragOver = (e: React.DragEvent, entry?: FsEntry) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (entry) {
      setDragOverEntry(entry)
    }
  }

  const handleDragLeave = (e: React.DragEvent) => {
    // 只有当鼠标真正离开元素时才清除拖拽状态
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const x = e.clientX
    const y = e.clientY
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      setDragOverEntry(null)
    }
  }

  const handleDrop = async (e: React.DragEvent, targetEntry?: FsEntry) => {
    e.preventDefault()
    setDragOverEntry(null)
    
    if (!dragData || !onDropFile) return
    
    try {
      let targetDir: DirectoryHandle
      
      if (targetEntry && targetEntry.kind === 'directory' && targetEntry.directoryHandle) {
        // 拖拽到文件夹上 - 使用本地处理
        targetDir = targetEntry.directoryHandle
        console.log('FolderList: 拖拽到文件夹上，使用本地处理', {
          targetFolder: targetEntry.name,
          sourceWindowId: dragData.sourceWindowId,
          currentWindowId: windowId
        })
        e.stopPropagation() // 阻止事件冒泡到窗口
        
        // 检查源文件夹和目标文件夹是否相同
        if (dragData.sourceDir === targetDir) {
          console.log('源文件夹和目标文件夹相同，跳过移动操作')
          return
        }
        
        // 将 sourceDir 和 sourceWindowId 添加到 entry 对象中，以便 onDropFile 可以访问
        const entryWithSourceDir = {
          ...dragData.entry,
          sourceDir: dragData.sourceDir,
          sourceWindowId: dragData.sourceWindowId
        }
        console.log('FolderList: 调用 onDropFile', { fileName: entryWithSourceDir.name, targetDir: targetDir.name })
        await onDropFile(entryWithSourceDir, targetDir)
        console.log('FolderList: onDropFile 调用完成')
      } else {
        // 拖拽到窗口空白区域（当前目录）- 让事件冒泡到窗口处理
        // 不调用 stopPropagation，让事件冒泡到窗口的 onDrop
        console.log('FolderList: 拖拽到空白区域，让事件冒泡到窗口处理', {
          sourceWindowId: dragData.sourceWindowId,
          currentWindowId: windowId
        })
      }
    } catch (error) {
      console.error('移动文件失败:', error)
      alert('移动文件失败: ' + error)
    }
  }

  // 剪贴板操作函数
  const handleCopy = (entry: FsEntry) => {
    copy(entry, dir, windowId)
    setContextMenu(null)
  }

  const handleCut = (entry: FsEntry) => {
    cut(entry, dir, windowId)
    setContextMenu(null)
  }

  const handlePaste = async () => {
    if (!clipboard) return

    try {
      const { entry, operation, sourceDir } = clipboard
      
      // 检查源文件夹和目标文件夹是否相同
      if (sourceDir === dir) {
        console.log('源文件夹和目标文件夹相同，跳过操作')
        return
      }

      if (entry.kind === 'file' && entry.fileHandle) {
        await moveFileToDirectory(entry.fileHandle, sourceDir, dir)
        
        // 如果是剪切操作，清空剪贴板
        if (operation === 'cut') {
          clear()
        }
        
        // 刷新当前目录
        const refreshed = await readDirectoryEntries(dir, { includeImagesOnly: false })
        setEntries(refreshed)
        
        console.log(`粘贴文件成功: ${entry.name} (${operation})`)
      }
    } catch (error) {
      console.error('粘贴文件失败:', error)
      alert('粘贴文件失败: ' + error)
    }
  }

  useEffect(() => {
    // initial refresh when mounted
    if (entries.length === 0) {
      setLoading(true)
      readDirectoryEntries(dir, { includeImagesOnly: false }).then(setEntries).finally(() => setLoading(false))
    }
  }, [dir])

  const filtered = useMemo(() => {
    const raw = query.trim()
    if (!raw) return entries
    // 解析：以空格/逗号分隔；前缀 # 表示标签匹配，否则文件名包含
    const tokens = raw.split(/[\s,]+/).map(t => t.trim()).filter(Boolean)
    const nameTokens = tokens.filter(t => !t.startsWith('#')).map(t => t.toLowerCase())
    const tagTokens = tokens.filter(t => t.startsWith('#')).map(t => t.slice(1).toLowerCase())
    return entries.filter(e => {
      const nameOk = nameTokens.length === 0 || nameTokens.some(t => e.name.toLowerCase().includes(t))
      const tags = (e.imageMeta?.tags ?? []).map(t => t.toLowerCase())
      const tagOk = tagTokens.length === 0 || tagTokens.every(t => tags.includes(t))
      return nameOk && tagOk
    })
  }, [entries, query])

  const images = useMemo(() => filtered.filter(e => e.kind === 'file'), [filtered])

  if (loading) return <p>读取中...</p>

  const handleContextMenu = (e: React.MouseEvent, entry?: FsEntry) => {
    e.preventDefault()
    e.stopPropagation() // 阻止事件冒泡
    // 使用特殊值来区分空白区域右键和文件右键
    setContextMenu({ x: e.clientX, y: e.clientY, entry: entry === undefined ? 'EMPTY_AREA' : entry })
  }

  const closeContextMenu = () => setContextMenu(null)

  useEffect(() => {
    if (!contextMenu) return
    const handler = () => closeContextMenu()
    window.addEventListener('click', handler)
    return () => window.removeEventListener('click', handler)
  }, [contextMenu])

  if (viewMode === 'details') {
    return (
      <>
        <div 
          style={{ display: 'grid', gridTemplateColumns: '1fr 120px 120px', gap: 8 }}
          onDragOver={(event) => handleDragOver(event)}
          onDragLeave={handleDragLeave}
          onDrop={(event) => handleDrop(event)}
          onContextMenu={(event) => handleContextMenu(event)}
        >
          {filtered.map((e) => (
            <div key={e.name} style={{ display: 'contents' }}>
              <div
                onClick={() => onSelect(e)}
                onDoubleClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  if (e.kind === 'file') {
                    const index = images.findIndex(img => img.name === e.name)
                    if (index >= 0) {
                      onOpenImage(e, index, images)
                    }
                  } else if (e.kind === 'directory') {
                    onOpenFolder(e)
                  }
                }}
                onContextMenu={(event) => handleContextMenu(event, e)}
                draggable={e.kind === 'file'}
                onDragStart={(event) => handleDragStart(event, e)}
                onDragEnd={handleDragEnd}
                onDragOver={(event) => handleDragOver(event, e)}
                onDragLeave={handleDragLeave}
                onDrop={(event) => handleDrop(event, e)}
                style={{ 
                  cursor: 'pointer',
                  opacity: dragOverEntry === e ? 0.7 : 1,
                  backgroundColor: dragOverEntry === e ? '#e3f2fd' : 'transparent'
                }}
              >
                {e.kind === 'directory' ? '📁' : '🖼️'} {formatDisplayName(e.name)}
              </div>
              <div>{e.kind === 'file' ? (e.size ?? '') : ''}</div>
              <div>{e.kind === 'file' ? (e.imageMeta?.width && e.imageMeta?.height ? `${e.imageMeta.width}×${e.imageMeta.height}` : '') : ''}</div>
            </div>
          ))}
        </div>
        {contextMenu && (
          <div
            style={{
              position: 'fixed',
              left: contextMenu.x,
              top: contextMenu.y,
              background: '#fff',
              border: '1px solid #ddd',
              borderRadius: 4,
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              zIndex: 10000,
              minWidth: 120,
              pointerEvents: 'auto'
            }}
            onClick={closeContextMenu}
          >
            {contextMenu.entry === 'EMPTY_AREA' ? (
              // 空白区域右键菜单
              <div
                style={{ 
                  padding: '8px 12px', 
                  cursor: canPaste() ? 'pointer' : 'default',
                  color: canPaste() ? 'inherit' : '#999'
                }}
                onClick={canPaste() ? handlePaste : undefined}
              >
                粘贴
              </div>
            ) : contextMenu.entry && typeof contextMenu.entry !== 'string' && contextMenu.entry.kind === 'directory' ? (
              <>
                <div
                  style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                  onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenFolder(contextMenu.entry)}
                >
                  打开
                </div>
                <div
                  style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                  onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenFolderInNewWindow(contextMenu.entry)}
                >
                  在新窗口打开
                </div>
                {canPaste() && (
                  <div
                    style={{ 
                      padding: '8px 12px', 
                      cursor: 'pointer',
                      color: '#666'
                    }}
                    onClick={handlePaste}
                  >
                    ─────────────
                  </div>
                )}
                {canPaste() && (
                  <div
                    style={{ 
                      padding: '8px 12px', 
                      cursor: 'pointer'
                    }}
                    onClick={handlePaste}
                  >
                    粘贴
                  </div>
                )}
              </>
            ) : (
              <>
                <div
                  style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                  onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && handleCopy(contextMenu.entry)}
                >
                  复制
                </div>
                <div
                  style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                  onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && handleCut(contextMenu.entry)}
                >
                  剪切
                </div>
                <div
                  style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                  onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenImage(contextMenu.entry, filtered.findIndex(item => item === contextMenu.entry), filtered)}
                >
                  打开
                </div>
                {canPaste() && (
                  <div
                    style={{ 
                      padding: '8px 12px', 
                      cursor: 'pointer',
                      color: '#666'
                    }}
                    onClick={handlePaste}
                  >
                    ─────────────
                  </div>
                )}
                {canPaste() && (
                  <div
                    style={{ 
                      padding: '8px 12px', 
                      cursor: 'pointer'
                    }}
                    onClick={handlePaste}
                  >
                    粘贴
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </>
    )
  }

  // thumbnails
  const cellMin = Math.max(thumbSize, 100)
  const imgH = Math.max(Math.round(thumbSize), 80)
  return (
    <>
      <div 
        style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${cellMin}px, 1fr))`, gap: fileSpacing }}
        onDragOver={(event) => handleDragOver(event)}
        onDragLeave={handleDragLeave}
        onDrop={(event) => handleDrop(event)}
        onContextMenu={(event) => handleContextMenu(event)}
      >
        {filtered.map((e) => (
          <div key={e.name} 
            style={{ 
              border: '1px solid #ddd', 
              padding: 8, 
              borderRadius: 6, 
              cursor: 'pointer',
              opacity: dragOverEntry === e ? 0.7 : 1,
              backgroundColor: dragOverEntry === e ? '#e3f2fd' : 'transparent'
            }}
            draggable={e.kind === 'file'}
            onDragStart={(event) => handleDragStart(event, e)}
            onDragEnd={handleDragEnd}
            onDragOver={(event) => handleDragOver(event, e)}
            onDragLeave={handleDragLeave}
            onDrop={(event) => handleDrop(event, e)}
            onClick={() => onSelect(e)}
            onDoubleClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              if (e.kind === 'file') {
                const index = images.findIndex(img => img.name === e.name)
                if (index >= 0) {
                  onOpenImage(e, index, images)
                }
              } else if (e.kind === 'directory') {
                onOpenFolder(e)
              }
            }}
            onContextMenu={(event) => handleContextMenu(event, e)}>
            {e.kind === 'directory' ? (
              <div style={{ fontSize: 48, textAlign: 'center' }}>📁</div>
            ) : (
              <LazyImage fileHandle={e.fileHandle!} alt={e.name} style={{ width: '100%', height: imgH, objectFit: 'cover', display: 'block' }} />
            )}
            <div style={{ marginTop: 6, fontSize: 12, wordBreak: 'break-all' }}>{formatDisplayName(e.name)}</div>
          </div>
        ))}
      </div>
      {contextMenu && (
        <div
          style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            background: '#fff',
            border: '1px solid #ddd',
            borderRadius: 4,
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            zIndex: 10000,
            minWidth: 120,
            pointerEvents: 'auto'
          }}
          onClick={closeContextMenu}
        >
          {contextMenu.entry === 'EMPTY_AREA' ? (
            // 空白区域右键菜单
            <>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => showDialog({
                  title: '新建文件夹',
                  label: '文件夹名称',
                  placeholder: '输入文件夹名称',
                  initialValue: '新建文件夹',
                  action: 'createFolder'
                })}
              >
                新建文件夹
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => showDialog({
                  title: '新建文本文件',
                  label: '文件名',
                  placeholder: '输入文件名（包含扩展名）',
                  initialValue: '新建文件.txt',
                  action: 'createFile'
                })}
              >
                新建文本文件
              </div>
              {canPaste() && (
                <div
                  style={{ 
                    padding: '8px 12px', 
                    cursor: 'pointer',
                    color: '#666'
                  }}
                  onClick={handlePaste}
                >
                  粘贴
                </div>
              )}
            </>
          ) : contextMenu.entry && typeof contextMenu.entry !== 'string' && contextMenu.entry.kind === 'directory' ? (
            <>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenFolder(contextMenu.entry)}
              >
                打开
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenFolderInNewWindow(contextMenu.entry)}
              >
                在新窗口打开
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => {
                  const entry = contextMenu.entry && typeof contextMenu.entry !== 'string' ? contextMenu.entry : null
                  if (entry) {
                    showDialog({
                      title: '重命名文件夹',
                      label: '新文件夹名称',
                      placeholder: '输入新名称',
                      initialValue: entry.name,
                      action: 'rename',
                      entry: entry
                    })
                  }
                }}
              >
                重命名
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => {
                  const entry = contextMenu.entry && typeof contextMenu.entry !== 'string' ? contextMenu.entry : null
                  if (entry && confirm(`确定要删除文件夹 "${entry.name}" 吗？`)) {
                    handleDelete(entry)
                  }
                }}
              >
                删除
              </div>
              {canPaste() && (
                <div
                  style={{ 
                    padding: '8px 12px', 
                    cursor: 'pointer',
                    color: '#666'
                  }}
                  onClick={handlePaste}
                >
                  ─────────────
                </div>
              )}
              {canPaste() && (
                <div
                  style={{ 
                    padding: '8px 12px', 
                    cursor: 'pointer'
                  }}
                  onClick={handlePaste}
                >
                  粘贴
                </div>
              )}
            </>
          ) : (
            <>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && handleCopy(contextMenu.entry)}
              >
                复制
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && handleCut(contextMenu.entry)}
              >
                剪切
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => {
                  const entry = contextMenu.entry && typeof contextMenu.entry !== 'string' ? contextMenu.entry : null
                  if (entry) {
                    showDialog({
                      title: '重命名文件',
                      label: '新文件名',
                      placeholder: '输入新名称',
                      initialValue: entry.name,
                      action: 'rename',
                      entry: entry
                    })
                  }
                }}
              >
                重命名
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => {
                  const entry = contextMenu.entry && typeof contextMenu.entry !== 'string' ? contextMenu.entry : null
                  if (entry && confirm(`确定要删除文件 "${entry.name}" 吗？`)) {
                    handleDelete(entry)
                  }
                }}
              >
                删除
              </div>
              <div
                style={{ padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                onClick={() => contextMenu.entry && typeof contextMenu.entry !== 'string' && onOpenImage(contextMenu.entry, filtered.findIndex(item => item === contextMenu.entry), filtered)}
              >
                打开
              </div>
              {canPaste() && (
                <div
                  style={{ 
                    padding: '8px 12px', 
                    cursor: 'pointer',
                    color: '#666'
                  }}
                  onClick={handlePaste}
                >
                  ─────────────
                </div>
              )}
              {canPaste() && (
                <div
                  style={{ 
                    padding: '8px 12px', 
                    cursor: 'pointer'
                  }}
                  onClick={handlePaste}
                >
                  粘贴
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 输入对话框 */}
      <InputDialog
        isOpen={showInputDialog}
        title={inputDialogConfig?.title || ''}
        label={inputDialogConfig?.label || ''}
        placeholder={inputDialogConfig?.placeholder || ''}
        initialValue={inputDialogConfig?.initialValue || ''}
        onConfirm={handleInputConfirm}
        onCancel={() => {
          setShowInputDialog(false)
          setInputDialogConfig(null)
        }}
      />
    </>
  )

  // 处理输入对话框确认
  function handleInputConfirm(value: string) {
    if (!inputDialogConfig) return

    const performAction = async () => {
      try {
        switch (inputDialogConfig.action) {
          case 'createFolder':
            await createFolder(dir, value)
            break
          case 'createFile':
            await createTextFile(dir, value)
            break
          case 'rename':
            if (inputDialogConfig.entry) {
              await renameEntry(inputDialogConfig.entry, dir, value)
            }
            break
        }
        
        // 刷新当前目录
        const refreshed = await readDirectoryEntries(dir, { includeImagesOnly: false })
        setEntries(refreshed)
      } catch (error) {
        console.error('操作失败:', error)
        alert(`操作失败: ${error instanceof Error ? error.message : '未知错误'}`)
      } finally {
        setShowInputDialog(false)
        setInputDialogConfig(null)
      }
    }

    performAction()
  }

  // 显示输入对话框
  function showDialog(config: typeof inputDialogConfig) {
    setInputDialogConfig(config)
    setShowInputDialog(true)
  }

  // 删除文件/文件夹（移至回收站）
  function handleDelete(entry: FsEntry) {
    if (!entry.fileHandle && !entry.directoryHandle) return

    const performDelete = async () => {
      try {
        if (entry.kind === 'file' && entry.fileHandle) {
          await moveToRecycleBin(dir, entry.fileHandle)
          console.log(`文件已移至回收站: ${entry.name}`)
        } else if (entry.kind === 'directory' && entry.directoryHandle) {
          await moveFolderToRecycleBin(dir, entry.directoryHandle)
          console.log(`文件夹已移至回收站: ${entry.name}`)
        }
        
        // 刷新当前目录
        const refreshed = await readDirectoryEntries(dir, { includeImagesOnly: false })
        setEntries(refreshed)
      } catch (error) {
        console.error('删除失败:', error)
        alert(`删除失败: ${error instanceof Error ? error.message : '未知错误'}`)
      }
    }

    performDelete()
  }
}