#!/bin/bash
# 1688 Auto Publisher 快速启动脚本（本地运行版）
# 启动 Node.js 后端 + 前端
# 
# 在你的本地电脑上运行，配合 Firefox 已登录 1688 的状态，
# 系统会自动从 Firefox 读取 Cookie！不需要手动配置 Cookie。
#
# 前置条件：
#   1. 安装 Node.js 18+
#   2. 在 Firefox 中登录 1688.com
#   3. 运行本脚本

set -e

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$PROJECT_DIR/backend-node"
CLIENT_DIR="$PROJECT_DIR/client"

echo "========================================"
echo "  1688 Auto Publisher - 本地启动"
echo "========================================"
echo ""

# 检查 Node.js
if ! command -v node &> /dev/null; then
    echo "❌ 需要安装 Node.js 18+"
    echo "   下载: https://nodejs.org/"
    exit 1
fi

NODE_VER=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VER" -lt 18 ]; then
    echo "❌ Node.js 版本过低: $(node -v)，需要 18+"
    exit 1
fi
echo "✅ Node.js $(node -v)"

# 安装后端依赖
echo ""
echo "📦 安装后端依赖..."
cd "$BACKEND_DIR"
if [ ! -d "node_modules" ]; then
    npm install
fi

# 安装前端依赖
echo ""
echo "📦 安装前端依赖..."
cd "$CLIENT_DIR"
if [ ! -d "node_modules" ]; then
    npm install
fi

# 检查 Firefox 是否已登录 1688
echo ""
echo "🔍 检测 Firefox 登录状态..."
FF_PROFILE=""
for p in "$HOME/.mozilla/firefox" "$HOME/snap/firefox/common/.mozilla/firefox"; do
    if [ -f "$p/profiles.ini" ]; then
        FF_DIR=$(grep '^Path=' "$p/profiles.ini" | head -1 | sed 's/Path=//')
        if [ -n "$FF_DIR" ] && [ -d "$p/$FF_DIR" ]; then
            FF_PROFILE="$p/$FF_DIR"
            break
        fi
    fi
done

if [ -n "$FF_PROFILE" ]; then
    SQLITE="$FF_PROFILE/cookies.sqlite"
    if [ -f "$SQLITE" ]; then
        # 尝试读取 Cookie（不锁文件）
        TMPDB="/tmp/ff_check_$$.sqlite"
        cp "$SQLITE" "$TMPDB" 2>/dev/null || true
        if [ -f "$TMPDB" ]; then
            COOKIE_COUNT=$(python3 -c "
import sqlite3, sys
try:
    conn = sqlite3.connect('$TMPDB')
    c = conn.execute(\"SELECT count(*) FROM moz_cookies WHERE host LIKE '%1688.com'\")
    print(c.fetchone()[0])
except: print(0)
conn.close()
" 2>/dev/null) || COOKIE_COUNT=0
            rm -f "$TMPDB"
            if [ "$COOKIE_COUNT" -gt 0 ] 2>/dev/null; then
                echo "✅ Firefox 已登录 1688（$COOKIE_COUNT 项 Cookie）"
            else
                echo "⚠️  Firefox 中未检测到 1688 Cookie"
                echo "   请先在 Firefox 中打开并登录 https://www.1688.com"
            fi
        fi
    fi
else
    echo "⚠️  未找到 Firefox 配置文件"
    echo "   如果已安装 Firefox，请先登录 1688.com"
fi

# 启动后端
echo ""
echo "🚀 启动后端服务..."
cd "$BACKEND_DIR"
node index.js &
BACKEND_PID=$!
echo "   后端 PID: $BACKEND_PID"

# 等待后端启动
sleep 2

# 启动前端
echo ""
echo "🚀 启动前端服务..."
cd "$CLIENT_DIR"
npx vite --port 3000 &
FRONTEND_PID=$!
echo "   前端 PID: $FRONTEND_PID"

echo ""
echo "========================================"
echo "  ✅ 启动完成！"
echo ""
echo "  🌐 前端页面: http://localhost:3000"
echo "  🔌 API接口:  http://localhost:8000"
echo ""
echo "  📌 使用说明："
echo "    1. 保持 Firefox 登录 1688.com"
echo "    2. 打开前端页面进行搜索"
echo "    3. 系统自动使用 Firefox Cookie 获取真实数据"
echo "    4. 如果搜索不到真实数据，打开 Settings"
echo "       页面点「获取Cookie教程」手动获取"
echo ""
echo "  按 Ctrl+C 停止所有服务"
echo "========================================"

# 等待
trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; echo '已停止'; exit" SIGINT SIGTERM
wait
