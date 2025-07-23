<template>
  <div class="chat-container">
    <div class="chat-header">
      <h1>聊天室</h1>
      <div class="user-info">用户: {{ userId }}</div>
    </div>
    
    <div class="chat-messages" ref="messageContainer">
      <div 
        v-for="message in messages" 
        :key="message.timestamp" 
        class="message" 
        :class="message.userId === userId ? 'my-message' : 'other-message'"
      >
        <div class="message-header">
          <span class="message-user">{{ message.userId }}</span>
          <span class="message-time">{{ formatTime(message.timestamp) }}</span>
        </div>
        <div class="message-content">{{ message.content }}</div>
      </div>
    </div>
    
    <div class="chat-input">
      <input 
        type="text" 
        v-model="messageInput" 
        @keyup.enter="sendMessage"
        placeholder="输入消息..."
        :disabled="isConnecting"
      >
      <button @click="sendMessage" :disabled="isConnecting || !messageInput.trim()">
        发送
      </button>
      <button 
        @click="toggleRecording" 
        :class="{'recording': isRecording}"
        :disabled="isConnecting"
      >
        {{ isRecording ? '结束录音' : '录音' }}
      </button>
    </div>
    
    <div v-if="errorMessage" class="error-message">{{ errorMessage }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { webSocketService, WebSocketStatus } from '../services/websocket';
import { Message } from '../types/types';
import { AudioInput } from '../audioinput/audioinput';
import { int16ArrayToBase64, base64DecodeToInt16Array } from '../utils/datatransfer';
import { PCMAudioPlayer }  from '../pcmPlayer/pcmPlayer';
import { removeMarkdown } from '../utils/handleMarkdown';

const route = useRoute();
const router = useRouter();
const messageContainer = ref<HTMLDivElement | null>(null);
const userId = ref('');
const messages = ref<Message[]>([]);
const messageInput = ref('');
const isConnecting = ref(false);
const errorMessage = ref('');
const audioInput = new AudioInput(16000, 1); // 初始化音频输入

// 其他变量定义不变
const isRecording = ref(false);
const mediaRecorder: Ref<MediaRecorder | null> = ref(null);
const audioChunks: Ref<BlobPart[]> = ref([]);
const audioBlob: Ref<Blob | null> = ref(null);
const audioUrl: Ref<string | null> = ref(null);
const recordingTime = ref(0);
const recordingInterval: Ref<NodeJS.Timer | null> = ref(null);
let audioItemId = '';
let audioSequence = 0;
let checkWsTimerId = null;
const pcmPlayer = new PCMAudioPlayer(16000, 1, 4096 * 2); // 初始化PCM播放器

// 初始化
onMounted(() => {
  // 获取用户ID
  userId.value = route.query.userId as string || '';
  
  if (!userId.value) {
    router.push('/');
    return;
  }
  
  // 监听WebSocket消息
  webSocketService.onMessage = (data) => {
    try {
      const message: Message = JSON.parse(data);
      if (message.type === 'chat.completions') {
        message.content = removeMarkdown(message.content);
        messages.value.push(message);
        scrollToBottom();
      } else if (message.type === 'chat.voice') {
        console.log('Received voice message:', message);
        playPcm16(message);
      }
    } catch (error) {
      console.error('解析消息失败:', error);
    }
  };
  
  // 监听WebSocket错误
  webSocketService.onError = (error) => {
    errorMessage.value = `WebSocket错误: ${error.message}`;
    console.error('WebSocket错误:', error);
  };
  
  // 监听WebSocket关闭
  webSocketService.onClose = () => {
    errorMessage.value = '与服务器的连接已关闭';
    isConnecting.value = false;
  };
  checkWsTimerId = setInterval(() => {
    if (webSocketService.getStatus() !== WebSocketStatus.OPEN) {
      console.log('WebSocket连接已关闭，尝试重新连接...');
      webSocketService.connect();
    }
  }, 2000);

  // 更新连接状态
  watch(
    () => webSocketService.getStatus(),
    (status) => {
      isConnecting.value = status === WebSocketStatus.CONNECTING;
      
      if (status === WebSocketStatus.ERROR || status === WebSocketStatus.CLOSED) {
        errorMessage.value = 'WebSocket连接已关闭，尝试重新连接...';
      } else {
        errorMessage.value = '';
      }
    }
  );
  watch( isRecording, (newVal) => {
    if (newVal) {
      startRecording();
    } else {
      stopRecording();
    }
  });
});

// 发送消息
const sendMessage = () => {
  const content = messageInput.value.trim();
  if (!content || isConnecting.value) return;
  
  const message: Message = {
    type: 'chat.completions',
    userId: userId.value,
    content,
    timestamp: Date.now()
  };
  
  messages.value.push(message);
  messageInput.value = '';
  scrollToBottom();
  
  // 发送到服务器
  const success = webSocketService.sendMessage(JSON.stringify(message));
  if (!success) {
    errorMessage.value = '发送失败，连接未建立';
  }
};

// 滚动到底部
const scrollToBottom = () => {
  nextTick(() => {
    if (messageContainer.value) {
      messageContainer.value.scrollTop = messageContainer.value.scrollHeight;
    }
  });
};

// 格式化时间
const formatTime = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

// 离开页面时关闭连接
onUnmounted(() => {
  webSocketService.close();
  clearInterval(checkWsTimerId);
  console.log('chatRoom vue onUnmounted, webSocketService closed');
});

// 切换录音状态
const toggleRecording = () => {
  isRecording.value = !isRecording.value;
};

const playPcm16 = (msg : Message) => {
  if (msg.content && msg.content.length > 0) {
    if (pcmPlayer.start()) {
      const base64Data = msg.content;
      const audioBuffer = base64DecodeToInt16Array(base64Data);
      pcmPlayer.insertPcmData(audioBuffer);
    } else {
      console.error('PCM player start error');
    }
  } else {
    console.warn('No audio content to play');
  }
};

// 开始录音
const startRecording = async () => {
  try {
    // 重置状态
    audioChunks.value = [];
    audioBlob.value = null;
    if (audioUrl.value) {
      URL.revokeObjectURL(audioUrl.value);
      audioUrl.value = null;
    }
    recordingTime.value = 0;

    audioItemId = `audio_${Date.now()}`;
    audioSequence = 0;
    audioInput.Run();
    audioInput.on('pcmData', (data: Int16Array) => {
      
      const base64String = int16ArrayToBase64(data);
      // console.log('Base64 encoded PCM data:', base64String);

      const wsData = {
        type: 'chat.voice',
        userId: userId.value,
        itemId: audioItemId,
        seq: audioSequence++,
        audioType: 'delta',
        base64Data: base64String,
        timestamp: Date.now()
      };
      webSocketService.sendMessage(JSON.stringify(wsData));
    });
    // 启动计时器
    recordingInterval.value = setInterval(() => {
      recordingTime.value++;
    }, 1000);
  } catch (error) {
    console.error('录音权限被拒绝或出错:', error);
    isRecording.value = false;
  }
};

// 停止录音
const stopRecording = () => {
  if (mediaRecorder.value) {
    mediaRecorder.value.stop();
  }
  console.log('录音停止');
  if (recordingInterval.value) {
    const wsData = {
      type: 'chat.voice',
      userId: userId.value,
      itemId: audioItemId,
      seq: audioSequence++,
      audioType: 'done',
      base64Data: '',
      timestamp: Date.now()
    };
    webSocketService.sendMessage(JSON.stringify(wsData));

    clearInterval(recordingInterval.value);
    recordingInterval.value = null;
    audioInput.Stop();
    audioInput.off('pcmData');
    audioItemId = '';
  }
};
</script>

<style scoped>
.chat-container {
  max-width: 800px;
  margin: 20px auto;
  height: 600px;
  display: flex;
  flex-direction: column;
  border: 1px solid #ddd;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

.chat-header {
  padding: 15px 20px;
  background-color: #f5f5f5;
  border-bottom: 1px solid #ddd;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

h1 {
  margin: 0;
  color: #333;
}

.user-info {
  font-size: 14px;
  color: #666;
}

.chat-messages {
  flex-grow: 1;
  padding: 20px;
  overflow-y: auto;
  background-color: #f9f9f9;
}

.message {
  margin-bottom: 15px;
  max-width: 70%;
}

.my-message {
  margin-left: auto;
  text-align: right;
}

.other-message {
  margin-right: auto;
}

.message-header {
  font-size: 12px;
  color: #666;
  margin-bottom: 5px;
}

.message-user {
  font-weight: bold;
}

.message-time {
  margin-left: 10px;
}

.message-content {
  padding: 10px;
  border-radius: 8px;
  background-color: white;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.my-message .message-content {
  background-color: #42b983;
  color: white;
}

.chat-input {
  padding: 15px 20px;
  background-color: #f5f5f5;
  border-top: 1px solid #ddd;
  display: flex;
}

.chat-input input {
  flex-grow: 1;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px 0 0 4px;
  box-sizing: border-box;
}

.chat-input button {
  padding: 10px 20px;
  background-color: #42b983;
  color: white;
  border: none;
  border-radius: 0 4px 4px 0;
  cursor: pointer;
  transition: background-color 0.3s;
}

.chat-input button:hover {
  background-color: #38a169;
}

.chat-input button:disabled {
  background-color: #ccc;
  cursor: not-allowed;
}

.error-message {
  color: #e53e3e;
  text-align: center;
  padding: 10px;
}

/* 录音按钮样式 */
.chat-input button:last-child {
  margin-right: 0;
  background-color: #e53e3e; /* 红色表示录音 */
}

.chat-input button.recording {
  background-color: #c53030; /* 深红色表示录音中 */
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0% { opacity: 1; }
  50% { opacity: 0.7; }
  100% { opacity: 1; }
}

/* 录音状态提示样式 */
.recording-status {
  padding: 10px;
  background-color: #f8f9fa;
  border-radius: 8px;
  margin-top: 10px;
  text-align: center;
}

.recording-time {
  font-weight: bold;
  color: #e53e3e;
  margin-bottom: 5px;
}
</style>