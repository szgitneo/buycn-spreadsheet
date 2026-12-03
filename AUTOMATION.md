# BuyCN SEO 壳 — 自动化操作手册

本目录由两个定时任务维护，运行实例请严格按本文件执行，勿自由发挥。

## 任务 A：每周 SEO 壳数据刷新（WEEKLY）

**目标**：用生产库真实数据刷新精选 finds 快照，重建 GitHub Pages 静态站 + Google Sheets feed，推送保收录新鲜度。

**步骤**：

1. SSH 只读拉取生产库快照（key `~/.ssh/buycn_deploy`，主机 `root@47.79.250.235`）：

```bash
DATE=$(date +%Y%m%d)
BASE="D:/work/AI/00-BuyCN/work/richman/github-shell/buycn-spreadsheet/data"
ssh -i ~/.ssh/buycn_deploy root@47.79.250.235 "sqlite3 -separator ',' 'file:/var/www/buycn/data/buycn.db?mode=ro' \"SELECT REPLACE(REPLACE(title_en,'\\\"\\\"',''),',',' '), REPLACE(REPLACE(COALESCE(NULLIF(title_en,''),title),'\\\"\\\"',''),',',' '), price, sales, site FROM products WHERE site IN ('taobao','weidian','1688','xianyu') AND title_en!='' AND price BETWEEN 0.5 AND 3000 AND sales>100 ORDER BY sales DESC LIMIT 400\" > /tmp/buycn_clean_$DATE.csv"
scp -i ~/.ssh/buycn_deploy root@47.79.250.235:/tmp/buycn_clean_$DATE.csv "$BASE/clean-top-$DATE.csv"

# 同步导出商品主图（用于 Pages 大图与表格缩略图；只读）
ssh -i ~/.ssh/buycn_deploy root@47.79.250.235 "sqlite3 'file:/var/www/buycn/data/buycn.db?mode=ro' \".mode json\" \"SELECT goods_id, title, title_en, images, price, sales, site FROM products WHERE site IN ('taobao','weidian','1688','xianyu') AND title_en!='' AND price BETWEEN 0.5 AND 3000 AND sales>100 ORDER BY sales DESC LIMIT 400\"" > "$BASE/product-meta-$DATE.json"
```

2. 校验快照：`wc -l` 应 ≥ 200 行；抽样检查标题非空、价格合理、来源仅 1688/taobao/weidian/xianyu。若异常（行数为 0 或全是空标题），停止并报告，勿推送。

2b. **英文覆盖表校验（强制）**：构建脚本会输出 `CN titles left: N`，必须为 `0`。若 N > 0，说明本周新增了中文标题行——把新中文标题人工翻译成英文，追加到 `data/title-en-overrides.json`（key = CSV 第 2 列原文，value = 英文标题），重建后再推送。不得使用生产库 `title_i18n`，已验证其机翻质量不可用。

3. 重建站点与 Sheets feed（脚本自动选最新 clean-top-*.csv）：

```bash
cd "D:/work/AI/00-BuyCN/work/richman/github-shell/buycn-spreadsheet"
node --check scripts/build-site.js
node scripts/build-site.js
# 构建输出须为：CN titles left: 0 · products with photos: ≈rows · sitemap URLs: 分类数+1
grep -c "<tr data-cat" docs/index.html   # 应 ≥ 200
grep -c "<img " docs/index.html          # 应 ≥ rows+8（主图+精选卡+缩略图）
test -f docs/sitemap.xml && test -f docs/robots.txt && echo "SEO surface OK"
```

4. 提交并推送（**必须走 API 脚本，禁止直接 git push**）：

```bash
git add -A
git commit -m "chore: weekly finds snapshot refresh $DATE"
node scripts/push-via-api.js
```

> 原因：本机代理对 `github.com:443` 的 CONNECT 返回 502，`git push` 会卡 20 秒后超时；`api.github.com` 正常。`scripts/push-via-api.js` 通过 GitHub REST Git Data API 逐 blob 比对上传、建 tree/commit 并快进 `main`，凭据取自本机 GCM（`git credential fill`），无需额外配置。脚本幂等：无变更时输出 `NO-OP` 并退出 0。

5. 验证：Pages 站点 `https://szgitneo.github.io/buycn-spreadsheet/` 返回 200 且含新快照行数、中文 0、含 `<img` 大图；等 Pages builds API 显示最新 commit `built` 后执行 `node scripts/indexnow-push.js`（HTTP 200/202 = 已通知 Bing/Yandex 抓取，9 个 URL）；Google Sheet（`data/google-sheets-feed.csv` 经 IMPORTDATA）自动刷新，无需手动操作。IndexNow key 文件 `docs/<32hex>.txt` 是 Bing 验证凭据，**不得删除或改名**。

**纪律**：
- 只写本仓库目录，不碰生产库（SSH 查询只读 `mode=ro`）。
- 不修改 `scripts/build-site.js` 的分类规则或 UTM 参数，除非另有明确指令。
- 若 push 失败（凭据问题），记录错误并报告，不要改用强制推送。
- README 券包口径保持"welcome coupon pack（见站内当期公告）"，不得写具体金额。

## 任务 B：月度竞对情报重采（MONTHLY）

**目标**：刷新竞对流量情报单源，供管理端【营销分析·竞对流量】页（T-981）与【对标研究】页（T-978）消费。

**数据源与落点**：
- 对标矩阵：`D:/work/AI/00-BuyCN/work/richman/research-20261202/benchmark-traffic-v1.json`（10 家×八维）
- 竞对流量情报：`D:/work/AI/00-BuyCN/work/richman/research-20261203/competitor-traffic-intel-v1.json`（Top10 spreadsheet 站 + operator + 在挂码）

**步骤**：
1. 用 WebFetch/WebSearch 重采 ten spreadsheet 站与三家 operator（BeverlyFinds/GTFINDS26/SSFinds）的在挂码、规模锚、站点状态。
2. 仅更新有可验证来源的字段；无新数据保持原值并标注采集日期。
3. 不编造粉丝数、流量数字；来源页不公开的维持 N/A。
4. 回登 `docs/INDEX.md` 与新日期工作日志（node UTF-8 追加，尾行校验无乱码）。
5. 发现重大变化（竞对关站/新官方自营位/码池结构变动）单独报告 Neo，不自行改页面布局。

**纪律**：
- 固定竞对池 10 家不得自行增删（需 Neo 批准）。
- 官网直连 403/503 不得单独判关站，须网页读取/搜索索引双通道复核。
- 不改任务书/待办清单，月度重采是数据维护，不是新开发任务。
