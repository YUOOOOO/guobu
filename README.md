# 国补管理

管理端和手机端分别使用 Vue 3 与 Element Plus，共用 Node.js 和 SQLite 后端。支持送货单、客户管理、现场签字、照片水印、打印和 Excel 导出。

## 从源码启动

使用 Node.js 24。仓库不包含构建产物，首次使用和前端更新后，在项目根目录执行以下命令。

    npm --prefix frontend ci
    npm --prefix frontend run build
    npm --prefix mobile ci
    npm --prefix mobile run build
    node start-server.cjs

在[电脑管理端](http://127.0.0.1:3620)创建商家账号，再打开[手机端预览](http://127.0.0.1:3622)。后端在本机 3621 端口运行。

## 服务器部署

先构建两个前端，再按[部署说明](README-部署.md)配置运行目录、商家账号、域名和 HTTPS。使用 systemd 时由服务负责启动，无需另外执行 node start-server.cjs。

- [门店使用说明](README-Vue.md)
- [环境变量示例](server.env.example)
- [Nginx 配置示例](nginx.conf.example)

默认数据目录为 data。数据库和 identity.key 需一起备份，禁止将业务数据、私钥或实际环境配置提交到 Git。
