/* WebDAV 方式仅定义接口，无实现 */
export type WebDavDirectoryEntry = {
  href: string;
  displayName: string;
  isCollection: boolean;
  contentType?: string;
  contentLength?: number;
  lastModified?: string;
};

export interface WebDavClientOptions {
  baseUrl: string; // e.g., https://example.com/webdav/
  username?: string;
  password?: string;
}

export interface WebDavClient {
  list(path: string): Promise<WebDavDirectoryEntry[]>;
  readFile(path: string): Promise<ArrayBuffer>;
  writeFile(path: string, data: ArrayBuffer): Promise<void>;
  // 仅接口；后续可扩展 move/copy/delete 等
}


