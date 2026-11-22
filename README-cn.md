# OpenSoha 插件市场

[English](./README.md)

可执行插件的仓库登记可以包含 `publisherKeys`。每项是为该仓库审核通过的 32 字节 Ed25519 原始公钥，使用标准 Base64 编码。发布制品和版本历史由作者仓管理。

本仓库以静态文件提供官方[插件仓库索引](https://marketplace.opensoha.com/marketplace/repositories.json)。Soha Core 按需读取已登记仓库的 GitHub Release。较早版本的 Soha 继续使用[旧版目录](https://marketplace.opensoha.com/marketplace/index.json)。

仓库索引的源码位于 `site/marketplace/repositories.json`，只登记经过审核的插件仓库。插件作者在自己的仓库管理版本和发布记录，索引本身无需扫描 Release。索引 Schema 由 Soha Contracts 维护，本仓库目前执行基础静态校验。

为保持兼容，旧版目录及已发布的 `0.1.0`、`0.1.1` 清单快照已冻结。[Soha 示例技能包](https://github.com/opensoha/soha-plugin-example-skill-pack)提供此类版本化清单。用户可直接从公开 GitHub 仓库安装插件，官方目录收录是独立流程。

## 本地验证

```sh
npm ci --ignore-scripts
npm test
python3 -m http.server 18736 --bind 127.0.0.1 --directory site
```

发布前，让隔离的 Soha 实例使用 `http://127.0.0.1:18736/marketplace/repositories.json` 检查仓库索引。验证旧版兼容性时使用 `/marketplace/index.json`。两个入口共用来源 ID `opensoha-official`。

## 收录与发布

1. 在 GitHub Pages 设置中选择 **GitHub Actions** 作为发布来源。工作流会校验拉取请求，并从 `main` 发布通过校验的 `site/` 产物。首次部署完成后，将 `validate` 设为合并必需检查，并限制直接推送与强制推送。若首次运行时尚未启用 Pages，启用后重跑该次工作流。
2. 将经过审核的公开 GitHub 仓库加入 `site/marketplace/repositories.json`。后续插件版本由作者在自己的仓库发布 GitHub Release。
3. 保留旧版目录和快照的原始访问路径。站点变更后核对 HTTPS 索引和旧快照摘要。

GitHub Pages 部署 `site/`。自定义域名与强制 HTTPS 在 Pages 设置中管理。
