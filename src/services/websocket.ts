// src/services/websocket.ts
import { ref, onMounted, onUnmounted, Ref } from 'vue';

// 定义WebSocket状态类型
export enum WebSocketStatus {
  CONNECTING = 'connecting',
  OPEN = 'open',
  CLOSING = 'closing',
  CLOSED = 'closed',
  ERROR = 'error'
}

// WebSocket服务类
export class WebSocketService {
  private socket: WebSocket | null = null;
  private baseUrl: string;
  private userId: string | null = null;
  public status: Ref<WebSocketStatus> = ref(WebSocketStatus.CLOSED);
  public onMessage: ((message: string) => void) | null = null;
  public onError: ((error: Event) => void) | null = null;
  public onClose: (() => void) | null = null;

  constructor(baseUrl: string = 'ws://localhost:8080') {
    this.baseUrl = baseUrl;
  }

  // 连接WebSocket
  connect(userId: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        resolve(true);
        return;
      }

      this.userId = userId;
      this.status.value = WebSocketStatus.CONNECTING;
      
      let url = `${this.baseUrl}/chat?userId=${userId}`
      this.socket = new WebSocket(url);
      
      this.socket.onopen = () => {
        console.log('WebSocket connection established, url:', url);
        this.status.value = WebSocketStatus.OPEN;
        resolve(true);
      };
      
      this.socket.onmessage = (event) => {
        // console.log('WebSocket message received:', event.data);
        if (this.onMessage) {
          this.onMessage(event.data);
        }
      };
      
      this.socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        this.status.value = WebSocketStatus.ERROR;
        if (this.onError) {
          this.onError(error);
        }
        reject(error);
      };
      
      this.socket.onclose = () => {
        console.log('WebSocket connection closed');
        this.status.value = WebSocketStatus.CLOSED;
        if (this.onClose) {
          this.onClose();
        }
      };
    });
  }

  // 发送消息
  sendMessage(message: string): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    // console.log('Sending message:', message);
    this.socket.send(message);
    return true;
  }

  // 关闭连接
  close(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
      this.userId = null;
    }
    this.status.value = WebSocketStatus.CLOSED;
  }

  // 获取当前状态
  getStatus(): WebSocketStatus {
    return this.status.value;
  }
}

// 创建WebSocket服务实例
export const webSocketService = new WebSocketService();