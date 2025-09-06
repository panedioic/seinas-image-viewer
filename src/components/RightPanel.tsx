import { useEffect, useMemo, useRef, useState } from 'react'
import { type FsEntry, getObjectUrl, writeImageMeta } from '../features/fs'

type Props = {
  selected: FsEntry | null
}

export default function RightPanel({ selected }: Props) {
  const [metaUrl, setMetaUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const [wrapWidth, setWrapWidth] = useState<number>(320)
  
  // 编辑状态
  const [isEditing, setIsEditing] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editComment, setEditComment] = useState('')
  const [editTags, setEditTags] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!wrapRef.current) return
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        const w = Math.round(entry.contentRect.width)
        setWrapWidth(w)
      }
    })
    ro.observe(wrapRef.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let revoke: string | null = null
    let canceled = false
    async function load() {
      setError(null)
      setLoading(true)
      try {
        if (selected?.kind === 'file' && selected.fileHandle) {
          const url = await getObjectUrl(selected.fileHandle)
          revoke = url
          if (!canceled) setMetaUrl(url)
        } else {
          setMetaUrl(null)
        }
      } catch (e: any) {
        setError(e?.message ?? '加载失败')
      } finally {
        setLoading(false)
      }
    }
    load()
    return () => {
      canceled = true
      if (revoke) URL.revokeObjectURL(revoke)
    }
  }, [selected?.name])

  // 当选择文件改变时，重置编辑状态
  useEffect(() => {
    if (selected?.imageMeta) {
      setEditTitle(selected.imageMeta.title || '')
      setEditComment(selected.imageMeta.comment || '')
      setEditTags(selected.imageMeta.tags?.join(', ') || '')
    }
    setIsEditing(false)
  }, [selected])

  // 保存编辑的元数据
  const handleSave = async () => {
    if (!selected?.fileHandle || selected?.kind !== 'file') return
    
    setSaving(true)
    try {
      const tags = editTags.split(',').map(tag => tag.trim()).filter(Boolean)
      const newMeta = {
        title: editTitle.trim() || undefined,
        comment: editComment.trim() || undefined,
        tags: tags.length > 0 ? tags : undefined,
        width: selected.imageMeta?.width,
        height: selected.imageMeta?.height,
      }
      
      await writeImageMeta(selected.fileHandle, newMeta)
      
      // 更新本地状态
      selected.imageMeta = { ...selected.imageMeta, ...newMeta }
      setIsEditing(false)
      
      console.log('元数据保存成功')
    } catch (error) {
      console.error('保存元数据失败:', error)
      setError('保存失败: ' + (error as Error).message)
    } finally {
      setSaving(false)
    }
  }

  // 取消编辑
  const handleCancel = () => {
    if (selected?.imageMeta) {
      setEditTitle(selected.imageMeta.title || '')
      setEditComment(selected.imageMeta.comment || '')
      setEditTags(selected.imageMeta.tags?.join(', ') || '')
    }
    setIsEditing(false)
  }

  const info = (
    <div style={{ fontSize: 12, color: '#555', lineHeight: 1.6 }}>
      <div style={{ wordBreak: 'break-word', whiteSpace: 'normal' }}>名称：{selected?.name ?? '-'}</div>
      {selected?.kind === 'file' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: wrapWidth > 360 ? '88px 1fr' : '1fr',
            rowGap: 6,
            columnGap: 8,
            alignItems: 'start',
          }}
        >
          <div>大小：</div><div style={{ wordBreak: 'break-word' }}>{selected?.size ?? '-'}</div>
          <div>类型：</div><div style={{ wordBreak: 'break-word' }}>{selected?.type ?? '-'}</div>
          <div>尺寸：</div><div>{selected?.imageMeta?.width && selected?.imageMeta?.height ? `${selected.imageMeta.width}×${selected.imageMeta.height}` : '-'}</div>
          
          {/* 标题 */}
          <div>标题：</div>
          <div style={{ wordBreak: 'break-word' }}>
            {isEditing ? (
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                style={{ width: '100%', padding: '2px 4px', fontSize: 12, border: '1px solid #ccc', borderRadius: 2 }}
                placeholder="输入标题..."
              />
            ) : (
              selected?.imageMeta?.title || '-'
            )}
          </div>
          
          {/* 备注 */}
          <div>备注：</div>
          <div style={{ wordBreak: 'break-word' }}>
            {isEditing ? (
              <textarea
                value={editComment}
                onChange={(e) => setEditComment(e.target.value)}
                style={{ width: '100%', padding: '2px 4px', fontSize: 12, border: '1px solid #ccc', borderRadius: 2, minHeight: 40, resize: 'vertical' }}
                placeholder="输入备注..."
              />
            ) : (
              selected?.imageMeta?.comment || '-'
            )}
          </div>
          
          {/* 标签 */}
          <div>标签：</div>
          <div style={{ wordBreak: 'break-word' }}>
            {isEditing ? (
              <input
                type="text"
                value={editTags}
                onChange={(e) => setEditTags(e.target.value)}
                style={{ width: '100%', padding: '2px 4px', fontSize: 12, border: '1px solid #ccc', borderRadius: 2 }}
                placeholder="输入标签，用逗号分隔..."
              />
            ) : (
              selected?.imageMeta?.tags?.join(', ') || '-'
            )}
          </div>
        </div>
      )}
    </div>
  )

  const previewHeight = useMemo(() => {
    // 根据面板宽度自适应预览高度：0.6 * 宽，在 160~420 间取值
    const h = Math.round(wrapWidth * 0.6)
    return Math.max(160, Math.min(420, h))
  }, [wrapWidth])

  return (
    <div ref={wrapRef} style={{ 
      width: '100%', 
      height: '100%',
      borderLeft: '1px solid #eee', 
      display: 'flex', 
      flexDirection: 'column',
      boxSizing: 'border-box' 
    }}>
      {/* 预览区域 - 固定高度 */}
      <div style={{ padding: '12px 12px 8px 12px', borderBottom: '1px solid #eee' }}>
        <h4 style={{ margin: '0 0 8px 0', fontSize: 14 }}>预览</h4>
        <div style={{ 
          width: '100%', 
          height: previewHeight, 
          background: '#fafafa', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          borderRadius: 4
        }}>
          {loading ? (
            <p style={{ margin: 0, color: '#666' }}>加载中...</p>
          ) : selected?.kind === 'file' && metaUrl ? (
            <img src={metaUrl} alt={selected.name} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block' }} />
          ) : (
            <p style={{ margin: 0, color: '#999' }}>选择图片查看预览</p>
          )}
        </div>
      </div>
      
      {/* 信息区域 - 可滚动 */}
      <div style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column',
        minHeight: 0 // 重要：允许 flex 子项收缩
      }}>
        <div style={{ 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'space-between', 
          padding: '8px 12px 4px 12px',
          borderBottom: '1px solid #f0f0f0'
        }}>
          <h4 style={{ margin: 0, fontSize: 14 }}>信息</h4>
          {selected?.kind === 'file' && (
            <div style={{ display: 'flex', gap: 4 }}>
              {!isEditing ? (
                <button
                  onClick={() => setIsEditing(true)}
                  style={{ 
                    padding: '2px 6px', 
                    fontSize: 11, 
                    border: '1px solid #ccc', 
                    borderRadius: 3, 
                    background: '#f9f9f9',
                    cursor: 'pointer'
                  }}
                >
                  编辑
                </button>
              ) : (
                <>
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    style={{ 
                      padding: '2px 6px', 
                      fontSize: 11, 
                      border: '1px solid #4CAF50', 
                      borderRadius: 3, 
                      background: '#4CAF50',
                      color: 'white',
                      cursor: saving ? 'not-allowed' : 'pointer',
                      opacity: saving ? 0.6 : 1
                    }}
                  >
                    {saving ? '保存中...' : '保存'}
                  </button>
                  <button
                    onClick={handleCancel}
                    disabled={saving}
                    style={{ 
                      padding: '2px 6px', 
                      fontSize: 11, 
                      border: '1px solid #ccc', 
                      borderRadius: 3, 
                      background: '#f9f9f9',
                      cursor: saving ? 'not-allowed' : 'pointer',
                      opacity: saving ? 0.6 : 1
                    }}
                  >
                    取消
                  </button>
                </>
              )}
            </div>
          )}
        </div>
        
        {/* 可滚动的信息内容 */}
        <div style={{ 
          flex: 1, 
          overflowY: 'auto', 
          padding: '8px 12px 12px 12px'
        }}>
          {error ? <p style={{ color: 'red', margin: 0 }}>{error}</p> : info}
        </div>
      </div>
    </div>
  )
}


