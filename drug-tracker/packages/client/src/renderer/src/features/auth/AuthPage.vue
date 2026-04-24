<script setup lang="ts">
import { ref } from 'vue'
import RegisterForm from './RegisterForm.vue'
import LoginForm from './LoginForm.vue'

const mode = ref<'login' | 'register'>('login')
</script>

<template>
  <div class="flex items-center justify-center min-h-screen bg-[#0d1117]">
    <div class="w-[400px] bg-[#161b22] rounded-lg p-8">
      <!-- 标题 -->
      <h1 class="text-2xl font-semibold text-white mb-6 text-center">
        {{ mode === 'login' ? '登录' : '创建账号' }}
      </h1>

      <!-- 登录表单 -->
      <LoginForm
        v-if="mode === 'login'"
        @switch-to-register="mode = 'register'"
      />

      <!-- 注册表单 -->
      <RegisterForm
        v-else
        @switch-to-login="mode = 'login'"
      />

      <!-- 切换链接 -->
      <div class="mt-6 text-center">
        <button
          v-if="mode === 'login'"
          type="button"
          class="text-[#58a6ff] text-sm hover:underline"
          @click="mode = 'register'"
        >
          没有账号？去注册
        </button>
        <button
          v-else
          type="button"
          class="text-[#58a6ff] text-sm hover:underline"
          @click="mode = 'login'"
        >
          已有账号？返回登录
        </button>
      </div>
    </div>
  </div>
</template>
