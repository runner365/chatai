<template>
  <div class="login-container">
    <h1>聊天室登录</h1>
    <div class="form-group">
      <label for="userId">用户ID:</label>
      <input 
        type="text" 
        id="userId" 
        v-model="userId" 
        placeholder="请输入您的用户ID"
        required
      >
    </div>
    <button 
      @click="handleLogin" 
      :disabled="isLoading || !userId"
      class="login-button"
    >
      {{ isLoading ? '正在登录...' : '登录' }}
    </button>
    <div v-if="errorMessage" class="error-message">{{ errorMessage }}</div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, defineProps } from 'vue';
import { useRouter } from 'vue-router';
import { webSocketService } from '../services/websocket';

const router = useRouter();
const userId = ref('');
const isLoading = ref(false);
const errorMessage = ref('');

// 处理登录
const handleLogin = async () => {
  if (!userId.value.trim()) {
    errorMessage.value = '请输入用户ID';
    return;
  }

  isLoading.value = true;
  errorMessage.value = '';

  try {
    // 连接WebSocket
    await webSocketService.connect(userId.value.trim());
    
    // 登录成功，跳转到聊天页面
    console.log('登录成功，跳转到聊天页面');
    router.push({ path: '/chat', query: { userId: userId.value.trim() } });
  } catch (error: any) {
    errorMessage.value = error.message || '登录失败，请稍后再试';
    console.error('WebSocket连接失败:', error);
  } finally {
    isLoading.value = false;
  }
};

onMounted(() => {
  // 聚焦到输入框
  const input = document.getElementById('userId') as HTMLInputElement;
  if (input) input.focus();
});
</script>

<style scoped>
.login-container {
  max-width: 400px;
  margin: 100px auto;
  padding: 20px;
  border: 1px solid #ddd;
  border-radius: 8px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
}

h1 {
  text-align: center;
  margin-bottom: 30px;
  color: #333;
}

.form-group {
  margin-bottom: 20px;
}

label {
  display: block;
  margin-bottom: 8px;
  font-weight: bold;
}

input {
  width: 100%;
  padding: 10px;
  border: 1px solid #ddd;
  border-radius: 4px;
  box-sizing: border-box;
}

.login-button {
  width: 100%;
  padding: 12px;
  background-color: #42b983;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 16px;
  transition: background-color 0.3s;
}

.login-button:hover {
  background-color: #38a169;
}

.login-button:disabled {
  background-color: #ccc;
  cursor: not-allowed;
}

.error-message {
  color: #e53e3e;
  margin-top: 10px;
  text-align: center;
}
</style>