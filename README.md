# 送小动物回家：沿着灯火走

点一下，小动物就沿着箭头滑行。利用弯道、借位和共享地形，让它们各自回到家。

- 前五关的最短解依次为 1、2、3、4、6 步，先认方向，再学弯道和借位。
- 当前可玩 70 关。第 1–29 关采用新版设计，第 30–70 关作为早期章节保留，83 关方案仍是设计蓝图。
- Cocos Creator 3.8.8、严格模式 TypeScript、微信小游戏目标平台。核心规则可在 Node 独立验证。
- 当前为无广告、无内购的离线版本，已预留激励视频接口。

![开场实录，从主页到第二关](media/opening.gif)

[主页截图](media/home.png) · [第 1 关截图](media/level-01.png) · [第 29 关夜间截图](media/level-29-night.png)

## 本地试玩

安装 Node.js 22+，在项目根目录执行 `npm run demo`，然后打开 [本地试玩](http://127.0.0.1:8080)。演示版位于 [demo](demo/)。源码预览可在 Cocos Creator 3.8.8 中打开项目和主场景。

## 开发与验证

```sh
npm install
npm test
npm run verify:first-chapter
```

Creator 导入后运行 `npm run typecheck` 检查表现层类型。见 [架构](ARCHITECTURE.md)、[开发进度](docs/09-开发进度与运行说明.md)、[难度设计](docs/10-关卡难度设计.md)、[验证指标](docs/08-验证指标与上线检查清单.md) 和 [研究结论](docs/01-高游玩量小游戏特征研究报告.md)。

GitHub 仓库配置 Pages 的发布源为 GitHub Actions 后，可以手动运行 [试玩部署](.github/workflows/pages.yml)。[核心测试工作流](.github/workflows/ci.yml) 会在推送和拉取请求时运行。

项目源码按 [MIT](LICENSE) 授权。Web 构建产物中的 Cocos 引擎沿用其自身许可。
