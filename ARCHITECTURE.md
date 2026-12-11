# 送小动物回家 · 架构

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 入口与会话 | `assets/scripts/game/window-game.ts` | 场景挂载、主页和游戏切换、结算、存档与音频生命周期 |
| 棋盘视图 | `assets/scripts/game/board-view.ts` | 棋盘容器、节点与遮罩、随状态刷新 HUD 和反馈动画 |
| 输入与绘制 | `assets/scripts/game/board-input.ts`、`assets/scripts/game/board-renderer.ts` | 触控、长按和取消独立处理。地面、通路、箱笼几何绘制独立处理 |
| 提示 | `assets/scripts/game/hint-flow.ts` | 参考动作与限额搜索、过期请求隔离、向视图或埋点回报 |
| 规则 | `assets/scripts/core/board.ts`、`floors.ts`、`partnerships.ts`、`roads.ts` | 唯一落子规则、地形剩余次数、开关与笼子状态、路线判定 |
| 关卡与进度 | `assets/scripts/core/level-pack.ts`、`levels.ts`、`progress.ts`、`storage.ts` | 关卡来源合并、进度状态机、动作回放、存档兼容 |
| 平台 | `assets/scripts/platform/`、`assets/scripts/game/audio-output.ts` | 本地埋点、昼夜、音频偏好及输出 |

```mermaid
flowchart LR
  I[点击与长按] --> V[棋盘视图]
  V --> G[WindowGame]
  G --> P[进度和存档]
  G --> B[棋盘规则]
  B --> F[地形与动物联动]
  B --> V
  H[提示与验证] --> B
```

第 1–3 关随首屏代码加载。第 4–70 关来自 `assets/levels-extra/ordinary.json`，由 Cocos Asset Bundle 按需读取。每次替换布局时提升该关的配置版本。遇到旧布局的进行中记录时，存档只重置该局，保留已解锁的进度和历史结算。

`scripts/dev/verify-campaign.cjs` 对第 1–70 关实际发布配置执行最短解回放，并验证必要交互、技能次数、难度曲线及教学内容。道路分组保留斜向碰撞涉及的相邻格，合并传送和分支出口，以及开关、笼子与受控对象所在的路线。各独立组的最短解可合并，降低大棋盘搜索成本。测试和编辑器构建分别验证纯逻辑与表现层。
