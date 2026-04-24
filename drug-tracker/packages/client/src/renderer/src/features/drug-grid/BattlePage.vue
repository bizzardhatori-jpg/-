<template>
  <div class="flex flex-col h-screen overflow-hidden bg-tactical/95 md:bg-tactical text-data motion-reduce:transition-none">

    <StatusBar class="shrink-0 h-8 md:h-12 transition-all" />

    <div class="flex-1 overflow-hidden flex">
      <!-- 左侧主区域：网格 + 网络遮罩 -->
      <main class="flex-1 overflow-hidden relative">
        <DrugGrid />
        <NetworkOverlay />
      </main>

      <!-- 右侧：房间成员侧边栏 -->
      <MemberSidebar />
    </div>

    <!-- 紧凑模式(<800px)必须隐藏，标准模式(≥800px)显示为 flex -->
    <ControlBar class="shrink-0 h-28 hidden md:flex" />
  </div>
</template>

<script setup lang="ts">
import StatusBar from './StatusBar.vue'
import DrugGrid from './DrugGrid.vue'
import ControlBar from './ControlBar.vue'
import NetworkOverlay from './NetworkOverlay.vue'
import MemberSidebar from '../room/MemberSidebar.vue'
</script>
