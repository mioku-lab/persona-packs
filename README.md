# Mioku 人格卡

Mioku 人格卡资源库。

## 已收录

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
3. 推送版本标签
