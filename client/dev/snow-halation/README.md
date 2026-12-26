# Snow halation 可操作测试局

> 文档类型：专题说明
> 当前状态：独立内存对局；使用共用正式动画接入，不连接账号或后端

从仓库根目录启动：

```sh
pnpm --dir client exec vite --config dev/snow-halation/vite.config.mjs
```

打开 `http://127.0.0.1:5191/`。仅监听回环地址，端口冲突直接失败，不自动换端口或关闭其他服务。屏蔽 `/api/` 请求，不依赖数据库或子模块初始化。正常客户端的声援点亮接入位于共用 GameBoard/JudgmentPanel，正式绘制没有对本预览图片中间件的依赖。

## 快速验收

[重开并结算](http://127.0.0.1:5191/?score) 自动完成本地放置、开始效果、判定与成功效果确认。顶部同名按钮每次新建一局并执行这些指令。演出由正式公开结算窗口触发，测试工具不合成分数、灯光或完成确认。

[停在确认前](http://127.0.0.1:5191/?confirm) 可观察 5 分的初始状态，按「继续处理」后才加到 7 分。[双曲顺序发动](http://127.0.0.1:5191/?score&case=double) 使用一次演出，两张歌各自显示 +2。跳过按钮和 Esc 都只结束当前演出。

[双曲逐张发动](http://127.0.0.1:5191/?manual) 从 10 分开始由本地命令选中并确认第一张，12 分时播放完整橙海。等原面板出现后点「继续处理」，第二张加分到 14 并播放约 1 秒的橙海余韵。顶部「重开 · 逐张」与「重开 · 顺序」可反复对比，两者都会新建本地测试局。若要先选另一张，打开「测试选项」里的「手选第一张」，或[从原选择面板开始](http://127.0.0.1:5191/?case=double&confirm)。

## 从主阶段开始

打开根地址或在「测试选项」选择「从主阶段开始」。

1. 双方依次点击「Live Start!」，将手牌歌曲拖入己方 LIVE 区，双方确认放置。
2. 按原面板发动 LIVE 开始效果，可用「顺序发动」；再确认完成，自动声援。符合条件的牌在翻开、跳心时点亮。
3. 接受自动判定，再按原确认面板「继续处理」。分数实际增加后播放白海转橙海，余光中显示加分，再继续原流程。

这是实际 `GameBoard`、`GameSession`、命令和玩家投影，可拖牌、发动、推进阶段和切换双方视角。初始舞台与牌序为确定性验证夹具，不是构筑合法性示范。手牌另留一张费用4成员，可自行进行主阶段操作；修改阵容会按真实规则改变声援与判定结果。

默认场景为六张授予、LIVE成功，歌曲最终7分。「测试选项」可重置为五张不加分、五张授予加一张原生橙、两张歌曲顺序发动、LIVE失败、授予后改成紫色。后两个场景通过初始既有modifier构造，不改印刷卡文；失败时歌曲按规则进入休息室。从主阶段开始时需将两张歌曲都放入 LIVE 区。逐张确认或顺序发动两种情况最终都为 14 分。

重置只替换当前内存测试局，可重新进行真实声援以反复观察点亮。减少动态可从测试选项或系统设置启用，动画开关沿用原对战设置。可用 `?score&reduced` 检查静态加分。

## 素材与证据

`cards.json` 是任务指定 `cards_export_2026-11-07.json` 中六张公开卡的精简快照，包含规则、身份与公开卡面字段，不替代正式数据源。五张SD卡图沿用仓库 `dev/bokuhika/images/` 的已有样本。歌曲原图为[公开日文SECL卡图](https://636c-cloud1-4gcb7ly9845b2f5b-1356571968.tcb.qcloud.la/cardlist/BP08/PL%21-bp8-023-SECL.png)，原文字与SAMPLE完整保留，未重绘；预览启动时仅将横图转为既有桌面组件要求的竖版纹理，实际LIVE区仍正确横向展示。

视觉节奏、权威边界、正常对局接入与清理契约见 [演出说明](../../src/components/game/song-animation/snow-halation/README.md)。浏览器证据放在忽略目录 `output/playwright/snow-halation-integrated/`；本地真实操作及服务层确定性测试不代表生产部署或真实远端联机验收。

```sh
pnpm --dir client exec tsc --noEmit -p dev/snow-halation/tsconfig.json
pnpm test:run tests/integration/snow-halation-presentation.test.ts tests/integration/pl-bp8-023-snow-halation.test.ts tests/unit/cheer-effective-projection.test.ts tests/unit/orange-cheer-hearts.test.ts
```
