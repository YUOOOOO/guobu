# 国补管理服务器部署

从 Git 克隆后，先按 README.md 构建两个前端。使用部署 ZIP 时已附 dist 成品。使用带 node:sqlite 的 Node.js 24，运行成品无需 npm install。服务器使用 start-server.cjs。README-Vue.md 和 start-vue.cmd 主要供本机门店版参考。

## Linux + systemd + Nginx

1. 先在服务器安装 Node.js 24、unzip、Nginx。下面以 root 身份执行。请先用 command -v node 确认路径，若非 /usr/bin/node，修改 guobu.service 的 ExecStart。服务账号需要能访问该路径。

    # Git 方式将已构建的项目放在 /opt/guobu，跳过下面的解压命令。
    unzip guobu-server.zip -d /opt
    cd /opt/guobu
    id guobu || useradd --system --user-group --home-dir /var/lib/guobu --shell /usr/sbin/nologin guobu
    cp server.env.example server.env
    cp guobu.service /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now guobu
    systemctl status guobu

2. 全新部署先保持 server.env 中的域名注释，暂不开反向代理。在自己的电脑打开终端，确保本机 3620 未占用（门店版正在运行时请使用另一台电脑或先关闭本地管理端服务）。将 USER 和 SERVER 换成 SSH 用户和服务器地址。

    ssh -N -L 127.0.0.1:3620:127.0.0.1:3620 USER@SERVER

保持隧道开启，浏览器打开 http://127.0.0.1:3620 创建商家账号。退出登录，按 Ctrl+C 关闭隧道。也可跳过此步骤，配置 HTTPS 后在任一端凭邀请码注册。

3. 将两个域名解析到服务器并准备受信任的 HTTPS 证书。修改 /opt/guobu/server.env，取消前两项的 # 注释，替换为实际域名，不带路径和末尾斜杠。

    ADMIN_ORIGIN=https://admin.example.com
    MOBILE_ORIGIN=https://m.example.com

4. 修改 nginx.conf.example 内两个域名及各自证书路径。仅在 Nginx 的 http 配置已包含 /etc/nginx/conf.d/*.conf 时使用以下路径。宝塔可分别建两个 HTTPS 站点，将示例对应的 location 和 client_max_body_size 放入各自站点。保留原始 Host 和 Origin，禁止将项目目录作为网站静态根目录。

    systemctl restart guobu
    cp nginx.conf.example /etc/nginx/conf.d/guobu.conf
    nginx -t && systemctl reload nginx

管理端指向 127.0.0.1:3620，手机端指向 127.0.0.1:3622。API 3621 只供内部转发。三个端口均只在回环地址监听。浏览器通过对应 HTTPS 域名访问，手机定位和安装 PWA 请使用 HTTPS。建议将访问范围限制在门店 VPN 或受信网络。请勿将本机端口直接开放至公网。

查看日志用 journalctl -u guobu -n 80。出现 403 时检查域名、协议、端口和反代 Host 是否一致。若上传返回 413，请检查每层代理的上传大小限制。

## 数据和更新

压缩包不含账号、客户、送货单、照片、证件密钥或 HTTPS 私钥。systemd 方案由服务创建 /var/lib/guobu 并将数据写入此目录。更新前停服并备份完整数据目录及 server.env，保留原配置。请勿在不同数据目录间混用密钥。

迁移旧门店时跳过新账号注册。先停止两端写入，备份两边数据，在干净的服务器数据目录中一并恢复原 data 目录下的 store.sqlite、现有 SQLite 日志文件和 identity.key，设置目录及文件归属 guobu:guobu，目录权限 700，文件权限 600。不要将门店直连配置 mobile.json 和证书复制到反代环境。配置好两个域名再启动，使用原账号登录。请通过受保护的通道单独迁移，妥善保管备份。

## Windows 或手动启动

进入解压后的 guobu 目录，执行 node start-server.cjs。默认数据路径为项目下 data，可先通过 server.env 指定 DELIVERY_DATA 绝对路径。首次在服务器本机打开 http://127.0.0.1:3620 创建账号，然后关闭进程，配置两个域名及 HTTPS 反向代理并重新运行同一命令。手动运行方式需要保持进程在线。不要同时运行 start-vue.cmd。



## 公司账号与数据目录

登录账号全局唯一。两端用同一账号登录即可访问同一公司数据。注册时填写公司名称、账号、密码和固定邀请码，邀请码由部署方单独提供。后端仅保存固定邀请码的摘要，注册成功后直接登录。原门店账号沿用原数据库及名称。新注册账号分别使用数据目录下 companies 子目录内的独立数据库和密钥。迁移或备份须停服并保留整个数据目录，包括 companies 下的全部文件。

客户档案可录入身份证号码，留空保留原号码，列表默认脱敏。点击查看后 15 秒恢复脱敏。导入身份证号请使用文本列，导出不含身份证号。仅对姓名和手机号匹配且证件号一致的旧单补录客户证件。

现场照片保存在对应公司的 SQLite 数据库。修改水印只更新水印图、缩略图及水印参数。旧照片未保存参数时需重新核对水印。删除会同时删除该照片的原图和水印图。
