# dsh-stealth-ticker

DeepSeek Harness 的**低调行情栏**。窗口底部只占 **32px**，扫一眼就能看到 A 股、港股、加密货币和现货金银的行情。

- **灰色隐蔽色**。现价和涨跌幅统一用灰色显示，数字照常更新，界面上少一排醒目的红绿。
- **一键收起**。点横条右侧的「—」，就会收成右下角 **30px 高**的小胶囊，点胶囊即可展开。
- **自选标的**。在「设置 → 行情看板」里搜索添加、拖动排序或切换配色。行情自动刷新，无需 API Key。

## 灰色模式预览

在「设置 → 行情看板 → 涨跌配色」选「灰色伪装色（不区分涨跌）」。这时仍可通过涨跌幅前的正负号看方向。

![灰色隐蔽色的底部行情横条，横条上显示各标的的现价和涨跌幅](assets/screenshot.png)

*横条特写，放大 3 倍。*

本项目基于 [FeiZhuNiU-INFJA/dsh-stock-ticker](https://github.com/FeiZhuNiU-INFJA/dsh-stock-ticker) 的界面外观独立重写，使用 Host 端原生 `fetch` 获取数据，并新增设置页、搜索、拖动排序和刷新状态提示。

## 功能

### 横条

- 32px 高，半透明 + `backdrop-filter: blur`，颜色跟随 DSH 主题变量（`--dsw-alias-*`）
- 每个标的显示：名称、现价、涨跌幅（等宽数字，`tabular-nums`，跳动不抖位）
- 价格与涨跌幅统一保留两位小数；取不到值时显示 `--`，涨跌为 0 时用主题前景色而非红/绿
- 右侧「—」收起为右下角 30px 胶囊，点击胶囊展开
- 标的按你排的顺序渲染；某一轮某个数据源失败时**保留上一次的价格**，不会整条消失

### 缺值与陈旧报价

报价的可靠性有两条硬规则，避免界面给出比底层数据更确定的信号：

- **缺值不会被当成 0。** 腾讯空价格字段、Binance `null` 价格、空白或非法数字都不再转成 `0`；这类标的直接不进入本轮报价，首次出现时显示 `--`。真实的零涨跌（`0` / `-0`）仍正常显示为 `0.00%`。
- **陈旧报价明确标注。** 某个数据源本轮失败时，Host 会在响应里返回 `missing`（本轮没拿到有效报价的 code 列表）。客户端保留这些标的的上一次有效价格，但整行变淡、价格与涨跌幅用灰色虚线下划线 + 斜体标出，鼠标悬停提示「行情未更新（数据源暂时不可用，显示的是上一次有效报价）」，不再伪装成刚刚更新过。恢复后标记自动清除。

### 刷新状态圆环

「行情」两字右边有一个 13px 的圆环，它既是倒计时也是**健康状态指示**：

| 状态 | 表现 |
|---|---|
| 正常 | 顺时针匀速走完一圈，每次**成功**取到数据后从满圈重新开始 |
| 部分更新 | 圆环变**琥珀色**并继续走（本轮确实有数据落地，但部分标的仍是上次有效值）；悬停提示「部分数据源未更新，部分行情为上次有效值（约 X.X 秒后重试）」 |
| 失败 | 全部标的保留上次有效报价并标为陈旧，整圈变红并**冻结在满圈**。鼠标悬停可查看上次成功时间。行情服务返回失败或请求本身抛错时都进入此状态。 |

关键点：**只有成功才推进动画 key**，失败不会重启动画。所以「圈不动」本身就是「数据没在更新」的信号。三种状态互斥且可辨：正常 = 走圈，部分更新 = 琥珀色走圈，全失败 = 红色冻结。

圆环走完的时长 = `5s + 上一次请求耗时`，因为下一次请求是在上一次**完成之后**再等 5 秒发起。这样圆环恰好在数据落地的时刻走空，而不是在整个请求窗口里空着转（那看起来像卡死）。悬停提示会给出实际跨度，例如「距离下次刷新（约 5.8 秒）」。

### 搜索添加标的

设置页不再用勾选网格，改成两个搜索栏 + 一组贵金属快捷按钮：

- **A股 / 港股**：输入代码、名称或拼音都能搜。`000001` → 上证指数 + 平安银行；`腾讯` → 腾讯控股等；`HSBC` → 汇丰控股。数据来自腾讯 smartbox（`smartbox.gtimg.cn`），返回 sh/sz/hk 三个市场
- **加密货币**：输入币种代码，按基础币种或完整交易对前缀匹配，只列 Binance 的 USDT 对。`BTC`、`sol`、`PEPE` 都能命中
- **贵金属**：伦敦金 `hf_XAU` / 伦敦银 `hf_XAG` 两个一键按钮（新浪源）

输入即搜（280ms 防抖），下拉候选里已添加的标的会显示「已添加」，不会重复添加。

### 排序与配色

- **拖动排序**：横条上的标的和设置页的 chip 都能拖。拖动过程中其它标的会**实时让位**（用 flexbox `order` 做视觉预览，DOM 顺序全程不动，松手时才落盘）—— 这既避免了拖动时 DOM 节点被移动导致 Chromium 中断拖拽，也让手感即时
- **三套涨跌配色**（设置页切换）：
  - `红涨绿跌`（默认，A股习惯）：涨 `#ff3b30`、跌 `#00e08a`
  - `绿涨红跌`（国际习惯）：反过来
  - `灰色伪装色`：现价和涨跌幅统一为 `#8f96a3`，涨跌方向由正负号表示。
- **总开关**：关掉后横条收起为胶囊

所有配置存在浏览器 `localStorage` 的 `dsh-market-ticker:settings` 键下，横条与设置页共享同一份状态并即时互相同步。包名变更时保留这个历史键，以便继续读取同一页面来源下的已有配置。旧版基于 `codes` 的配置会自动迁移成 `symbols: [{code, name}]`。

## 数据源

| 市场 | 数据源 | 接口 | 说明 |
|---|---|---|---|
| A股 / 港股 / 指数 | 腾讯 | `qt.gtimg.cn/q=<code,...>` | `~` 分隔；`f[3]` 现价、`f[32]` 涨跌幅；用 `v_<fullCode>=` 行首精确匹配，避免裸码歧义 |
| 加密货币 | Binance | `data-api.binance.vision/api/v3/ticker/24hr` | 取 `lastPrice` / `priceChangePercent` |
| 现货黄金 / 白银 | 新浪 | `hq.sinajs.cn/list=hf_XAU` | 需 `Referer: https://finance.sina.com.cn`；`f[0]` 现价、`f[1]` 昨收 |
| 标的搜索（A/港） | 腾讯 smartbox | `smartbox.gtimg.cn/s3/?q=&t=all` | 返回 `市场~代码~名称~拼音~类型`，中文是 `\uXXXX` 转义 |
| 标的搜索（币） | Binance | `api/v3/ticker/price` | 全 USDT 对，Host 侧缓存 5 分钟 |

注意两点网络现实：

- Binance 主站 `api.binance.com` 在部分网络会超时/451，插件固定走 `data-api.binance.vision`
- 腾讯/新浪返回 GBK，但解析用到的字段（代码、价格、百分比）都是 ASCII，显示名来自配置或搜索接口，因此不做转码

`hf_AUTD`（上海金）/ `hf_AGTD`（上海银）实测返回空串，已从候选中剔除。

## 安装

支持范围为 DSH `>=0.2.2-rc.5 <0.3.0-0`。已在 DSH `0.2.2-rc.5` 的 Web profile 验证打包安装、启动和报价路由。Node 要求为 `^22.19.0 || >=24.0.0`。

下方命令以 DSH Desktop 的 `desktop` profile 为例。浏览器版通常使用 `web`，请替换成您实际使用的 profile 名称。

**本地目录安装**（开发时用这个，改文件即时生效）：

```bash
dsh plugin --profile desktop add file:D:/path/to/dsh-stealth-ticker
```

**从 GitHub 安装**：

```bash
dsh plugin --profile desktop add github:cover17/dsh-stealth-ticker
```

也可以让 DSH 的 `plugin_manager` 直接装本地目录（`install_bundle`）。

装完需要 **重启 DSH Desktop** —— 新增的设置页分区（`settings.section`）只在启动时注册进设置导航。

日常迭代时，插件代码重载用：

```
plugin_manager set_plugin target="include:stock-ticker" enabled:false
plugin_manager set_plugin target="include:stock-ticker" enabled:true
```

客户端改动则需要 **Ctrl+R** 刷新窗口。注意重载会导致本地 HTTP 端口变化，这是正常现象。

## 使用

1. 打开「设置 → **行情看板**」
2. 「A股 / 港股」或「加密货币」搜索栏里输入代码/名称/拼音，从下拉里点「添加」
3. 在「已添加标的」里拖动 chip 调整顺序，点 `×` 删除
4. 选配色：红涨绿跌 / 绿涨红跌 / 灰色
5. 「显示行情横条」控制开关，「恢复默认」回到出厂 7 项

默认清单：上证指数、创业板指、科创50、恒生科技、BTC、ETH、伦敦金。

## 实现

**两个同源 HTTP 路由**（Host 端，Node 原生 `fetch`，绕开浏览器的 CORS 与 GBK 问题）：

| 路由 | 参数 | 返回 |
|---|---|---|
| `/dsh-stock-ticker/quotes` | `symbols` = 标的数组 JSON（`[{code,name}]`），为空数组即不抓 | `{ok, empty, items:[{name, code, price, changePct}], missing:[code]}` |
| `/dsh-stock-ticker/search` | `type` = `cn` / `crypto` / `metal`，`q` = 关键词 | `{ok, items:[{code, name, source, type}]}` |

正常报价响应（`quotes` 和动态 RPC `getQuotes` 使用相同字段）：`ok` 表示本轮至少拿到一个有效报价；`empty` 表示压根没请求标的（不是错误）；`items` 只含本轮有有效价格的报价；`missing` 是请求了但没拿到有效价格的 code 列表（源超时或字段缺失），客户端据此保留旧价并标陈旧。三源全失败时 `ok:false`，空清单时 `empty:true`。

HTTP 报价路由的参数处理：省略 `symbols` 或传入非数组的有效 JSON 时使用默认清单。传入空数组 `[]` 时不请求上游。数组项为空，或其 `code` 不是非空字符串时，返回 400，无法解析的 JSON 返回 500。

**只抓你添加的标的**：客户端把 `symbols` 随每次请求传给 Host，Host 按 `code` 前缀推断数据源（`sh`/`sz`/`hk` → 腾讯，`hf_` → 新浪，其余 → Binance），按源分组批量请求 —— 每个源一个 HTTP 请求，与标的数量无关。没添加的标的完全不抓。缺值（空串 / `null` / 非法数字）在解析阶段就过滤掉，不会变成 `0`。

**刷新节奏**：自重排 `setTimeout`，下一次请求在上一次**完成后**再等 `REFRESH_MS`（5000ms）发起，慢响应不会堆积请求。定时器与圆环动画共用同一个 `REFRESH_MS` 常量，不会漂移。

**模块形态**：同一份逻辑有两套入口 —— `lib/*`（bundle 形态，实际安装时加载，走 `window.__ModuleLoader__`）和根目录的 `host.js` / `client.js`（动态插件 `cordis_define` 形态）。改功能时两边都要同步。

## 项目结构

```
dsh-stealth-ticker/
├── lib/
│   ├── index.js        # Host 入口：CONFIG 默认池 + 三源抓取 + /quotes 与 /search 路由
│   └── client.js       # Client：横条 UI + 设置页 + 轮询 + 圆环（bundle 实际加载版）
├── host.js             # 动态插件版 Host（同一份抓取/搜索逻辑）
├── client.js           # 动态插件版 Client（同一份 UI）
├── cordis.patch.yml    # bundle patch：插入 stock-ticker loader entry
├── locale/{zh,en}.json # 插件标题与描述
├── icon.svg            # 36x36 插件图标
├── assets/screenshot.png     # 当前版本横条特写（灰色伪装色，3x）
├── test/               # 无依赖断言：拖动排序 / 报价契约 / 圆环三态 / 陈旧渲染与恢复
├── CHANGELOG.md
├── LICENSE
└── package.json
```

从 0.5.6 起，包名为 `dsh-stealth-ticker`。已安装本项目旧包 `dsh-stock-ticker` 的用户，请在同一 profile 移除旧包后再安装新版。加载条目 ID 仍是 `stock-ticker`，行情路由前缀仍是 `/dsh-stock-ticker/`。升级时请保留同一页面来源的浏览器存储。

## 已知限制

- 横条的视觉效果（32px 高度、字体、间距）与本机 DSH 主题强相关，深色主题下验证最充分
- 设置页首次安装后必须重启 DSH Desktop 才会出现在设置导航里
- 贵金属只提供伦敦金/银两个固定项（搜索框按名称子串匹配，`黄金` 匹配不到「伦敦金」，但走快捷按钮不受影响）
- 港股延迟与 A股一致（腾讯源），不适合做高频交易决策
- 价格仅供参考，以交易所为准

## 开发校验

在 Git 源码检出目录运行下列命令。开发测试和动态插件入口随源码提供。

```bash
# bundle 形态语法（lib/* 是 ESM）
node --input-type=module --check < lib/client.js
node --input-type=module --check < lib/index.js

# 动态插件形态（根目录两个文件是函数体，不是模块；用 node -e 编译而不执行）
node -e "new Function('React','styles','host','ctx','window','harness',require('fs').readFileSync('client.js','utf8'))"
node -e "new Function('ctx','harness',require('fs').readFileSync('host.js','utf8'))"

# 逻辑测试（零依赖，直接 node 跑）
node test/test-drag-controller.cjs    # 16 passed
node test/test-quote-contract.cjs     # 62 passed（两个 Host 入口共用同一组 fixtures）
node test/test-refresh-ring.cjs       # 27 passed
node test/test-stale-item.cjs         # 11 passed
node test/test-refresh-recovery.cjs   # 两种客户端：请求异常、旧价标记与恢复
node test/test-client-registration.cjs # 客户端注册 ID 和两端模块名与包名一致

# 打包清单
npm pack --dry-run --json --ignore-scripts
```

测试脚本的做法是从真实源码里**抽取函数**再喂给最小化的 stub 环境运行，所以它们验证的是线上同一份实现，而不是复制品——改了逻辑而没跑测试，测试会立刻失配报错。这也是为什么函数边界标记要留着（`function makeDragController(write)`、`function TickerBar()`、`function Item(...)`、`const toNum = (s) => {` 等被 `indexOf` 定位）。报价契约测试用同一组 fixtures 同时跑 bundle 与动态两个 Host，防止只修了一边。

## License

MIT —— 沿用上游 LICENSE（Copyright (c) 2026 Yulin），重写部分同协议。
