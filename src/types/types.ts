// src/types/types.ts
export interface Message {
  type: string;
  userId: string;
  role: string;
  itemId: string;
  content: string;
  done: boolean;
  timestamp: number;
}

export type AudioInputEvent = 'pcmData';
export type AudioInputCallback = (data: Int16Array) => void;