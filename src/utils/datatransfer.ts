
export function float32ToInt16(float32Array: Float32Array): Int16Array {
  const int16Array = new Int16Array(float32Array.length);
  
  for (let i = 0; i < float32Array.length; i++) {
    const value = float32Array[i];
    //range [-1.0, 1.0]
    const clamped = Math.max(-1.0, Math.min(1.0, value));
    // convert to int16 range [-32768, 32767]
    int16Array[i] = Math.floor(clamped * 32767);
  }
  
  return int16Array;
}

export function int16ArrayToBase64(int16Array: Int16Array): string {
  const uint8Array = new Uint8Array(int16Array.buffer);

  let binaryString = '';
  for (let i = 0; i < uint8Array.length; i++) {
    binaryString += String.fromCharCode(uint8Array[i]);
  }

  return btoa(binaryString);
}

export function base64DecodeToInt16Array(base64: string): Int16Array {
    // 1. 将 Base64 字符串解码为二进制字符串
    const binaryString = atob(base64);

    // 2. 将二进制字符串转换为字节数组
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }

    // 3. 将字节数组转换为 ArrayBuffer
    const buffer = bytes.buffer;

    // 4. 将 ArrayBuffer 转换为 Int16Array
    // 注意：Int16Array 的长度是 ArrayBuffer 长度的一半，因为每个 Int16 占用 2 个字节
    const int16Array = new Int16Array(buffer);

    return int16Array;
}