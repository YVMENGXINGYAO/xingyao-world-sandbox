# 星瑤世界沙盘推演器 · 交接文档

> 面向接手维护/二次开发的人员。说明项目结构、架构、构建与发布流程、版本历史、已知约束。
> 当前版本：**v15.0**（2026-12-21）

---

## 1. 项目概览

**是什么**：纯前端、无后端的世界沙盘模拟器。操作者输入环境规则与世界观，按年 / 月 / 日向下推演，观察势力兴衰、版图更迭、人物生平、典籍流转与经济演化。每个世界为独立工作区，数据保存在浏览器本机。

**仓库**：`https://github.com/YVMENGXINGYAO/xingyao-world-sandbox`（公开，MIT 许可）
**发行版**：`https://github.com/YVMENGXINGYAO/xingyao-world-sandbox/releases`（v7.1 ~ v15.0 共 9 个）

**三种交付形态**：
| 文件 | 用途 |
| --- | --- |
| `世界沙盘推演器.html` | 完整单文件成品，零外部依赖（CSS/JSZip/Three.js/app.js 全部内联），双击浏览器即用 |
| `典籍馆交互Demo.html` | 典籍馆与研读功能独立演示页，自带简化引擎 |
| `星瑤世界模拟器.apk` | Android WebView 壳安装包，包名 `com.xingyao.sandbox`，minSdk 21，targetSdk 34 |

---

## 2. 目录结构

```
release-repo/
├── README.md              功能总览
├── HANDOFF.md             本交接文档
├── CHANGELOG.md           v2 ~ v15 完整更新日志
├── LICENSE                MIT
├── .gitignore
├── app-icon.png           应用图标（源自用户提供的图片，已去除水印）
├── 世界沙盘推演器.html      单文件成品
├── 典籍馆交互Demo.html      交互演示
├── 星瑤世界模拟器.apk       Android 安装包
├── src/                   网页源码
│   ├── index.html         页面结构与标签页
│   ├── app.js             全部引擎与渲染逻辑（约 490 KB / 8500 行）
│   ├── styles.css         深色主题样式（rem 缩放，支持横竖屏）
│   ├── jszip.min.js       DOCX 解析依赖
│   ├── three.min.js       3D 宇宙视图依赖
│   ├── demo-data.json     示例数据
│   ├── interface-guide.md 界面说明
│   └── start.bat          Windows 本地静态服务启动脚本
└── android/               Android WebView 壳工程
    ├── AndroidManifest.xml
    ├── java/com/xingyao/sandbox/MainActivity.java
    ├── res/               图标与主题资源
    └── assets/index.html  与单文件成品字节一致的内嵌网页
```

**本地开发工作区**（不在仓库中，含构建中间产物与敏感文件）：
- `world-sandbox/` — 源码与构建脚本、历史测试快照
- `android-build/project/build/` — 各版本签名 APK、密钥库 `xingyao.jks`
- `android-build/sdk/` — Android SDK（约 561 MB）
- `release-repo/` — 干净的 Git 发布工作副本

---

## 3. 本地运行

### 网页版
```bash
cd src
python -m http.server 8000
# 浏览器打开 http://localhost:8000
```
或直接双击根目录 `世界沙盘推演器.html`（单文件，无需服务）。

### Android APK
直接安装 `星瑤世界模拟器.apk`。覆盖安装需与旧版签名证书一致；若提示签名冲突，先卸载旧版。

---

## 4. 架构说明

### 4.1 核心数据模型（均在 `app.js`）
- **state**：`{ version, savedAt, activeWorldId, worlds[] }`，全局唯一状态对象，`loadState()` 在文件顶部同步初始化，**因此所有顶层常量必须在使用前定义**，否则触发 TDZ（历史上多次踩坑）。
- **world**：`factions[] / geo[] / characters[] / chronicle[] / causality[] / books[] / reports[] / localPowers[] / culture / env / rules / systems / races / relations / history / logs`，以及 `turn / month / day / timeUnit / mapStyle / mapSubdivision`。
- **faction**：`population / wealth（国库）/ civilWealth（民间财富）/ military（士兵数）/ tech / influence / morale`，另有 `regime / bureaus / cliques / subOrgs / raceMix / capitalGeoId / capitalLocked / parentId / vassals`。
- **person**：`events[] / knowledge[] / systemId / realm / status / factionId / bio / summary`。

### 4.2 推演引擎
- `simulateStep(w, opts)`：按 `year / month / day` 推进，内部 `simScale` 缩放渐变量、`crossYear` 门控年度事件。
- `applyDelta(f, attr, amount)`：
  - `military` 禁用复利，向人口 6% 的常态兵役目标回归，硬上限 20% 人口（`MILITARY_RATIO` / `clampMilitary`）。
  - `wealth` 为国库，上限约年税收 2.2 倍，超额转入 `civilWealth`（`ECON` / `clampTreasury`）。
  - 人口受领地承载上限约束（总 capacity ×1.35），接近满载时增长衰减。
- 步骤末统一调用 `clampMilitary` + `clampTreasury` 收口。
- 模块：`generateEvent`（含经济战/诡异事件）、`evolveCliques`、`exertSupernaturalInfluence`、`maybeAutoWriteBooks`、`maybeAutoReadBooks`、`recordTieredReports`、`agePeople`。

### 4.3 设定语义引擎（v15 重点）
- `collectSettingText(w)` 汇总世界观简介、自由设定条目 `culture.notes`、超凡描述、氛围/逻辑备注、规则名与描述。
- `settingMods(w)` 用 `SETTING_DIRECTIVES` 关键词表解析成推演修正，每次推演实时读取（解决"设定加了不生效"）。
- `semanticOf(text)` 解析种族/体系注释中的「克苏鲁/诡异/疯狂」等关键词，产出属性加成与语义标签。
- 境界好处：`REALM_BENEFIT_PRESETS` 默认模板 + 用户自定义 `sy.realmBenefits[]`，`realmLifespanBonus` 解析中文数字（五百=500）影响寿命。

### 4.4 地图渲染
- 仅保留「固定郡县图」`renderCountyMap`（v14 删除其他 2D 风格）。
- `buildTessellation(w)`：固定站点池 + 半平面裁剪生成 Voronoi 剖分，顶点 snap 到 0.1px，缓存于 `_tess`。
- `organicEdgePoints(a,b)`：以方向无关的端点 key 生成确定性扰动，相邻板块共享同一条曲线，保证无缝；`subCellPolys` 做渲染层局部细分（不增加数据模型）。
- 外围 `unknownMist` 迷雾与"未知疆域"标注。

### 4.5 存储
- **IndexedDB 主存**（`worldSandboxDB` / `saves` / key `state`）：容量大，异步双写 `_idbScheduleSave`。
- **localStorage 镜像**（key `worldSandbox.v1`）：首屏同步恢复，写满时 `slimStateForStorage` 裁剪低价值历史，不影响 IDB 完整存档。
- `savedAt` 时间戳用于比较新旧；IDB 更新则 `loadFromIDB()` 热替换并重绘。

### 4.6 性能设计（v15 修复）
- 汇报上限 3000，O(n) 切片；自动推演存档节流 1 秒；暂停强制落盘。
- 人物志分批渲染（`_charLimit = 40` + "显示更多"，折叠组不渲染）；推演中重面板每 5 步重绘；bio 上限 600、生平事件上限 30。
- 200 年长推演实测：推演 8→13ms/年，人物志渲染 53ms/3.6MB → 3~4ms/236KB。

---

## 5. 构建流程

### 5.1 生成单文件 HTML
将 `src/` 中的 CSS、JSZip、Three.js、app.js 内联进 `index.html`：
- 替换 `<link rel="stylesheet" href="styles.css">` → `<style>...</style>`
- 替换 `<script src="jszip.min.js"></script>` → `<script>...</script>`
- 替换 `<script src="app.js"></script>` → `<script>three.min.js</script><script>app.js</script>`

本地脚本 `world-sandbox/.build-single.py`（路径需按实际工作区调整），输出 `世界沙盘推演器.html`。

### 5.2 同步安卓资源并打包
1. 将单文件 HTML 复制为 `android-build/project/src/main/assets/index.html`（与成品字节一致）。
2. 以已有签名包 `fixed_signed.apk` 为基底，替换 `assets/index.html`，移除旧 `META-INF` 签名，保持 `resources.arsc` 为 `ZIP_STORED`（未压缩）——**这是 Android 11+ 强制要求**，否则安装报 `-124`。
3. `zipalign -f -p 4 <unsigned> <aligned>`，再 `zipalign -c -v 4` 校验 `resources.arsc` 与 `classes.dex` 均 OK。
4. `apksigner sign --ks xingyao.jks --ks-key-alias xingyao --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true`（启用 v1/v2/v3）。
5. `apksigner verify --min-sdk-version 21` 校验。

> 签名密钥库 `xingyao.jks` **不在仓库中**，由原维护者本地保管。重新签名需要该密钥与口令；若丢失，只能新建签名并让用户卸载旧版重装。

### 5.3 回归测试
`world-sandbox/.test-v8.js` ~ `.test-v15.js` 为 Node vm + DOM mock 测试套件：
```bash
node --check app.js
node .test-v15.js && node .test-v14.js && node .test-v13.js && node .test-v12.js && node .test-v10.js && node .test-v8.js
```
另用 Edge headless `--dump-dom` 做无头浏览器验证（检查零 JS 错误、标签数、渲染与交互）。

---

## 6. 版本历史与发行版

| 版本 | 里程碑 |
| --- | --- |
| v7.1 | 修复 Android 11+ -124；多货币、定性势力人物、诸天宇宙、DOCX 导入、3D 星球 |
| v8.0 | 地图双风格、菜单可收起、分级汇报、地方势力、边境战争、都城固定 |
| v9.0 | 独立势力版图、整体移动势力（v10 已废弃该布局） |
| v10.0 | 固定郡县图（参考图重做）、29 郡县 |
| v11.0 | 不规则曲线版图、自定义规则修复、存储/裁剪优化 |
| v12.0 | IndexedDB 大容量存档、典籍馆、角色研读 |
| v13.0 | 语义推演（诡异/克苏鲁）、自动研读、典籍 Demo |
| v14.0 | 军力人口挂钩、国库制与经济战、体系增幅、人物志折叠、未知疆域 |
| v15.0 | 统一设定引擎、境界好处、武装称谓、后期性能修复 |

详细变更见 `CHANGELOG.md`。

---

## 7. 已知约束与注意事项

1. **顶层常量顺序**：`loadState()` 在文件顶部执行，`createWorld()` 会用到常量（如 `ORGANIC`、`_charGroupOpen`），新常量必须放在文件顶部，否则 TDZ 崩溃。
2. **中文附件名**：GitHub Release 资产上传在当前网络通道会把中文名截断为 `default.*`，发行版附件统一使用 ASCII 文件名。
3. **代理兼容**：`git push` 若报 `CONNECT tunnel failed, response 502`，加 `-c http.version=HTTP/1.1` 可解决。
4. **签名密钥**：不在仓库中，见 5.2。
5. **存档安全**：用户数据仅存浏览器本地，换设备/清数据前需在「文档导入」导出 JSON 备份。
6. **无后端**：所有推演、存储、文档解析均在前端完成。

---

## 8. 发布新版本流程

1. 修改 `src/` 源码，跑通语法与回归测试。
2. 生成单文件 HTML，同步 `android/assets/index.html`。
3. 重新打包签名 APK，校验 zipalign 与 apksigner。
4. 更新 `release-repo/` 中的成品、`CHANGELOG.md`、`README.md`（必要时更新 `HANDOFF.md`）。
5. 提交并推送：
   ```bash
   git add -A && git commit -m "Release vX.Y: ..."
   git -c http.version=HTTP/1.1 push origin main
   ```
6. 通过 GitHub API 创建 Release（`POST /repos/YVMENGXINGYAO/xingyao-world-sandbox/releases`），并用 `POST uploads.github.com/.../releases/{id}/assets?name=<ASCII文件名>` 上传 APK / HTML / Demo 附件。
