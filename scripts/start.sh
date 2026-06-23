#!/bin/bash
# 1688 Auto Publisher 启动脚本
# 使用 Node.js 后端（推荐）
#
# 在你的本地电脑上跑，系统自动从 Firefox 读取 Cookie
# 无需手动配置，保持 Firefox 登录 1688.com 即可

set -e

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend-node"
CLIENT_DIR="$PROJECT_DIR/client"

echo "========================================"
echo "  1688 Auto Publisher"
echo "========================================"
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 需要安装 Node.js 18+"
    echo "   下载: https://nodejs.org/"
    exit 1
fi
echo "✅ Node.js $(node -v)"

# 安装依赖
echo ""
echo "📦 安装依赖..."
cd "$BACKEND_DIR"
[ ! -d "node_modules" ] && npm install
cd "$CLIENT_DIR"
[ ! -d "node_modules" ] && npm install

# 启动后端
echo ""
echo "🚀 启动后端..."
cd "$BACKEND_DIR"
node index.js &
BACKEND_PID=$!
sleep 2

# 启动前端
echo ""
echo "🚀 启动前端..."
cd "$CLIENT_DIR"
npx vite --port 3000 &
FRONTEND_PID=$!

echo ""
echo "========================================"
echo "  ✅ 启动完成"
echo ""
echo "  🌐 前端: http://localhost:3000"
echo "  🔌 API:  http://localhost:8000"
echo ""
echo "  🔑 系统会自动从 Firefox 获取 1688 Cookie"
echo "     确保 Firefox 已登录 1688.com"
echo ""
echo "  按 Ctrl+C 停止"
echo "========================================"

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" SIGINT SIGTERM
wait
