/* File System Access helpers */
export type DirectoryHandle = FileSystemDirectoryHandle;
export type FileHandle = FileSystemFileHandle;

export type ImageMeta = {
  title?: string;
  comment?: string;
  tags?: string[];
  width?: number;
  height?: number;
};

export type EntryKind = 'directory' | 'file';

export type FsEntry = {
  kind: EntryKind;
  name: string;
  directoryHandle?: DirectoryHandle;
  fileHandle?: FileHandle;
  size?: number;
  type?: string;
  lastModified?: number;
  imageMeta?: ImageMeta;
};

export function isFileSystemAccessAvailable(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';
}

export async function pickDirectory(): Promise<DirectoryHandle | null> {
  if (!isFileSystemAccessAvailable()) return null;
  try {
    const handle = await (window as any).showDirectoryPicker();
    return handle as DirectoryHandle;
  } catch (err) {
    return null;
  }
}

export type ReadDirOptions = {
  includeImagesOnly?: boolean;
  imageExtensions?: string[]; // e.g., ['.jpg','.jpeg','.png','.webp','.gif','.bmp']
};

const DEFAULT_IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff', '.avif'];

function hasImageExtension(name: string, exts: string[]): boolean {
  const lower = name.toLowerCase();
  return exts.some((e) => lower.endsWith(e));
}

export async function readDirectoryEntries(
  dir: DirectoryHandle,
  options?: ReadDirOptions,
): Promise<FsEntry[]> {
  const includeImagesOnly = options?.includeImagesOnly ?? false;
  const imageExtensions = options?.imageExtensions ?? DEFAULT_IMAGE_EXTS;

  const entries: FsEntry[] = [];
  // @ts-expect-error: for-await-of on directory handle iterator is supported in browsers implementing FSA
  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === 'directory') {
      entries.push({ kind: 'directory', name, directoryHandle: handle as DirectoryHandle });
    } else if (handle.kind === 'file') {
      if (includeImagesOnly && !hasImageExtension(name, imageExtensions)) continue;
      entries.push({ kind: 'file', name, fileHandle: handle as FileHandle });
    }
  }
  // Sort directories first then files, both alphabetically
  entries.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return entries;
}

export async function readFileBasicInfo(fileHandle: FileHandle): Promise<FsEntry> {
  const file = await fileHandle.getFile();
  const base: FsEntry = {
    kind: 'file',
    name: file.name,
    fileHandle,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
  };
  
  // 如果是图片文件，尝试读取元数据
  if (file.type.startsWith('image/')) {
    try {
      const imageMeta = await readImageMeta(fileHandle);
      if (imageMeta) {
        base.imageMeta = imageMeta;
      }
    } catch (error) {
      console.warn('读取图片元数据失败:', error);
    }
  }
  
  return base;
}

export async function readImageMeta(fileHandle: FileHandle): Promise<ImageMeta | undefined> {
  try {
    const file = await fileHandle.getFile();
    // Lazy import exifr only when needed
    const exifr: any = await import('exifr');
    const parsed = await exifr.parse(file).catch(() => undefined);
    let title: string | undefined;
    let comment: string | undefined;
    let tags: string[] | undefined;
    let width: number | undefined;
    let height: number | undefined;

    if (parsed) {
      title = parsed.ObjectName || parsed.ImageDescription || parsed.Title || parsed.XPTitle;
      comment = parsed.UserComment || parsed.Description || parsed.XPComment;
      width = parsed.ExifImageWidth || parsed.ImageWidth || parsed.PixelXDimension;
      height = parsed.ExifImageHeight || parsed.ImageHeight || parsed.PixelYDimension;
      const keywords = parsed.Keywords || parsed.Subject || parsed.Tags || parsed.XPKeywords;
      if (Array.isArray(keywords)) tags = keywords.map(String);
      else if (typeof keywords === 'string') tags = keywords.split(/[;,\s]+/).filter(Boolean);
    }

    // 补充：从备注中提取标签（支持 #tag 与以 tags: 开头的逗号/分号分隔）
    function extractTagsFromComment(text?: string): string[] | undefined {
      if (!text) return undefined;
      const hashTags = Array.from(text.matchAll(/#([\p{L}\p{N}_-]+)/gu)).map(m => m[1]);
      const line = text.split(/\r?\n/).find(l => /^\s*tags\s*:/i.test(l));
      const listFromLine = line ? line.split(/:/)[1]?.split(/[;,\s]+/).map(s => s.trim()).filter(Boolean) : [];
      const merged = [...hashTags, ...listFromLine];
      return merged.length ? Array.from(new Set(merged)) : undefined;
    }

    const commentTags = extractTagsFromComment(comment);
    if (!tags && commentTags) tags = commentTags;

    // As a fallback, try to get width/height via createImageBitmap if not present
    if (!width || !height) {
      try {
        const bitmap = await createImageBitmap(file);
        width = bitmap.width;
        height = bitmap.height;
        bitmap.close();
      } catch {}
    }

    return { title, comment, tags, width, height };
  } catch {
    return undefined;
  }
}

export async function getObjectUrl(fileHandle: FileHandle): Promise<string> {
  const file = await fileHandle.getFile();
  return URL.createObjectURL(file);
}

export async function ensureRecycleBin(dir: DirectoryHandle): Promise<DirectoryHandle> {
  const name = 'RECYCLE_BIN';
  const sub = await dir.getDirectoryHandle(name, { create: true });
  return sub;
}

export async function moveToRecycleBin(dir: DirectoryHandle, fileHandle: FileHandle): Promise<void> {
  // FSA currently lacks a standard move API; we can emulate via File System Access (origin private FS) methods
  // Many browsers support FileSystemDirectoryHandle.getFileHandle for create, and FileSystemWritableFileStream for writing.
  const file = await fileHandle.getFile();
  const recycle = await ensureRecycleBin(dir);
  const target = await recycle.getFileHandle(file.name, { create: true });
  const writable = await target.createWritable();
  await writable.write(await file.arrayBuffer());
  await writable.close();
  // Attempt to remove original if permissions allow (not standardized; some browsers provide removeEntry)
  if (typeof (dir as any).removeEntry === 'function') {
    try {
      await (dir as any).removeEntry(file.name);
    } catch {    }
  }
}

// 移动文件到指定目录
export async function moveFileToDirectory(file: FileHandle, sourceDir: DirectoryHandle, targetDir: DirectoryHandle): Promise<void> {
  if (!file) {
    throw new Error('文件句柄为空')
  }
  if (!sourceDir) {
    throw new Error('源目录为空')
  }
  if (!targetDir) {
    throw new Error('目标目录为空')
  }
  
  try {
    console.log('开始移动文件:', {
      fileName: file.name,
      sourceDir: sourceDir,
      targetDir: targetDir
    })
    
    // 读取文件内容
    const fileData = await file.getFile()
    const buffer = await fileData.arrayBuffer()
    
    // 在目标目录中创建新文件
    const targetFile = await targetDir.getFileHandle(file.name, { create: true })
    const writable = await targetFile.createWritable()
    await writable.write(buffer)
    await writable.close()
    
    // 尝试从源目录删除文件
    if (typeof (sourceDir as any).removeEntry === 'function') {
      try {
        await (sourceDir as any).removeEntry(file.name)
        console.log('成功从源目录删除文件:', file.name)
      } catch (error) {
        console.warn('无法从源目录删除文件:', error)
      }
    } else {
      console.warn('源目录不支持 removeEntry 方法')
    }
    
    console.log('文件移动完成:', file.name)
  } catch (error) {
    console.error('移动文件失败:', error)
    throw error
  }
}

export async function writeImageMeta(fileHandle: FileHandle, meta: ImageMeta): Promise<void> {
  try {
    const file = await fileHandle.getFile();
    
    // 检查文件类型
    if (!file.type.startsWith('image/')) {
      throw new Error('只能处理图片文件');
    }
    
    // 只处理 JPEG 文件，因为 EXIF 主要支持 JPEG 格式
    if (file.type !== 'image/jpeg' && file.type !== 'image/jpg') {
      console.warn('只有 JPEG 文件支持 EXIF 写入，其他格式仅更新内存中的元数据');
      console.log('写入图片元数据 (仅内存):', meta);
      return;
    }
    
    console.log('写入图片元数据到 EXIF:', meta);
    
    // 读取原始文件数据
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    // 将 ArrayBuffer 转换为字符串
    let binaryString = '';
    for (let i = 0; i < uint8Array.length; i++) {
      binaryString += String.fromCharCode(uint8Array[i]);
    }
    
    // 动态导入 piexifjs
    const piexif = await import('piexifjs');
    
    // 创建一个最简单的 EXIF 对象
    const newExifObj: any = {
      '0th': {},
      'Exif': {},
      'GPS': {},
      'Interop': {},
      '1st': {},
      'thumbnail': undefined
    };
    
    // 逐个写入字段，使用 try-catch 包装每个字段
    if (meta.title && meta.title.trim()) {
      try {
        newExifObj['0th'][270] = meta.title.trim(); // ImageDescription
        console.log('成功写入标题:', meta.title.trim());
      } catch (error) {
        console.warn('写入标题失败:', error);
      }
    }
    
    // 将字符串转换为 UCS-2 编码的字节数组（Windows XP 字段要求）
    const stringToUCS2ByteArray = (str: string): number[] => {
      const result: number[] = [];
      for (let i = 0; i < str.length; i++) {
        const charCode = str.charCodeAt(i);
        // UCS-2 编码：每个字符用 2 个字节表示（小端序）
        result.push(charCode & 0xFF);        // 低字节
        result.push((charCode >> 8) & 0xFF); // 高字节
      }
      return result;
    };
    
    // 写入备注，使用正确的 UCS-2 编码
    if (meta.comment && meta.comment.trim()) {
      try {
        newExifObj['0th'][40095] = stringToUCS2ByteArray(meta.comment.trim()); // XPComment
        console.log('成功写入备注:', meta.comment.trim());
      } catch (error) {
        console.warn('写入备注失败:', error);
      }
    }
    
    // 写入标签，使用正确的 UCS-2 编码
    if (meta.tags && meta.tags.length > 0) {
      try {
        const tagsString = meta.tags.join(', ').trim();
        if (tagsString) {
          newExifObj['0th'][40094] = stringToUCS2ByteArray(tagsString); // XPKeywords
          console.log('成功写入标签:', tagsString);
        }
      } catch (error) {
        console.warn('写入标签失败:', error);
      }
    }
    
    // 将 EXIF 数据嵌入到图片中
    const exifBytes = piexif.dump(newExifObj);
    const newBinaryString = piexif.insert(exifBytes, binaryString);
    
    // 将字符串转换回 ArrayBuffer
    const newArrayBuffer = new ArrayBuffer(newBinaryString.length);
    const newUint8Array = new Uint8Array(newArrayBuffer);
    for (let i = 0; i < newBinaryString.length; i++) {
      newUint8Array[i] = newBinaryString.charCodeAt(i);
    }
    
    // 写入新文件
    const writable = await fileHandle.createWritable();
    await writable.write(newArrayBuffer);
    await writable.close();
    
    console.log('EXIF 数据写入成功');
    
  } catch (error) {
    console.error('写入图片元数据失败:', error);
    throw new Error('无法写入图片元数据: ' + (error as Error).message);
  }
}

// 创建新文件夹
export async function createFolder(parentDir: DirectoryHandle, folderName: string): Promise<DirectoryHandle> {
  return await parentDir.getDirectoryHandle(folderName, { create: true })
}

// 创建新文本文件
export async function createTextFile(parentDir: DirectoryHandle, fileName: string, content: string = ''): Promise<FileHandle> {
  const fileHandle = await parentDir.getFileHandle(fileName, { create: true })
  const writable = await fileHandle.createWritable()
  await writable.write(content)
  await writable.close()
  return fileHandle
}

// 重命名文件或文件夹
export async function renameEntry(entry: FsEntry, parentDir: DirectoryHandle, newName: string): Promise<void> {
  if (!entry.fileHandle && !entry.directoryHandle) {
    throw new Error('无效的条目')
  }

  // 创建新的条目
  if (entry.kind === 'file' && entry.fileHandle) {
    const newFileHandle = await parentDir.getFileHandle(newName, { create: true })
    const writable = await newFileHandle.createWritable()
    const file = await entry.fileHandle.getFile()
    await writable.write(file)
    await writable.close()
    
    // 删除原文件
    await parentDir.removeEntry(entry.name)
  } else if (entry.kind === 'directory' && entry.directoryHandle) {
    // 对于文件夹，我们需要递归复制内容
    const newDirHandle = await parentDir.getDirectoryHandle(newName, { create: true })
    
    // 复制文件夹内容
    for await (const [name, handle] of (entry.directoryHandle as any).entries()) {
      if (handle.kind === 'file') {
        const newFileHandle = await newDirHandle.getFileHandle(name, { create: true })
        const writable = await newFileHandle.createWritable()
        const file = await handle.getFile()
        await writable.write(file)
        await writable.close()
      } else {
        // 递归处理子文件夹
        await copyDirectory(handle, newDirHandle, name)
      }
    }
    
    // 删除原文件夹
    await parentDir.removeEntry(entry.name)
  }
}

// 辅助函数：复制文件夹
async function copyDirectory(sourceDir: DirectoryHandle, targetDir: DirectoryHandle, dirName: string): Promise<void> {
  const newDirHandle = await targetDir.getDirectoryHandle(dirName, { create: true })
  
  for await (const [name, handle] of (sourceDir as any).entries()) {
    if (handle.kind === 'file') {
      const newFileHandle = await newDirHandle.getFileHandle(name, { create: true })
      const writable = await newFileHandle.createWritable()
      const file = await handle.getFile()
      await writable.write(file)
      await writable.close()
    } else {
      await copyDirectory(handle, newDirHandle, name)
    }
  }
}

// 删除文件夹到回收站（递归删除所有内容）
export async function moveFolderToRecycleBin(parentDir: DirectoryHandle, folderHandle: DirectoryHandle): Promise<void> {
  // 创建回收站目录
  let recycle: DirectoryHandle
  try {
    recycle = await parentDir.getDirectoryHandle('RECYCLE_BIN', { create: true })
  } catch {
    throw new Error('无法创建回收站目录')
  }

  // 创建以时间戳命名的子目录
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const recycleSubDir = await recycle.getDirectoryHandle(`folder_${timestamp}`, { create: true })

  // 递归复制文件夹内容到回收站
  await copyDirectory(folderHandle, recycleSubDir, folderHandle.name)

  // 删除原文件夹
  try {
    await parentDir.removeEntry(folderHandle.name)
  } catch (error) {
    console.warn('删除原文件夹失败:', error)
    // 即使删除失败，内容已经复制到回收站了
  }
}


