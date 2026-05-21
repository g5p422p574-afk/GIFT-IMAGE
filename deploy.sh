#!/bin/bash
# 部署脚本 — 在本地项目根目录执行
# 用法: chmod +x deploy.sh && ./deploy.sh <服务器IP>

set -e

SERVER="${1:?请指定服务器 IP，例如: ./deploy.sh 47.xx.xx.xx}"
REMOTE_DIR="/opt/gift-images"

echo "=== 1. 打包项目 ==="
tar -czf gift-images.tar.gz \
  --exclude=node_modules \
  --exclude='data.db*' \
  --exclude=uploads \
  --exclude=.git \
  --exclude=deploy.sh \
  --exclude=nginx.conf \
  server.js package.json package-lock.json \
  db.js routes/ public/

echo "=== 2. 上传到服务器 ==="
scp gift-images.tar.gz "root@${SERVER}:${REMOTE_DIR}/"

echo "=== 3. 服务器端解压安装 ==="
ssh "root@${SERVER}" << 'ENDSSH'
  cd /opt/gift-images
  tar -xzf gift-images.tar.gz
  npm install --production
  mkdir -p uploads
  rm -f gift-images.tar.gz
ENDSSH

echo "=== 4. 配置 Nginx ==="
scp nginx.conf "root@${SERVER}:/etc/nginx/conf.d/gift-images.conf"
ssh "root@${SERVER}" 'nginx -t && systemctl reload nginx'

echo "=== 5. 启动/重启应用 ==="
ssh "root@${SERVER}" << 'ENDSSH'
  export PATH=$PATH:/usr/local/bin
  if ! command -v pm2 &>/dev/null; then
    npm install -g pm2
  fi
  cd /opt/gift-images
  pm2 delete gift-images 2>/dev/null || true
  pm2 start server.js --name gift-images
  pm2 save
  pm2 startup systemd -u root --hp /root 2>/dev/null || true
  pm2 status
ENDSSH

echo ""
echo "=== 部署完成 ==="
echo "访问地址: http://${SERVER}/gift/"
