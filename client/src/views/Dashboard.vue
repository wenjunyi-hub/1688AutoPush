<template>
  <div class="dashboard">
    <h2 class="page-title">
      <el-icon :size="22"><HomeFilled /></el-icon>
      工作台
    </h2>

    <!-- 统计卡片 -->
    <el-row :gutter="16" class="stat-cards">
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-value">{{ stats.total }}</div>
          <div class="stat-label">商品总数</div>
          <el-icon class="stat-icon"><Goods /></el-icon>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-value">{{ stats.ai_processed }}</div>
          <div class="stat-label">AI已处理</div>
          <el-icon class="stat-icon"><MagicStick /></el-icon>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-value">{{ stats.published }}</div>
          <div class="stat-label">已发布</div>
          <el-icon class="stat-icon"><CircleCheckFilled /></el-icon>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="hover" class="stat-card">
          <div class="stat-value">{{ stats.pending }}</div>
          <div class="stat-label">待处理</div>
          <el-icon class="stat-icon"><Clock /></el-icon>
        </el-card>
      </el-col>
    </el-row>

    <!-- 主功能区 -->
    <el-row :gutter="16" style="margin-top: 20px;">
      <el-col :span="16">
        <!-- 快速操作 -->
        <el-card shadow="hover" style="margin-bottom: 16px;">
          <template #header>
            <span style="font-weight: 600;">快速操作</span>
          </template>
          <el-row :gutter="12">
            <el-col :span="8">
              <el-button type="primary" size="large" style="width: 100%; height: 80px;" @click="$router.push('/import')">
                <el-icon :size="20"><Download /></el-icon>
                <div style="margin-top: 4px;">从1688导入</div>
              </el-button>
            </el-col>
            <el-col :span="8">
              <el-button type="success" size="large" style="width: 100%; height: 80px;" @click="batchAIProcess">
                <el-icon :size="20"><MagicStick /></el-icon>
                <div style="margin-top: 4px;">AI处理待上架</div>
              </el-button>
            </el-col>
            <el-col :span="8">
              <el-button type="warning" size="large" style="width: 100%; height: 80px;" @click="$router.push('/publish')">
                <el-icon :size="20"><Promotion /></el-icon>
                <div style="margin-top: 4px;">发布商品</div>
              </el-button>
            </el-col>
          </el-row>
        </el-card>

        <!-- 发布任务面板 -->
        <el-card shadow="hover">
          <template #header>
            <span style="font-weight: 600;">发布任务</span>
          </template>
          <el-empty v-if="tasks.length === 0" description="暂无发布任务" />
          <el-timeline v-else>
            <el-timeline-item
              v-for="task in tasks.slice(0, 5)"
              :key="task.id"
              :type="task.status === 'success' ? 'success' : task.status === 'failed' ? 'danger' : 'primary'"
              :timestamp="task.created_at"
            >
              <div>
                <strong>#{{ task.product_id }}</strong>
                → {{ task.platform === 'xiaohongshu' ? '小红书' : '抖音' }}
                <el-tag :type="task.status === 'success' ? 'success' : task.status === 'failed' ? 'danger' : 'warning'" size="small" style="margin-left: 8px;">
                  {{ task.status === 'success' ? '成功' : task.status === 'failed' ? '失败' : '处理中' }}
                </el-tag>
              </div>
            </el-timeline-item>
          </el-timeline>
        </el-card>
      </el-col>

      <el-col :span="8">
        <!-- 平台状态 -->
        <el-card shadow="hover">
          <template #header>
            <span style="font-weight: 600;">平台接入状态</span>
          </template>
          <div v-for="p in platformStatus" :key="p.key" class="platform-item">
            <div class="platform-info">
              <el-icon :size="20" :color="p.configured ? '#67c23a' : '#909399'">
                <Connection />
              </el-icon>
              <span>{{ p.name }}</span>
            </div>
            <div class="platform-detail">
              <span class="label">加价率：</span>
              <span class="value">{{ (p.markup - 1) * 100 }}%</span>
            </div>
            <el-tag :type="p.configured ? 'success' : 'info'" size="small">
              {{ p.configured ? '已配置' : '未配置' }}
            </el-tag>
          </div>
        </el-card>

        <!-- 最近商品 -->
        <el-card shadow="hover" style="margin-top: 16px;">
          <template #header>
            <span style="font-weight: 600;">最近导入</span>
          </template>
          <el-empty v-if="recentProducts.length === 0" description="暂无导入记录" />
          <div v-for="p in recentProducts" :key="p.id" class="recent-product" @click="$router.push('/products')">
            <div class="product-info">
              <div class="product-title">{{ p.ali_title || '无标题' }}</div>
              <div class="product-meta">
                ¥{{ p.ali_price }} | 
                <el-tag :type="statusTag(p.status)" size="small">{{ statusText(p.status) }}</el-tag>
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { get, post } from '../api/request'

const stats = ref({ total: 0, ai_processed: 0, published: 0, pending: 0 })
const tasks = ref([])
const platformStatus = ref([])
const recentProducts = ref([])

function statusTag(s) {
  return { pending: 'info', draft: 'warning', ai_processed: 'primary', reviewed: 'success', published: 'success', failed: 'danger' }[s] || 'info'
}
function statusText(s) {
  return { pending: '待处理', draft: '草稿', ai_processed: 'AI已处理', reviewed: '已审核', published: '已发布', failed: '失败' }[s] || s
}

async function loadData() {
  try {
    const [prodRes, taskRes, platformRes] = await Promise.all([
      get('/api/products/', { page_size: 1000 }),
      get('/api/tasks/', { page_size: 20 }),
      get('/api/platforms/status'),
    ])
    
    const items = prodRes.items || []
    stats.value = {
      total: items.length,
      ai_processed: items.filter(i => i.status === 'ai_processed').length,
      published: items.filter(i => i.status === 'published').length,
      pending: items.filter(i => i.status === 'pending' || i.status === 'draft').length,
    }
    
    tasks.value = taskRes.items || []
    platformStatus.value = platformRes.platforms || []
    recentProducts.value = items.slice(0, 5)
  } catch (e) {
    console.error('加载失败:', e)
  }
}

async function batchAIProcess() {
  try {
    // 获取所有待处理商品
    const res = await get('/api/products/', { status: 'pending' })
    const ids = (res.items || []).map(p => p.id)
    if (ids.length === 0) {
      ElMessage.info('没有待处理的商品')
      return
    }
    
    await post('/api/products/batch-process-ai', { ids })
    ElMessage.success(`AI处理完成，共处理 ${ids.length} 个商品`)
    await loadData()
  } catch (e) {
    ElMessage.error('AI处理失败: ' + e.message)
  }
}

onMounted(loadData)
</script>

<style scoped>
.page-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  font-size: 20px;
}

.stat-cards .stat-card {
  position: relative;
  overflow: hidden;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  color: #303133;
}

.stat-label {
  font-size: 14px;
  color: #909399;
  margin-top: 4px;
}

.stat-icon {
  position: absolute;
  right: 16px;
  top: 16px;
  font-size: 32px;
  color: rgba(0,0,0,0.08);
}

.platform-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 0;
  border-bottom: 1px solid #f0f0f0;
}
.platform-item:last-child { border-bottom: none; }

.platform-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}

.platform-detail {
  font-size: 12px;
  color: #909399;
  .label { color: #909399; }
  .value { color: #303133; font-weight: 600; }
}

.recent-product {
  padding: 8px 0;
  cursor: pointer;
  border-bottom: 1px solid #f5f5f5;
}
.recent-product:last-child { border-bottom: none; }
.recent-product:hover { background: #fafafa; }

.product-title {
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.product-meta {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}
</style>
