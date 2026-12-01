# OpenSoha Marketplace

[简体中文](./README-cn.md)

An executable plugin registration can include `publisherKeys`. Each entry is a standard Base64 encoding of a raw 32-byte Ed25519 public key approved for that repository. Release files and version history stay in the author repository.

Repository entries may also declare Pack 04-A metadata: `slots` (one or more of `storage.driver`, `ai.auth-provider`, `observe.signal-provider`, `identity.credential-broker`, `network.proxy-engine`), `bundleMode` (`dynamic` or `packaged`), a string-valued `compatibility` map, and `sourceType` (`github`, `gitea`, `gitlab`, or `https-descriptor`). Entries whose URL is not on `github.com` must declare `sourceType` explicitly. Repository URLs must be lowercase HTTPS URLs without credentials, query strings, fragments, or `.git`; GitHub registrations must use `github.com`. The Azure Blob repository is registered with `slots: ["storage.driver"]`.

This repository serves the official [repository index](https://marketplace.opensoha.com/marketplace/repositories.json) as static files. Soha Core reads releases from the registered repositories on demand. The legacy [versioned catalog](https://marketplace.opensoha.com/marketplace/index.json) serves earlier Soha versions.

The repository index at `marketplace/repositories.json` lists reviewed plugin repositories. Each plugin repository owns its versions and releases; this index does not scan releases. `scripts/marketplace-repositories.schema.json` extends the repository-index validation for Pack 04-A metadata, and `scripts/check-site.mjs` enforces provider-specific HTTPS URL rules.

The legacy `marketplace/index.json` and its published `0.1.0` and `0.1.1` snapshots are frozen for compatibility. The legacy catalog lists reviewed, versioned manifests such as the [Soha Example Skill Pack](https://github.com/opensoha/soha-plugin-example-skill-pack). GitHub repository direct installation does not require catalog inclusion.

## Validate locally

```sh
npm ci --ignore-scripts
npm test
python3 -m http.server 18736 --bind 127.0.0.1 --directory site
```

Configure an isolated Soha instance to use `http://127.0.0.1:18736/marketplace/repositories.json` before publishing. Use `/marketplace/index.json` for legacy compatibility checks. Both indexes keep the `opensoha-official` source ID.

## Publish

1. Select **GitHub Actions** as the GitHub Pages source. The workflow validates pull requests and deploys the validated `site/` artifact only from `main`. Once bootstrapped, require the `validate` check on `main` and block direct and force pushes so unpublished changes cannot bypass snapshot checks. If the first deployment ran before Pages was enabled, rerun that workflow run after enabling Pages.
2. Add a reviewed public GitHub, Gitea, or GitLab repository to `site/marketplace/repositories.json` with the matching `sourceType` and optional Pack 04-A metadata. Publish plugin updates and signed assets in the author repository.
3. Keep the legacy index and its snapshots available at their original paths for compatibility. Check the published HTTPS indexes and snapshot digests after a site change.

GitHub Pages deploys `site/`. The custom domain and HTTPS enforcement are configured in Pages settings.
