<script setup lang="ts">
import { ref, reactive } from 'vue'
import { apiClient } from '@/shared/composables/useApi'
import { useToast } from '@/shared/composables/useToast'
import CaptchaImage from './CaptchaImage.vue'
import { ErrorCode } from '@drug-tracker/shared'
import type { ApiResponse } from '@drug-tracker/shared'

const emit = defineEmits<{
  'switch-to-login': []
}>()

const toast = useToast()

const form = reactive({
  username: '',
  password: '',
  captchaId: '',
  captchaAnswer: ''
})

const errors = reactive({
  username: '',
  password: '',
  captchaAnswer: ''
})

const submitting = ref(false)
const captchaRef = ref<InstanceType<typeof CaptchaImage> | null>(null)

function validateUsername(): boolean {
  if (!/^[a-zA-Z0-9]{4,20}$/.test(form.username)) {
    errors.username = '账号仅支持字母和数字，4-20 位'
    return false
  }
  errors.username = ''
  return true
}

function validatePassword(): boolean {
  if (form.password.length < 6 || form.password.length > 20) {
    errors.password = '密码长度 6-20 位'
    return false
  }
  errors.password = ''
  return true
}

function validateCaptcha(): boolean {
  if (!form.captchaAnswer.trim()) {
    errors.captchaAnswer = '请输入验证码'
    return false
  }
  errors.captchaAnswer = ''
  return true
}

async function handleSubmit() {
  const usernameValid = validateUsername()
  const passwordValid = validatePassword()
  const captchaValid = validateCaptcha()

  if (!usernameValid || !passwordValid || !captchaValid) return

  submitting.value = true
  try {
    await apiClient.post<ApiResponse<{ userId: string; username: string }>>('/api/auth/register', {
      username: form.username,
      password: form.password,
      captchaId: form.captchaId,
      captchaAnswer: form.captchaAnswer
    })
    toast.success('注册成功')
    emit('switch-to-login')
  } catch (err: unknown) {
    const error = err as { message: string; response?: { data?: { error?: string } } }
    toast.error(error.message)
    const errorCode = error.response?.data?.error
    if (
      errorCode === ErrorCode.CAPTCHA_INVALID ||
      errorCode === ErrorCode.CAPTCHA_EXPIRED
    ) {
      captchaRef.value?.refresh()
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="flex flex-col gap-4">
    <!-- 账号 -->
    <div class="flex flex-col gap-1">
      <label class="text-[13px] text-[#b0b8c4]">账号</label>
      <input
        v-model="form.username"
        type="text"
        placeholder="字母和数字，4-20 位"
        autocomplete="username"
        class="h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors"
        :class="errors.username ? 'border-[#f44336] focus:border-[#58a6ff]' : 'border-[#30363d] focus:border-[#58a6ff]'"
        @blur="validateUsername"
      />
      <p v-if="errors.username" class="text-[12px] text-[#f44336] mt-1">{{ errors.username }}</p>
    </div>

    <!-- 密码 -->
    <div class="flex flex-col gap-1">
      <label class="text-[13px] text-[#b0b8c4]">密码</label>
      <input
        v-model="form.password"
        type="password"
        placeholder="6-20 位"
        autocomplete="new-password"
        class="h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors"
        :class="errors.password ? 'border-[#f44336] focus:border-[#58a6ff]' : 'border-[#30363d] focus:border-[#58a6ff]'"
        @blur="validatePassword"
      />
      <p v-if="errors.password" class="text-[12px] text-[#f44336] mt-1">{{ errors.password }}</p>
    </div>

    <!-- 验证码 -->
    <div class="flex flex-col gap-1">
      <label class="text-[13px] text-[#b0b8c4]">验证码</label>
      <div class="flex items-center gap-3">
        <input
          v-model="form.captchaAnswer"
          type="text"
          placeholder="请输入验证码"
          autocomplete="off"
          class="h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors flex-1"
          :class="errors.captchaAnswer ? 'border-[#f44336] focus:border-[#58a6ff]' : 'border-[#30363d] focus:border-[#58a6ff]'"
        />
        <CaptchaImage
          ref="captchaRef"
          @update:captcha-id="(id: string) => form.captchaId = id"
        />
      </div>
      <p v-if="errors.captchaAnswer" class="text-[12px] text-[#f44336] mt-1">{{ errors.captchaAnswer }}</p>
    </div>

    <!-- 注册按钮 -->
    <button
      type="submit"
      :disabled="submitting"
      class="h-[40px] mt-2 rounded-md bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
    >
      <template v-if="submitting">
        <div class="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </template>
      <template v-else>注册</template>
    </button>
  </form>
</template>
