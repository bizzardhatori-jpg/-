<script setup lang="ts">
import { useRoute } from 'vue-router'
import { useAppStore } from '@/store/modules/app'
import {
  Odometer,
  Key,
  User,
  FirstAidKit,
  Document
} from '@element-plus/icons-vue'

const route = useRoute()
const appStore = useAppStore()
</script>

<template>
  <div class="sidebar-wrapper">
    <div class="sidebar-logo">
      <h1 v-if="!appStore.isCollapse" class="logo-title">药品消耗管理</h1>
      <h1 v-else class="logo-title">药</h1>
    </div>
    <el-scrollbar>
      <el-menu
        :default-active="route.path"
        :collapse="appStore.isCollapse"
        :collapse-transition="false"
        background-color="#304156"
        text-color="#bfcbd9"
        active-text-color="#409eff"
        router
        unique-opened
      >
        <el-menu-item index="/dashboard">
          <el-icon><Odometer /></el-icon>
          <template #title>数据看板</template>
        </el-menu-item>

        <el-sub-menu index="/cdk">
          <template #title>
            <el-icon><Key /></el-icon>
            <span>卡密车间</span>
          </template>
          <el-menu-item index="/cdk/list">卡密查询</el-menu-item>
          <el-menu-item index="/cdk/generate">卡密生成</el-menu-item>
        </el-sub-menu>

        <el-menu-item index="/users">
          <el-icon><User /></el-icon>
          <template #title>用户风控</template>
        </el-menu-item>

        <el-menu-item index="/drugs">
          <el-icon><FirstAidKit /></el-icon>
          <template #title>药品字典</template>
        </el-menu-item>

        <el-menu-item index="/audit">
          <el-icon><Document /></el-icon>
          <template #title>审计日志</template>
        </el-menu-item>
      </el-menu>
    </el-scrollbar>
  </div>
</template>

<style scoped>
.sidebar-wrapper {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.sidebar-logo {
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #263445;
}

.logo-title {
  color: #fff;
  font-size: 16px;
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
}

.el-menu {
  border-right: none;
}
</style>
