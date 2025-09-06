import { createContext, useContext, useState, type ReactNode } from 'react'
import { type FsEntry } from '../features/fs'

export interface DragData {
  entry: FsEntry
  sourceWindowId: string
  sourceDir: any
}

interface DragContextType {
  dragData: DragData | null
  setDragData: (data: DragData | null) => void
  isDragging: boolean
  setIsDragging: (dragging: boolean) => void
}

const DragContext = createContext<DragContextType | undefined>(undefined)

export function DragProvider({ children }: { children: ReactNode }) {
  const [dragData, setDragData] = useState<DragData | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  return (
    <DragContext.Provider value={{ dragData, setDragData, isDragging, setIsDragging }}>
      {children}
    </DragContext.Provider>
  )
}

export function useDrag() {
  const context = useContext(DragContext)
  if (context === undefined) {
    throw new Error('useDrag must be used within a DragProvider')
  }
  return context
}
