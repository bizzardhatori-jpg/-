<script setup lang="ts">
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/shared/composables/useToast'

const emit = defineEmits<{
  'switch-to-register': []
}>()

const router = useRouter()
const authStore = useAuthStore()
const toast = useToast()

const form = reactive({
  username: '',
  password: ''
})

const errors = reactive({
  username: '',
  password: ''
})

const submitting = ref(false)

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

async function handleSubmit() {
  const usernameValid = validateUsername()
  const passwordValid = validatePassword()

  if (!usernameValid || !passwordValid) return

  submitting.value = true
  try {
    await authStore.login(form.username, form.password)
    router.replace('/lobby')
  } catch (err: unknown) {
    const error = err as { message: string }
    toast.error(error.message)
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="flex flex-col gap-4">
    <!-- 账号 -->
    <div class="flex flex-col gap-1">
      <label class="text-[13px] font-medium text-[#b0b8c4]">账号</label>
      <input
        v-model="form.username"
        type="text"
        placeholder="字母和数字，4-20 位"
        autocomplete="username"
        class="h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors duration-150 ease-out"
        :class="errors.username ? 'border-[#f44336] focus:border-[#58a6ff]' : 'border-[#30363d] focus:border-[#58a6ff]'"
        @blur="validateUsername"
      />
      <p v-if="errors.username" class="text-[12px] text-[#f44336] mt-1">{{ errors.username }}</p>
    </div>

    <!-- 密码 -->
    <div class="flex flex-col gap-1">
      <label class="text-[13px] font-medium text-[#b0b8c4]">密码</label>
      <input
        v-model="form.password"
        type="password"
        placeholder="6-20 位"
        autocomplete="current-password"
        class="h-[40px] px-3 rounded-md bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors duration-150 ease-out"
        :class="errors.password ? 'border-[#f44336] focus:border-[#58a6ff]' : 'border-[#30363d] focus:border-[#58a6ff]'"
        @blur="validatePassword"
      />
      <p v-if="errors.password" class="text-[12px] text-[#f44336] mt-1">{{ errors.password }}</p>
    </div>

    <!-- 登录按钮 -->
    <button
      type="submit"
      :disabled="submitting"
      class="h-[40px] mt-2 rounded-md bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors duration-150 ease-out disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
    >
      <template v-if="submitting">
        <div class="w-6 h-6 border-2 border-[#58a6ff] border-t-transparent rounded-full animate-spin" />
      </template>
      <template v-else>登录</template>
    </button>
  </form>
</template>
