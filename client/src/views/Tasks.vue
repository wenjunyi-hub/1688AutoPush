<template>
  <div class="tasks-page">
    <h2 class="page-title">
      <el-icon :size="22"><List /></el-icon>
      任务中心
    </h2>

    <el-card shadow="hover">
      <template #header>
        <span style="font-weight: 600;">发布任务记录</span>
        <el-tag style="margin-left: 8px;">今日 {{ todayCount }} 次</el-tag>
      </template>

      <el-table :data="tasks" stripe v-loading="loading">
        <el-table-column type="index" label="#" width="50" />
        <el-table-column label="商品ID" width="100">
          <template #default="{ row }">#{{ row.product_id }}</template>
        </el-table-column>
        <el-table-column label="平台" width="120">
          <template #default="{ row }">
            <el-tag v-if="row.platform === 'xiaohongshu'" type="danger" size="small">
              <el-icon style="margin-right: 4px;"><Chrome /></el-icon>小红书
            </el-tag>
            <el-tag v-else type="success" size="small">
              <el-icon style="margin-right: 4px;"><VideoCamera /></el-icon>抖音
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="large" effect="dark">
              {{ statusText(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="180">
          <template #default="{ row }">{{ formatTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="完成时间" width="180">
          <template #default="{ row }">{{ formatTime(row.completed_at) || '-' }}</template>
        </el-table-column>
        <el-table-column label="错误信息" min-width="200">
          <template #default="{ row }">
            <el-text v-if="row.error_message" type="danger" line-clamp="1">{{ row.error_message }}</el-text>
            <span v-else>-</span>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="tasks.length === 0 && !loading" description="暂无任务记录" style="padding: 40px 0;" />
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { get } from '../api/request'

const tasks = ref([])
const loading = ref(false)

function statusType(s) {
  return { pending: 'info', running: 'warning', success: 'success', failed: 'danger' }[s] || 'info'
}

function statusText(s) {
  return { pending: '等待中', running: '处理中', success: '成功', failed: '失败' }[s] || s
}

function formatTime(t) {
  if (!t) return null
  return new Date(t).toLocaleString('zh-CN')
}

const todayCount = computed(() => {
  const today = new Date().toDateString()
  return tasks.value.filter(t => {
    if (!t.created_at) return false
    return new Date(t.created_at).toDateString() === today
  }).length
})

onMounted(async () => {
  loading.value = true
  try {
    const res = await get('/api/tasks/', { page_size: 100 })
    tasks.value = res.items || []
  } catch {
    // ignore
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.page-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 20px;
}
</style>
