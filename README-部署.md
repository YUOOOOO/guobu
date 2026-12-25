# 国补管理服务器部署

使用 Docker 时直接按下方步骤从源码构建，不必在宿主机安装 Node.js。手动或 systemd 部署请使用带 node:sqlite 的 Node.js 24，并按 README.md 构建两个前端。仅在已有两个 dist 目录时可跳过前端构建。服务器入口为 start-server.cjs。README-Vue.md 和 start-vue.cmd 主要供本机门店版参考。

## Docker Compose 部署

在安装了 Docker 和 Compose 插件的 Linux 服务器上进入项目根目录（有 Dockerfile 和 compose.yaml 的目录）。镜像从源码构建两个前端，使用 Node.js 24 运行后端。宿主机无需安装 Node.js，构建时需要能访问 Docker Hub 和锁文件使用的 registry.npmmirror.com。不要与占用相同端口的 systemd 服务同时启动。

### 1. 配置访问地址

仅在服务器本机使用时可跳过配置。通过域名访问时，在项目根目录创建或编辑 `.env`，同时填写两个不同的 HTTPS 地址，不加路径和末尾斜杠。

```dotenv
ADMIN_ORIGIN=https://admin.example.com
MOBILE_ORIGIN=https://m.example.com
```

Compose 读取 `.env` 中的这两项。已有 `server.env` 时可将其中的两行复制过来。容器数据目录固定为 `/var/lib/guobu`，使用独立的命名卷 `guobu-data`，不会自动读取宿主机的 `data/` 或 `/var/lib/guobu`。请在同一项目目录下运行后续命令，避免因 Compose 项目名改变而切换到空卷。

### 2. 导入已有数据库（全新安装跳过）

仅适用于首次启动前的空卷。将数据库 ZIP 安全上传到网站目录之外，在 Linux 的 Bash 下执行，将示例路径换成实际文件。下列命令只导入单门店包中的数据库和配套密钥，遇到非空卷会停止。若是多公司迁移，请使用下文的完整备份恢复方式。

```bash
(
  set -euo pipefail
  umask 077
  docker compose build
  tmp=$(mktemp -d)
  unzip /root/guobu-data-20261225-152731.zip -d "$tmp" store.sqlite identity.key
  test -s "$tmp/store.sqlite"
  test "$(wc -c < "$tmp/identity.key")" -eq 32
  tar -C "$tmp" -cf - store.sqlite identity.key | docker compose run --rm -T guobu sh -ec '
    cd "$DELIVERY_DATA"
    test -z "$(ls -A)" || { echo "数据卷非空，已取消导入"; exit 1; }
    tar -xf -
    chmod 600 store.sqlite identity.key
  '
  echo "导入完成，请妥善清理临时目录 $tmp 和上传的 ZIP"
)
```

导入成功后再启动。不要把数据库、密钥或备份文件放进镜像。

### 3. 启动和访问

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 80 guobu
```

默认在服务器本机访问管理端 http://127.0.0.1:3620 和手机端 http://127.0.0.1:3622 。API 端口 3621 仅在容器内部使用。启用域名后按 `nginx.conf.example` 在宿主机配置两个 HTTPS 站点，保留原始 Host 和 Origin，并将上传限制设为至少 34 MB。此时使用配置的域名访问，直接使用 IP 会返回 403。已导入数据库的门店使用原账号登录。

### 4. 备份、恢复和更新

备份时先停止写入。以下命令在宿主机生成包含所有公司数据库、照片和密钥的压缩包。请将备份及 `.env` 安全保存在项目之外。

```sh
umask 077
docker compose stop guobu &&
docker compose run --rm -T guobu tar -C /var/lib/guobu -czf - . > "$HOME/guobu-$(date +%Y%m%d-%H%M%S).tar.gz" &&
docker compose start guobu
```

恢复完整备份时，在目标项目中先执行 `docker compose build`，确保服务未启动，目标卷为空。只使用自己生成并保管的备份。

```sh
docker compose run --rm -T guobu sh -ec 'cd "$DELIVERY_DATA"; test -z "$(ls -A)"; tar -xzf -' < /path/to/guobu-backup.tar.gz
```

恢复成功后执行 `docker compose up -d`。日常更新请先备份，更新源码后执行 `docker compose up -d --build`。普通 `docker compose down` 保留数据卷，**不要使用 `docker compose down -v`**，它会删除数据卷。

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

迁移旧门店时跳过新账号注册。先停止两端写入，备份两边数据，在干净的服务器数据目录中一并恢复原 data 目录下的 store.sqlite、现有 SQLite 日志文件、identity.key 及整个 companies 子目录（如有），设置目录及文件归属 guobu:guobu，目录权限 700，文件权限 600。不要将门店直连配置 mobile.json 和证书复制到反代环境。配置好两个域名再启动，使用原账号登录。请通过受保护的通道单独迁移，妥善保管备份。

## Windows 或手动启动

进入解压后的 guobu 目录，执行 node start-server.cjs。默认数据路径为项目下 data，可先通过 server.env 指定 DELIVERY_DATA 绝对路径。首次在服务器本机打开 http://127.0.0.1:3620 创建账号，然后关闭进程，配置两个域名及 HTTPS 反向代理并重新运行同一命令。手动运行方式需要保持进程在线。不要同时运行 start-vue.cmd。



## 公司账号与数据目录

登录账号全局唯一。两端用同一账号登录即可访问同一公司数据。注册时填写公司名称、账号、密码和固定邀请码，邀请码由部署方单独提供。后端仅保存固定邀请码的摘要，注册成功后直接登录。原门店账号沿用原数据库及名称。新注册账号分别使用数据目录下 companies 子目录内的独立数据库和密钥。迁移或备份须停服并保留整个数据目录，包括 companies 下的全部文件。

升级日期流水号版本前先停服备份，再同步更新后端并重新构建管理端和手机端。每个公司数据库首次打开时会按首次开单时间自动补号，保留内部 UUID。请勿手工重编号。
