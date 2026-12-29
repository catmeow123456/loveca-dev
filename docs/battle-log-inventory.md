# 对战公开日志的卡效台账

> 文档类型为专题说明。适用于从卡效定义到玩家公开日志的覆盖盘点和回归验证。下文以能量放置、休息室回库、牌顶移牌、抽牌、弃牌、回手和检视选牌为例说明接入方式。

## BP6、BP7 的 SEC 场上反馈

[八张 SEC 的场上演出](../client/src/components/game/bp67-sec/README.md)复用数值和移牌记录。仅当这些记录无法说明具体公开动作时，[投影层](../src/online/field-actions.ts)才追加带可选 `fieldAction` 的 `EffectFeedback`。只取本次已结算且公开可见的结果，普通反馈跳过这类空目标事件，历史日志不添加说明文字。

- `REVEAL_MATCHES` 只带指定颜色和与当前公开顺序对应的命中标记。公开列表和本次检视列表必须完全一致。
- `MILL_MATCHES` 用于费用 17「近江彼方」的 SEC 印刷。命中时只带本次公开展示的 `publicRevealGeneration` 和三张牌各自的命中标记。只读本次费用实际移动、双方已公开且顺序一致的三张牌。立即刷新时仍按原公开顺序，不传洗回后的位置。未命中和私密检视四张不产生该记录。
- `INVOKE_ON_ENTER` 只带已实际发动登场能力的公开成员及已发生的交接来源。待选顺序、候选与跳过的子能力不产生交接记录。
- `ACTIVATE_ENERGY` 只带实际转正且仍在公开能量区的对象。按本次移动同时补入和转正的能量可分别展示两段。
- `WAIT_MEMBER` 表示来源本身从活跃转到待机。常规待机和其他卡的横置不产生这条专属反馈。

这些记录不保存选择草稿、检视内容或规则载荷，不改变状态恢复和登场等待。验证见[场上反馈测试](../tests/integration/bp67-sec-animation.test.ts)。

## 2026-12-26 待机替代和下方卡移动

[BiBi 场上演出](../client/src/components/game/bp9-sec/README.md#bibi-的追光与冬预)使用两种公开结果。费用 15「矢泽日香」实际使对方成员从活跃转为待机时，`WAIT_OPPONENT` 只携带对方公开成员对象。分数 4「冬天给予的预感」实际替代时，`WINTER_RETURN` 附在来源成员的同一条紫 HEART 增量上，携带成功曲与原本将待机的公开对象列表。整批只产生一次增量。两种反馈都不传候选、手牌或规则内部编号，也不追加日志文案。

待机被替代时保留实际弃手、能量支付和自身待机费用。紫 HEART 增量沿用来源成员的 `EffectFeedback`，对方没有实际待机就不发状态变化事件。成员下方卡转移按实际起止槽位记录。同一命令内先刷新再将牌库顶置于成员下方时，依据刷新集合、实际下置动作和最终位置将公开移动来源标为主卡组，不公开洗回顺序。

## 2026-12-22 实付、移动和展示

`projectAbilityDeclaration` 从本次成功行动的 `PAY_COST` 取得起动实付能量张数，特殊能量按完成支付时记录。费用 4「优木雪菜」通过独立的宣言步骤生成 `SETSUSHIZU_CANNON` 和展示总张数，日志不记录隐藏卡面、原始标识或卡组顺序。双方的「关键」和「全部」视图都能看到宣言和实际能量支付。定时展示由任意一方推进时，随后移牌仍归属效果控制者。

手牌或休息室中的正面成员同一命令经过 LIVE 区时，依据真实进区及规则清场事件记录两段移动，避免误报为直接弃手或丢失往返。成员下方卡参与区域差异比较，宿主离场时随之清理的成员与宿主自身费用分别记载。

## 如何查一张卡和一批卡

在仓库根目录运行 `pnpm logs:audit`，查看当前定义规模及涉及基础卡最多的十个共享工作流。可以直接运行 `node scripts/audit-battle-log.cjs`，参数相同。需要项目已有的 Node 和开发依赖，无需启动游戏、数据库或读取卡牌子模块。

```sh
pnpm logs:audit --workflow direct-mill-top
pnpm logs:audit --workflow draw-then-discard --status STRUCTURED
pnpm logs:audit --workflow member-on-enter-draw
pnpm logs:audit --workflow self-sacrifice-waiting-room-to-hand
pnpm logs:audit --workflow shared/discard-look-top-select-to-hand.ts
pnpm logs:audit --card 'PL!SP-bp2-007' --status STRUCTURED
pnpm logs:audit --ability 'PL!-sd1:discard-one-look-top-take-one'
```

`--card` 使用项目的基础卡号归一化规则，可传带稀有度的完整卡号。它查找定义，不能验证某一印刷是否存在。能力 ID 和状态精确匹配，工作流按相对文件名片段匹配，多个条件取交集。`--list` 展开所有行，`--json` 提供完整字段。按工作流分组能找到应当一起回归的能力，组与组之间的基础卡可能重合。

## 每一行代表什么

[普通定义](../src/application/card-effects/definitions/index.ts)和[授予定义](../src/application/card-effects/definitions/granted.ts)共同构成清单。每个基础卡号和每条定义展开为一行。同一能力 ID 可能被多张卡共用，也可能在同一张卡上有不同的触发条件。统计时分开报告定义数、去重能力 ID、去重基础卡、卡与能力组合以及展开行数。授予能力的卡号为空，不增加基础卡和卡与能力组合数。状态触发可缺少触发枚举。

[独立审计进程](../scripts/audit-battle-log.cjs)在隔离的 tsx 加载环境中观察排队和起动注册函数，加载[实际入口](../src/application/card-effect-runner.ts)并记录调用栈中最近的工作流文件。它不执行对局。`workflow` 指注册入口，实际写入摘要的位置可能在受委托的其他文件里。重复注册、无法归属的注册、缺少注册的已实现主动能力、定义键冲突或样例归属不唯一都会使命令失败。旧起动兼容入口只列在 `excluded`，不计入定义和覆盖分母。

| 行状态 | 判定与适用边界 |
| --- | --- |
| `STRUCTURED` | 至少有一个具体分支在集成测试中断言公开的 `CardEffectSummary`。查看 `examples` 了解费用、结果与测试文件，不外推到整张卡或同族其他卡。 |
| `RAW_ONLY` | 已检查执行路径，当前只能从通用公开事实了解结果。仅用于证据表中明确复核过的流程。 |
| `UNVERIFIED` | 尚无足够证据。包含经其他流程生成摘要、已有摘要但尚未收录样例、以及仅有原始事件等情况。 |
| `PASSIVE` | 持续能力。需要在受影响的计算或判定中评估说明方式，单独统计。 |
| `EXCLUDED` | 未实现定义或另列的兼容入口。 |
| `BASIC`、`EXPLAINED` | 保留给基本可读的汇总和能解释结果成因的日志。当前没有自动晋级规则。 |

[台账生成器](../scripts/lib/battle-log-inventory.ts)仅将入口文件内出现的 `effectKind` 字面量作为 `fileSummaryKinds` 线索。共用文件中可能有完全无关的能力，费用分支也可能跳过摘要。反过来，单卡入口可以委托排顶流程写摘要。文件里没搜到字面量不能推断没有摘要。

## 如何判断一次改动

先保留全量基线，再在修改后比对。文件放在本地忽略目录，选用未占用的文件名。

```sh
mkdir -p output
node scripts/audit-battle-log.cjs --json > output/battle-log-before.json
node scripts/audit-battle-log.cjs --compare output/battle-log-before.json
```

对比键包含基础号、能力 ID、类别、来源区域和触发条件。变更触发条件显示为一旧一新。变更归属、状态、文件线索和样例则显示为同一行的变更，加 `--json` 可读前后详情。对比仅检查定义展开行，不比较兼容入口、卡文、结算代码或实际对局。筛选输出不能充当全量基线。

新增卡效会随定义和注册自动进入清单，无须逐卡填写表格。为已有工作流加摘要时，先补带有 `getPublicEventsSince` 断言的集成测试，再在[证据表](../scripts/lib/battle-log-evidence.ts)登记代表卡、分支和测试文件。双触发能力应指定触发条件。已有原始日志登记的工作流要同步复核并移除过时判断。

同一能力适用于多张卡时，可以让 `it.each` 和证据表读取同一份用例列表。参考[抽弃用例](../tests/helpers/draw-then-discard-log-cases.ts)、[登场抽牌用例](../tests/helpers/member-on-enter-draw-log-cases.ts)和[回收用例](../tests/helpers/waiting-room-to-hand-log-cases.ts)。基础卡号从能力定义展开，场面、预期数量和时机独立于被测流程填写。新增同能力的卡会随列表参加测试。若新卡的条件或分支有差异，要为它准备适用场面。

[台账测试](../tests/unit/battle-log-inventory.test.ts)比对这些工作流的直接注册清单和参数化用例列表，提示缺失的卡与能力组合。审计命令只检查文件中的线索，实际验收需运行相应集成测试和[公开日志格式化测试](../tests/unit/public-battle-log-formatter.test.ts)。

## 审查公开信息与结算结果

从[结算动作到公开事件](../src/application/game-session.ts)时，只使用适合公开的结果。[公开事件类型](../src/online/types.ts)和[日志格式化](../client/src/lib/publicBattleLogFormatter.ts)是两层不同的契约。内部动作、调试日志和动画反馈都不能代替玩家实际看到的关键日志。新摘要需要同时检查公开事件和格式化后的关键日志，避免漏项、重复展示或误删相邻其他效果的移动。

推进流程的玩家与实际执行动作的玩家可能不同。表演时从 LIVE 区翻牌，以该区所属玩家为主语。[检视排序](../tests/integration/arrange-inspected-deck-log.test.ts)的开始、完成摘要和检视明细以实际检视者为主语，来源区域仍标明牌堆主人。双方的「关键」视图在等待时显示进度，完成后用同次检视的结果替换进度。「全部」保留开始、完成和允许公开的明细。

表演翻牌只有在 LIVE 区主人明确、卡牌已公开且能确认是有名称的 LIVE 时才在标题中展示歌名。卡名优先使用中文名，其次用日文名，缺少名称时不重复显示卡号。[通用移牌标题](../tests/unit/public-battle-log-movement.test.ts)根据已知区域和实际数量说明路径，跨玩家时注明区域主人。混有隐藏卡的批次不整批写成公开或明置，也不从位置下标推断卡组顶底或移动原因。

- [检视后整理牌顶](../tests/integration/hs-bp2-003-kozue.test.ts)区分未选择与选中但身份不可见。只向双方公开允许的数量和去向，隐藏卡的标识不得进入公开摘要。
- [自身送休息室后回收](../tests/integration/self-sacrifice-recovery-log.test.ts)分别验证费用、回手和后续能量。没有回收卡牌时，独立的后续效果仍可能生效。

## 「全部」日志的流程与宣言

[阶段与窗口](../src/online/battle-log-flow.ts)和[玩家宣言](../src/online/battle-log-declaration.ts)共用中文说明。「全部」只将同一对局、序号连续且语义相连的阶段、步骤和窗口合成一行，保留各自的事件标识与序号范围。玩家宣言单列，展示时只解释已知的公开值，不回显实例编号或窗口上下文。[对局记录器](../src/server/services/match-recorder-service.ts)逐条生成说明，原始事件保持独立。

「关键」和「全部」共用[已读位置与历史完整性提示](../client/src/store/gameStore.ts)。打开或回到底部后，已读位置只跟随实际收到的公开事件。回看和关闭期间新增的事件按序号去重计入未读，动画反馈不计。服务端报告截断或已收事件间有缺口时，后续增量保留历史不完整提示，直至补齐、回退到完整区间或切换对局。仅收到更新的快照水位时不提示缺失。

## 回合与 LIVE 结算

[结算投影](../src/application/public-live-result.ts)在换牌结束和后续回合数增加时，给本回合的首个活跃阶段标记 `turnStart`。双方都确认得分后，最后一条确认记录才附带 `liveScore`。分数取自本次确认动作和对方已确认的分数，即使同一命令清空了本轮状态，也记录原回合的结果。

从同一玩家的 LIVE 区实际移入成功区时，`successLiveCount` 记录入区后的公开张数。只有权威终局的 `matchResult` 才说明胜负、结束原因和双方最终成功 LIVE 张数。不能用分数高低、普通移牌或补取到的局部日志推断胜方。参见[双视角与结算边界测试](../tests/integration/live-result-log.test.ts)。

## 通过规则事件说明公开移动

声援卡送入休息室按 `ON_REVEALED_CHEER_CARDS_MOVED` 的实际控制者记录，追加声援按 `ON_CHEER` 的执行者记录。双方均可推进公开展示。若同一张卡送入休息室后因刷新再次公开，按送入、刷新、追加公开的先后顺序展示，不泄露洗回顺序及随后抽入手牌的身份。见[近江彼方的双视角日志测试](../tests/integration/n-ad1-001-kanata.test.ts)。

公开选色后的属性变化由本次结算中来源和能力均匹配的 `RESOLVE_ABILITY` 确定执行者。只有双方可见的来源才参与归属匹配。见[松浦果南的弃手和选色测试](../tests/integration/s-ad2-001-kanan.test.ts)。

能量放置和休息室回库共用[公开移动索引](../src/application/public-movement-summary.ts)、[分组与说明](../src/online/effect-moves.ts)。新卡沿用规则动作和现有的费用、结算记录即可，无需填写日志文案或登记卡号。只有来源公开、同一次状态变化中每张实际移动的牌都能唯一匹配时，才给原来的 `CardMovedPublic` 补充原因。只说明移动本身，不推断后续奖励，不改变 `CardEffectSummary` 的覆盖统计。

### 从休息室放回主卡组

[回库投影](../src/application/public-deck-return.ts)核对 `ON_WAITING_ROOM_CARDS_MOVED_TO_MAIN_DECK` 里的来源、控制者、卡组所属玩家和实际移动的卡牌。只为已有的公开移动附加 `deckReturn`。规则刷新仍单独显示 `DeckRefreshed`，手动移动、未移动、来源不可见和证据不完整的情况不补写原因。

| 同一步可核实的事实 | 日志处理 |
| --- | --- |
| `PAY_COST` 明确指向该回库事件或同一组移动的牌 | 显示费用。即使同时出现结算动作，也只计一次。仅支付能量不会把后续回库算作费用。 |
| `RESOLVE_ABILITY` 对应同一能力实例 | 显示效果。直接起动缺少排队编号时，须核对实际移动清单。如果仅规则事件携带窗口编号，还要核对本次确认的窗口。 |
| `SPECIAL_MEMBER_PLAY` 记录了该事件编号和相同牌组 | 显示特殊登场。 |

“关键”按批次合并，标题指明发动者，跨玩家时正文指明卡组所属方。“全部”保留原有公开牌和路径。置顶、置底、混洗置底、指定位置分别说明。内部的 `movedCardIds` 可能是私密顺序，不能据此安排公开事件顺序。指定位置不附加实际插入下标。混洗置底和私密排序都不标出结果牌顶，混洗后的牌背采用匿名编号。

回归可查[相反顺序支付费用](../tests/integration/november-27-private-and-cost-effects.test.ts)、[跨玩家置底](../tests/integration/choose-player-bottom-waiting-members.test.ts)、[混洗置底与重连](../tests/integration/s-cl1-013-water-blue-new-world.test.ts)和[不完整或冲突的记录](../tests/unit/public-deck-return.test.ts)。

### 能量放置

新卡沿用[能量卡组放置](../src/application/effects/energy.ts)或[成员下方能量放置](../src/application/effects/energy-below.ts)的规则流程即可。保留原有的卡效来源和结算动作，不需要专用日志文案、卡号清单或额外的摘要标记。

[投影](../src/application/public-energy-placement.ts)只给已经公开的 `CardMovedPublic` 增加可选的 `energyPlacement`。它表示这笔放置的来源及放置时的横竖状态，不能证明后续加分、跳过活跃阶段等结果。此路径不新增 `CardEffectSummary`，也不将台账中的整段能力标为 `STRUCTURED`。

- 同一次权威状态变化内，`ON_ENERGY_PLACED_BY_CARD_EFFECT` 的能力、来源实例和控制者须和 `RESOLVE_ABILITY` 一致。已入队的能力要匹配待结算编号。对于[直接起动](../tests/integration/stage-member-waiting-energy-placement.test.ts)，如果规则事件与结算动作均没有待结算编号，就必须唯一匹配实际放置清单。来源须在变化前或后公开可见。内部编号不会写入公开批次。
- 每张实际放置的牌须唯一匹配该玩家从能量卡组或成员下方向能量区的公开移动。来源不可见、匹配不完整、有歧义、同一结算已有专用摘要时保留原记录。规则阶段放置、手动操作、单纯激活能量和零张放置都不推断卡效。
- [关键日志](../client/src/lib/publicBattleLogFormatter.ts)按同局、同批次、同来源和放置状态归组，标题显示效果控制者，数量按各自的能量区统计。双方只有一方放置时只写该方。“全部”保留移动路径和公开的能量牌。对局记录逐笔保存，AI 只汇总己方控制的、在本次观察中收到的放置。三处复用[放置说明](../src/online/energy-placement.ts)。

[放置日志测试](../tests/integration/energy-placement-log.test.ts)覆盖两方视角、单方成功、零张、截断和歧义。[LIVE 成功](../tests/integration/s-pb2-012-kanan.test.ts)、[委托登场](../tests/integration/november-27-stage-member-effects.test.ts)与[成员下方多张放置](../tests/integration/n-bp7-029-burn.test.ts)另有真实命令回归。

## 直接将牌顶送入休息室

[共享工作流](../src/application/card-effects/workflows/shared/direct-mill-top.ts)在 `MILL_TOP_CARDS` 动作上记录一次 `DIRECT_MILL_TOP` 完成摘要。卡牌已经移动，公开展示到期只推进后续结算。等待玩家选择、放弃发动、条件不成立或来源失效时不生成摘要。已经执行但没有可移动牌时，摘要报告没有卡送入休息室。触发时机取自能力定义，操作者取效果控制者。

| 玩家看到的事实 | 公开事件如何表示 |
| --- | --- |
| 哪张卡、何时触发 | 公开来源 `sourceCard` 和 `sourceActionLabel`。来源不可见时使用 `sourceHidden` 并隐去可识别印刷的能力 ID。 |
| 原定和实际移牌数量 | `requestedMillCount` 来自工作流配置，`waitingRoomCardCount` 按本次 `milledCardIds` 的长度统计。 |
| 期间是否刷新 | `refreshCount` 只计本次效果内的刷新。独立的 `DeckRefreshed` 仍保留洗回数量等规则细节。 |
| 移动了哪些卡 | `milledCards` 按第一次移动顺序列出可公开的不同实例。跨刷新时同一实例可能再次移动，图数可以少于移动次数。只洗回而未实际移出的牌不列入。 |

[日志面板](../client/src/components/game/PublicBattleLog.tsx)的“关键”视图只折叠与摘要具有相同非空 `movementBatchId`、且从主卡组移入休息室的公开移动。“全部”同时保留摘要和已有的底层移动明细。批次只在同次权威提交中按效果控制者和实际公开实例关联，不按相邻序号推测。前后区域差异可能省略中间移动，跨刷新次数以摘要为准。对局记录和 AI 对战上下文也使用实际移动次数。

[登场场景](../tests/integration/direct-mill-top.test.ts)覆盖空堆、重复移动、衍生触发和关键／全部视图联动。[LIVE 成功场景](../tests/integration/direct-mill-top-live-log.test.ts)覆盖可选与强制发动、无效来源、连续两次结算的批次隔离。

## 抽牌和抽牌后弃牌

[抽牌摘要](../src/application/card-effects/runtime/draw-summary.ts)记录效果要求的数量和已付费用。[公开投影](../src/application/public-movement-summary.ts)从本次动作的 `drawnCardIds`、`discardedCardIds` 计算实际数量。[面板、对局记录和 AI 共用的描述](../src/online/draw-summary.ts)在少抽、少弃时同时显示原定数量。费用与结果分开记录，例如「以自身待机为费用，抽取 1 张卡，弃置 1 张手牌」。

1. [登场抽牌](../src/application/card-effects/workflows/shared/member-on-enter-draw.ts)在满足条件并执行抽牌后调用 `drawSummary`，在结算动作上写入 `DRAW` 完成摘要和实际抽牌列表。条件不成立时跳过摘要。已经尝试抽牌但没有可抽的卡时报告「未抽到卡」。
2. [抽牌后弃牌](../src/application/card-effects/workflows/shared/draw-then-discard.ts)在进入选牌时生成 `DRAW_THEN_DISCARD` 开始摘要。将同一份上下文存入 `activeEffect.metadata.publicEffectSummaryContext`，结算时用 `completeDrawDiscardSummary` 取回。完成动作保留本次抽牌列表和最终弃牌列表。委托方提前处理空手牌或目标失效时也要完成这段摘要。只弃不抽的分支将原定抽牌数量设为零。
3. `summaryId` 关联一次结算的开始与完成。「关键」视图在等待时展示进度，完成后只显示结果。`movementBatchId` 关联同次提交内的公开移动。只有同一批次、同一方、从手牌进入休息室且实例出现在弃牌结果中的移动才折叠，单独支付的弃牌费用仍保留。「全部」视图保留两步及公开移动明细。

抽到的卡和候选手牌均不公开。弃牌完成后只列可见的弃牌。抽牌过程中发生刷新时，公开事件保留刷新数量，过滤由区域前后差异推导出的洗回清单和直接入手移动，避免反推抽到哪张卡。

[抽弃测试](../tests/integration/draw-then-discard-log.test.ts)的共享用例从排队后的确认窗口开始，验证实际命令、公开事件和展示。发动条件仍由各自的规则测试验证。另有费用分支、无效选择及等待弃牌时保存并恢复对局的用例。[登场抽牌测试](../tests/integration/member-on-enter-draw-log.test.ts)从打出成员开始，覆盖有条件抽牌、额外抽牌和刷新后的可见性。

## 从休息室回收手牌

[普通回收工作流](../src/application/card-effects/workflows/shared/waiting-room-to-hand.ts)直接注册的能力在进入选择时开启 `RECOVER_FROM_WAITING_ROOM` 摘要。与抽弃共用[选择步骤的关联逻辑](../src/application/card-effects/runtime/selection-summary.ts)。其他复合效果也会委托这个工作流选牌或收尾，只有明确传入 `reportRecovery` 的流程才会生成这组摘要，避免和费用、后续加成或已有的自身退场回收摘要重复。

选择后双方看到的卡仍在休息室。待展示结束，工作流重新验证目标，再根据实际移动和当时是否可选给出[回收结果](../src/online/recovery-summary.ts)。条件不成立时不生成摘要。无需打开窗口且没有合法目标时只生成完成摘要。

| 结果 | 公开日志说明 |
| --- | --- |
| `RECOVERED` | 按实际移入手牌的顺序展示原先可见的卡。不可见的卡只计数量。 |
| `DECLINED` | 有合法目标，玩家选择不回收。 |
| `NO_TARGET` | 没有符合条件的卡。 |
| `TARGET_INVALID` | 展示后目标已失效，不能把曾经选中的卡当成实际回手的卡。 |

「关键」只合并同局、同批次、同方休息室到手牌且公开实例匹配的移动。「全部」保留逐步确认和移动明细。对手也可以推进展示，回手明细的主语取实际收牌方。公开的 `EFFECT_STEP_CONFIRMED` 事件不再携带可能包含来源实例和卡号的内部效果 ID，封存审计仍保留该 ID。

[回收日志测试](../tests/integration/waiting-room-to-hand-log.test.ts)从入队后的确认窗口开始，检查展示前后、对手推进、恢复时目标失效、隐藏来源和两个日志视图。规则层的目标资格与重新校验见[回收流程测试](../tests/integration/waiting-room-to-hand.test.ts)。

## 自身退场与复合回收

[自身退场回收](../src/application/card-effects/workflows/shared/self-sacrifice-waiting-room-to-hand.ts)在起动费用实际支付后生成开始摘要。费用、回收和后续效果分别记录，面板与对局记录组合成一条结算说明。AI 对战上下文还保留明确的实际回手数。

1. **费用**由 `paidSourceMemberCost` 核对实际移动的来源实例。开始和完成共用 `summaryId`，费用有独立的 `sourceCost.movementBatchId`。即使来源本身被回收，支付和回手仍是两次不同的移动。下方一同离场的成员保留单独的明细。
2. **回收**与普通回收共用 `completeRecoverySummary`。传入实际移入手牌的实例和未移入时的原因。展示期间失效的选中对象不能当作已回收的卡。需要另选能量时，保持处理中，待能量选择和回手实际完成后再发布结果。
3. **后续效果**按本次规则判定填写 `energyActivation`，其中 `basis` 记录判定依据，`conditionMet` 记录是否成立，`requestedCount` 是满足条件后应激活的张数。`actualCount` 来自本次动作的实际激活列表，只公开数量。条件未满足和没有足够待机能量的提示不同。

| 判定依据 | 采用的数据 | 回收失败时 |
| --- | --- | --- |
| 成功区分数 | 本次效果引用的分数合计和门槛，包含适用的分数修正 | 独立结算 |
| 成功区团体卡数量 | 本次效果采用的团体计数，可能一张按两张计算 | 独立结算 |
| 回收的 LIVE | 已公开且实际回收的 LIVE 所属团体是否匹配、卡面分数和门槛 | 不激活能量 |

接入同类卡效时，在[参数化用例](../tests/helpers/self-sacrifice-recovery-log-cases.ts)中指定适用目标和预期结果。新判定依据需同时更新[公开字段](../src/online/types.ts)、[公开投影](../src/application/public-movement-summary.ts)和[能量说明](../src/online/energy-activation-summary.ts)。前端直接读取结算事实，不按卡号分支，也不按当前场面重算。

## 检视牌顶后选牌入手

[弃牌检视入口](../src/application/card-effects/workflows/shared/discard-look-top-select-to-hand.ts)把实际支付的弃牌或免付标记传给[共享检视流程](../src/application/card-effects/workflows/shared/look-top-select-to-hand.ts)。放弃支付时没有检视摘要。传入 `publicEffectSummaryContext` 后，流程在真正检视时分配 `summaryId`，记录原定张数和实际张数。没有牌且无需选牌时只发一次完成摘要。

共享收尾和[单独发放加成的收尾](../src/application/card-effects/workflows/cards/hs-sd1-002-sayaka.ts)都把实际移动结果交给 [`completeInspectionSummary`](../src/application/card-effects/runtime/selection-summary.ts)。公开展示时尚未入手，完成后才汇总去向。即使由对手推进展示，主语仍是效果控制者。[公开投影](../src/application/public-inspection-summary.ts)给费用、检视和去向明细标记 `inspectionSummaryId`。「关键」只合并同局同方同批次的明细，「全部」保留经过可见性处理的步骤。独立的刷新事件照常保留。

| 阶段 | 操作方视图 | 对方视图与公开日志 |
| --- | --- | --- |
| 检视和选择 | 能看到检视牌正面、目标及选择提示 | 只给本次检视的临时牌背和中性提示。日志只记录检视张数及已公开费用 |
| 公开展示 | 仍能查看检视牌 | 已公开的牌按展示顺序显示，其他牌仍匿名。展示本身不计作入手 |
| 结算完成 | 从手牌查看实际入手的牌 | 只有展示过的入手牌可以列出身份。未公开的入手牌只计数量。未入手时不区分无目标或主动放弃。进入公开休息室的牌可查移动明细 |

双方看到的公开日志相同。费用在本次检视时洗回卡组的，整笔弃牌费用只报数量。不得列出洗回后留在卡组的实例，也不得根据后续移动补全之前的私密选择。日志面板、对局记录和 AI 观察结果共用[公开说明](../src/online/inspection-summary.ts)。

[双视角回归](../tests/integration/discard-look-top-log.test.ts)按[独立用例表](../tests/helpers/discard-look-top-log-cases.ts)从打出成员开始覆盖弃牌检视的直接注册项。复合收尾和免付分支从待确认能力开始。其他委托检视的工作流仍须逐项登记验证，手动检视与牌顶排序沿用各自流程。
