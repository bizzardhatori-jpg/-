<script setup lang="ts">
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import BaseButton from './BaseButton.vue'

const { isOpen, options, handleConfirm, handleCancel } = useConfirmDialog()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="fixed inset-0 z-50 flex items-center justify-center"
      style="background: rgba(0, 0, 0, 0.6);"
      @click.self="handleCancel"
    >
      <div
        class="w-full max-w-[400px] p-6"
        style="background: #161b22; border: 1px solid #30363d; border-radius: 12px;"
      >
        <h3 class="text-lg font-semibold mb-2" style="color: #e6edf3;">
          {{ options.title }}
        </h3>
        <p class="mb-6" style="color: #8b949e;">
          {{ options.message }}
        </p>
        <div class="flex justify-end gap-3">
          <BaseButton variant="text" @click="handleCancel">取消</BaseButton>
          <BaseButton
            :variant="'primary'"
            :style="options.confirmVariant === 'danger' ? 'background: #f44336;' : ''"
            @click="handleConfirm"
          >
            {{ options.confirmText || '确认' }}
          </BaseButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>
