import { useCallback, useState } from 'react'
import './App.css'
import { pickDirectory, readDirectoryEntries, type DirectoryHandle, isFileSystemAccessAvailable, moveToRecycleBin, readFileBasicInfo, moveFileToDirectory } from './features/fs'
import WindowManager, { type WindowDescriptor } from './components/WindowManager'
import FolderWindow from './components/FolderWindow'
import ImageWindow from './components/ImageWindow'
import SettingsWindow from './components/SettingsWindow'
import WebDAVDialog, { type WebDAVConfig } from './components/WebDAVDialog'
import { DragProvider } from './contexts/DragContext'
import { ClipboardProvider } from './contexts/ClipboardContext'

function App() {
  const [root, setRoot] = useState<DirectoryHandle | null>(null)
  const [wins, setWins] = useState<WindowDescriptor[]>([])
  const [showWebDAVDialog, setShowWebDAVDialog] = useState(false)

  const createFolderWindow = useCallback((dir: DirectoryHandle, entries: any[], windowId: string = 'folder-1', onWindowDropFile?: (file: any, targetDir: any) => Promise<void>) => {
    return (
      <FolderWindow
        dir={dir}
        entries={entries}
        setEntries={(e, currentDir) => {
          setWins(prev => prev.map(w => w.id === windowId ? { ...w, content: createFolderWindow(currentDir || dir, e, windowId) } : w))
        }}
        viewMode={'thumbnails'}
        query={''}
        onOpenImage={(entry, index, images) => {
          const imageWindowId = `image-${Date.now()}`
          setWins(prev => ([...prev, { id: imageWindowId, title: entry.name, state: 'normal', x: 120, y: 120, width: 800, height: 520, content: (
            <ImageWindow
              images={images}
              startIndex={index}
              onClose={() => setWins(prev2 => prev2.filter(w => w.id !== imageWindowId))}
              onDelete={async (current) => {
                if (!root || current.kind !== 'file' || !current.fileHandle) return
                await moveToRecycleBin(root, current.fileHandle)
                const refreshed = await readDirectoryEntries(root, { includeImagesOnly: true })
                setWins(pp => pp.map(ww => ww.id === windowId ? { ...ww, content: createFolderWindow(dir, refreshed, windowId) } : ww))
              }}
              windowId={imageWindowId}
              title={entry.name}
            />
          ) }]))
        }}
        onSelect={() => {}}
        onOpenFolderInNewWindow={(entry) => {
          if (entry.kind !== 'directory' || !entry.directoryHandle) return
          onOpenFolderInNewWindow(entry.directoryHandle)
        }}
        onRegisterSettingsButton={(buttonCreator) => {
          setWins(prev => prev.map(w => w.id === windowId ? { ...w, headerButtons: buttonCreator() } : w))
        }}
        onOpenSettingsWindow={onOpenSettingsWindow}
        windowId={windowId}
        onWindowDropFile={onWindowDropFile}
      />
    )
  }, [root])

  const onOpenFolderInNewWindow = useCallback(async (dir: DirectoryHandle) => {
    const entries = await readDirectoryEntries(dir, { includeImagesOnly: false })
    const withBasic = await Promise.all(entries.map(async (e) => {
      if (e.kind === 'file' && e.fileHandle) {
        const base = await readFileBasicInfo(e.fileHandle)
        return { ...e, ...base }
      }
      return e
    }))
    const newWindowId = `folder-${Date.now()}`
    setWins(prev => [...prev, { 
      id: newWindowId, 
      title: dir.name, 
      state: 'normal', 
      x: 100 + (prev.length * 20), 
      y: 100 + (prev.length * 20), 
      width: 900, 
      height: 560, 
      headerDense: true, 
      content: createFolderWindow(dir, withBasic, newWindowId, async (file: any, targetDir: any) => {
        if (!file || file.kind !== 'file' || !file.fileHandle) return
        
        const sourceDir = file.sourceDir
        const finalTargetDir = targetDir || dir
        const sourceWindowId = file.sourceWindowId
        
        console.log('新文件夹窗口拖拽文件信息:', {
          fileName: file.name,
          sourceDir: sourceDir,
          targetDir: finalTargetDir,
          sourceWindowId: sourceWindowId,
          hasFileHandle: !!file.fileHandle
        })
        
        // 检查源文件夹和目标文件夹是否相同
        if (sourceDir === finalTargetDir) {
          console.log('源文件夹和目标文件夹相同，跳过移动操作')
          return
        }
        
        if (!sourceDir) {
          console.error('源文件夹为空，无法移动文件')
          return
        }
        
        try {
          await moveFileToDirectory(file.fileHandle, sourceDir, finalTargetDir)
          
          // 刷新目标窗口的原始目录（而不是目标文件夹）
          const targetWindowRefreshed = await readDirectoryEntries(dir, { includeImagesOnly: false })
          const targetWindowWithBasic = await Promise.all(targetWindowRefreshed.map(async (e) => {
            if (e.kind === 'file' && e.fileHandle) {
              const info = await readFileBasicInfo(e.fileHandle)
              return { ...e, ...info }
            }
            return e
          }))
          
          // 刷新源窗口 - 重新读取源目录内容
          const sourceRefreshed = await readDirectoryEntries(sourceDir, { includeImagesOnly: false })
          const sourceWithBasic = await Promise.all(sourceRefreshed.map(async (e) => {
            if (e.kind === 'file' && e.fileHandle) {
              const info = await readFileBasicInfo(e.fileHandle)
              return { ...e, ...info }
            }
            return e
          }))
          
          // 刷新所有窗口，确保源窗口和目标窗口都更新
          console.log('准备刷新窗口:', { newWindowId, sourceWindowId })
          setWins(prev => {
            const updated = prev.map(w => {
              if (w.id === newWindowId) {
                console.log('刷新目标窗口:', newWindowId, '目录:', dir.name, '文件数量:', targetWindowWithBasic.length)
                // 刷新当前新窗口 - 保持原来的目录，只更新内容
                return { ...w, content: createFolderWindow(dir, targetWindowWithBasic, newWindowId) }
              } else if (w.id === sourceWindowId) {
                console.log('刷新源窗口:', sourceWindowId)
                // 刷新源窗口 - 保持原来的目录，只更新内容
                return { ...w, content: createFolderWindow(sourceDir, sourceWithBasic, w.id, undefined) }
              }
              return w
            })
            console.log('窗口刷新完成，当前窗口列表:', updated.map(w => ({ id: w.id, title: w.title })))
            return updated
          })
        } catch (error) {
          console.error('移动文件失败:', error)
          throw error
        }
      })
    }])
  }, [createFolderWindow])

  const onOpenSettingsWindow = useCallback((settings: any, onSettingsChange: any) => {
    setWins(prev => ([...prev, { 
      id: `settings-${Date.now()}`, 
      title: '设置', 
      state: 'normal', 
      x: 200, 
      y: 150, 
      width: 400, 
      height: 500, 
      content: (
        <SettingsWindow
          settings={settings}
          onSettingsChange={onSettingsChange}
          onClose={() => setWins(prev2 => prev2.slice(0, -1))}
        />
      )
    }]))
  }, [])

  const onOpenFolder = useCallback(async (dir: DirectoryHandle) => {
    const entries = await readDirectoryEntries(dir, { includeImagesOnly: false })
    const withBasic = await Promise.all(entries.map(async (e) => {
      if (e.kind === 'file' && e.fileHandle) {
        const base = await readFileBasicInfo(e.fileHandle)
        return { ...e, ...base }
      }
      return e
    }))
    setWins([{ 
      id: 'folder-1', 
      title: '文件夹', 
      state: 'normal', 
      x: 80, 
      y: 80, 
      width: 900, 
      height: 560, 
      headerDense: true, 
      content: createFolderWindow(dir, withBasic, 'folder-1', async (file: any, targetDir: any) => {
        if (!file || file.kind !== 'file' || !file.fileHandle) return
        
        const sourceDir = file.sourceDir
        const finalTargetDir = targetDir || dir
        const sourceWindowId = file.sourceWindowId
        
        console.log('主文件夹窗口拖拽文件信息:', {
          fileName: file.name,
          sourceDir: sourceDir,
          targetDir: finalTargetDir,
          sourceWindowId: sourceWindowId,
          hasFileHandle: !!file.fileHandle
        })
        
        // 检查源文件夹和目标文件夹是否相同
        if (sourceDir === finalTargetDir) {
          console.log('源文件夹和目标文件夹相同，跳过移动操作')
          return
        }
        
        if (!sourceDir) {
          console.error('源文件夹为空，无法移动文件')
          return
        }
        
        try {
          await moveFileToDirectory(file.fileHandle, sourceDir, finalTargetDir)
          
          // 刷新目标窗口的原始目录（而不是目标文件夹）
          const targetWindowRefreshed = await readDirectoryEntries(dir, { includeImagesOnly: false })
          const targetWindowWithBasic = await Promise.all(targetWindowRefreshed.map(async (e) => {
            if (e.kind === 'file' && e.fileHandle) {
              const info = await readFileBasicInfo(e.fileHandle)
              return { ...e, ...info }
            }
            return e
          }))
          
          // 刷新源窗口 - 重新读取源目录内容
          const sourceRefreshed = await readDirectoryEntries(sourceDir, { includeImagesOnly: false })
          const sourceWithBasic = await Promise.all(sourceRefreshed.map(async (e) => {
            if (e.kind === 'file' && e.fileHandle) {
              const info = await readFileBasicInfo(e.fileHandle)
              return { ...e, ...info }
            }
            return e
          }))
          
          // 刷新所有窗口，确保源窗口和目标窗口都更新
          console.log('准备刷新窗口（主窗口）:', { sourceWindowId })
          setWins(prev => {
            const updated = prev.map(w => {
              if (w.id === 'folder-1') {
                console.log('刷新主窗口')
                // 刷新主窗口 - 保持原来的目录，只更新内容
                return { ...w, content: createFolderWindow(dir, targetWindowWithBasic, 'folder-1', undefined) }
              } else if (w.id === sourceWindowId) {
                console.log('刷新源窗口:', sourceWindowId)
                // 刷新源窗口 - 保持原来的目录，只更新内容
                return { ...w, content: createFolderWindow(sourceDir, sourceWithBasic, w.id, undefined) }
              }
              return w
            })
            console.log('窗口刷新完成（主窗口），当前窗口列表:', updated.map(w => ({ id: w.id, title: w.title })))
            return updated
          })
        } catch (error) {
          console.error('移动文件失败:', error)
          throw error
        }
      })
    }])
  }, [createFolderWindow])

  // WebDAV 连接处理
  const handleWebDAVConnect = (config: WebDAVConfig) => {
    console.log('WebDAV 配置:', config)
    
    // 显示"敬请期待"提示
    alert('敬请期待')
    
    // 关闭对话框
    setShowWebDAVDialog(false)
    
    // TODO: 在这里添加 WebDAV 连接逻辑
    // 例如：connectToWebDAV(config).then(...)
  }

  if (!isFileSystemAccessAvailable()) {
  return (
      <div style={{ padding: 20, textAlign: 'center' }}>
        <h1>文件系统访问 API 不支持</h1>
        <p>请使用支持 File System Access API 的浏览器（如 Chrome 86+）</p>
      </div>
    )
  }

  if (!root) {
    return (
      <div style={{ padding: 20, textAlign: 'center' }}>
        <h1>Seina 图片查看器</h1>
        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginTop: '20px' }}>
          <button 
            onClick={async () => {
              const dir = await pickDirectory()
              if (dir) {
                setRoot(dir)
                await onOpenFolder(dir)
              }
            }}
            style={{
              padding: '12px 24px',
              fontSize: '16px',
              background: '#007acc',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
          >
            📁 打开文件夹
          </button>
          
          <button 
            onClick={() => setShowWebDAVDialog(true)}
            style={{
              padding: '12px 24px',
              fontSize: '16px',
              background: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              cursor: 'pointer'
            }}
          >
            🌐 WebDAV
          </button>
        </div>
        
        <WebDAVDialog 
          isOpen={showWebDAVDialog}
          onClose={() => setShowWebDAVDialog(false)}
          onConfirm={handleWebDAVConnect}
        />
      </div>
    )
  }

  return (
    <ClipboardProvider>
      <DragProvider>
        <div style={{ height: '100vh', overflow: 'hidden' }}>
          <WindowManager 
            windows={wins} 
            onChange={setWins}
            onOpenFolder={async () => {
              const dir = await pickDirectory()
              if (dir) {
                setRoot(dir)
                await onOpenFolder(dir)
              }
            }}
            onOpenWebDAV={() => setShowWebDAVDialog(true)}
          />
          
          <WebDAVDialog 
            isOpen={showWebDAVDialog}
            onClose={() => setShowWebDAVDialog(false)}
            onConfirm={handleWebDAVConnect}
          />
        </div>
      </DragProvider>
    </ClipboardProvider>
  )
}

export default App