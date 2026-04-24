<template>
  <div class="view-container">
    <!-- 模块 1: 实时监控 -->
    <el-card style="margin-bottom: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>实时监控</span>
          <el-tag type="success" effect="light">
            每 10 秒自动刷新
          </el-tag>
        </div>
      </template>
      <el-row :gutter="24">
        <el-col :span="12">
          <el-statistic title="当前在线人数" :value="realtime.onlineUsers" />
        </el-col>
        <el-col :span="12">
          <el-statistic title="进行中房间数" :value="realtime.activeRooms" />
        </el-col>
      </el-row>
    </el-card>

    <!-- 模块 2: 转化与留存 -->
    <el-card style="margin-bottom: 16px">
      <template #header><span>转化与留存</span></template>
      <el-row :gutter="24">
        <el-col :span="8">
          <el-statistic title="今日活跃用户 (DAU)" :value="stats.dau" />
        </el-col>
        <el-col :span="8">
          <el-statistic title="本周新注册" :value="stats.weeklyNewUsers" />
        </el-col>
        <el-col :span="8">
          <el-statistic title="卡密核销率">
            <template #default>
              <span>{{ stats.cdkRedemptionRate }}%</span>
              <span style="font-size: 12px; color: #999; margin-left: 8px">
                ({{ stats.cdkTotalUsed }} / {{ stats.cdkTotalGenerated }})
              </span>
            </template>
          </el-statistic>
        </el-col>
      </el-row>
    </el-card>

    <!-- 模块 3: 营收预警 -->
    <el-card style="margin-bottom: 16px">
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>营收预警 — 3 天内到期 VIP</span>
          <el-tag v-if="stats.expiringVips.length > 0" type="warning">
            {{ stats.expiringVips.length }} 个即将到期
          </el-tag>
        </div>
      </template>
      <el-table :data="stats.expiringVips" border stripe v-if="stats.expiringVips.length > 0">
        <el-table-column label="用户名" prop="username" width="160" />
        <el-table-column label="VIP 到期时间">
          <template #default="{ row }">{{ formatTime(row.vipExpireAt) }}</template>
        </el-table-column>
      </el-table>
      <div v-else style="text-align: center; padding: 20px; color: #999">
        暂无即将到期的 VIP 账号
      </div>
    </el-card>

    <!-- 模块 4: 风控审计 -->
    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center">
          <span>风控审计 — 异常高频登录</span>
          <el-tag v-if="stats.anomalousLogins.length > 0" type="danger">
            {{ stats.anomalousLogins.length }} 条异常
          </el-tag>
        </div>
      </template>
      <el-table :data="stats.anomalousLogins" border stripe v-if="stats.anomalousLogins.length > 0">
        <el-table-column label="用户名" prop="username" width="140" />
        <el-table-column label="IP 数" prop="ipCount" width="80" align="center" />
        <el-table-column label="IP 列表">
          <template #default="{ row }">
            <el-tag v-for="ip in row.ips" :key="ip" style="margin: 2px" size="small">{{ ip }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最近登录" width="180">
          <template #default="{ row }">{{ formatTime(row.latestAt) }}</template>
        </el-table-column>
      </el-table>
      <div v-else style="text-align: center; padding: 20px; color: #999">
        最近 10 分钟无异常登录
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { reactive, onMounted, onUnmounted } from 'vue'
import { getRealtimeStats, getDashboardStats } from '@/api/dashboard'
import type { DashboardStats as DashboardStatsType } from '@/api/dashboard'

const realtime = reactive({ onlineUsers: 0, activeRooms: 0 })

const stats = reactive<DashboardStatsType>({
  dau: 0,
  weeklyNewUsers: 0,
  cdkRedemptionRate: 0,
  cdkTotalGenerated: 0,
  cdkTotalUsed: 0,
  expiringVips: [],
  anomalousLogins: [],
})

let realtimeTimer: ReturnType<typeof setInterval> | null = null

function formatTime(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('zh-CN')
}

async function fetchRealtime() {
  try {
    const res = await getRealtimeStats()
    const data = (res as { data: { onlineUsers: number; activeRooms: number } }).data
    realtime.onlineUsers = data.onlineUsers
    realtime.activeRooms = data.activeRooms
  } catch {
    // 静默失败，下次轮询重试
  }
}

async function fetchStats() {
  try {
    const res = await getDashboardStats()
    Object.assign(stats, (res as { data: DashboardStatsType }).data)
  } catch {
    // axios 拦截器已处理
  }
}

onMounted(() => {
  fetchRealtime()
  fetchStats()
  // 实时监控每 10 秒自动刷新
  realtimeTimer = setInterval(fetchRealtime, 10000)
})

onUnmounted(() => {
  if (realtimeTimer) clearInterval(realtimeTimer)
})
</script>

<style scoped>
.view-container { padding: 20px; }
</style>
