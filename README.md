# Mioku 人格卡

Mioku 人格卡资源库。

## 本地检查

```bash
npm install
npm run validate
npm run pack
```

`npm run pack` 会在 `dist/` 生成 `.mioku-pack`、`index.json` 和自动生成的 release notes。

## 发布

1. 修改资源包并提升对应 `pack.json` 的 `version`（内容变了但版本没变会导致发布失败）。
2. 提交到 `main`。
3. 推送版本标签。

发布工作流会读取最新稳定版本的 `index.json` 作为基础：只打包并上传有更新的资源包，索引里未更新的资源包继续指向原来的资源包地址。版本标签使用 `vX.Y.Z`，例如：

```bash
git tag v1.1.0
git push origin main --tags
```
