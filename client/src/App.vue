<template>
  <div id="app-container">
    <!-- 侧边栏 -->
    <el-container>
      <el-aside width="220px" class="app-sidebar">
        <div class="sidebar-header">
          <div class="logo">
            <el-icon :size="28"><Connection /></el-icon>
            <span>1688上品工具</span>
          </div>
        </div>
        <el-menu
          :default-active="currentRoute"
          router
          class="sidebar-menu"
          background-color="#001529"
          text-color="rgba(255,255,255,0.65)"
          active-text-color="#fff"
        >
          <el-menu-item index="/">
            <el-icon><HomeFilled /></el-icon>
            <span>工作台</span>
          </el-menu-item>
          <el-menu-item index="/products">
            <el-icon><Goods /></el-icon>
            <span>商品管理</span>
          </el-menu-item>
          <el-menu-item index="/import">
            <el-icon><Download /></el-icon>
            <span>从1688导入</span>
          </el-menu-item>
          <el-menu-item index="/publish">
            <el-icon><Promotion /></el-icon>
            <span>发布管理</span>
          </el-menu-item>
          <el-menu-item index="/tasks">
            <el-icon><List /></el-icon>
            <span>任务中心</span>
          </el-menu-item>
          <el-menu-item index="/settings">
            <el-icon><Setting /></el-icon>
            <span>系统设置</span>
          </el-menu-item>
        </el-menu>
      </el-aside>

      <el-container>
        <el-header class="app-header">
          <div class="header-left">
            <el-breadcrumb separator="/">
              <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
              <el-breadcrumb-item v-if="currentRoute">{{ currentRouteName }}</el-breadcrumb-item>
            </el-breadcrumb>
          </div>
          <div class="header-right">
            <el-tag type="success" size="small" effect="dark" v-if="apiStatus === 'ok'">
              服务正常
            </el-tag>
            <el-tag type="danger" size="small" effect="dark" v-else>
              服务离线
            </el-tag>
          </div>
        </el-header>

        <el-main class="app-main">
          <router-view />
        </el-main>
      </el-container>
    </el-container>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { get } from './api/request'

const route = useRoute()
const apiStatus = ref('checking')

const routeNames = {
  '/': '工作台',
  '/products': '商品管理',
  '/import': '从1688导入',
  '/publish': '发布管理',
  '/tasks': '任务中心',
  '/settings': '系统设置',
}

const currentRoute = computed(() => route.path)
const currentRouteName = computed(() => routeNames[route.path] || '')

onMounted(async () => {
  try {
    const res = await get('/api/health')
    apiStatus.value = res.status === 'ok' ? 'ok' : 'error'
  } catch {
    apiStatus.value = 'error'
  }
})
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body, #app { height: 100%; }
#app-container { height: 100%; }

.app-sidebar {
  background-color: #001529;
  overflow-y: auto;
}

.sidebar-header {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}

.logo {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
}

.sidebar-menu {
  border-right: none !important;
}

.app-header {
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  height: 60px !important;
}

.app-main {
  background: #f0f2f5;
  min-height: calc(100vh - 60px);
  padding: 20px;
}
</style>
