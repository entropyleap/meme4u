# meme4u 回滚手册（1 页）

> 目标：线上新版本异常时，把服务快速切回上一个已验证镜像。本文是公开仓库通用手册，不写服务器 IP、SSH 私钥路径或生产密钥；实际连接方式只放在本地被忽略的运维手册中。

## 适用边界

- meme4u 无数据库、无用户媒体服务端持久化；回滚只涉及容器镜像与静态前端产物。
- 每次 CD 部署使用不可变镜像：`ghcr.io/entropyleap/meme4u:sha-<commit 前 12 位>`。
- `latest` 只在健康检查通过后更新；精确回滚优先使用 `sha-*` tag。
- Registry 与 VPS 默认保留最近 5 个 `sha-*` 版本；更早版本可能已被清理。

## 1. 找到可回退镜像

在服务器上执行（连接方式见本地 OPS 手册）：

```bash
docker images ghcr.io/entropyleap/meme4u --format '{{.Repository}}:{{.Tag}}  {{.CreatedAt}}'
```

选择目标版本：

```bash
export ROLLBACK_IMAGE=ghcr.io/entropyleap/meme4u:sha-<commit12>
```

## 2. 执行回滚

```bash
cd /opt/meme4u
MEME4U_IMAGE="$ROLLBACK_IMAGE"   docker compose -f docker-compose.prod.yml up -d
```

该命令只重建 `meme4u` 容器，通常只有秒级中断。

## 3. 验证

```bash
curl -sf http://127.0.0.1:8789/healthz
docker ps --filter name=meme4u --format '{{.Names}} {{.Image}} {{.Status}}'
```

再从公网打开一次 meme4u 页面，实际导入一张测试图片并导出 PNG，确认编辑器与导出链路正常。若怀疑静态缓存异常，先强制刷新确认 HTML 与带 hash 的 assets 是否一致，不要直接反复重启容器。

## 4. 什么时候不要只回滚镜像

以下情况要先停止并排查：

- `.env.production` 或 AI 代理配置被改错；
- 边缘代理/Cloudflare 层故障，容器本身健康；
- AI 服务商故障或额度熔断导致 AI 功能不可用；
- 磁盘写满导致容器或 Docker 行为异常。

## 5. 回滚后处理

- 保留失败版本的 Actions 日志与容器日志关键片段；
- 不要手工把 `latest` 指向坏版本；
- 修复后重新走正常 PR → CI → GHCR 固定镜像 → 健康检查链路。
