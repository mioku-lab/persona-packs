# Mioku 人格卡

Mioku 人格卡资源库。

完整格式和约束见 [资源包文档](https://mioku.top/guide/resource-packs)。

## 目录

```text
packs/<name>/
  pack.json
  cover.png
  LICENSE
  content/
    persona.md
    style.json
    emotions.json
```

- `pack.json` 的 `id` 必须和目录一致，例如 `packs/example/pack.json` 对应 `example`。
- `version` 是这张卡的版本，改动内容后需要提升它。
- `content/persona.md` 是人格提示词。`style.json`、`emotions.json` 可选。
- 可选的 `content.tts` 用来声明参考音频；目前只保留格式，聊天侧还没有接入。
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
