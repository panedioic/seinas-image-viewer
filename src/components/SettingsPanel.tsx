import { useState, useCallback } from 'react'

export type FolderSettings = {
  thumbnailSize: number
  fileNameLength: number
  fileSpacing: number
  defaultPreviewWidth: number
}

type Props = {
  settings: FolderSettings
  onSettingsChange: (settings: FolderSettings) => void
  onClose: () => void
}

export default function SettingsPanel({ settings, onSettingsChange, onClose }: Props) {
  const [localSettings, setLocalSettings] = useState<FolderSettings>(settings)

  const handleSave = useCallback(() => {
    onSettingsChange(localSettings)
    onClose()
  }, [localSettings, onSettingsChange, onClose])


  return (
    <div style={{
      padding: 20,
      height: '100%',
      overflow: 'auto',
      background: '#f5f5f5'
    }}>
      <div style={{
        background: 'white',
        padding: 20,
        borderRadius: 8,
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
      }}>
        <h2 style={{ margin: '0 0 20px 0', fontSize: 18, fontWeight: 600 }}>文件夹设置</h2>
        
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
              缩略图大小: {localSettings.thumbnailSize}px
            </label>
            <input
              type="range"
              min="40"
              max="200"
              step="10"
              value={localSettings.thumbnailSize}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, thumbnailSize: parseInt(e.target.value) }))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#666', marginTop: 4 }}>
              <span>40px</span>
              <span>200px</span>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
              文件名显示长度: {localSettings.fileNameLength} 字符
            </label>
            <input
              type="range"
              min="10"
              max="50"
              step="5"
              value={localSettings.fileNameLength}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, fileNameLength: parseInt(e.target.value) }))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#666', marginTop: 4 }}>
              <span>10</span>
              <span>50</span>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
              文件间距: {localSettings.fileSpacing}px
            </label>
            <input
              type="range"
              min="2"
              max="20"
              step="2"
              value={localSettings.fileSpacing}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, fileSpacing: parseInt(e.target.value) }))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#666', marginTop: 4 }}>
              <span>2px</span>
              <span>20px</span>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 8, fontWeight: 500 }}>
              默认预览区域宽度: {localSettings.defaultPreviewWidth}px
            </label>
            <input
              type="range"
              min="200"
              max="600"
              step="20"
              value={localSettings.defaultPreviewWidth}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, defaultPreviewWidth: parseInt(e.target.value) }))}
              style={{ width: '100%' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#666', marginTop: 4 }}>
              <span>200px</span>
              <span>600px</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 24, justifyContent: 'flex-end' }}>
          <button onClick={handleSave} style={{ padding: '8px 16px', border: 'none', background: '#007acc', color: 'white', borderRadius: 4 }}>
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
