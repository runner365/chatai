// src/utils/continuousBinary.ts
export class ContinuousBinaryWriter {
  private data: Uint8Array[]; // 用于累积二进制片段（Uint8Array 兼容性更好）
  private totalLength: number; // 总长度（字节）

  constructor() {
    this.data = [];
    this.totalLength = 0;
  }

  /**
   * 持续写入 Int16Array 数据（自动转换为 Uint8Array 存储）
   * @param int16Array 待写入的 Int16 数组
   */
  write(int16Array: Int16Array): void {
    // 将 Int16Array 转换为 Uint8Array（因为 Int16 每个元素占 2 字节，需按字节存储）
    const uint8Array = new Uint8Array(int16Array.buffer);
    this.data.push(uint8Array);
    this.totalLength += uint8Array.byteLength;
  }

  /**
   * 完成写入，生成完整二进制文件并下载
   * @param fileName 文件名
   */
  finish(fileName: string): void {
    // 1. 合并所有片段为一个完整的 Uint8Array
    const result = new Uint8Array(this.totalLength);
    let offset = 0;
    for (const chunk of this.data) {
      result.set(chunk, offset);
      offset += chunk.byteLength;
    }

    // 2. 生成 Blob 并下载
    const blob = new Blob([result], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);

    // 3. 清理内存
    this.clear();
  }

  /**
   * 清空已累积的数据
   */
  clear(): void {
    this.data = [];
    this.totalLength = 0;
  }
}