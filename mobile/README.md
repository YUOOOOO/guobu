# 国补管理 · 手机端 PWA
使用 Node.js 22.21.1 或 24 LTS。在当前项目目录运行 npm start 即可使用已构建的 dist，电脑本机入口 http://127.0.0.1:3622/ 。开发时先 npm ci 再 npm run dev。重新编译用 npm run build。开发和正式服务使用相同端口，分别启动。
两个独立前端均通过 /api 代理访问本机 3621 接口。后端在 backend 目录独立运行 npm start。首次创建账号应在管理端完成。手机实机访问请按上级 README-Vue.md 配置 HTTPS。