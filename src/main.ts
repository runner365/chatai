// src/main.ts
import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import App from './App.vue';
import Login from './components/Login.vue';
import ChatRoom from './components/ChatRoom.vue';

const routes = [
  { path: '/', component: Login },
  { path: '/chat', component: ChatRoom }
];

const router = createRouter({
  history: createWebHistory(),
  routes
});

createApp(App).use(router).mount('#app');