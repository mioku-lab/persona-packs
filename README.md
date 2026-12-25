# Mioku 人格卡

Mioku 人格卡资源库。

完整格式和约束见 [资源包文档](https://mioku.top/guide/resource-packs)。

## 首批卡片

`v1.0.0` 收录 13 张人格卡，优先选择在中文社区有较高讨论度或长期辨识度、适合日常聊天的角色：

| ID | 卡片 | 来源 |
| --- | --- | --- |
| `dafeiyu` | 大肥鱼 | 社区二创（DeepSeek 小鲸鱼） |
| `atri` | 亚托莉 | 《ATRI -My Dear Moments-》同人 |
| `anon` | 千早爱音 | 《BanG Dream! It's MyGO!!!!!》同人 |
| `sakiko` | 丰川祥子 | 《BanG Dream! Ave Mujica》同人 |
| `maomao` | 猫猫 | 《药屋少女的呢喃》同人 |
| `bocchi` | 后藤一里 | 《孤独摇滚！》同人 |
| `frieren` | 芙莉莲 | 《葬送的芙莉莲》同人 |
| `erii` | 上杉绘梨衣 | 《龙族》同人 |
| `kurisu` | 牧濑红莉栖 | 《命运石之门》同人 |
| `mahiru` | 椎名真昼 | 《关于邻家的天使大人》同人 |
| `rem` | 蕾姆 | 《Re:从零开始的异世界生活》同人 |
| `rin` | 远坂凛 | 《Fate/stay night》同人 |
| `violet` | 薇尔莉特 | 《紫罗兰永恒花园》同人 |

## 来源与许可

- `atri`、`frieren`、`erii`、`kurisu`、`mahiru`、`rem`、`rin`、`violet` 这 8 张卡的人设底稿改写自 [dafeiyu-character-cards](https://github.com/kibsmdadah-lgtm/dafeiyu-character-cards)（MIT）。上游版权声明保留在每张卡的 `LICENSE` 和 `SOURCE.md` 中。
- `anon`、`sakiko`、`maomao`、`bocchi` 为本仓库原创改写；`dafeiyu` 基于中文社区「大肥鱼 / DeepSeek 小鲸鱼」母题重写，未拷贝其他卡片全文。
- 头像统一为透明背景的大头照，256×256；角色图来自角色官网或官方游戏站，只裁出头部与肩部，不叠加文字、阴影或背景。「大肥鱼」没有官方角色立绘，使用社区项目 dafeiyu-astrbot 的头像素材，详见该卡的 `SOURCE.md`。
- `emotions.json` 的情绪示例使用角色在作品中的原台词，每个情绪 5–10 条：中文作品直接引用原文，日文作品为对应原文的中文翻译；「大肥鱼」没有官方作品台词，使用社区默认人设卡的原始回复示例。各卡 `SOURCE.md` 记录了来源页和整理方式。原作台词与官方图片不是本仓库原创，权利归原权利人。
- 卡片为非官方的日常扮演，不代表原作方或相关项目。当前版本没有 TTS 参考音频。
- 完整许可见仓库根目录、[NOTICE.md](NOTICE.md) 及各卡的 `LICENSE`；每张卡的官方图片、台词来源和改动说明见 `SOURCE.md`。`pack.json` 的 `license` 字段指本仓库原创卡片文本的 MIT 许可，不包含官方角色图片和原作台词。

## 目录

```text
packs/<name>/
  pack.json
  avatar.png
  LICENSE
  SOURCE.md
  content/
    persona.md
    style.json
    emotions.json
```

- `pack.json` 的 `id` 必须和目录一致，例如 `packs/example/pack.json` 对应 `example`。
- `version` 是这张卡的版本，改动内容后需要提升它。
- `content/persona.md` 是人格提示词。`style.json`、`emotions.json` 可选。
- 可选的 `content.tts` 用来声明参考音频；目前只保留格式，聊天侧还没有接入。
- `SOURCE.md` 记录头像图和台词的来源、改动及许可范围；新增资源包时也应补齐。
- 包内不允许脚本或可执行文件。支持 `.json`、`.md`、`.txt` 以及图片、音频格式。

## 本地检查

```bash
npm install
npm run validate
npm run pack
```

`npm run pack` 会在 `dist/` 生成 `.mioku-pack`、`index.json` 和自动生成的 release notes。

## 发布

1. 修改资源包并按需提升 `pack.json` 的 `version`。
2. 提交到 `main`。
3. 推送版本标签，例如：

```bash
git tag v1.0.0
git push origin main --tags
```
