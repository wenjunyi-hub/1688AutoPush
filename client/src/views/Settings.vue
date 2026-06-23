<template>
  <div class="settings-page">
    <h2 class="page-title">
      <el-icon :size="22"><Setting /></el-icon>
      系统设置
    </h2>

    <el-row :gutter="16">
      <el-col :span="14">
        <!-- API配置 -->
        <el-card shadow="hover" style="margin-bottom: 16px;">
          <template #header><span style="font-weight: 600;">API密钥配置</span></template>
          
          <el-form label-width="140px">
            <el-form-item label="AI API Key">
              <el-input v-model="config.ai_api_key" type="password" show-password placeholder="填写 LLM API Key（如 DeepSeek）" />
              <div class="tip">用于AI优化标题、生成描述等。</div>
            </el-form-item>
            <el-form-item label="AI API地址">
              <el-input v-model="config.ai_base_url" placeholder="如 https://api.deepseek.com/v1" />
            </el-form-item>
            <el-form-item label="AI 模型">
              <el-select v-model="config.ai_model">
                <el-option value="deepseek-chat" label="DeepSeek Chat" />
                <el-option value="gpt-4o-mini" label="GPT-4o Mini" />
                <el-option value="moonshot-v1-8k" label="Kimi" />
                <el-option value="qwen-plus" label="通义千问 Plus" />
              </el-select>
            </el-form-item>
            <el-divider />
            <el-form-item label="小红书 App ID">
              <el-input v-model="config.xhs_app_id" placeholder="开放平台AppID" />
            </el-form-item>
            <el-form-item label="小红书 App Secret">
              <el-input v-model="config.xhs_app_secret" type="password" show-password placeholder="开放平台AppSecret" />
            </el-form-item>
            <el-divider />
            <el-form-item label="抖音 App ID">
              <el-input v-model="config.dy_app_id" placeholder="开放平台AppID" />
            </el-form-item>
            <el-form-item label="抖音 App Secret">
              <el-input v-model="config.dy_app_secret" type="password" show-password placeholder="开放平台AppSecret" />
            </el-form-item>
            <el-divider />
            <el-form-item label="1688 Cookie">
              <div style="display:flex; gap:8px; width:100%;">
                <el-input v-model="config.ali_cookie" type="textarea" :rows="3" placeholder="登录1688后从浏览器获取Cookie" style="flex:1;" />
                <el-button type="info" :icon="Tools" @click="showCookieGuide = true" style="white-space:nowrap;">
                  获取Cookie教程
                </el-button>
              </div>
              <div class="tip">
                <template v-if="cookieStatus === 'valid'">
                  <el-tag size="small" type="success">🔥 有效</el-tag> 从Firefox自动获取到完整Cookie（含_m_h5_tk）
                </template>
                <template v-else-if="cookieStatus === 'partial'">
                  <el-tag size="small" type="warning">⚠ 部分有效</el-tag> 从Firefox获取到Cookie，但可能缺少关键项
                </template>
                <template v-else>
                  <el-tag size="small" type="info">未检测到</el-tag> 非必需，不填则使用免费的模拟预览数据
                </template>
              </div>
            </el-form-item>
          </el-form>
        </el-card>
      </el-col>

      <el-col :span="10">
        <!-- 定价策略 -->
        <el-card shadow="hover" style="margin-bottom: 16px;">
          <template #header><span style="font-weight: 600;">定价策略</span></template>
          <el-form label-width="120px">
            <el-form-item label="小红书加价率">
              <el-input-number v-model="markup.xiaohongshu" :min="1.1" :max="5" :step="0.1" :precision="1" />
              <span style="margin-left: 8px; color: #909399;">= 成本 × {{ markup.xiaohongshu }}</span>
            </el-form-item>
            <el-form-item label="抖音加价率">
              <el-input-number v-model="markup.douyin" :min="1.1" :max="5" :step="0.1" :precision="1" />
              <span style="margin-left: 8px; color: #909399;">= 成本 × {{ markup.douyin }}</span>
            </el-form-item>
            <el-form-item label="平台扣点">
              <el-input-number v-model="platformFee" :min="0" :max="30" :step="1" />
              <span style="margin-left: 8px; color: #909399;">%</span>
            </el-form-item>
          </el-form>
        </el-card>

        <!-- 违禁词管理 -->
        <el-card shadow="hover" style="margin-bottom: 16px;">
          <template #header><span style="font-weight: 600;">违禁词过滤</span></template>
          <el-tag v-for="word in bannedWords" :key="word" closable @close="removeBanned(word)" style="margin: 4px;">
            {{ word }}
          </el-tag>
          <div style="margin-top: 8px;">
            <el-input v-model="newBanned" placeholder="添加违禁词" size="small" style="width: 200px;" />
            <el-button size="small" @click="addBanned" style="margin-left: 8px;">添加</el-button>
          </div>
        </el-card>

        <!-- 平台状态 -->
        <el-card shadow="hover">
          <template #header><span style="font-weight: 600;">平台对接检查</span></template>
          <div v-for="p in platformChecks" :key="p.name" class="check-item">
            <div class="check-label">{{ p.name }}</div>
            <el-tag :type="p.ready ? 'success' : 'danger'" size="small">
              {{ p.ready ? '已配置' : p.reason }}
            </el-tag>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <!-- 底部 -->
    <!-- 底部 -->
    <div style="margin-top: 20px; text-align: right;">
      <el-button type="primary" size="large" @click="saveConfig" :loading="saving">
        保存配置
      </el-button>
      <el-button @click="resetConfig">重置</el-button>
    </div>

    <!-- Cookie 获取引导弹窗 -->
    <el-dialog v-model="showCookieGuide" title="🔥 如何获取1688 Cookie" width="600px">
      <div style="line-height: 1.8;">
        <p><strong>方法一：自动获取（推荐）</strong></p>
        <el-button type="success" @click="fetchFromFirefox" :icon="Tools">
          从Firefox自动获取Cookie
        </el-button>
        <p style="color:#909399;font-size:13px;margin-top:8px;">
          从你正在运行的Firefox浏览器读取1688 Cookie。你需要保持Firefox已登录1688。
          如果后端服务器可以访问你的Firefox cookies文件，即可自动获取（含HttpOnly Cookie）。
        </p>

        <el-divider />

        <p><strong>方法二：手动复制Cookie</strong></p>
        <ol>
          <li>在 <strong>Firefox</strong> 中打开并登录 <a href="https://www.1688.com" target="_blank">1688.com</a></li>
          <li>按 <kbd>F12</kbd> 打开开发者工具</li>
          <li>切换到 <strong>Network</strong>（网络）标签</li>
          <li>刷新页面（<kbd>Ctrl+R</kbd>）</li>
          <li>点击任意一个请求（比如 <code>www.1688.com</code>）</li>
          <li>在右侧 <strong>Request Headers</strong> 中找到 <code>Cookie</code> 字段</li>
          <li><strong>全选复制</strong>整个Cookie值，粘贴到上方输入框</li>
        </ol>

        <el-alert type="warning" :closable="false" style="margin-top:12px;">
          <template #title>
            💡 关键：请从 Network 复制完整 Cookie，而非 console 输入 document.cookie
          </template>
          <p style="font-size:13px;">
            Network 中的 Cookie 包含 HttpOnly 属性（如 <code>_m_h5_tk</code>、<code>EGG_SESS</code>），
            只有这些完整 Cookie 才能通过服务器的1688验证。
          </p>
        </el-alert>
      </div>
      <template #footer>
        <el-button @click="showCookieGuide = false">知道了</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Tools } from '@element-plus/icons-vue'
import { get, put } from '../api/request'

const saving = ref(false)
const showCookieGuide = ref(false)
const cookieStatus = ref('unknown')

const config = reactive({
  ai_api_key: '',
  ai_base_url: 'https://api.deepseek.com/v1',
  ai_model: 'deepseek-chat',
  xhs_app_id: '',
  xhs_app_secret: '',
  dy_app_id: '',
  dy_app_secret: '',
  ali_cookie: '',
})

const markup = reactive({
  xiaohongshu: 1.5,
  douyin: 1.3,
})

const platformFee = ref(5)

const bannedWords = ref([
  '最', '第一', '首选', '全网', '绝对', '百分百',
  '正品', '保真', '无效退款', '国家级', '顶级', '永久',
])

const newBanned = ref('')

const platformChecks = computed(() => [
  { name: 'AI文案生成', ready: !!config.ai_api_key, reason: '需填写API Key' },
  { name: '小红书发布', ready: !!(config.xhs_app_id && config.xhs_app_secret), reason: '需填写AppID和Secret' },
  { name: '抖音发布', ready: !!(config.dy_app_id && config.dy_app_secret), reason: '需填写AppID和Secret' },
  { name: '1688采集', ready: true, reason: '可选配置' },
])

function addBanned() {
  if (newBanned.value && !bannedWords.value.includes(newBanned.value)) {
    bannedWords.value.push(newBanned.value)
    newBanned.value = ''
  }
}

function removeBanned(word) {
  bannedWords.value = bannedWords.value.filter(w => w !== word)
}

async function saveConfig() {
  saving.value = true
  try {
    const body = {
      ai_api_key: config.ai_api_key,
      ai_base_url: config.ai_base_url,
      ai_model: config.ai_model,
      xhs_app_id: config.xhs_app_id,
      xhs_app_secret: config.xhs_app_secret,
      dy_app_id: config.dy_app_id,
      dy_app_secret: config.dy_app_secret,
      ali_cookie: config.ali_cookie,
      markup_xiaohongshu: markup.xiaohongshu,
      markup_douyin: markup.douyin,
      platform_fee: platformFee.value,
      banned_words: bannedWords.value,
    }
    await put('/api/config/', body)
    ElMessage.success('配置已保存！更改将在下次操作时生效')
  } catch (e) {
    ElMessage.error('保存失败: ' + (e.message || '网络错误'))
  } finally {
    saving.value = false
  }
}

async function loadConfig() {
  try {
    const res = await get('/api/config/')
    if (res.ai_base_url) config.ai_base_url = res.ai_base_url
    if (res.ai_model) config.ai_model = res.ai_model
    if (res.markup_xiaohongshu) markup.xiaohongshu = res.markup_xiaohongshu
    if (res.markup_douyin) markup.douyin = res.markup_douyin
    if (res.platform_fee) platformFee.value = res.platform_fee
    if (res.banned_words) bannedWords.value = res.banned_words
  } catch { /* 静默 */ }
}

function resetConfig() {
  config.ai_api_key = ''
  config.ai_base_url = 'https://api.deepseek.com/v1'
  config.ai_model = 'deepseek-chat'
  config.xhs_app_id = ''
  config.xhs_app_secret = ''
  config.dy_app_id = ''
  config.dy_app_secret = ''
  config.ali_cookie = ''
  markup.xiaohongshu = 1.5
  markup.douyin = 1.3
  platformFee.value = 5
  ElMessage.success('已重置（尚未保存）')
}

async function checkCookieStatus() {
  try {
    const res = await get('/api/config/')
    if (res.ali_cookie) {
      const hasTK = res.ali_cookie.includes('_m_h5_tk')
      cookieStatus.value = hasTK ? 'valid' : 'partial'
      if (res.ali_cookie !== config.ali_cookie) {
        config.ali_cookie = res.ali_cookie
      }
    } else {
      cookieStatus.value = 'unknown'
    }
  } catch {
    cookieStatus.value = 'unknown'
  }
}

async function fetchFromFirefox() {
  try {
    const res = await get('/api/config/fetch-cookie')
    if (res.cookie) {
      config.ali_cookie = res.cookie
      ElMessage.success('已自动从Firefox获取Cookie')
      cookieStatus.value = res.has_tk ? 'valid' : 'partial'
    } else {
      ElMessage.info('无法从Firefox获取Cookie，请手动获取')
    }
  } catch (e) {
    ElMessage.warning('获取失败: ' + (e.message || ''))
  }
}

onMounted(() => {
  loadConfig()
  checkCookieStatus()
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

.tip {
  font-size: 12px;
  color: #909399;
  margin-top: 4px;
}

.check-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid #f5f5f5;
}

.check-label {
  font-weight: 500;
}
</style>
