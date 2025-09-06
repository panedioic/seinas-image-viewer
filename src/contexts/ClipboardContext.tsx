import React, { createContext, useContext, useState, useCallback } from 'react'

export interface ClipboardItem {
  entry: any // FsEntry
  operation: 'copy' | 'cut'
  sourceDir: FileSystemDirectoryHandle
  sourceWindowId: string
}

interface ClipboardContextType {
  clipboard: ClipboardItem | null
  copy: (entry: any, sourceDir: FileSystemDirectoryHandle, sourceWindowId: string) => void
  cut: (entry: any, sourceDir: FileSystemDirectoryHandle, sourceWindowId: string) => void
  clear: () => void
  canPaste: () => boolean
}

const ClipboardContext = createContext<ClipboardContextType | undefined>(undefined)

export function ClipboardProvider({ children }: { children: React.ReactNode }) {
  const [clipboard, setClipboard] = useState<ClipboardItem | null>(null)

  const copy = useCallback((entry: any, sourceDir: FileSystemDirectoryHandle, sourceWindowId: string) => {
    setClipboard({
      entry,
      operation: 'copy',
      sourceDir,
      sourceWindowId
    })
    console.log('Clipboard: 复制文件', { fileName: entry.name, operation: 'copy' })
  }, [])

  const cut = useCallback((entry: any, sourceDir: FileSystemDirectoryHandle, sourceWindowId: string) => {
    setClipboard({
      entry,
      operation: 'cut',
      sourceDir,
      sourceWindowId
    })
    console.log('Clipboard: 剪切文件', { fileName: entry.name, operation: 'cut' })
  }, [])

  const clear = useCallback(() => {
    setClipboard(null)
    console.log('Clipboard: 清空剪贴板')
  }, [])

  const canPaste = useCallback(() => {
    return clipboard !== null
  }, [clipboard])

  return (
    <ClipboardContext.Provider value={{ clipboard, copy, cut, clear, canPaste }}>
      {children}
    </ClipboardContext.Provider>
  )
}

export function useClipboard() {
  const context = useContext(ClipboardContext)
  if (context === undefined) {
    throw new Error('useClipboard must be used within a ClipboardProvider')
  }
  return context
}
