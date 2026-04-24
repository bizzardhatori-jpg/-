<script setup lang="ts">
import Sidebar from './components/Sidebar.vue'
import AppHeader from './components/AppHeader.vue'
import AppMain from './components/AppMain.vue'
import { useAppStore } from '@/store/modules/app'

const appStore = useAppStore()
</script>

<template>
  <el-container class="layout-container">
    <el-aside
      :width="appStore.isCollapse ? '64px' : '220px'"
      class="layout-sidebar"
    >
      <Sidebar />
    </el-aside>
    <el-container class="layout-main-container">
      <el-header class="layout-header" height="50px">
        <AppHeader />
      </el-header>
      <el-main class="layout-content">
        <AppMain />
      </el-main>
    </el-container>
  </el-container>
</template>

<style scoped>
.layout-container {
  width: 100%;
  height: 100%;
}

.layout-sidebar {
  background-color: var(--sidebar-bg);
  transition: width 0.3s;
  overflow: hidden;
}

.layout-main-container {
  flex-direction: column;
  overflow: hidden;
}

.layout-header {
  display: flex;
  align-items: center;
  border-bottom: 1px solid #dcdfe6;
  padding: 0 16px;
  background: #fff;
}

.layout-content {
  background: #f0f2f5;
  overflow-y: auto;
}
</style>
