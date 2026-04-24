<script setup lang="ts">
import { Fold, Expand } from '@element-plus/icons-vue'
import { useAppStore } from '@/store/modules/app'
import { useUserStore } from '@/store/modules/user'

const appStore = useAppStore()
const userStore = useUserStore()
</script>

<template>
  <div class="header-wrapper">
    <div class="header-left">
      <el-icon
        class="collapse-btn"
        @click="appStore.toggleCollapse()"
      >
        <Fold v-if="!appStore.isCollapse" />
        <Expand v-else />
      </el-icon>
    </div>
    <div class="header-right">
      <span class="username">管理员</span>
    </div>
  </div>
</template>

<style scoped>
.header-wrapper {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.header-left {
  display: flex;
  align-items: center;
}

.collapse-btn {
  font-size: 20px;
  cursor: pointer;
  color: #606266;
}

.collapse-btn:hover {
  color: #409eff;
}

.header-right {
  display: flex;
  align-items: center;
}

.username {
  font-size: 14px;
  color: #606266;
}
</style>
