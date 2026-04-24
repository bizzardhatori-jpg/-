<template>
  <div v-if="versionStore.isBlocked" class="version-overlay">
    <div class="version-dialog">
      <div class="icon">⚠️</div>
      <h2>检测到核心逻辑升级</h2>
      <p>当前版本过低，请下载最新版本后重新启动</p>
      <button class="download-btn" @click="handleDownload">
        下载最新版本
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useVersionStore } from '@/stores/version'

const versionStore = useVersionStore()

function handleDownload(): void {
  if (versionStore.downloadUrl) {
    window.open(versionStore.downloadUrl)
  }
}
</script>

<style scoped>
.version-overlay {
  position: fixed;
  inset: 0;
  z-index: 99999;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.85);
}

.version-dialog {
  text-align: center;
  color: #e6edf3;
  padding: 48px;
  border-radius: 12px;
  background: #161b22;
  border: 1px solid #30363d;
  max-width: 400px;
}

.icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.version-dialog h2 {
  font-size: 20px;
  margin-bottom: 12px;
}

.version-dialog p {
  font-size: 14px;
  color: #8b949e;
  margin-bottom: 24px;
}

.download-btn {
  padding: 10px 32px;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  background: #238636;
  border: 1px solid rgba(240, 246, 252, 0.1);
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s;
}

.download-btn:hover {
  background: #2ea043;
}
</style>
