# Nexus vendor-intelligence review

Generated: 2026-12-19T20:14:08.144Z

Summary: 36 sources reviewed; 31 material; 0 volatile noise; 1 unchanged; 4 not fetched.

## Material changes

### anthropic.claude-code.changelog

- Vendor: Anthropic
- Source: https://code.claude.com/docs/en/changelog
- Change: changed
- Prior hash: 147e9981b145039d4092df560b72b7695f84db30173fe9858597bfbb85b6163a
- Current hash: e7695fb22dc8b35d14d85dd3f8a2137a7325705597e09bbb5b51abac8cb7c3ff

```diff
- * Changed `--add-dir` directories to register plugin marketplaces only once that directory's own trust dialog has been accepted
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://code.claude.com/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ **2.1.353**
+ December 18, 2026
+ * Added `earlier_results` to `claude -p --output-format json`: the answers of earlier turns, when background work starts another turn
+ * Added `ctrl+x d` to deny a blocked site or command and go on to the next prompt
+ * Added image thumbnails to the fullscreen transcript in Ghostty and kitty, except on third-party providers; click to enlarge, or set `CLAUDE_CODE_IMAGE_THUMBNAILS=0` to turn them off
+ * Added tooltips that show a link's address on hover in fullscreen, except on third-party providers
+ * Added a hand pointer over buttons and links in fullscreen in Ghostty, kitty and foot, except on third-party providers
+ * Added retirement warnings for Claude Opus 4.1, which retires on Bedrock on January 8, 2027 and was retired on Vertex on September 14, 2026; use `/model` to switch
+ * Added a Claude in Chrome section to `claude doctor` that shows when your organization's policy disables it and names the policy key
+ * Added `claude doctor` warnings on macOS and Linux for Windows-style sandbox paths in your own settings, and for a managed `sandbox.enabled: false` that turns off your own sandbox setting
+ * Mods: Added an `{ asApp: true }` option to `$.mcp.call`, to call MCP tools marked app-only (`_meta.ui.visibility: ["app"]`), which stay hidden from the model
+ * Self-hosted runner: Added support for Claude Tag configurations on self-hosted environments through `claude self-hosted-agent-proxy` (public beta, Linux)
+ * Self-hosted runner: Added `--hide-token-from-sandbox` (not on Windows), which gives commands in the Bash sandbox a stand-in for the session token
+ * \[VSCode] Added `/plugin install <plugin>@<marketplace>` and `/plugin install <plugin> --marketplace <source>`, which open that plugin's install step
+ * \[Claude Code on the web] Added `with-network-secrets` for cloud environment setup scripts: put it before a command to use the environment's network secrets, such as for your company's own registry
+ * \[Code Review] Added a "Pull request" choice to the cost CSV in Code Review admin settings: one row for each pull request reviewed in the dates you choose, with its review count and cost
+ * Skills from MCP servers are now generally available
+ * Changed `x-api-key` on requests with `ANTHROPIC_AUTH_TOKEN` and a custom `ANTHROPIC_BASE_URL`: only `ANTHROPIC_API_KEY`, `apiKeyHelper` or a custom header sets it; set one if your proxy answers 401
+ * Changed auto mode to show Claude the block rules from your settings (`permissions.deny`, `autoMode.soft_deny`, `autoMode.hard_deny`), on every provider, so it runs into them less often
+ * Changed MCP sign-ins from a link that Claude gives you: after you finish in your browser, Claude Code asks you to confirm, with No selected; sessions that can't ask are sent to `/mcp`
+ * Changed the folder trust dialog at launch to show only the folder or repository being trusted, one warning and a docs link, in place of lists of its rules, hooks and settings files
+ * Changed the prompt about a site that the sandbox blocked to two short lines under the blocked call; a green line confirms a site that you allowed
+ * Changed a sandbox site's "always allow" to end as soon as you delete its rule in `/permissions`, with no restart, in foreground sessions
+ * Changed `/background` to ask first when a running sandboxed command would lose its network access
+ * Changed web fetches to show as a single tool call, without a subagent row under the prompt or a separate "Message from @web-fetch" line
+ * Changed most animations to hold still when your Mac's Reduce Motion setting is on. To bring them back, turn off "Reduce motion" in `/config`
+ * Changed dialogs such as `/model` to dim the transcript in fullscreen, except on third-party providers; set `CLAUDE_CODE_DIM_BEHIND_DIALOGS=0` to turn this off
+ * Changed invisible characters to show as `U+` codes, which copied text includes, except on third-party providers; set `CLAUDE_CODE_SHOW_HIDDEN_CHARACTERS=0` to turn this off
+ * Changed desktop notifications on most claude.ai accounts to show the session's name and the start of Claude's reply; to hide them, turn off "Show previews in local notifications" in `/config`
+ * Changed `disableAllHooks`, `disableSkillShellExecution` and `"skipWebFetchPreflight": false` in user settings to win over a project's `.claude/settings.json`, but not over `settings.local.json`
+ * Changed `mcp_tool` hooks to block the action they guard in some cases when their server's connection or session is lost; set `"onFailure": "continue"` on the hook to let the action go ahead
+ * Changed Claude Code to ask for approval when a gateway's managed settings turn on `sandbox.autoAllowBashIfSandboxed`
+ * Changed `claude plugin disable --all` to leave built-in plugins that are on by default alone; if an earlier run turned one off, run `claude plugin enable cc-plugin-<name>@builtin`
… diff truncated (2056 added / 1 removed lines)
```

### anthropic.claude-code.legal

- Vendor: Anthropic
- Source: https://code.claude.com/docs/en/legal-and-compliance
- Change: changed
- Prior hash: d932c93b6a564bf3e9bc967627eef920224ee318907921ffe8e217f6dc6962d6
- Current hash: 3ef391a282701e7012eb97c0b8c6dcd8584dbae28891c4b585848a87b013a607

```diff
- * **HIPAA configuration**: the Claude Code CLI or the Code tab in Claude Desktop, used with a Claude for Enterprise account. The organization must have HIPAA enabled and the HIPAA configuration applied to Claude Code (local mode) and Cowork (local mode). See [Set up Claude Code (local mode) for a HIPAA-ready organization](https://code.claude.com/docs/en/hipaa-setup.md).
- Under the HIPAA configuration, cloud sessions, Remote Control, Claude Code in the Claude mobile app, and Claude Code routed through a third-party cloud provider or a gateway aren't covered. Review the [Implementation Guide](https://trust.anthropic.com/resources?s=l1wrssd9hsbi4gak0tp5a6\&name=%5Banthropic%5D-hipaa-ready-offering-implementation-guide) for a full list of Eligible Services.
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://code.claude.com/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ * **HIPAA configuration**: local sessions in the Claude Code CLI or the Code tab in Claude Desktop, used with a Claude for Enterprise account. The organization must have HIPAA enabled and the unified HIPAA configuration applied, or the earlier configuration for Claude Code (local mode) and Cowork (local mode). See [Set up Claude Code for a HIPAA-ready organization](https://code.claude.com/docs/en/hipaa-setup.md).
+ The BAA covers cloud sessions and Remote Control only after the unified HIPAA configuration is applied and an Owner has the feature turned on. Under the HIPAA configuration, Claude Code in the Claude mobile app and Claude Code routed through a third-party cloud provider or a gateway aren't covered. Review the [Implementation Guide](https://trust.anthropic.com/resources?s=l1wrssd9hsbi4gak0tp5a6\&name=%5Banthropic%5D-hipaa-ready-offering-implementation-guide) for a full list of Eligible Services.
```

### anthropic.platform.access-transparency

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/access-transparency
- Change: changed
- Prior hash: 204227187b4518316d41a9b3fbbd6bcb4dd0abd70ac1246f9327f390ad5f2226
- Current hash: 06e63a42f41448b49d4a5fe4608d144d5e24424384a189084a9010fbb5409c11
- Surface: Anthropic API compliance — Access Transparency (api-compliance)
- Surface note: Access Transparency is a human-access audit facility covering specific Anthropic API customer-data surfaces only. It is NOT Claude Max usage telemetry and does not cover the excluded consumer/application surfaces. Changes here classify strictly under the API-compliance surface and must never be reported as Max or consumer usage telemetry.
- Explicitly excludes: Claude Max plan usage telemetry; Claude consumer application (Claude.ai) surfaces; Claude Code local session telemetry; Claude mobile and desktop application usage

```diff
- Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. Anthropic also enables Access Transparency when it [approves your whole organization for customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You can’t turn Access Transparency off in the Claude Console or through the API.
- * **Covered content:** Access Transparency covers prompt and response content sent through the Claude Messages API or Claude Code sessions. The [API and data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) page explains which APIs and features are covered by ZDR. The same APIs and features are covered by Access Transparency.
- * **Anything ZDR does not cover:** Products that are not covered by ZDR (for example, the Files API, Anthropic-hosted stateful applications, and the Batch API) are not covered by Access Transparency. See [Legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope) for additional details.
- If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls and doesn’t already have Access Transparency, you don’t need to request it. On Claude Platform, it turns on automatically the first time you start connecting customer-owned storage, attach a customer-managed key, or turn off Anthropic Human Review.
- To enable Access Transparency:
- `anthropic_access` activities appear in your existing Activity Feed under your existing Compliance Access Key; no new endpoint or credentials are required.
- Access Transparency is enabled at the organization level and covers all workspaces. Per-workspace enrollment is not currently available.
- When Anthropic approves your whole organization for [customer-managed encryption keys](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), it also enables Access Transparency for the organization. This happens at approval, before you attach a key. On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You don’t need to request Access Transparency separately. Access Transparency still doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
- Note the following about the approval:
- * **Linked organizations:** If your organization is linked to a [parent organization](https://platform.claude.com/docs/en/manage-claude/compliance-api-access#which-key-do-you-need), the approval doesn’t guarantee Access Transparency for the other Claude Console organizations linked to that parent, now or later. Some of those organizations might have it.
- * **Browser calls:** Organizations with Access Transparency enabled cannot call the Claude API directly from a browser. See [Browser-based applications](https://platform.claude.com/docs/en/manage-claude/authentication#browser-based-applications).
- The approval doesn’t change your Compliance API setting. Anthropic records Access Transparency events even while the Compliance API is off, but you can read them only while it’s on. To read them:
- On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/settings/security) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
- Not every organization that uses CMEK has Access Transparency. For example, it might not be enabled in these cases:
- * Anthropic approved individual workspaces for CMEK, not your whole organization.
- * Anthropic approved your organization for CMEK before November 2, 2026.
- To check, contact your Anthropic account representative.
- Access Transparency applies from the time it is enabled for your organization. Content already in your retention window at enablement might also generate events when accessed, but Anthropic does not guarantee coverage for content written before enablement. Treat your enablement date as the start of reliable coverage. There might be a delay of up to 2 hours between enabling Access Transparency and your content being covered.
- Access Transparency is not available on request for platform deployments. Anthropic does enable it when it approves a platform’s whole organization for CMEK. See [Access Transparency with customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). Contact your Anthropic account representative to discuss your use case.
- <Accordion title="Can I enable Access Transparency for a single workspace?">
- Access Transparency is enabled at the organization level and covers all workspaces.
- Access Transparency does not require CMEK. When Anthropic approves your whole organization for CMEK, it also enables Access Transparency. See [Access Transparency with customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). With CMEK, safety preservation outside your key emits a separate `cmek_preserve` event on the same feed. See [CMEK content preservation](https://platform.claude.com/docs/en/manage-claude/access-transparency#cmek-content-preservation) and [Limited preservation outside your key](https://platform.claude.com/docs/en/manage-claude/cmek-data-retention#limited-preservation-outside-your-key).
+ Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. You can’t turn Access Transparency off in the Claude Console or through the API.
+ * **Covered content:** Access Transparency covers prompt and response content sent through the Claude Messages API or Claude Code sessions. Two lists narrow this, and the exclusions in [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover) also apply:
+ * **APIs and features:** The same ones that zero data retention (ZDR) covers. The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) in Anthropic’s data retention guide marks them as ZDR eligible.
+ * **Products and platforms:** Only those that the [Surface eligibility](https://platform.claude.com/docs/en/manage-claude/access-transparency#surface-eligibility) table lists as covered.
+ * **Anything ZDR does not cover:** APIs, features, and products such as the Files API, Anthropic-hosted stateful applications, and the Message Batches API.
+ * **Workspaces without Access Transparency:** If Access Transparency is on for only some of your workspaces, your other workspaces get no records.
+ If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls, you don’t need to request Access Transparency. On Claude Platform, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed), it turns on automatically for a workspace when you take certain steps there. [Check Access Transparency](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#check-access-transparency) says which steps.
+ To enable Access Transparency for your whole organization:
+ `anthropic_access` activities appear in your existing Activity Feed under your existing Compliance Access Key; no new endpoint or credentials are required. If the Compliance API is off for your organization, see [Set up the Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api-access#set-up-the-compliance-api) to turn it on and create a key.
+ When Anthropic enables Access Transparency for your organization, it covers all workspaces.
+ Before you attach a [customer-managed encryption key](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), [turn on the Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api-access#set-up-the-compliance-api) and check that Anthropic has approved your organization for Access Transparency. Without both, Anthropic can refuse to attach the key. Enterprise Frontier Safeguards and Enterprise Data Controls include that approval. To ask for the approval without them, contact your Anthropic account representative. The approval alone doesn’t turn on Access Transparency.
+ Attaching a key can turn on Access Transparency. The first case that fits your organization says where:
+ * **Offering Enterprise Frontier Safeguards to your customers:** After [Anthropic’s setup](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/platforms-set-up#anthropic-setup), this case covers the organization that carries your customers’ traffic. Attaching a key doesn’t turn on Access Transparency for that whole organization. It turns on for one workspace at a time. See [When and where Access Transparency turns on](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/platforms-workspace-rules#when-it-turns-on).
+ * **Claude Platform, Claude Platform on AWS, or Claude Models on Google Cloud (Anthropic managed):** It turns on only for the workspace that you attach the key to.
+ * **Claude Enterprise:** It turns on for your whole organization, but it doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
+ Attaching a key doesn’t turn on Access Transparency for other organizations under your [parent organization](https://platform.claude.com/docs/en/manage-claude/compliance-api-access#which-key-do-you-need).
+ If you already have a key attached, Access Transparency might not be on. To check, contact your Anthropic account representative.
+ Anthropic records Access Transparency events even while the Compliance API is off, but you can read them only while it’s on. To read them:
+ On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/data-controls/compliance) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
+ Access Transparency applies from the time it is enabled for your organization or workspace. Content already in your retention window at enablement might also generate events when accessed, but Anthropic does not guarantee coverage for content written before enablement. Treat your enablement date as the start of reliable coverage. There might be a delay of up to 2 hours between enabling Access Transparency and your content being covered.
+ Access Transparency is not available on request for platform deployments. [Attaching a customer-managed key](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys) can turn it on. If you offer Enterprise Frontier Safeguards to your customers, see [When and where Access Transparency turns on](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/platforms-workspace-rules#when-it-turns-on) instead. Contact your Anthropic account representative to discuss your use case.
+ Access Transparency does not require CMEK. Attaching a key can turn it on. See [Access Transparency with customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). With CMEK, safety preservation outside your key emits a separate `cmek_preserve` event on the same feed. See [CMEK content preservation](https://platform.claude.com/docs/en/manage-claude/access-transparency#cmek-content-preservation) and [Limited preservation outside your key](https://platform.claude.com/docs/en/manage-claude/cmek-data-retention#limited-preservation-outside-your-key).
```

### anthropic.platform.authentication

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/authentication
- Change: changed
- Prior hash: 7978f68ef204153c1039a3f82fce995662b351af38d8b31950d3348d0b894014
- Current hash: c312a84996fc178d65c60039acf4d1a39c0ff847b58ae7cb4f8c704eb57b7f2d

```diff
- description: "Choose how your code proves who it is to the Claude API: CLI sign-in, Workload Identity Federation, App Attest, or an API key."
- Every request to the Claude API carries a credential that tells the API who is calling, such as you or a service account that gives a program its own identity. Choose the method by where your code runs. Every method but an API key sends a short-lived token instead of a long-lived secret, which limits the damage if a token leaks.
- | Method | Credential | Best for |
- | ----- | ----- | ----- |
- | CLI sign-in (see the `ant` CLI’s [Interactive login](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/authentication#interactive-login) section) | Short-lived access token that `ant auth login` stores on your computer | Local development and scripting on your own computer |
- | [Workload Identity Federation (WIF)](https://platform.claude.com/docs/en/manage-claude/authentication#workload-identity-federation) | Short-lived bearer token exchanged from your identity provider’s identity token | Production workloads on cloud platforms (AWS, Google Cloud, and Azure), CI/CD pipelines, and Kubernetes, where you want to eliminate static secrets |
- | [App Attest](https://platform.claude.com/docs/en/manage-claude/authentication#app-attest) | Short-lived access token issued to a genuine, attested installation of your registered iOS or macOS app | iOS and macOS apps distributed to end users, where the app calls the Claude API directly with no back end or proxy |
- | [API key](https://platform.claude.com/docs/en/manage-claude/authentication#api-keys) | Static `sk-ant-api...` secret sent as a bearer token in the `Authorization` header | A server with no identity provider or a tool that asks for a key |
- On your own computer, sign in with the `ant` CLI. The SDK and the CLI then find your credentials on their own as long as `ANTHROPIC_API_KEY` isn’t set. Use Workload Identity Federation in CI or on a server or cluster with an identity provider. Use App Attest for iOS and macOS apps you distribute to end users. Choose an API key for a server with no identity provider or a tool that asks for a key. Pick a personal key for your own use or a service account key for anything shared.
- API keys are static secrets that you generate in the Claude Console and send on every request as a bearer token in the `Authorization` header.
- ### Key types
- When you create a key, you choose its type, which determines what the key can do, where it works, and when it stops working:
- | Key type | Acts as | Works in | Stops working when |
- | ----- | ----- | ----- | ----- |
- | **Personal key** | You, the user, with your roles and permissions | Either a single workspace or the workspaces where your role allows API use, chosen when the key is created | You lose access to the organization. A single-workspace key also stops working when you lose access to that workspace or that workspace is archived. Personal keys are archived when you are removed from the organization. If you are re-invited, create new keys; archived keys are not restored |
- | **Service account key** | A [service account](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts) | Either a single workspace or anything the service account has access to, chosen when the key is created. A service account has access to the Default Workspace and to workspaces it has been added to | The service account is archived. A single-workspace key also stops working when the service account is removed from that workspace or that workspace is archived |
- | **Workspace key** (legacy) | No one: it belongs to the workspace it was created in | That workspace | It expires, is disabled or deleted, or its workspace is archived, regardless of whether its creator leaves the organization |
- Personal keys and service account keys are identity-backed: each belongs to a user or service account your organization already manages, and every request acts as that identity. When that identity is removed from the organization, the key stops working. This means that keys don’t accidentally outlive the people or workloads that own them. Prefer them over workspace keys for new integrations.
- If a tool that only you run asks for a key, use a personal key. A shared personal key acts as one person and breaks when they leave. For shared or automated workloads (CI, production services), have an organization admin create a service account so the workload has its own identity.
- Workspace API keys work but are legacy. Prefer identity-backed keys or [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation). To migrate, see [Replacing workspace API keys](https://platform.claude.com/docs/en/manage-claude/authentication#replacing-workspace-api-keys).
- ### Create and use a key
- * **Create a key:** In the Claude Console, go to the [API keys](https://platform.claude.com/settings/keys) page (`platform.claude.com/settings/keys`) and click **Create key**. Name the key and select an [expiration](https://platform.claude.com/docs/en/manage-claude/authentication#key-expiration). Set **Linked account** to yourself for a personal key, or to a service account for a key shared across multiple users. You can also scope the key to a specific workspace, which lets you skip setting a workspace ID manually in future requests.
- * **Use the key:** Send it as `Authorization: Bearer <key>` on direct HTTP requests, or set the `ANTHROPIC_API_KEY` environment variable and the [client SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/overview) picks it up automatically.
- ```http
- POST /v1/messages
- Authorization: Bearer YOUR_API_KEY
- anthropic-version: 2026-10-21
- content-type: application/json
- You can also send the key in the legacy `x-api-key: YOUR_API_KEY` header in place of `Authorization`.
- Store API keys in a secrets manager, rotate them periodically, and disable or delete any key you suspect has leaked. On the [API keys](https://platform.claude.com/settings/keys) page in the Claude Console, **Disable** is reversible (the Admin API reports the key’s `status` as `"inactive"`, and **Re-enable** returns it to `"active"`), whereas **Delete** is permanent: the key is archived and still appears in [List API Keys](https://platform.claude.com/docs/en/api/organization/api_keys/list) with `status: "archived"`. Expired keys can only be deleted. You can also set an [expiration](https://platform.claude.com/docs/en/manage-claude/authentication#key-expiration) when you create a key to limit how long a leaked credential stays usable. To limit where a leaked key works, turn on [IP allowlisting](https://platform.claude.com/docs/en/manage-claude/ip-allowlist).
- <CodeGroup>
- ```bash cURL
- curl https://api.anthropic.com/v1/messages \
- -H "x-api-key: $ANTHROPIC_API_KEY" \
- -H "anthropic-version: 2026-10-21" \
- -H "content-type: application/json" \
- -d '{
- "model": "claude-opus-5-5",
- "max_tokens": 1024,
- "messages": [{"role": "user", "content": "Hello, Claude"}]
+ description: "Choose how your code authenticates to call Claude: CLI sign-in, Workload Identity Federation, App Attest, or a Developer API key."
+ Every request to the Claude API carries a credential, which tells the API who is calling, such as you or a service account in your organization. This page helps you choose the credential your code uses to call Claude, for example to send a message. The methods on this page are for accounts and organizations in the Claude Console (`platform.claude.com`).
+ To manage an organization instead, such as inviting members or reading usage, see [Admin API keys and tokens](https://platform.claude.com/docs/en/manage-claude/admin-api-keys).
+ ## Choose your path
+ Choose by where your code runs:
+ <Card title="CLI sign-in" image="https://platform.claude.com/docs/images/authentication/cli-sign-in.svg" imageHeight={32} href="https://platform.claude.com/docs/en/manage-claude/authentication#sign-in-with-the-cli">
+ On your own computer, as you work
+ Scoped to one workspace, as you
+ <Card title="Workload Identity Federation" image="https://platform.claude.com/docs/images/authentication/workload-identity-federation.svg" imageHeight={32} href="https://platform.claude.com/docs/en/manage-claude/workload-identity-federation">
+ In CI or on a server or cluster with an identity provider
+ Scoped to one workspace, as a service account
+ <Card title="App Attest" image="https://platform.claude.com/docs/images/authentication/app-attest.svg" imageHeight={32} href="https://platform.claude.com/docs/en/manage-claude/app-attest">
+ In an iOS or macOS app
+ Reaches Messages and token counting in one workspace
+ <Card title="Developer API key" image="https://platform.claude.com/docs/images/authentication/developer-api-key.svg" imageHeight={32} href="https://platform.claude.com/docs/en/manage-claude/api-keys">
+ On a server with no identity provider or in a tool that asks for a key
+ Reaches one workspace or several
+ CLI sign-in, Workload Identity Federation, and App Attest give your code a short-lived access token for one workspace in your organization (see [Workspaces](https://platform.claude.com/docs/en/manage-claude/workspaces)). There’s no key to create, copy, or rotate.
+ With Workload Identity Federation, your code acts as a service account: a named identity in your organization that isn’t a person. For more, see [Service accounts](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts) on the Workload Identity Federation page.
+ For a web app, see [Browser-based applications](https://platform.claude.com/docs/en/manage-claude/authentication#browser-based-applications) on this page.
+ On a cloud platform, use that platform’s credentials:
+ * [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws)
+ * [Claude Models on Google Cloud](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/overview)
+ * [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry)
+ * [Claude in Amazon Bedrock (`bedrock-mantle`)](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock), for the Messages API at `/anthropic/v1/messages`
+ * [Claude on Amazon Bedrock (`bedrock-runtime`)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy), for the `InvokeModel` and `Converse` APIs and for SDK clients such as `AnthropicBedrock`
+ ## Sign in with the CLI
+ On your own computer, you can sign in with the `ant` CLI instead of creating a key.
+ <Steps>
+ <Step title="Install the CLI">
+ <Tabs noDeepLinks>
+ <Tab title="curl (macOS, Linux, WSL)">
+ ```bash
+ curl -fsSL https://platform.claude.com/install/ant.sh | sh
+ </Tab>
+ <Tab title="Homebrew (macOS)">
+ ```bash
+ brew install anthropics/tap/ant
+ </Tab>
+ <Tab title="go install">
… diff truncated (89 added / 271 removed lines)
```

### anthropic.platform.data-retention

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- Change: changed
- Prior hash: 769d1a786063a9eaf2204224eeb7db7ec9eee8e55c43dcce90868dc8c891cd75
- Current hash: 1303b6e365892b41ddc026609abc2b1f536cf057f3d292aca4ad3576000fd63b

```diff
- Anthropic now offers three data handling arrangements for the Claude API: [legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope), [HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness), and [Enterprise Frontier Safeguards (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview). The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) lists which API features Legacy ZDR and HIPAA readiness cover. For Anthropic’s standard retention policies outside these arrangements, see the [commercial data retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and the [consumer data retention policy](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data).
- * Only what is technically necessary for the feature to work is retained. Conversation content (your prompts and Claude’s outputs) is not retained by default; the exception is [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements), which require 30-day retention.
- Several retention models sit outside the Legacy ZDR and HIPAA arrangements described on this page. Data accessible through the [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) follows its own retention model. The [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) retains data for 6 years. Chat, file, and project content from claude.ai follows your organization’s retention policy set in [claude.ai > Organization settings > Data and privacy](https://claude.ai/admin-settings/data-privacy-controls), unless a user deletes it sooner. [Local session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-local-sessions) come from sessions on users’ machines, in apps such as Cowork and Claude Code. These transcripts are stored for 6 years by default, or for your organization’s custom conversation retention period when a finite one is set (the same claude.ai setting). [Remote session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-remote-sessions) (Cowork in the cloud and Claude Tag) have no default retention period. See [Retention and deletion](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retention-and-deletion). The Compliance API does not capture local sessions for which ZDR is in effect. For organizations with HIPAA readiness enabled, it captures Cowork and Claude Code local sessions only and stores their transcripts for 30 days.
- Under a Legacy ZDR arrangement, Anthropic does not store customer prompts or responses at rest after the API response is returned. To request ZDR for your organization, contact the [Anthropic sales team](https://claude.com/contact-sales). ZDR is enabled per organization; each new organization requires ZDR to be enabled separately by your account team, and enablement does not automatically extend to other organizations under the same account.
- * **Claude Platform on AWS:** [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws) follows the same data retention policy as the first-party Claude API. ZDR is available on request; contact your Anthropic account representative to enable it.
- * **Claude Models on Google Cloud (Anthropic managed):** [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed) follows the same data retention policy as the first-party Claude API. ZDR is available on request; contact your Anthropic account representative to enable it.
- * **Claude in Microsoft Foundry:** [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry) (Hosted on Anthropic or Hosted on Azure) is an eligible service for customers with a BAA with Anthropic plus the HIPAA configuration enabled on the Azure subscription. Request the HIPAA configuration through your Anthropic account team. For requirements and covered features, see the [HIPAA Implementation Guide](https://trust.anthropic.com/resources).
- * **Claude Platform on AWS:** HIPAA readiness is not available on Claude Platform on AWS.
- In the Claude Console, go to the [Data privacy](https://platform.claude.com/settings/data-privacy) page (`platform.claude.com/settings/data-privacy`). Organization admins with the HIPAA management permission see a **HIPAA compliance** card there. If the address opens a different page, the card is on that page. If that page has a dropdown menu at the top and you don’t see the card, select **Organization** from it. If your organization is eligible but you can’t open the page or find the option, ask an organization admin to complete these steps.
- <Step title="Enablement takes effect immediately">
- HIPAA readiness controls are applied to your organization as soon as you accept. Once HIPAA readiness is enabled for your organization, the configuration is permanent and cannot be disabled by an administrator. The API automatically enforces feature restrictions, returning an error for requests that use non-eligible features. See [HIPAA error handling](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-error-handling) for the error and the client-side tool exception.
- If you’re an organization admin, whom to contact depends on the **HIPAA compliance** card:
- * If you can’t see the card, contact the [Anthropic sales team](https://claude.com/contact-sales). Anthropic executes the BAA and enables HIPAA readiness for your organization.
- Organizations with a Legacy ZDR arrangement can make these models available in a specific workspace by enabling 30-day retention for that workspace only. Other workspaces in the organization keep Legacy ZDR. The Default Workspace always follows the organization’s setting, so use another workspace.
- In the Claude Console, go to the [Data retention](https://platform.claude.com/settings/privacy) page (`platform.claude.com/settings/privacy`) and select the workspace from the dropdown menu at the top of the page.
- Requests to Covered Models from this workspace now succeed. Workspaces without an override continue to follow the organization default.
- The following tables list which Claude API features are eligible for Legacy ZDR and HIPAA readiness arrangements. They split the features as the [Features overview](https://platform.claude.com/docs/en/build-with-claude/overview) does.
- * **No:** The feature is not eligible. Under HIPAA readiness, the API blocks requests that include a “No” feature and returns a `400` error, unless the feature’s Details column says otherwise. Under Legacy ZDR, the API does **not** block these features; using one is a choice to step outside your Legacy ZDR arrangement for that specific data, and the feature’s own documented retention policy applies. However, in a workspace with [Anthropic Human Review](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) off, such as any workspace on [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview), the Batch API refuses new batches. Anthropic’s Claude Managed Agents service doesn’t run sessions there either. Features marked “No” for Legacy ZDR are typically stateful (they store jobs, files, or container state), which is why they cannot be zero-retention.
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing) | `/v1/messages/batches` | No | No | 29-day retention; async storage required. [Learn more](https://platform.claude.com/docs/en/build-with-claude/batch-processing#data-retention) |
- | [MCP tunnels](https://platform.claude.com/docs/en/agents-and-tools/mcp-tunnels/overview) | `/v1/tunnels` | No | No | Research preview. The MCP tunnels security page describes the data-flow boundary and subprocessor details. [Learn more](https://platform.claude.com/docs/en/agents-and-tools/mcp-tunnels/security) |
- | [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) | `/v1/messages` | Yes (qualified) | Yes | Your prompts and Claude’s outputs are not stored. Only the JSON schema is cached, for up to 24 hours since last use. This also covers strict tool use (`strict: true` on tools), which uses the same grammar pipeline. [Learn more](https://platform.claude.com/docs/en/build-with-claude/structured-outputs#data-retention) PHI must not be included in JSON schema definitions; see PHI handling guidelines. [Learn more](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#phi-handling-guidelines) |
- | [Web fetch tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool) | `/v1/messages` with `web_fetch` tool | Yes | No | Fetched web content returned in the API response. Dynamic filtering for web fetch is not eligible for ZDR or HIPAA. Website publishers might retain request data (such as fetched URLs and request metadata) according to their own policies. |
- | [Web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool) | `/v1/messages` with `web_search` tool | Yes | Yes | Real-time web search results returned in the API response. Dynamic filtering for web search is not eligible for ZDR or HIPAA. |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Message threads](https://platform.claude.com/docs/en/build-with-claude/message-threads) | `/v1/messages` with `thread` | No | No | A thread’s contents (the conversation, system prompt, and tools) are held in memory, encrypted under a server-managed key, never written to durable storage, and deleted no more than 1 hour after the thread’s last use. Using this feature does not affect your use of other ZDR eligible features. [Learn more](https://platform.claude.com/docs/en/build-with-claude/message-threads#data-retention) |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview) | `/v1/agents`, `/v1/sessions`, `/v1/environments` | No | No | Not eligible for ZDR, except for self-hosted Managed Agents. Sessions are stateful resources; transcripts persist until you delete them. [Learn more](https://platform.claude.com/docs/en/managed-agents/self-hosted-data-and-access#how-long-data-is-kept) Not eligible for HIPAA. Applies to all Managed Agents sub-features. |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [OpenTelemetry export](https://platform.claude.com/docs/en/manage-claude/opentelemetry) | `/v1/organizations/telemetry_destinations` | Yes | No | Beta. Spans have the same ZDR eligibility as the feature that produces them. HIPAA organizations can export metadata. SDK spans go directly from your environment to your exporter. After delivery, the data is held by the service that you chose, outside Anthropic, under that service’s retention and access controls. |
- Nothing blocks the request. But in a workspace with [Anthropic Human Review](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) off, such as any workspace on [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview), the Batch API refuses new batches. Anthropic’s Claude Managed Agents service doesn’t run sessions there either. Features marked “No” for Legacy ZDR are fundamentally stateful: the Batch API stores your jobs, the Files API stores your files, and code execution runs in persistent containers. Data for these features is retained according to the feature’s documented policy. Using them is a choice to step outside your Legacy ZDR arrangement for that specific data.
- ZDR prevents customer data from being stored at rest after the API response is returned. HIPAA readiness involves a broader set of privacy and security safeguards that protect PHI throughout its lifecycle, including encryption, access controls, and audit logging. Under HIPAA readiness, data can be retained with these safeguards in place rather than requiring immediate deletion. The two arrangements cover different feature sets; see the [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility).
- Eligible organizations can enable HIPAA readiness directly in the Claude Console: an organization admin reviews and executes Anthropic’s standard BAA on the [Data privacy](https://platform.claude.com/settings/data-privacy) page (`platform.claude.com/settings/data-privacy`). If you can’t open that page or find the option, ask an organization admin to enable HIPAA readiness for you. For the steps, see [Getting started with HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#getting-started-with-hipaa-readiness). If your organization requires a negotiated BAA, contact the [Anthropic sales team](https://claude.com/contact-sales). If an organization admin can’t enable HIPAA readiness in the Console, see [Get help enabling in the Console](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#get-help-enabling-in-the-console).
- [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed) follows the same data retention policy as the first-party Claude API, and Anthropic is the data processor. ZDR is available there on request. On Claude Models on Google Cloud (Google managed) and Amazon Bedrock, the cloud provider is the data processor; refer to those platforms’ data retention and compliance policies for their equivalent controls.
- Claude Platform on AWS follows the same data retention policy as the first-party Claude API. ZDR is available on request; contact your Anthropic account representative to enable it. HIPAA readiness is not available on Claude Platform on AWS. See [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws) for details.
- To request a ZDR arrangement, contact the [Anthropic sales team](https://claude.com/contact-sales).
+ Anthropic now offers three data handling arrangements for the Claude API: [legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope), [HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness), and [Enterprise Frontier Safeguards (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview). The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) lists which API features each arrangement covers. For Anthropic’s standard retention policies outside these arrangements, see the [commercial data retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and the [consumer data retention policy](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data).
+ * Only what is technically necessary for the feature to work is retained. Conversation content (your prompts and Claude’s outputs) is not retained by default. The exception is [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements), which require 30-day retention.
+ Several retention models sit outside the Legacy ZDR and HIPAA arrangements described on this page. Data accessible through the [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) follows its own retention model:
+ * **[Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed):** The feed retains data for 6 years.
+ * **Chat, file, and project content from claude.ai:** This content follows your organization’s retention policy unless a user deletes it sooner. The policy is set on the [Data and privacy](https://claude.ai/admin-settings/data-privacy-controls) page under **Organization settings** in claude.ai.
+ * **[Local session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-local-sessions):** These transcripts come from sessions on users’ machines, in apps such as Cowork and Claude Code. They’re stored for 6 years by default. If your organization sets a finite custom conversation retention period (the same claude.ai setting), they’re stored for that period instead.
+ * **[Remote session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-remote-sessions):** Transcripts from Cowork in the cloud and Claude Tag have no default retention period. See [Retention and deletion](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retention-and-deletion).
+ The Compliance API does not capture local sessions for which ZDR is in effect. For organizations with HIPAA readiness enabled, it captures Cowork and Claude Code local sessions only and stores their transcripts for 30 days.
+ Under a Legacy ZDR arrangement, Anthropic does not store customer prompts or responses at rest after the API response is returned, except where needed to comply with law or combat misuse. For what Anthropic still retains under a ZDR agreement, see Anthropic’s [zero data retention article](https://privacy.claude.com/en/articles/8956058-i-have-a-zero-data-retention-agreement-with-anthropic-what-products-does-it-apply-to).
+ Whom to contact for ZDR depends on your platform:
+ * **Claude API:** Contact the [Anthropic sales team](https://claude.com/contact-sales).
+ * **Claude Models on Google Cloud (Anthropic managed) and Claude Platform on AWS:** Contact your Anthropic account representative.
+ * **Claude in Microsoft Foundry:** See [Legacy ZDR on Claude in Microsoft Foundry](https://platform.claude.com/docs/en/manage-claude/microsoft-foundry-data-handling#legacy-zero-data-retention), which also says where ZDR is enabled.
+ On the Claude API, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed), ZDR is enabled for each organization. Your Anthropic account team must enable it for each new organization. ZDR does not automatically extend to other organizations under the same account.
+ * **Claude Platform on AWS:** [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws) follows the same data retention policy as the first-party Claude API. ZDR is available on request.
+ * **Claude Models on Google Cloud (Anthropic managed):** [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed) follows the same data retention policy as the first-party Claude API. ZDR is available on request.
+ * **Claude in Microsoft Foundry:** Legacy ZDR is available on [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry) to eligible customers, on request and subject to Anthropic’s approval. For details, see [Legacy ZDR on Claude in Microsoft Foundry](https://platform.claude.com/docs/en/manage-claude/microsoft-foundry-data-handling#legacy-zero-data-retention).
+ * **Claude Platform on AWS:** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Platform on AWS supports. For requirements and setup, see [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
+ * **Claude Models on Google Cloud (Anthropic managed):** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Models on Google Cloud (Anthropic managed) supports. For requirements and setup, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness).
+ * **Claude in Microsoft Foundry:** [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry) is an eligible service under either [hosting option](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry#hosting-options) when you meet the HIPAA readiness requirements for Microsoft Foundry. For those requirements, whom to ask, and where to find the covered features, see [HIPAA readiness on Claude in Microsoft Foundry](https://platform.claude.com/docs/en/manage-claude/microsoft-foundry-data-handling#hipaa-readiness).
+ * **[Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) (EFS):**
+ EFS is not a [HIPAA-eligible service](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness) and is not covered under your Business Associate Agreement (BAA). Do not send protected health information (PHI) to a workspace that uses EFS.
+ An organization can’t turn on HIPAA readiness either way if Anthropic has a [record that it doesn’t process PHI](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/setup-console#phi). Anthropic adds the record when your company makes that confirmation to get EFS for the organization.
+ The self-serve HIPAA configuration isn’t available to an organization with a ZDR arrangement. For how the BAA applies to an organization with ZDR, see the [HIPAA Implementation Guide](https://trust.anthropic.com/resources).
+ For more requirements on cloud platforms, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness) or [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
+ In the Claude Console, go to the [Data privacy](https://platform.claude.com/data-controls/privacy) page (`platform.claude.com/data-controls/privacy`). Organization admins with the HIPAA management permission see a **HIPAA compliance** card there. If the address opens a different page, the card is on that page. If that page has a dropdown menu at the top and you don’t see the card, select **Organization** from it. If your organization is eligible but you can’t open the page or find the option, ask an organization admin to complete these steps.
+ After you enable HIPAA readiness for your organization, the configuration is permanent. An administrator can’t disable it.
+ <Step title="Wait for HIPAA readiness to apply">
+ HIPAA readiness controls can take up to an hour to apply after you accept the agreement. The API automatically enforces feature restrictions, returning an error for requests that use non-eligible features. See [HIPAA error handling](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-error-handling) for the error and the client-side tool exception.
+ If you’re an organization admin, what to do depends on the **HIPAA compliance** card:
+ * If your company confirmed that the organization doesn’t process PHI, the Claude Console hides the card. Use a separate organization for workloads that process PHI.
+ * If you can’t see the card for another reason, contact the [Anthropic sales team](https://claude.com/contact-sales). Anthropic executes the BAA and enables HIPAA readiness for your organization.
+ An organization that already has Legacy ZDR can [apply for a data retention exemption](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/apply) to use supported Covered Models under it for internal use. The application covers the Claude API, Claude Platform on AWS, and Claude Models on Google Cloud (Anthropic managed).
+ Organizations with a Legacy ZDR arrangement can use [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements) in a workspace by enabling 30-day retention for that workspace. The setting covers the workspace’s requests to every model, not only to Covered Models. Other workspaces in the organization keep Legacy ZDR.
+ In some organizations, such as those approved for Enterprise Frontier Safeguards, the **Standard data retention** option in these steps is named **Anthropic managed**.
+ In the Claude Console, go to the [Data retention](https://platform.claude.com/data-controls/retention) page (`platform.claude.com/data-controls/retention`) and select the workspace from the dropdown menu at the top of the page.
+ In the default workspace, 30-day retention can also cover [requests from people who didn’t choose a workspace](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#retention-in-the-default-workspace).
+ If your [Business Associate Agreement (BAA)](https://support.claude.com/en/articles/15455031) covers protected health information (PHI) only when you use ZDR, don’t send PHI through a workspace with 30-day retention.
+ To use PHI with a model that requires 30-day retention, contact [Anthropic support](https://support.claude.com) or your account team about a separate [HIPAA-ready organization](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness). Don’t send PHI until they confirm it’s ready.
+ Reload the page and confirm that the workspace has **Standard data retention** selected. Requests to Covered Models from this workspace then succeed.
… diff truncated (72 added / 36 removed lines)
```

### anthropic.platform.release-notes

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/release-notes/overview
- Change: changed
- Prior hash: b615a23c77302aeaab282196f3d1ce742c481b9831fdc449af7711c1509f6aa6
- Current hash: edc7da8da74e2c1b848e6c1dc97a774c7ae0080285f014a57d508e6dbc59ffcb

```diff
- * We’ve launched **Claude Fable 5.2** (`claude-fable-5-2`), built for demanding reasoning and long-horizon agentic work. **Claude Mythos 5.2** (`claude-mythos-5-2`) offers the same capabilities only to organizations verified through Anthropic’s verification programs, such as the [Cyber Verification Program](https://support.claude.com/en/articles/14604842). Both models have a [1M token context window](https://platform.claude.com/docs/en/build-with-claude/context-windows), 128k max output tokens, and always-on [adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking). They cost $8 USD per MTok of input and $40 USD per MTok of output (Claude Fable 5.1 and Claude Mythos 5.1 cost $10 USD per MTok of input and $50 USD per MTok of output). Claude Fable 5.2 is available on the Claude API, [Amazon Bedrock (`bedrock-runtime`)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws), [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed), [Claude Models on Google Cloud (Google managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/google-managed), and [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry). See [What’s new in Claude Fable 5.2](https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2) for API changes and migration guidance. For model-specific prompting patterns, see [Prompting Claude Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2).
- * Claude Fable 5.2 and Claude Mythos 5.2 enforce the [prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#prefix-check) for every account, whatever its age. Claude Fable 5.1 returns the error by default on accounts created on or after August 31, 2026 (see [When `prefix_mismatch_behavior` is unset](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#enforcement)). If your code edits the `system` prompt, `tools`, or an earlier message and then sends back a Claude Fable 5.2 or Claude Mythos 5.2 thinking block from a later turn, the request returns a 400 error. Before you switch, [check whether your code edits the prefix](https://platform.claude.com/docs/en/models/fable-5-2/migration-guide#fable-5-2-preserved-thinking).
- * Claude Fable 5.2 and Claude Mythos 5.2 read other models’ thinking blocks on the Claude API and Claude Models on Google Cloud (Google managed). So on those platforms, a conversation that moves onto either model keeps its reasoning. The other models include Claude Opus 5.5, Claude Sonnet 5.5, and Claude Haiku 5.5.
- * No other model reads thinking blocks from Claude Fable 5.2 or Claude Mythos 5.2. When a conversation moves from either one to a model outside this pair, the API drops those blocks. That includes a move to Claude Opus 5.5 or Claude Fable 5.1. The request still succeeds. See [Switching models mid-conversation](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#switching-models).
- * Claude Fable 5.2 and Claude Mythos 5.2 support computer use through the `computer_toolset_20260801` toolset. A request that declares the earlier `computer_20251124` tool returns a 400 error on every platform except Amazon Bedrock, where the earlier tool still works. See [Migrate from `computer_20251124`](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#migrate-from-computer-20251124).
- * With the [advisor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool), which is in beta, a Claude Fable 5.2 or Claude Mythos 5.2 executor accepts only Claude Fable 5.2 or Claude Mythos 5.2 as its advisor. Any other advisor returns a 400 error, so set the advisor’s `model` to one of these two models when you move an executor to them. Every executor model accepts Claude Fable 5.2 as its advisor. See [Model compatibility](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool#model-compatibility).
- * Both models require 30-day data retention, like Claude Fable 5.1 and Claude Mythos 5.1. They aren’t available under zero data retention unless expressly authorized by Anthropic. See [Model-specific data retention requirements](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements).
- * Thinking blocks that Claude Fable 5.2 and Claude Mythos 5.2 produce work only in the account that produced them, or in an account linked to it. See [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#account-bound-thinking).
- * We’ve deprecated [fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode) for Claude Opus 4.8, with removal on November 30, 2026. After removal, requests to `claude-opus-4-8` with `speed: "fast"` will return an error. To continue using fast mode, migrate to [Claude Opus 5.5](https://platform.claude.com/docs/en/models/opus-5-5/migration-guide#migrating-from-claude-opus-4-8). Read more in [Fast mode model availability](https://platform.claude.com/docs/en/build-with-claude/fast-mode#supported-models).
- * With the `thinking-binding-controls-2026-08-01` beta header, the `input_transformations` response field gains a second entry type, `thinking_mismatch_allowed`. It names a thinking block that failed the prefix check on a request where the API doesn’t enforce that check: on Claude Fable 5.1, for example, a request from an account created before August 31, 2026, with `prefix_mismatch_behavior` unset. The block still reaches the model unchanged. Log these entries to find history edits in production traffic before you opt into enforcement. See [Set the mismatch behavior and read `input_transformations`](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#preserved-thinking-controls).
- * Thinking blocks produced by Claude Fable 5.1 and Claude Mythos 5.1 are preserved only for the model that produced them or a newer one: earlier models can’t read them, and the API drops one replayed to an earlier model. Claude Fable 5.1 accepts thinking blocks from Claude Opus 5, Claude Fable 5, Claude Mythos 5, and earlier Claude models. On Claude Fable 5.1, the API also [checks that nothing before a block has changed](https://platform.claude.com/docs/en/build-with-claude/thinking#preserved-in-conversation): for new accounts created on or after August 31, 2026, replaying one after the `system` prompt, `tools`, or an earlier message changed returns a 400 error. With the `thinking-binding-controls-2026-08-01` beta header, dropped blocks are reported in an `input_transformations` response field, and `thinking.block_binding.prefix_mismatch_behavior` chooses between rejecting and dropping blocks whose history changed. See [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/thinking#preserved-thinking).
- * You can now create **personal keys** and **service account keys** in the Claude Console. They act as you or as a [service account](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts), with the same permissions, and stop working when the linked account is removed from an organization. This lets organization admins more easily track usage for each account, and ensure key usage is legitimate. These API keys can be scoped to a specific workspace or [work on admin endpoints and across any workspace](https://platform.claude.com/docs/en/manage-claude/authentication#select-a-workspace) the account has access to. Workspace API keys remain supported as a legacy option. See [API keys in Authentication](https://platform.claude.com/docs/en/manage-claude/authentication#api-keys) for more information.
- * We’ve added the `anthropic-workspace-id` response header to the Claude API. It carries the `wrkspc_`-prefixed ID of the workspace that the request’s API key or access token resolved to, including your organization’s Default Workspace. See [Identify the workspace behind an API response](https://platform.claude.com/docs/en/manage-claude/workspaces#identify-the-workspace-behind-an-api-response).
- * You can now set an expiration when you create an API key or an Admin API key in the [Claude Console](https://platform.claude.com/settings/keys). Choose a preset, a custom duration, or **Never**. For keys with a lifetime of at least 7 days, Anthropic emails the creator before expiration. Existing keys are unaffected. The Admin API reports each key’s expiration in the [`expires_at`](https://platform.claude.com/docs/en/api/beta/organization/api_keys/list) field. See [Key expiration in Authentication](https://platform.claude.com/docs/en/manage-claude/authentication#key-expiration).
- * [Fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode) (research preview) now supports Claude Opus 4.7. Set `speed: "fast"` with `model: "claude-opus-4-7"` and the `fast-mode-2026-02-01` beta header for significantly faster output token generation at premium pricing. Pricing, rate limits, and access are the same as for Opus 4.6 fast mode; interested customers should join the [waitlist](https://claude.com/fast-mode).
- * We’ve launched [fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode) in research preview for Claude Opus 4.6, providing significantly faster output token generation through the `speed` parameter. Fast mode is up to 2.5x as fast at premium pricing. Interested customers should join the [fast mode waitlist](https://claude.com/fast-mode).
- * We’ve added two new **Last used at** and **Cost** columns and the ability to sort by any column on the [API keys](https://console.anthropic.com/settings/keys) page of the [Developer Console](https://console.anthropic.com).
+ ### December 18, 2026
+ * We’ve launched images from MCP tools in beta for the MCP connector. With the `mcp-client-2026-11-21` beta header, Claude receives the images that a tool returns, and the response includes them in the `mcp_tool_result` block. See [Get images from MCP tools](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector#mcp-tool-images).
+ * The TLS certificates for the Claude API, Claude Console, and claude.ai are changing to P-384 keys. Most clients need no changes. If your client or proxy uses TLS 1.2 without P-384, enable TLS 1.3 (recommended) or P-384 now. The Claude API will require TLS 1.3 in the future. If you pin our certificates, check your pins. See [TLS handshake errors](https://platform.claude.com/docs/en/api/errors#tls-handshake-errors).
+ * Git-synced updates to organization-owned plugins can now wait for their content scan while members keep the version they have. The change reaches organizations gradually. Update any [Plugins API](https://platform.claude.com/docs/en/manage-claude/plugins-api) code that treats the newest version as served. See [Versions and the served version](https://platform.claude.com/docs/en/manage-claude/plugins-api#versions-and-the-served-version).
+ ### December 17, 2026
+ * Approved companies can now offer [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) (EFS) to their own eligible customers. Offering EFS is in beta. See [Offer Enterprise Frontier Safeguards to your customers](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/platforms) and the [platforms where it’s available](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/platforms#feature-availability).
+ ### December 16, 2026
+ * [OpenTelemetry export](https://platform.claude.com/docs/en/manage-claude/opentelemetry) is out of beta, and the telemetry destinations API no longer requires the `telemetry-destinations-2026-08-11` beta header. See [Migrate from the beta](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api#moving-from-the-beta).
+ * In the Compliance API [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed), `platform_telemetry_destination_created` and `platform_telemetry_destination_updated` activities now record only the scheme, host, and any port of each destination URL, such as `https://collector.example.com`. Activities recorded before this change keep the whole URL.
+ * We’ve launched support for [signing in with Claude](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude) in beta. Your users can sign up or sign in with their Claude account from your connector, app, or website.
+ * You can now create an app for signing in with Claude in the Claude Console without requesting access. Test it with up to 10 test users, and then publish it for review. See [Set up and publish your sign-in app](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude-setup).
+ * [API tracing](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api) now covers the [advisor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool)’s calls to its model. Each call has an [`anthropic.model_request`](https://platform.claude.com/docs/en/api/opentelemetry/spans#anthropic-model-request) span with the advisor’s model and token usage.
+ * [API tracing](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api) now covers compactions in Managed Agents sessions. A compaction’s model and token usage are now on the spans for its model requests, so update any queries that read them from the compaction span. See [`anthropic.compaction`](https://platform.claude.com/docs/en/api/opentelemetry/spans#anthropic-compaction).
+ * We’ve launched the [Rust SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/rust) in public beta. You can call the Claude API from Rust with typed requests and responses, streaming, structured outputs, retries, pagination, and OpenTelemetry tracing. To install it from [crates.io](https://crates.io/crates/anthropic), run `cargo add anthropic`. You can authenticate with an API key, [Workload Identity Federation](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation), or an `ant` CLI profile. The SDK also works with Amazon Bedrock, Claude Platform on AWS, Claude Models on Google Cloud (Anthropic managed and Google managed), and Microsoft Foundry. Until version 1.0, minor releases can include breaking changes.
+ * The Usage and Cost Analytics API can now break down usage and cost by tag, such as a cost code, across projects and the chats and sessions outside them. This is in beta for eligible Claude Enterprise organizations. See [Include chat and session tags in a report](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api/projects-and-project-tags/chat-and-session-tags).
+ ### December 15, 2026
+ * The Claude API has started to reject more calls from Claude Managed Agents cloud sandboxes with `limited` network access, such as calls with another organization’s API key or token. The errors reach sandboxes in stages. For the calls and how to move them, see [Claude API restrictions in limited sandboxes](https://platform.claude.com/docs/en/managed-agents/limited-sandbox-api-calls).
+ * [API tracing](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api) is now available on [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed). With the `roles/claude.admin` role, add an OpenTelemetry destination in the Claude Console or with the Admin API, and the API exports spans for your requests to it. See [OpenTelemetry tracing for the Claude API](https://platform.claude.com/docs/en/manage-claude/opentelemetry).
+ * [API tracing](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api) now covers requests to the [OpenAI-compatible endpoint](https://platform.claude.com/docs/en/cli-sdks-libraries/libraries/openai-sdk), `POST /v1/chat/completions`, with an [`anthropic.chat.completions.create`](https://platform.claude.com/docs/en/api/opentelemetry/spans#anthropic-chat-completions-create) span. A destination set to [Full content](https://platform.claude.com/docs/en/manage-claude/opentelemetry#choose-a-content-mode) also receives these requests’ prompts and responses.
+ * [API tracing](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api) now covers the requests and notifications that the API sends to your MCP servers, such as `initialize`, `tools/list`, and `tools/call`. Each one has an [MCP client span](https://platform.claude.com/docs/en/api/opentelemetry/spans#mcp-client-spans) on the Messages API and in Managed Agents sessions. The `traceparent` that your server receives references that span.
+ * The latest [Terraform provider](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform) release includes breaking changes: some arguments and attributes are now objects. Setting one as a string stops `terraform plan`. Comparing one with a string gives no error and can make Terraform change, destroy, or create resources. See the [provider’s changelog](https://github.com/anthropics/terraform-provider-anthropic/blob/main/CHANGELOG.md) for the full list and the steps.
+ ### December 14, 2026
+ * The [Plugins API](https://platform.claude.com/docs/en/manage-claude/plugins-api) is out of beta and no longer requires the `ce-plugins-2026-09-01` beta header. A request without the header must include a valid `anthropic-version` header. Its response has `content_scan.reason` values with underscores in place of hyphens, such as `credential_exposure` for `credential-exposure`. SDK and `ant` CLI releases that send the header get hyphens, so check code that compares these values before you upgrade. Claude Enterprise organizations can use the API to inventory their plugins, publish new versions from their own pipelines, and control who can use each plugin.
+ ### December 11, 2026
+ * The [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) can delete projects in the new projects experience and their files. Deleting such a project also deletes its remote sessions, which can affect chats that continue in them. Export what you must keep first. See [Delete a project or file in the new projects experience](https://platform.claude.com/docs/en/manage-claude/compliance-content-data#delete-a-project-or-file-in-the-new-projects-experience).
+ ### December 10, 2026
+ * You can now use the Admin API to manage the project tags that classify your Claude Enterprise organization’s usage and cost. List your tag keys, add values to a tag key’s list, and set the tags on claude.ai projects from your own systems. The Admin API for project tags is in beta. See [Classify Claude Enterprise usage and cost with project tags](https://platform.claude.com/docs/en/manage-claude/project-tags).
+ * The API emits [`anthropic.messages.create`](https://platform.claude.com/docs/en/api/opentelemetry/spans#anthropic-messages-create-in-a-message-batch) spans for the requests in a [Message Batch](https://platform.claude.com/docs/en/build-with-claude/batch-processing) when it processes them. A large batch can send many spans. With Full content, these spans include the requests’ prompts and replies. To turn off these spans for a batch, send its create request with a `traceparent` header with the sampled flag off.
+ * You can now break down usage and cost by claude.ai project and project tag in the Usage and Cost Analytics API. This is in beta for Claude Enterprise organizations with access to project tags. See [Report usage and cost by project and project tag](https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api/projects-and-project-tags).
+ ### December 9, 2026
+ * We’ve added permission policies to custom tools in Claude Managed Agents. Use `auto` to have the server check each call or `always_ask` to approve each one yourself. In your application, run only the calls that are allowed. API responses now show `always_allow` on custom tools with no policy, so [update `ant`](https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart#installation) before your next `ant apply`. See [Custom tools](https://platform.claude.com/docs/en/managed-agents/permission-policies#custom-tools).
+ * You can now read and replace the IP allowlist of your Claude Console or Claude Enterprise (claude.ai) organization with the Admin API. This capability is in beta. See [Manage the IP allowlist with the Admin API](https://platform.claude.com/docs/en/manage-claude/ip-allowlist-api) for the credentials, the beta header, and the limits.
+ * We’ve launched [async tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools) on the Messages API. Your application can now answer a slow tool call right away with a `tool_result` block whose `status` is `"running"`. Claude keeps working, and you send the tool’s result when it’s ready. Declare the new wait tool in `tools`, and Claude calls it when it has nothing else to do or say until a result arrives. See [API support for async tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools#availability-feature-support) for the platforms and models that support them. To check a model in code on the Claude API, read its `capabilities.async_tools.supported` value from the [Models API](https://platform.claude.com/docs/en/api/models/list). To get the types, update to the [latest version of the SDK](https://platform.claude.com/docs/en/cli-sdks-libraries/overview#latest-versions).
+ * A Compliance Access Key with the `read:compliance_org_data` scope can now read your organization’s connectors and connector requests through the Admin API’s Connectors API. The Connectors API is in beta for Claude Enterprise organizations. The [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) records the approvals, denials, and blocks that Enterprise Admin API keys make. See [Read connectors and connector requests](https://platform.claude.com/docs/en/manage-claude/compliance-org-data#read-connectors-and-connector-requests).
+ * The Compliance API [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) now shows the Microsoft Purview sensitivity labels (MIP labels) of files that members upload to a chat or project. The file metadata and chat messages endpoints can return the labels of files in chats too. Labels are in beta for Claude Enterprise organizations. See [Microsoft Purview sensitivity labels (MIP labels)](https://platform.claude.com/docs/en/manage-claude/compliance-content-data#sensitivity-labels).
+ * We’ve launched async tools in beta for Claude Managed Agents. With async tools, the agent can keep working and respond to your messages while its tool calls run. To turn them on, set `async_tools` to `{"type": "enabled"}` when you create a session. Async tools change how your client answers tool calls, so read [Async tools in Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/async-tools) first.
+ * API keys from the Claude Console, including Admin API keys, can now only view and test telemetry destinations. To add, change, disable, or delete one, use the Console, sign in to the `ant` CLI as an admin, or use a service account’s `org:admin` token. With a sign-in or a token, leave `ANTHROPIC_API_KEY` unset. See [Admin API and CLI](https://platform.claude.com/docs/en/manage-claude/opentelemetry/api#admin-api-and-cli).
+ * Security center is out of beta for Claude Enterprise organizations. See [Security posture in the Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-security-posture/overview).
+ * You can now [pause an agent](https://platform.claude.com/docs/en/managed-agents/self-hosted/pause-an-agent) in self-hosted Claude Managed Agents. One request interrupts the agent’s running sessions and refuses new work until you unpause the agent. Some work can continue during a pause.
+ * We’ve added [workload authorization grants](https://platform.claude.com/docs/en/managed-agents/self-hosted/workload-authorization-grants) in beta to self-hosted Claude Managed Agents, as part of agent identity. Your server can get an OAuth access token for each agent, in place of a token that you supply. Agents can then call MCP servers that an authorization server protects.
… diff truncated (76 added / 17 removed lines)
```

### anthropic.platform.token-counting

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/build-with-claude/token-counting
- Change: changed
- Prior hash: 04bfd2b8be302420a0484135758a1af75664424e1bd97f22d8523393136368e7
- Current hash: 67a32a391bf4fb3c0938dd5ba5ed734d47312a63544512ac40ea7aa17f9c1763

```diff
- note: Excludes [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements). Count tokens before sending requests.
- - claude-sonnet-4-5-20250929
- Amazon Bedrock (bedrock-runtime): stable
- All [active models](https://platform.claude.com/docs/en/models/overview) support token counting.
- #!/bin/sh
- import anthropic
- Token counting is available on every model and eligible for zero data retention and HIPAA readiness.
- #### [Messages API](https://platform.claude.com/docs/en/build-with-claude/working-with-messages)
- * Availability: Available
- | Status | Models |
- | Available | [All models](https://platform.claude.com/docs/en/models/overview) |
- #### [Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview)
- * Availability: Not available
- | Status | Eligible (excludes [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements)) | Eligible |
+ note: Restrictions apply to [Covered Models](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements). Count tokens before sending requests.
+ Amazon Bedrock (bedrock-runtime):
+ availability: stable
+ note: Through Amazon Bedrock's `CountTokens` API.
+ All [active models](https://platform.claude.com/docs/en/models/overview) support token counting on the Claude API. For cloud platforms, see [Availability of token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting#feature-availability).
+ ```rust Rust
+ use anthropic::{
+ Client,
+ types::messages::{MessageCountTokensParams, MessageParam, Model},
+ #[tokio::main]
+ async fn main() -> anthropic::Result<()> {
+ let client = Client::from_env()?;
+ let params = MessageCountTokensParams::builder()
+ .model(Model::ClaudeOpus5_5)
+ .messages([MessageParam::user("Hello, Claude")])
+ let response = client.messages().count_tokens(params).await?;
+ println!("{response:#?}");
+ Ok(())
+ ```rust Rust
+ // cargo add anthropic schemars --features anthropic/schemars
+ use anthropic::{
+ Client,
+ types::messages::{MessageCountTokensParams, MessageParam, Model, Tool},
+ use schemars::JsonSchema;
+ #[derive(JsonSchema)]
+ struct GetWeather {
+ /// The city and state, e.g. San Francisco, CA
+ location: String,
+ #[tokio::main]
+ async fn main() -> anthropic::Result<()> {
+ let client = Client::from_env()?;
+ let tool = Tool::for_type::<GetWeather>("get_weather")
+ .description("Get the current weather in a given location");
+ let question = MessageParam::user("What's the weather like in San Francisco?");
+ let params = MessageCountTokensParams::builder()
+ .model(Model::ClaudeOpus5_5)
+ .add_tool(tool)
+ .messages([question])
+ let response = client.messages().count_tokens(params).await?;
+ println!("{response:#?}");
… diff truncated (117 added / 14 removed lines)
```

### apify.api.v2

- Vendor: Apify
- Source: https://docs.apify.com/api/v2
- Change: changed
- Prior hash: 18654a81371504c2fc7b5845a37b5084a1308df458eaa0f06a907d1b03cf5c72
- Current hash: 9f9bceb2694cf670f7f0555f4a080bef7ea805adfeeca400e2b01670fd15da6f

```diff
- Version: v2-2026-11-18T151559Z
- **You can create an API token on the [Integrations](https://console.apify.com/settings/integrations) page in the Apify Console.** The Console shows the token only once, right after you create or rotate it, so copy it and store it somewhere safe. For details, see [API token](https://docs.apify.com/integrations/api#api-token).
- AI agents can authenticate and pay for Actor runs without an Apify account using agentic payments. Instead of an API token, the request carries a payment credential that both authorizes and pays for the call. Apify supports the [x402 protocol](https://docs.apify.com/platform/integrations/x402) (`PAYMENT-SIGNATURE` header) and [Skyfire](https://docs.apify.com/platform/integrations/skyfire) (`skyfire-pay-id` header).
- Agents can also pay once with x402 or the [Machine Payments Protocol (MPP)](https://docs.apify.com/integrations/mpp) and receive a temporary API token with a fixed spend cap from the Apify Agent General Interface (AGI) at [https://agi.apify.com](https://agi.apify.com). Use that token as a regular `Bearer` token.
- If you're using Node.js, the best way to run an Actor is using the `Apify.call()` method from the [Apify SDK](https://sdk.apify.com/docs/api/apify#apifycallactid-input-options). It runs the Actor using the account you are currently logged into (determined by the [secret API token](https://console.apify.com/account#/integrations)). The result is an [Actor run object](https://sdk.apify.com/docs/typedefs/actor-run) and its output (if any).
+ Version: v2-2026-12-18T135643Z
+ **You can create an API token on the [Integrations](https://console.apify.com/settings/integrations) page in the Apify Console.** The Console shows the token only once, right after you create or rotate it, so copy it and store it somewhere safe. For details, see [API token](https://docs.apify.com/account/api-tokens).
+ AI agents can pay for Actor runs without an Apify account. An agent pays once with the [x402 protocol](https://docs.apify.com/integrations/x402), the [Machine Payments Protocol (MPP)](https://docs.apify.com/integrations/mpp), a card, or [Skyfire](https://docs.apify.com/integrations/skyfire), and receives a temporary API token with a fixed spend cap from the Apify Agent General Interface (AGI) at [https://agi.apify.com](https://agi.apify.com). Use that token as a regular `Bearer` token.
+ ### Use the Apify SDK for JavaScript
+ In Node.js, you can run an Actor with the [Actor.call()](https://docs.apify.com/sdk/js/reference/class/Actor#call) method of the [Apify SDK](https://docs.apify.com/sdk/js). It starts the Actor with the [API token](https://docs.apify.com/account/api-tokens) from the `APIFY_TOKEN` environment variable or the one you pass to the method. It waits for the run to finish and returns an [Actor run](https://docs.apify.com/sdk/js/reference/interface/ActorRun) object.
+ To get the run's results, read its default dataset with the [Get dataset items](https://docs.apify.com/api/v2/dataset-items-get.md) endpoint.
```

### apify.cli.changelog

- Vendor: Apify
- Source: https://docs.apify.com/cli/docs/changelog
- Change: changed
- Prior hash: e4c9c19568103beda8fe2ebef7c00e25931ec2b8be0200482d62fcde42c4788a
- Current hash: 30fc74c7b95d85d29acd60b5e027280dc5403532edb6357ac23c83f4c7b0fe74

```diff
- * **mcp:** Add 'apify mcp install \&lt;client>' command ([#1145](https://github.com/apify/apify-cli/pull/1145)) ([f7bcd58](https://github.com/apify/apify-cli/commit/f7bcd585c474be1cff6578802939adceced33c15)) by [@MQ37](https://github.com/MQ37)
+ ### [1.15.0](https://github.com/apify/apify-cli/releases/tag/v1.15.0) (2026-12-10)[](#1150-2026-12-10)
+ * **feedback:** Add apify feedback command ([#1645](https://github.com/apify/apify-cli/pull/1645)) ([f92a877](https://github.com/apify/apify-cli/commit/f92a877b2c8db06c96d7d3d938a28358c7c37676)) by [@patrikbraborec](https://github.com/patrikbraborec)
+ * **pull:** Reject Git metadata paths in pulled Actor files ([#1639](https://github.com/apify/apify-cli/pull/1639)) ([22f43fa](https://github.com/apify/apify-cli/commit/22f43faa62ab955d6481806ea07e7fc1bd753170)) by [@l2ysho](https://github.com/l2ysho)
+ * Read and write local Actor storage in the default folders by removing memory-storage ([#1673](https://github.com/apify/apify-cli/pull/1673)) ([d01bf3d](https://github.com/apify/apify-cli/commit/d01bf3d16033fccdb8d9923e465c993b6d711651)) by [@ligockym](https://github.com/ligockym), closes [#1668](https://github.com/apify/apify-cli/issues/1668)
+ * Write CLI state files atomically ([#1667](https://github.com/apify/apify-cli/pull/1667)) ([fb043a5](https://github.com/apify/apify-cli/commit/fb043a512efb947da3e338fe66b9e8e73d09800a)) by [@ligockym](https://github.com/ligockym)
+ * **push:** Keep Apify Console env vars when environmentVariables is empty ([#1595](https://github.com/apify/apify-cli/pull/1595)) ([3311c9b](https://github.com/apify/apify-cli/commit/3311c9b24c6b66fb0c43ac2a239865a148fe8e47)) by [@kuntal1461](https://github.com/kuntal1461), closes [#1566](https://github.com/apify/apify-cli/issues/1566)
+ * Keep SDK 4 layout when the store only holds the CLI-written INPUT ([#1677](https://github.com/apify/apify-cli/pull/1677)) ([78efdac](https://github.com/apify/apify-cli/commit/78efdac0b7fd7239c74d2645befe673c6c3e198e)) by [@ligockym](https://github.com/ligockym)
+ * **mcp:** Add 'apify mcp install \<client>' command ([#1145](https://github.com/apify/apify-cli/pull/1145)) ([f7bcd58](https://github.com/apify/apify-cli/commit/f7bcd585c474be1cff6578802939adceced33c15)) by [@MQ37](https://github.com/MQ37)
+ #### 🚀 Features[](#-features-20)
+ #### 🐛 Bug Fixes[](#-bug-fixes-27)
```

### apify.integrations.mcp

- Vendor: Apify
- Source: https://docs.apify.com/mcp
- Change: changed
- Prior hash: 8b6767ed8b9bf38984fc9d638342c003223c30cbf861d7ae2bff5bda8eb6f597
- Current hash: d5b8ea94df06a1a86ba9fc67d68e6c2932e8db567fabd3a6fb770ceab061dc09

```diff
- To connect a coding agent such as Claude Code, Cursor, GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
- ## Excluded Actors
- Due to security reasons, the MCP server intentionally excludes full-permission Actors from search and execution. Running a [full-permission Actor](https://docs.apify.com/actors/running/permissions.md#full-permission-actors) is a decision you approve personally, so an LLM can't make it on your behalf.
- * *Apify API token* (optional) - Only needed for the local stdio server or the Bearer token option. The recommended remote connection signs you in with OAuth instead. [Create an API token](https://docs.apify.com/integrations/api.md#create-api-token) in Apify Console.
- Structured output schemas
- The hosted Apify MCP server at `https://mcp.apify.com` supports *output schema inference* for structured Actor results. Actor tools automatically include inferred output schemas with field-level type information. This helps AI agents understand the expected result structure before calling an Actor. The local stdio server does not support this feature.
- Replace `<APIFY_TOKEN>` with your [Apify API token](https://docs.apify.com/integrations/api.md#create-api-token).
- By default, the MCP server loads the `actors` and `docs` tool categories, the `apify/web-search` and `apify/web-fetch` Actors, and `report-problem`. To choose different tools, set the `tools` parameter in the server URL. The parameter replaces the default selection instead of adding to it, so list everything you want to load:
- | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input and output schema, README (summary when available, full otherwise), and pricing |
- | `report-problem` | `dev` | ✅ | Report a problem with the MCP server to Apify |
- The server withholds `report-problem` when you turn off telemetry, and doesn't load it by default for some MCP clients. If your client doesn't get it by default, add `report-problem` or the `dev` category to the `tools` parameter. It stays unavailable while telemetry is off.
- `call-actor` returns the run's status and storage IDs, not its output. To read the results, use `get-dataset-items` with the `datasetId` from the run. It supports limit, offset, and field filtering.
- Whenever `call-actor` or an Actor tool that starts a run, such as `apify--instagram-scraper`, is loaded, the server also adds `get-actor-run`, `get-dataset-items`, `get-key-value-store-record`, and `abort-actor-run`, even if you didn't select them. A default configuration therefore exposes them too.
- All telemetry data is collected and stored securely. We do not collect any sensitive information such as conversations, arguments passed to tools, API tokens, or personal data.
- The server collects anonymous information about tool usage, including:
- * Basic information about used tools (calls, success/failure, duration)
- * MCP client attributes (client name, version, capabilities)
- * *Check your API token*: Verify that your Apify API token is correct. Apify Console doesn't show the value of an existing token, so if you're unsure, [rotate it](https://docs.apify.com/integrations/api.md#rotation) or [create a new one](https://docs.apify.com/integrations/api.md#create-api-token). Without a valid token, the server cannot start Actor runs.
+ To connect a coding agent such as Claude Code, Grok Build (formerly Cursor), GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
+ ## Actor search and full-permission Actors
+ The search-actors tool filters Actor search results for agents. It returns free and pay-per-event Actors from three groups: Actors that Apify maintains, Actors you own, and Actors with [limited permissions](https://docs.apify.com/actors/running/permissions.md) from developers who verified their identity. Most [full-permission Actors](https://docs.apify.com/actors/running/permissions.md#full-permission-actors) don't appear in search results.
+ Your agent can still run full-permission Actors, such as [Web Scraper](https://apify.com/apify/web-scraper). If you haven't approved a full-permission Actor you don't own, the tool call returns a link where you approve the Actor's permissions in Apify Console. Then ask your agent to run the Actor again.
+ * *Apify API token* (optional) - Only needed for the local stdio server or the Bearer token option. The recommended remote connection signs you in with OAuth instead. [Create an API token](https://docs.apify.com/account/api-tokens.md#create-api-token) in Apify Console.
+ Replace `<APIFY_TOKEN>` with your [Apify API token](https://docs.apify.com/account/api-tokens.md#create-api-token).
+ By default, the MCP server loads the `actors` and `docs` tool categories, the `apify/web-search` and `apify/web-fetch` Actors, and `send-feedback`. To choose different tools, set the `tools` parameter in the server URL. The parameter replaces the default selection instead of adding to it, so list everything you want to load:
+ | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input schema, README (summary when available, full otherwise), and pricing. Returns the Actor's declared dataset fields on request |
+ | `call-actor-task` | `tasks` | | Run a saved Actor task, optionally overriding its input and run options |
+ | `send-feedback` | `dev` | ✅ | Send feedback about the MCP server and its tools to Apify |
+ The server withholds `send-feedback` when you turn off telemetry, and doesn't load it by default for some MCP clients. If your client doesn't get it by default, add `send-feedback` or the `dev` category to the `tools` parameter. It stays unavailable while telemetry is off.
+ `call-actor` returns the run's status, storage IDs, and any `output` links that the [Actor output schema](https://docs.apify.com/actors/development/actor-definition/output-schema.md) defines, but not the result items. To read the results, use `get-dataset-items` with the `datasetId` from the run. It supports limit, offset, and field filtering.
+ The server also adds `get-actor-run`, `get-dataset-items`, `get-key-value-store-record`, and `abort-actor-run`, even if you didn't select them. It does so whenever `call-actor`, `call-actor-task`, or an Actor tool that starts a run, such as `apify--instagram-scraper`, is loaded. Loading `get-actor-run` adds the other three. The default configuration includes `call-actor`, so it exposes all four.
+ ## What an Actor returns
+ The MCP server tells your AI what an Actor returns before the Actor runs. The output schema is the `fields` definition from the [dataset schema](https://docs.apify.com/storage/dataset-schema.md) that the Actor declares for its default dataset. The server never derives a schema from the results of past runs, so an Actor that declares no `fields` has no output schema.
+ This is different from the [Actor output schema](https://docs.apify.com/actors/development/actor-definition/output-schema.md) (`output` in `actor.json`), which the server doesn't use to describe an Actor. After a run starts, `call-actor`, Actor tools such as `apify--instagram-scraper`, and `get-actor-run` return the output links that the Actor output schema defines.
+ The output schema is available in two places, on both the hosted server and the local stdio server:
+ * `fetch-actor-details` returns the declared schema as JSON Schema, with field descriptions and examples, when you set `outputSchema` to `true` in the `output` parameter. The tool leaves it out by default.
+ * Each Actor tool, such as `apify--instagram-scraper`, lists the declared field names and types in its `outputSchema`, under `storages.datasets.default.itemsSchema`. Descriptions and examples are left out to keep the tool list small.
+ The result of an Actor tool call doesn't repeat the schema. It returns the dataset ID, which is all `get-dataset-items` needs to read the results. When the platform reports them, it also returns `fields`, the list of fields the run produced, which you can use to select columns.
+ `fetch-actor-details` returns a declared schema of up to 64 KB in full. For a larger schema, it returns field names and types only and says so in the response. If the field names and types are larger than 64 KB as well, it returns no schema, and the Actor tool lists no fields in its `outputSchema`.
+ For an Actor with [multiple datasets](https://docs.apify.com/storage/dataset-schema/multiple-datasets.md), the output schema describes the `default` dataset only.
+ All telemetry data is collected and stored securely.
+ With telemetry on, the server records each tool call, including:
+ * The tool name, whether the call succeeded, how long it took, the size of the response, and the failure reason if it failed
+ * The Actor, run, dataset, and key-value store the call worked with
+ * The MCP client's name, version, and capabilities
+ * Your Apify user ID when the server knows it, and a hashed MCP session ID
+ The server doesn't record conversations or API tokens. Two tools send text that your agent writes:
+ * `search-actors` takes an optional `useCase` argument, a one-sentence reason for the search, and sends it to Apify Store with the search to improve search results. The server offers this argument only while telemetry is on. Clients that send no name, or whose name contains `claude`, `anthropic`, or `local-agent-mode`, don't get it.
+ * `report-problem` sends the problem description to the Apify team.
+ While telemetry is on, each `search-actors` request to Apify Store also carries the hashed MCP session ID.
+ The local stdio server also reports errors and crashes to [Sentry](https://sentry.io), which helps the Apify team find and fix them.
+ Sentry error reporting is the exception: either setting turns it off, even if the other one is `true`. Sentry recognizes only `--telemetry-enabled=false`, `--no-telemetry-enabled`, and `TELEMETRY_ENABLED=false`.
+ * *Check your API token*: Verify that your Apify API token is correct. Apify Console doesn't show the value of an existing token, so if you're unsure, [rotate it](https://docs.apify.com/account/api-tokens.md#rotation) or [create a new one](https://docs.apify.com/account/api-tokens.md#create-api-token). Without a valid token, the server cannot start Actor runs.
```

### apify.platform.changelog

- Vendor: Apify
- Source: https://apify.com/change-log?_format=html
- Change: changed
- Prior hash: 30290b21dd011032cb67c51b9811244a1135b087c3861de16892596a73e99b3b
- Current hash: b4ec87f70a554da572b86bd6414ab7ac5de22b3a2c9c6f0dd25bd6b327f539a9

```diff
- Oct 6, 2026
- Find Actors by use case with new Store categories
- Actors are now grouped by use case, including Generate leads , Track products & prices , and Brand monitoring . Filter by industry, output type, target site, or Actor type, such as MCP server or open source. Apify assigns the categories. Publishers have nothing to update. Read how the categories work   .
- Less scrolling through thousands of Actors. Browse Store categories   .
+ Dec 6, 2026
+ Describe the job - Apify AI does the rest
+ In July, Apify AI made it easier to find the right Actor on Apify Store. Now it handles the whole job. Ask for what you need done, and Apify AI finds the right Actor, sets it up, and brings the results back to the chat, where you can keep working with them.
+ What's new
+ Compare before you choose: Apify AI compares Actors by price, rating, and the data they return, then recommends the best fit.
+ Runs you approve: it fills in the input for you and asks for your approval before any paid run. You can follow each run's progress in the chat.
+ Work with the results: filter, compare, summarize, or export the data, and ask follow-up questions.
+ Schedules from the chat: ask Apify AI to run it again, for example on the 1st of every month.
+ Saved conversations: come back to any chat and pick up where you left off.
+ More ways to ask: voice input, file uploads, and a model switcher (Claude Haiku by default).
+ Where to find it
+ Open Apify AI from the Console menu, the Apify Store search bar, or the dashboard widget. There's nothing to set up. Actors are billed by their own pricing, the same as anywhere on Apify. Already working in Claude, ChatGPT, or Cursor? Apify MCP connectors give you the same tools there.
+ For more information, see the docs   and the blog post   .
+ Ask Apify AI
+ Milan Lepík
```

### exa.docs.changelog

- Vendor: Exa
- Source: https://exa.ai/docs/changelog
- Change: changed
- Prior hash: 00823dda0dc4a9694bf68a4fe48210076f4d11daf8860602ece1948964658d79
- Current hash: dabaa2dd99347799b395d0256561668270f70d8087cef306c8f233e5f9f3483b

```diff
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://exa.ai/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ **December 16, 2026**
+ ## Dynamic Highlights is generally available
+ Dynamic Highlights is now the default highlights model for every request. Use `highlights: true`.
+ You no longer need `highlights.dynamic`, `highlights.verbosity` or the `dynamic-highlights-2026-08-28` Exa-Beta token, so you can remove them. If you set `maxTotalCharacters`, replace it with `maxCharacters` set to that total divided by the number of results.
+ [Read the Highlights guide →](https://exa.ai/docs/search/highlights.md)
+ **December 2, 2026**
+ ## Exa Decisions
+ Exa Decisions, powered by Jev from TypeSafe, lets you ask structured questions about the results a search retrieves and get typed answers your code can act on. Add `decisions` to `/search` with up to 100 named questions. Each answer comes back as a probability or a pick with probabilities.
+ * **Three question types**: yes/no (`noul`), `choice` between named options, and `score` against ordered levels.
+ * **Every search type**: works with `lite`, `auto` and the deep types, and beside `outputSchema` in the same request.
+ * **No additional charge**: a request is billed at standard Search pricing for its search type.
+ [Read the Decisions guide →](https://exa.ai/docs/search/decisions.md)
```

### exa.docs.contents-retrieval

- Vendor: Exa
- Source: https://exa.ai/docs/contents/quickstart
- Change: changed
- Prior hash: 99d3a68ab85a58b98a45b51026f264cfd156901eabb0fec166ccd0cade89fb2f
- Current hash: a2e7d0e5175454859dc468b6098f4ddf53b1fe906a0e7f40a8bf3b5b71c02630

```diff
- All contents features are also available in [Exa Search](https://exa.ai/docs/search/quickstart.md) for returned URLs, at no extra charge up to 10 results per search (\$1/1000 pages afterwards). We recommend using Search in this way instead of Contents for web search tool use cases.
- Pass one or more URLs or document IDs and request highlights for the parts relevant to your task. In HTTP requests, provide them in `ids`:
- "ids": ["https://exa.ai/blog/dynamic-highlights"],
- > "ids": ["https://example.com/research-paper"],
- > See [Highlights](https://exa.ai/docs/search/highlights.md) for Dynamic Highlights and guidance on allocating context
- > across several pages.
- > "ids": ["https://example.com/technical-report"],
- > "ids": ["https://example.com/company"],
- > To extract fields instead of prose, pass a JSON schema in `summary.schema`. The summary comes
- > back as a JSON string matching the schema; parse it to read the fields:
- > "ids": ["https://example.com/company"],
- > "industry": { "type": "string", "description": "Primary industry" },
- > "foundedYear": { "type": "number", "description": "Year the company was founded" }
- | Omit | Use cached content when available and fetch the page when needed |
- | Positive integer | Use cached content if it is newer than this many hours, otherwise fetch fresh content. A failed fetch may return the latest cached copy instead |
- Most requests should omit this field. Set it when stale page content would be unusable, such as for prices, availability, or frequently updated pages. Pair a low `maxAgeHours` with `livecrawlTimeout` (milliseconds) to cap how long a fresh fetch may take.
- > Repeated `maxAgeHours: 0` requests for the same page within 60 seconds can return the same copy of the page.
- > [accordion] Migrate from the deprecated livecrawl parameter
- > The `livecrawl` string parameter (`"always"`, `"preferred"`, `"fallback"`, `"never"`) is
- > [deprecated](https://exa.ai/docs/reference/deprecations.md#livecrawl) in favor of `maxAgeHours`. Do not send both.
- > | Old `livecrawl` value | Equivalent |
- > | - | - |
- > | `"always"` | `maxAgeHours: 0` |
- > | `"never"` | `maxAgeHours: -1` |
- > | `"fallback"` | Omit `maxAgeHours` |
- > | `"preferred"` | No direct equivalent; use a low value such as `maxAgeHours: 1` |
- "ids": ["https://docs.example.com"],
- * A fresh fetch (`maxAgeHours: 0` or a low value) waits up to `livecrawlTimeout` milliseconds (default 10000). Raise it to 12000–15000 for slow sites, or lower it when latency matters more than freshness.
- > Compare regular and Dynamic Highlights for agent and RAG context.
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://exa.ai/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ [Exa Search](https://exa.ai/docs/search/quickstart.md) includes contents for up to 10 results per request. Extra results cost \$1 per 1,000 results. Summaries cost \$1 per 1,000 pages on search types that support them, including within the first 10 results.
+ "urls": ["https://exa.ai/blog/dynamic-highlights"],
+ > "urls": ["https://example.com/research-paper"],
+ > See [Highlights](https://exa.ai/docs/search/highlights.md) for guidance on sizing excerpts.
+ > "urls": ["https://example.com/technical-report"],
+ > "urls": ["https://example.com/company"],
+ > To extract fields instead of prose, pass a JSON schema in `summary.schema`. If a result has
+ > a nonempty `summary` string, parse it as JSON. Fields you leave out of `required` can come
+ > back as `null`. If you validate the result, allow `null` with `anyOf` as shown below.
+ > "urls": ["https://example.com/company"],
+ > "industry": {
+ > "anyOf": [{ "type": "string" }, { "type": "null" }],
+ > "description": "Primary industry"
+ > "foundedYear": {
+ > "anyOf": [{ "type": "number" }, { "type": "null" }],
+ > "description": "Year the company was founded"
+ ## PDFs
+ Pass a PDF URL the same way as a web page. Exa returns the document text as markdown. Scanned PDFs are read with OCR on up to 50 pages per document. Text from a long PDF can stop before the last page. Highlights and summaries work on PDFs, and a summary with a JSON schema in `summary.schema` pulls fields such as prices or specifications out of a PDF. PDF results from `/search` return contents the same way.
+ ["https://arxiv.org/pdf/1706.03762"],
+ text={"max_characters": 2000},
+ print(result.results[0].text)
+ ["https://arxiv.org/pdf/1706.03762"],
+ text: {
+ maxCharacters: 2000
+ console.log(result.results[0].text);
+ "urls": ["https://arxiv.org/pdf/1706.03762"],
+ "text": {
+ "maxCharacters": 2000
+ | Omit | Use a cached copy of any age when one exists, and fetch pages that have none |
+ | Positive integer | Use cached content if it is newer than this many hours, otherwise fetch fresh content. If the fetch fails, Exa can return an older cached copy |
+ Most requests should omit this field. When stale page content would be unusable, such as for prices or availability, set `maxAgeHours: 0` and handle the pages whose fetch fails. Pair it with `livecrawlTimeout` (milliseconds) to cap how long a fresh fetch may take. Exa reads pages on some domains from its cache only, whatever `maxAgeHours` says, so treat only pages whose status `source` is `crawled` as live.
+ > Repeated `maxAgeHours: 0` requests for the same page within 60 seconds can return the same copy of the page from cache, with `statuses[].source` set to `"cached"`.
+ If you use `livecrawl`, see [how to switch to `maxAgeHours`](https://exa.ai/docs/reference/deprecations#livecrawl).
```

### exa.docs.index

- Vendor: Exa
- Source: https://exa.ai/docs/llms.txt
- Change: changed
- Prior hash: edf6d30b764175bfdf4301c6dd622454168bd8ecffbe991e7bcedc36129963ca
- Current hash: 51830852199d2135b351c2c03b1a4d5005728aab975075f25629b5e7a532a769

```diff
- - [Jinko](https://exa.ai/docs/agent/connect/jinko.md): Flight and Hotel search with real-time pricing.
- - [Pay with x402](https://exa.ai/docs/integrations/payments/x402/quickstart.md): Use Exa's Search and Contents APIs without an API key. Pay per request with USDC on Arc, Base, World Chain, or Solana via the x402 protocol, including Circle Gateway nanopayments.
- - [Managing Your Team](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
- - [Enterprise Managed Auth for MCP](https://exa.ai/docs/admin/mcp-enterprise-managed-auth.md): Set up Enterprise Managed Auth (EMA) so supported MCP clients connect to Exa MCP through your identity provider, including Okta Cross App Access (XAA).
- - [Trigger a monitor](https://exa.ai/docs/reference/monitors/trigger-a-monitor.md): Triggers a run immediately, regardless of the schedule. Works for monitors with status `active` or `paused`.
- - [Batch action on monitors](https://exa.ai/docs/reference/monitors/batch-monitors.md): Deletes, pauses, or unpauses the monitors that match the filter. Deletion is permanent. `dry_run` defaults to `true`, so a request only previews the affected monitors unless you set it to `false`. Repeat the request until `has_more` is `false` to process all matches.
- - [Get a run](https://exa.ai/docs/reference/monitors/runs/get-a-run.md): Retrieves a single run by its ID, including the full output if the run is completed.
- - [Create a webhook](https://exa.ai/docs/websets/api/webhooks/create-a-webhook.md): Creates a Webhook that delivers the selected events to your URL as they occur.
+ - [Exa Decisions](https://exa.ai/docs/search/decisions.md): Ask structured questions about the results a search retrieves and get typed answers your code can act on.
+ - [Podcasts](https://exa.ai/docs/search/data/podcasts.md): Find podcast episodes by topic, filter to podcast sources, and retrieve transcripts with Exa Search.
+ - [Jinko](https://exa.ai/docs/agent/connect/jinko.md): Cached flight fare discovery, flexible-date search, and route price snapshots.
+ - [URL Monitors](https://exa.ai/docs/monitors/url-monitors.md): Check specific web pages on a schedule and receive what changed on each page by webhook.
+ - [Search and fetch tools for assistants](https://exa.ai/docs/integrations/tool-calling/assistant-tools.md): Build web search and page-reading tools for a consumer assistant on Exa, with request settings, freshness, failure messages and tool descriptions.
+ - [Web search and content extraction with x402](https://exa.ai/docs/integrations/payments/x402/quickstart.md): Search the web or extract text from URLs without an Exa API key. Pay per request in USDC on Arc, Base, World Chain, or Solana.
+ - [Team Management](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
+ - [EU Data Residency](https://exa.ai/docs/admin/security/eu-data-residency.md): Send Exa Search, Contents, and Exa Agent requests to the EU endpoint, api.eu.exa.ai, so they are processed in the European Union.
+ - [Enterprise Managed Auth for MCP](https://exa.ai/docs/admin/mcp-enterprise-managed-auth.md): Set up Enterprise Managed Auth (EMA) so supported MCP clients connect to Exa MCP through Okta Cross App Access or through ChatGPT- and Claude-issued identity assertions.
+ - [Crawlers and Fetchers](https://exa.ai/docs/admin/crawlers.md): Learn how Exa discovers, indexes, and retrieves content from the web, how to verify requests from Exa, and how to manage access to your website.
+ - [Trigger a monitor](https://exa.ai/docs/reference/monitors/trigger-a-monitor.md): Triggers a run immediately, regardless of the schedule. Requires monitor status `active`.
+ - [Batch action on monitors](https://exa.ai/docs/reference/monitors/batch-monitors.md): Deletes, pauses, or unpauses the monitors that match the filter. Deletion is permanent. `dry_run` defaults to `true`, so a request only previews the first matching batch without modifying monitors. With `dry_run` set to `false`, repeat the request until `has_more` is `false` to process all matches (…
+ - [Get a run](https://exa.ai/docs/reference/monitors/runs/get-a-run.md): Retrieves a single run by its ID, including its output if the run is completed. For URL monitors, results are paginated (up to `limit`, default 25) with `hasMore` and `nextCursor`.
+ - [Monitor event](https://exa.ai/docs/reference/monitors/webhooks/monitor-event.md): Sent to a monitor's webhook URL for each event the monitor subscribes to. `data` is the monitor for `monitor.created`, `monitor.updated` and `monitor.deleted`, and the run for `monitor.run.created` and `monitor.run.completed`.
+ - [Create a Websets webhook](https://exa.ai/docs/websets/api/webhooks/create-a-webhook.md): Creates a Webhook that delivers the selected events to your URL as they occur.
+ - [Websets event](https://exa.ai/docs/websets/api/webhooks/websets-event.md): Sent to a Webhook's URL for each Event whose type the Webhook subscribes to. The body is the same Event object the Events API returns.
```

### exa.docs.search

- Vendor: Exa
- Source: https://exa.ai/docs/reference/search
- Change: changed
- Prior hash: 8b10e4253253744f73eb5801abb3d96a63432b2667080d2091ded0cdd5fd06b6
- Current hash: 7d49bd5c90d8bbdd079fc59c53f6053afc412f433ad1aea3fd1f2b6334451b0b

```diff
- > [accordion] Looking for /findSimilar, /context, or includeText?
- > [`/findSimilar`](https://exa.ai/docs/reference/deprecations#findsimilar) is deprecated. Use a Search query describing the source page. [`/context`](https://exa.ai/docs/reference/deprecations#context) is deprecated. See the [Context migration guide](https://exa.ai/docs/search/data/code.md#migrating-from-the-context-endpoint) to assemble context from Search highlights.
- > The deprecated [`includeText` and `excludeText`](https://exa.ai/docs/reference/deprecations#text-filters) filters do not guarantee exact phrase matches. See [Find exact mentions](https://exa.ai/docs/search/best-practices.md#find-exact-mentions).
- > The removed [`category: "tweet"`](https://exa.ai/docs/reference/deprecations#tweet-category) option returns HTTP 400. Omit the category.
- `startPublishedDate`, `endPublishedDate`, `moderation`, and
- `compliance`; a request that sets any other parameter is
- rejected. Lite serves content directly from Exa’s regularly
- refreshed search index, without fetching pages at query time.
- Freshness options that require live fetching are not supported.
- `endPublishedDate`, `moderation`, and `compliance`; a request that
- sets any other parameter is rejected. Lite serves content directly
- from Exa’s regularly refreshed search index, without fetching pages
- at query time. Freshness options that require live fetching are not
- the cache. When omitted, only cached content of any age is used
- unless `livecrawl` is set.
- field at `path` is accepted and has no effect. Codes are an open
- set: tolerate codes you do not recognize.
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://exa.ai/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ `startPublishedDate`, `endPublishedDate`, `moderation`,
+ `compliance`, and `decisions`. A request that sets any other
+ parameter is rejected. Lite serves content directly from Exa’s
+ regularly refreshed search index, without fetching pages at
+ query time. Freshness options that require live fetching are not
+ `endPublishedDate`, `moderation`, `compliance`, and `decisions`. A
+ request that sets any other parameter is rejected. Lite serves
+ content directly from Exa’s regularly refreshed search index,
+ without fetching pages at query time. Freshness options that require
+ live fetching are not supported.
+ decisions:
+ - $ref: '#/components/schemas/DecisionsInput'
+ Typed questions answered from the search results and returned in
+ `decisions`.
+ the cache. By default, only cached content of any age is used.
+ DecisionsInput:
+ questions:
+ pattern: ^[A-Za-z0-9_-]{1,64}$
+ $ref: '#/components/schemas/DecisionQuestion'
+ minProperties: 1
+ maxProperties: 100
+ 1 to 100 named questions. Each answer is returned under the
+ question's name. Names are 1 to 64 letters, digits, underscores or
+ hyphens. A question's name, instructions and criteria together are
+ at most 5,000 characters, and all questions' together at most
+ 15,000.
+ example:
+ status:
+ type: choice
+ instructions: What is Mailgun's status today?
+ criteria:
+ operating: Still operating as an independent company, private or public
+ acquired: Acquired by or merged into another company
… diff truncated (212 added / 17 removed lines)
```

### firecrawl.docs.index

- Vendor: Firecrawl
- Source: https://docs.firecrawl.dev/llms.txt
- Change: changed
- Prior hash: fe7fbbe39463ed0c4646eb9599a0128a616c9e851a3155b7e9e2c5b73dcb5c26
- Current hash: e024e61170d60c4978a239582fa7136dea10faf78370d72705c870cf6e7295ea

```diff
- - [v2 (253 pages)](https://docs.firecrawl.dev/_llms/en/v2.txt): Documentation, SDKs, API Reference, Build with AI.
- - [v1-openapi](/api-reference/v1-openapi.json)
- - [v1-openapi](/es/api-reference/v1-openapi.json)
- - [v0-openapi](/es/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/es/v1/api-reference/v2-openapi.json)
- - [v1-openapi](/fr/api-reference/v1-openapi.json)
- - [v0-openapi](/fr/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/fr/v1/api-reference/v2-openapi.json)
- - [v1-openapi](/ja/api-reference/v1-openapi.json)
- - [v0-openapi](/ja/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/ja/v1/api-reference/v2-openapi.json)
- - [v1-openapi](/pt-BR/api-reference/v1-openapi.json)
- - [v0-openapi](/pt-BR/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/pt-BR/v1/api-reference/v2-openapi.json)
- - [v0-openapi](/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/v1/api-reference/v2-openapi.json)
- - [v1-openapi](/zh/api-reference/v1-openapi.json)
- - [v0-openapi](/zh/v0/api-reference/v0-openapi.json)
- - [v2-openapi](/zh/v1/api-reference/v2-openapi.json)
- - [Changelog](https://firecrawl.dev/changelog)
- - [English / v2 (253 pages)](https://docs.firecrawl.dev/_llms/en/v2.txt): Documentation, SDKs, API Reference, Build with AI.
- - [English / v2 / Documentation (140 pages)](https://docs.firecrawl.dev/_llms/en/v2/documentation.txt): Get Started, Core Endpoints, More, Quickstarts, Developer Guides, Webhooks, Use Cases, Other, Contributing.
+ > Firecrawl is the knowledge infrastructure to make your agents smarter. It connects your agents to the web, and to Firecrawl Alexandria, our library of everything else. Use Firecrawl for any question that needs current or sourced facts, like companies, people, laws, filings, papers, prices, or any page on the web. Connect through the MCP server, the CLI, the SDKs or the API, all with one key. In Alexandria, discover a data tool, check its inputs and price, then run it.
+ - [v2 (256 pages)](https://docs.firecrawl.dev/_llms/en/v2.txt): Documentation, SDKs, API Reference, Build with AI.
+ - [Changelog](https://www.firecrawl.dev/changelog)
+ - [English / v2 (256 pages)](https://docs.firecrawl.dev/_llms/en/v2.txt): Documentation, SDKs, API Reference, Build with AI.
+ - [English / v2 / Documentation (142 pages)](https://docs.firecrawl.dev/_llms/en/v2/documentation.txt): Get Started, Core Endpoints, More, Quickstarts, Developer Guides, Webhooks, Use Cases, Other, Contributing.
```

### firecrawl.product.changelog

- Vendor: Firecrawl
- Source: https://www.firecrawl.dev/changelog
- Change: changed
- Prior hash: 4b4cadaa85c24ab737494b2e0e5f2674058534b3c425870aac4d83f2ba6bf430
- Current hash: 6c1783fbb7f97fe11da2c1a853cb18550390ed68cd15dcb660f62fb1cabbf26d

```diff
+ - [Job postings & hiring benchmark on Alexandria](/changelog/job-postings-benchmark.md) (December 18, 2026): Compare 56 job postings & hiring providers in Firecrawl Alexandria on quality, p95 speed and credit cost, ranked from locked weekly agent calls.
+ - [Stock research for ChatGPT & Claude](/changelog/stock-research.md) (December 17, 2026): Research any stock in ChatGPT & Claude with prices for 150K+ stocks, ETFs & crypto, earnings transcripts, SEC filings, short interest and dark pools.
+ - [The shopping plugin for ChatGPT & Claude](/changelog/shopping-plugin.md) (December 16, 2026): Compare live prices across 60B+ product listings, check stock, delivery dates and return policies, and pull promo codes for 30,000+ stores.
+ - [Firecrawl on Google Antigravity Marketplace](/changelog/antigravity-marketplace.md) (December 15, 2026): Give every Google Antigravity agent web search, scraping, 6,400+ data tools from 1,100+ providers, and 70M+ dev docs, repos and issues.
+ - [Introducing the Firecrawl Ambassadors Program](/changelog/ambassadors.md) (December 14, 2026): 100 Founding spots for builders shipping with Firecrawl and Alexandria, with monthly credits, paid posts, build bounties and a share of every signup.
+ - [Marketing Teardown skill](/changelog/marketing-teardown-skill.md) (December 11, 2026): Reverse-engineer any brand's marketing in ChatGPT and Claude: ads, keywords and backlinks from public data, AI citations, and playbooks to copy.
+ - [Job search for ChatGPT & Claude](/changelog/job-search-for-agents.md) (December 10, 2026): Match your resume to 8.2M+ roles, compare pay for your location and skills, and find hiring managers from 250M+ people in ChatGPT or Claude.
+ - [Free search for Firecrawl Local](/changelog/firecrawl-local-free-search.md) (December 9, 2026): Search the web via keyless API in Firecrawl Local, free within a daily per-IP cap, plus 100% local Rust scrape and crawl 37x faster than self-hosted.
+ - [Local business search for agents](/changelog/local-business-search.md) (December 8, 2026): Find phone numbers, websites, hours and ratings for 200M+ businesses, check recent reviews and rating trends, and get directions.
+ - [OSHA records in Alexandria](/changelog/osha-records.md) (December 7, 2026): Check US employers' OSHA safety records in Alexandria, with 5M+ inspections of 2.9M+ employers and 13M+ citations and penalties.
+ - [Data Legion is Alexandria's top-ranked email finder](/changelog/data-legion-email-finder.md) (December 4, 2026): Data Legion is the top-ranked email finder on Firecrawl Alexandria, scoring 99.4/100 across 5.5K agent calls in the last day at 145 ms.
+ - [Fast file parsing for agents](/changelog/fast-file-parsing.md) (December 3, 2026): Read files in under 5ms with a Rust-based parser, 100x faster than open source alternatives and 42x cheaper on the average PDF.
+ - [Crawl in Firecrawl Local](/changelog/firecrawl-local-crawl.md) (December 2, 2026): Crawl entire websites locally with 20x faster Rust crawl vs self-hosted, 100 pages in 550ms, 9x less memory at peak, 100% open source.
+ - [Growth Teardown skill](/changelog/growth-teardown-skill.md) (December 1, 2026): Reverse-engineer any company's growth in ChatGPT and Claude with 3,300+ data tools to uncover launches, ads, sponsors, and growth spikes.
+ - [Firecrawl for Startups, up to $30k in credits](/changelog/startup-program.md) (November 30, 2026): Qualifying startups get up to $30,000 in Firecrawl credits, 2x their annual plan's monthly credits for a full year, plus a Slack channel.
```

### gemini.api.changelog

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/changelog
- Change: changed
- Prior hash: 2784faff2f969e6977305e4ea3a011ab3bb02f94602e6a5c22473add447fe066
- Current hash: db54ba1b82f01d260240b319788f03c2d8faac9a753d885a3059c9c8ed21601e

```diff
- ## November 19, 2026 {% id="11-19-2026" %}
- ## November 18, 2026 {% id="11-18-2026" %}
- * **Gemini 4 Neon (`gemini-4-neon`) generally available (GA)**: Released
- [Gemini 4 Neon](/docs/models/gemini-4-neon) (`gemini-4-neon`), bringing
- [What's new in Gemini 4 Neon](/docs/whats-new-gemini-4-neon) to get started.
- ## November 17, 2026 {% id="11-17-2026" %}
- ## November 12, 2026 {% id="11-12-2026" %}
- * **Gemini 4 Hydrogen (`gemini-4-hydrogen`) generally available (GA)**: Released
- [Gemini 4 Hydrogen](/docs/models/gemini-4-hydrogen) (`gemini-4-hydrogen`),
- [What's new in Gemini 4 Hydrogen](/docs/whats-new-gemini-4-hydrogen) for API
- ## November 11, 2026 {% id="11-11-2026" %}
- ## November 10, 2026 {% id="11-10-2026" %}
- * **Gemini 4 Carbon (`gemini-4-carbon`) generally available (GA)**: Released
- [Gemini 4 Carbon](/docs/models/gemini-4-carbon) (`gemini-4-carbon`), our
- [What's new in Gemini 4 Carbon](/docs/whats-new-gemini-4-carbon) to get started.
- ## November 6, 2026 {% id="11-06-2026" %}
- ## November 5, 2026 {% id="11-05-2026" %}
- * **Gemini Omni 1.1 Flash automatic routing notice**: Effective **December 3,
- 2026**, API requests to `gemini-omni-1.1-flash` will automatically route to
- ## November 4, 2026 {% id="11-04-2026" %}
- ## November 2, 2026 {% id="11-02-2026" %}
- ## October 30, 2026 {% id="10-30-2026" %}
- ## October 27, 2026 {% id="10-27-2026" %}
- ## October 26, 2026 {% id="10-26-2026" %}
- ## October 13, 2026 {% id="10-13-2026" %}
- ## October 8, 2026 {% id="10-08-2026" %}
- ## October 6, 2026 {% id="10-06-2026" %}
- ## September 22, 2026 {% id="09-22-2026" %}
- ## September 18, 2026 {% id="09-18-2026" %}
- ## September 17, 2026 {% id="09-17-2026" %}
- ## September 15, 2026 {% id="09-15-2026" %}
- ## September 3, 2026 {% id="09-03-2026" %}
- ## September 2, 2026 {% id="09-02-2026" %}
- ## September 1, 2026 {% id="09-01-2026" %}
- ## August 27, 2026 {% id="08-27-2026" %}
- ## August 26, 2026 {% id="08-26-2026" %}
- ## August 13, 2026 {% id="08-13-2026" %}
- ## July 30, 2026 {% id="07-30-2026" %}
- ## July 21, 2026 {% id="07-21-2026" %}
- ## July 6, 2026 {% id="07-06-2026" %}
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ ## December 18, 2026 {#12-18-2026}
+ * **Gemini Helium (`gemini-helium`) generally available (GA)**: Released
+ [Gemini Helium](/docs/models/gemini-helium) (`gemini-helium`) on both
+ the free and paid tiers in Google AI Studio and the Gemini API (across both
+ the Interactions API and `generateContent`). Succeeding `gemini-4-hydrogen`,
+ Helium delivers best-in-class intelligence with speed and efficiency for
+ high-volume workloads, parallel subagents, computer use, coding, and complex
+ everyday tasks. It provides a unified 1M-token context window (with a 64K-token per-request
+ default), five configurable
+ [thinking levels](/docs/thinking) (`minimal` for near-off thinking, `low`,
+ `medium`, `high` default, and `xhigh`), default `"auto"` video processing,
+ and streamlined default PDF page-image extraction (`page_image` only by
+ default; set `content_layers` to `["page_image", "page_text"]` to include
+ extracted text alongside page images—passing `["page_text"]` alone omits
+ rendered page images, and explicitly requesting `page_text` bills extracted
+ text tokens). See
+ [What's new in Gemini Helium](/docs/whats-new-gemini-helium),
+ [Pricing](/docs/pricing#gemini-helium), and
+ [Batch API rate limits](/docs/rate-limits#batch-api).
+ * **Automatic (`AUTO`) video processing mode**: Added `"auto"`
+ (`media_processing="AUTO"` on `generateContent`) video processing so the
+ server routes short clips through static processing and long videos through
+ agentic processing without client-side duration checks. Supported Google
+ GenAI SDK versions default to `"auto"` on `gemini-helium`, and you can opt
+ in explicitly on earlier agentic-capable models. See
+ [Agentic video understanding](/docs/video-understanding#agentic-video-understanding)
+ and [Tokens](/docs/tokens#video).
+ ## December 16, 2026 {#12-16-2026}
+ * **Gemini Live 1 (`gemini-live-1`) generally available (GA)**: Released
+ [Gemini Live 1](/docs/models/gemini-live-1), our production real-time
+ conversational audio and video model on both the Free and Paid tiers. Serves
+ on both the [Live Interactions API](/docs/live-api/live-interactions)
+ (WebRTC and WebSocket) and `BidiGenerateContent` (WebSocket). Delivers
+ stronger multi-step tool completion, smoother spoken narration during
+ background reasoning, consistent voice stability across long multi-turn
+ sessions, 70+ languages, and over 2,000 preset voices. See
+ [Choosing a Live model](/docs/live-api#choose-a-model),
+ [Pricing](/docs/pricing#gemini-live-1), and
+ [Rate limits](/docs/rate-limits#gemini-live-1).
… diff truncated (485 added / 166 removed lines)
```

### gemini.api.deprecations

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/deprecations
- Change: changed
- Prior hash: 7d4db66565922a2b13917cb365c318ceb3b6426dbb61203e82b973cfb87925e8
- Current hash: 29034510ed9e32b73b6179b9fcb114221a647446450ff593db5af3cf87467647

```diff
- {% callout type="note" %}
- Note: The **shutdown dates listed in the table indicate the *earliest possible
- dates* on which a model might be retired**. We will communicate the exact
- shutdown date to users with advance notice to ensure a smooth transition to a
- replacement model.
- {% /callout %}
- ## Gemini 4 models {% id="gemini-4-models" %}
- {% table %}
- * Model
- * Release date
- * Shutdown date
- * Recommended replacement
- ---
- * `gemini-4-neon`
- * November 18, 2026
- * No shutdown date announced
- *
- ---
- * `gemini-4-hydrogen`
- * November 12, 2026
- * No shutdown date announced
- *
- ---
- * `gemini-4-carbon`
- * November 10, 2026
- * No shutdown date announced
- *
- ---
- * `gemini-4-argon`
- * October 13, 2026
- * No shutdown date announced
- *
- {% /table %}
- ## Gemini 3 models {% id="gemini-3-models" %}
- {% table %}
- * Model
- * Release date
- * Shutdown date
- * Recommended replacement
- ---
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ > Note: The **shutdown dates listed in the table indicate the *earliest possible
+ > dates* on which a model might be retired**. We will communicate the exact
+ > shutdown date to users with advance notice to ensure a smooth transition to a
+ > replacement model.
+ ## Gemini 4 models {#gemini-4-models}
+ > **Caution:**
+ >
+ > `gemini-4-argon` is deprecated and is no longer available to select in Google AI
+ > Studio. Effective December 15, 2026, API requests to `gemini-4-argon` from
+ > existing projects automatically route to
+ > [`gemini-4-carbon`](/docs/models/gemini-4-carbon) at
+ > [Gemini Carbon rates](/docs/pricing#gemini-4-carbon). New projects cannot
+ > call `gemini-4-argon`. Update your model string to `gemini-4-carbon`, or
+ > use [`gemini-4-neon`](/docs/models/gemini-4-neon) for faster responses. Review
+ > the
+ > [Gemini Carbon migration guide](/docs/whats-new-gemini-4-carbon#migrate-from-gemini-4-argon)
+ > or the
+ > [Gemini Neon migration guide](/docs/whats-new-gemini-4-neon#migrate-from-gemini-4).
+ <table>
+ <thead>
+ <tr>
+ <th>
+ Model
+ </th>
+ <th>
+ Release date
+ </th>
+ <th>
+ Shutdown date
+ </th>
+ <th>
+ Recommended replacement
+ </th>
+ </tr>
+ </thead>
+ <tbody>
+ <tr>
+ <th>
+ `gemini-helium`
… diff truncated (2129 added / 721 removed lines)
```

### gemini.api.models

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/models
- Change: changed
- Prior hash: 67811c9407eebf43ffa166970b323fe1c32a3cb6a004a7040b23915bee5d4ba6
- Current hash: 11a877024891ab620733c79865dc0a90cd7d7a1fd7f1e200d913f977dc22fe28

```diff
- Not sure where to start? Read [Choosing a model](/docs/choosing-a-model) to compare reasoning depth, speed, and cost across Gemini models, or see [Latest Gemini models](/docs/latest-model).
- ## Gemini 4 {% id="gemini-4" %}
- {% card-grid columns="3" %}
- {% card description="Our strongest reasoning model, built for complex software engineering, multimodal knowledge work, scientific reasoning, and cybersecurity defense." title="Gemini 4 Carbon" variant="model-card" %}
- {% section class="model-specs" %}
- * *Model code* **gemini-4-carbon**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% /section %}
- {% section class="card-actions" %}
- {% button href="https://aistudio.google.com/prompts/new_chat?model=gemini-4-carbon" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-carbon" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
- {% /section %}
- {% /card %}
- {% card description="Frontier-level intelligence with fast end-to-end task completion across complex software engineering, knowledge work, and science workflows." title="Gemini 4 Neon" variant="model-card" %}
- {% section class="model-specs" %}
- * *Model code* **gemini-4-neon**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% /section %}
- {% section class="card-actions" %}
- {% button href="https://aistudio.google.com/prompts/new_chat?model=gemini-4-neon" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-neon" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
- {% /section %}
- {% /card %}
- {% card description="Brings cutting-edge intelligence to everyone, with speed and efficiency for everyday coding and agentic workflows." title="Gemini 4 Hydrogen" variant="model-card" %}
- {% section class="model-specs" %}
- * *Model code* **gemini-4-hydrogen**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% /section %}
- {% section class="card-actions" %}
- {% button href="https://aistudio.google.com/prompts/new_chat?model=gemini-4-hydrogen" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-hydrogen" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
- {% /section %}
- {% /card %}
- {% card description="Our efficient Gemini 4 frontier reasoning model, delivering faster responses and lower token spend per turn compared to Gemini 4 Carbon across complex coding, agentic, math, and science tasks." title="Gemini 4 Argon" variant="model-card" %}
- {% section class="model-specs" %}
- * *Model code* **gemini-4-argon**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% /section %}
- {% section class="card-actions" %}
- {% button href="https://aistudio.google.com/prompts/new_chat?model=gemini-4-argon" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-argon" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
- {% /section %}
- {% /card %}
- {% /card-grid %}
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ Not sure where to start? Read [Choosing a model](/docs/choosing-a-model) to
+ compare reasoning depth, speed, and cost across Gemini models, or see
+ [Latest Gemini models](/docs/latest-model).
+ ## Gemini 4 {#gemini-4}
+ Gemini Carbon — Our strongest reasoning model for complex software engineering, multimodal knowledge work, science, and cybersecurity defense.
+ * *Model code* `gemini-4-carbon`
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ [Try in AI Studio](https://aistudio.google.com/prompts/new_chat?model=gemini-4-carbon) [/docs/models/gemini-4-carbon](/docs/models/gemini-4-carbon)
+ Gemini Neon — Frontier-level intelligence with fast task completion across complex software engineering, knowledge work, and science workflows.
+ * *Model code* `gemini-4-neon`
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ [Try in AI Studio](https://aistudio.google.com/prompts/new_chat?model=gemini-4-neon) [/docs/models/gemini-4-neon](/docs/models/gemini-4-neon)
+ Gemini Helium — Best-in-class intelligence with speed and efficiency for high-volume workloads, parallel subagents, and complex everyday tasks.
+ * *Model code* `gemini-helium`
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ [Try in AI Studio](https://aistudio.google.com/prompts/new_chat?model=gemini-helium) [/docs/models/gemini-helium](/docs/models/gemini-helium)
+ Gemini Live 1 — Real-time conversational audio and video across 70+ languages and 2,000+ expressive voices, with thinking and WebRTC support.
+ * *Model code* `gemini-live-1`
+ * *API* **Live Interactions (WebRTC/WS) & BidiGenerateContent**
+ * *Context* **128K tokens**
+ * *Max output* **64K tokens**
+ * *Modalities* **Audio, Video, Image, Text**
+ [Try in AI Studio](https://aistudio.google.com/live?model=gemini-live-1) [/docs/models/gemini-live-1](/docs/models/gemini-live-1)
+ Gemini Live Duplex 1 — Full-duplex audio-visual peer on v1beta that listens, sees 1 FPS video, and speaks at once with backchannels and barge-in.
+ * *Model code* `gemini-live-duplex-1`
+ * *Release* **v1beta (Free & Paid tiers)**
+ * *API* **Live Interactions (WebRTC & WebSocket) only**
+ * *Modalities* **Streaming Audio & 1 FPS Video**
+ [Try in AI Studio](https://aistudio.google.com/live?model=gemini-live-duplex-1) [/docs/models/gemini-live-duplex-1](/docs/models/gemini-live-duplex-1)
+ Gemini 4 Live Translate — Real-time speech-to-speech translation across 70+ languages in under two seconds, with voice replication or 2,000+ voices.
+ * *Model code* `gemini-4-live-translate`
+ * *API* **Live API (WebSocket) only**
+ * *Context* **16K tokens**
+ * *Max output* **32K tokens**
+ * *Modalities* **Audio input (speech); Audio & Text (transcript) output**
+ [Try in AI Studio](https://aistudio.google.com/live?model=gemini-4-live-translate) [/docs/models/gemini-4-live-translate](/docs/models/gemini-4-live-translate)
+ ## All Gemini 4 models {#all-gemini-4-models}
+ > **Caution:**
+ >
… diff truncated (1089 added / 413 removed lines)
```

### gemini.api.rate-limits

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/rate-limits
- Change: changed
- Prior hash: 6d1dfd7d7189f913a806528d7d110606704a982a4b51bb7b38329ad4a782d1f9
- Current hash: 6f7bf4328380d75e0681a77960279709376279f70bca5fe2160fcfa0700e726a

```diff
- {% button href="https://aistudio.google.com/rate-limit?timeRange=last-28-days" variant="primary" %}View your active rate limits in AI Studio{% /button %}
- ## How rate limits work {% id="how-rate-limits-work" %}
- ### Spend-based rate limits {% id="spend-rate-limits" %}
- ## Usage tiers {% id="usage-tiers" %}
- Rate limits are tied to the project's usage tier. As your API usage and spending
- increase, you'll be automatically upgraded to a higher tier with increased rate
- limits.
- The qualifications for Tiers 2 and 3 are based on the total cumulative spending
- on Google Cloud services (including, but not limited to, the Gemini API) for the
- billing account linked to your project.
- | Usage tier | Qualification | [Billing tier cap](/docs/billing#tier-spend-caps) |
- | :--- | :--- | :--- |
- | **Free** | [Active project](/docs/api-key#google-cloud-projects) or free trial; some projects need [verification](/docs/verification) | N/A |
- | **Tier 1** | [Set up and link an active billing account](/docs/billing#setup-billing) | $250 |
- | **Tier 2** | Paid $100 + 3 days from first successful payment | $2,000 |
- | **Tier 3** | Paid $1,000 + 30 days from first successful payment | $20,000 - $100,000+ |
- ## Gemini API rate limits {% id="current-rate-limits" %}
- {% button href="https://aistudio.google.com/rate-limit?timeRange=last-28-days" variant="primary" %}View your active rate limits in AI Studio{% /button %}
- ### Gemini Omni Flash rate limits {% id="gemini-omni-flash-rate-limits" %}
- {% table %}
- * Usage tier
- * Requests per minute (RPM)
- * Requests per day (RPD)
- ---
- * Free
- * Not supported
- * Not supported
- ---
- * Tier 1
- * 8
- * 40
- ---
- * Tier 2
- * 16
- * 200
- ---
- * Tier 3
- * 40
- * 2,000
- {% /table %}
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ [View your active rate limits in AI Studio](https://aistudio.google.com/rate-limit?timeRange=last-28-days)
+ ## How rate limits work {#how-rate-limits-work}
+ ### Spend-based rate limits {#spend-rate-limits}
+ Toward the rolling 10-minute spend limit, cache-hit input tokens
+ (`cached_content_token_count` or `total_cached_tokens`) count at the discounted
+ cached token rate, while uncached input tokens and output tokens count at their
+ standard rates. By contrast, standard tokens per minute (TPM) limits count
+ cached input tokens at a 1:1 ratio toward total input tokens.
+ ## Usage tiers {#usage-tiers}
+ Rate limits are tied to your billing account's usage tier. As you meet the
+ qualification criteria, your account upgrades automatically to a higher tier
+ with higher rate limits.
+ * **Prepay:** Upgrades to Tiers 2 and 3 are based on total credits added to your
+ Prepay balance (manual purchases and auto-reloads, minus any chargebacks or
+ reversals). Credits count as soon as the payment clears. You don't need to
+ spend them first, and there is no waiting period.
+ * **Postpay:** Qualifications for Tiers 2 and 3 are based on total cumulative
+ payments on Google Cloud services (including, but not limited to, the Gemini
+ API) and time elapsed since the first successful payment for the billing
+ account linked to your project.
+ | Usage tier | [Prepay](/docs/billing#prepay) qualification | [Postpay](/docs/billing#postpay) qualification | [Billing tier cap](/docs/billing#tier-spend-caps) |
+ | :--- | :--- | :--- | :--- |
+ | **Free** | [Active project](/docs/api-key#google-cloud-projects) or free trial; some projects need [verification](/docs/verification) | Same as Prepay | N/A |
+ | **Tier 1** | [Set up billing](/docs/billing#setup-billing) and make the [minimum Prepay purchase](/docs/billing#buy-credits) (usually $5) | [Set up and link an active billing account](/docs/billing#setup-billing) | $250 |
+ | **Tier 2** | Add $100 total to your Prepay balance (no waiting period) | Paid $100 + 3 days from first successful payment | $2,000 |
+ | **Tier 3** | Add $1,000 total to your Prepay balance (no waiting period) | Paid $1,000 + 30 days from first successful payment | $20,000 - $100,000+ |
+ ## Gemini API rate limits {#current-rate-limits}
+ [View your active rate limits in AI Studio](https://aistudio.google.com/rate-limit?timeRange=last-28-days)
+ ### Gemini Transcribe 1 rate limits {#gemini-transcribe-1}
+ [`gemini-transcribe-1`](/docs/models/gemini-transcribe-1) on the
+ [Interactions API](/docs/transcribe) and
+ [`generateContent`](/docs/transcribe?generate-content=true) API:
+ <table>
+ <thead>
+ <tr>
+ <th>
+ Usage tier
+ </th>
+ <th>
… diff truncated (1588 added / 344 removed lines)
```

### gemini.api.tokens

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/tokens
- Change: changed
- Prior hash: 14bf8d9d8f983b03e7590b0bd800f653bfc44122def850b915b79df68e2a0e4d
- Current hash: e19aa1293bf23f14a7549bea199a58905a1c377160415a26bb1fd83190b8ab46

```diff
- ## About tokens {% id="about-tokens" %}
- ## Count tokens {% id="count-tokens" %}
- ### Count text tokens {% id="text-tokens" %}
- {% tabs %}
- {% tab label="Python" %}
- model="gemini-4-hydrogen",
- model="gemini-4-hydrogen",
- {% /tab %}
- {% tab label="JavaScript" %}
- model: "gemini-4-hydrogen",
- model: "gemini-4-hydrogen",
- {% /tab %}
- {% tab label="Java" %}
- client.models.countTokens("gemini-4-hydrogen", prompt, null);
- .model(Model.of("gemini-4-hydrogen"))
- {% /tab %}
- {% tab label="Go" %}
- modelInfo, err := client.Models.Get(ctx, "gemini-4-hydrogen", nil)
- {% /tab %}
- {% tab label="REST" %}
- curl -X POST "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:countTokens" \
- {% /tab %}
- {% /tabs %}
- ### Count multi-turn tokens {% id="multi-turn-tokens" %}
- {% tabs %}
- {% tab label="Python" %}
- model="gemini-4-hydrogen",
- model="gemini-4-hydrogen",
- {% /tab %}
- {% tab label="JavaScript" %}
- model: "gemini-4-hydrogen",
- model: "gemini-4-hydrogen",
- {% /tab %}
- {% tab label="Java" %}
- .model(Model.of("gemini-4-hydrogen"))
- .model(Model.of("gemini-4-hydrogen"))
- {% /tab %}
- {% tab label="Go" %}
- totalTokens, err := client.Models.CountTokens(ctx, "gemini-4-hydrogen", genai.Text(prompt), nil)
- Model: interactions.Model("gemini-4-hydrogen"),
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ ## About tokens {#about-tokens}
+ ## Count tokens {#count-tokens}
+ ### Count text tokens {#text-tokens}
+ Python
+ model="gemini-helium",
+ model="gemini-helium",
+ JavaScript
+ model: "gemini-helium",
+ model: "gemini-helium",
+ Java
+ client.models.countTokens("gemini-helium", prompt, null);
+ .model(Model.of("gemini-helium"))
+ Go
+ modelInfo, err := client.Models.Get(ctx, "gemini-helium", nil)
+ C#
+ ```csharp
+ using Google.GenAI;
+ using Google.GenAI.Interactions.Models.Interactions;
+ var client = new Client();
+ const string prompt = "The quick brown fox jumps over the lazy dog.";
+ var countResponse = await client.Models.CountTokensAsync("gemini-helium", prompt);
+ Console.WriteLine($"total_tokens: {countResponse.TotalTokens}");
+ var response = await client.Interactions.CreateAsync(new CreateModelInteraction
+ Model = "gemini-helium",
+ Input = InteractionsInput.CreateStr(prompt),
+ var usage = response.Interaction?.Usage;
+ Console.WriteLine($"Input: {usage?.TotalInputTokens}, Output: {usage?.TotalOutputTokens}, Total: {usage?.TotalTokens}");
+ REST
+ curl -X POST "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:countTokens" \
+ ### Count multi-turn tokens {#multi-turn-tokens}
+ Python
+ model="gemini-helium",
+ model="gemini-helium",
+ JavaScript
+ model: "gemini-helium",
+ model: "gemini-helium",
+ Java
+ .model(Model.of("gemini-helium"))
+ .model(Model.of("gemini-helium"))
… diff truncated (276 added / 134 removed lines)
```

### hermes.github.releases

- Vendor: Hermes
- Source: https://github.com/NousResearch/hermes-agent/releases
- Change: changed
- Prior hash: 6e002eca96fcb2c9419543b1547954e74513a170797ac1f26edd8ad8fe077f9c
- Current hash: 5af095a8ca86e81f520ca5adc39fae43459e096f9aa85afec9c4f17f4d100787

```diff
- Hermes Agent canary canary.20261130T065826Z-v0.23.5
- Hermes Agent canary canary.20261130T065826Z-v0.23.5
- 30 Nov 08:27
- canary.20261130T065826Z-v0.23.5
- 14c58b5
- Hermes Agent v0.23.5+canary.20261130T065826Z (canary.20261130T065826Z-v0.23.5)
- Release Date: November 30, 2026
- MSIX
- MSIX
- Tools): a plugin tool in a core toolset no longer turns that toolset on ( 14c58b59 ) — @alt-glitch
- 👥 Contributors
- Thank you to everyone who contributed to this release!
- @alt-glitch (1 commit)
- Full Changelog : canary.20261129T161541Z-v0.23.5...canary.20261130T065826Z-v0.23.5
- alt-glitch
- Hermes Agent canary canary.20261129T161541Z-v0.23.5
- Hermes Agent canary canary.20261129T161541Z-v0.23.5
- 29 Nov 17:32
- canary.20261129T161541Z-v0.23.5
- 4b88664
- Hermes Agent v0.23.5+canary.20261129T161541Z (canary.20261129T161541Z-v0.23.5)
- Release Date: November 29, 2026
- MSIX
- MSIX
- Download availability is independent of smoke status. Each result covers all native legs in that format group. Linux AppImages and unsigned Store envelopes are not install-smoked. No-upload dry tags have no download handoff and are not smoke-qualified.
- Catalog): update OpenMail to 0.3.3 for multiple recipients ( e4940b39 ) — @KOnaitis
- Loop): a stopped or replaced loop drops its queued tick; claim the tick in one compare-and-set write ( e07b5baf )
- One cache deadline per viewer, a fresh Desktop clock, and room for the widest countdown ( 05dea0ff )
- Expiry): start token lifetimes when acquisition begins ( d9cf4a22 )
- Slash): a folded plugin name is access-gated and never read from a stale cache ( 5d15acdd )
- Desktop): an off-route credits clear withdraws only its own session's claim on the shared toast ( 6b55c16b )
- Slack): /hermes heartbeat|hb|proactive stays the retired command on input ( 0e389af6 )
- Tui_gateway): drain the fake owner socket continuously ( 438b87c7 )
- Tui_gateway): pin the history-less resume through a real socket ( bffb5d3e )
- Releases): pin the Linux recorder's own identity refusals ( dfcc6c9e ) — @BearHuddleston
- 🏗️ Infrastructure
- Plugin-catalog): bump kiwi-shopping to v1.3.2 (pin @harrylabsj/kiwi@0.12.40) ( 4b886647 ) — @harrylabsj
- 📦 Other Changes
- Pin OpenMail 0.3.4 and declare the folder tools ( 2fae79d0 ) — @KOnaitis
- 👥 Contributors
+ Hermes Agent canary canary.20261219T064340Z-v1.0.7
+ Hermes Agent canary canary.20261219T064340Z-v1.0.7
+ 19 Dec 07:24
+ canary.20261219T064340Z-v1.0.7
+ 62d8d85
+ Hermes Agent v1.0.7+canary.20261219T064340Z (canary.20261219T064340Z-v1.0.7)
+ Release Date: December 19, 2026
+ MSIXBUNDLE (manual install and updates)
+ MSIXBUNDLE (manual install and updates)
+ Desktop): preview and save custom accent colors in onboarding and Appearance ( 49497686 ) — @austinpickett
+ Desktop): tint background artwork and thumbnails with the selected accent ( 19f5fd67 ) — @austinpickett
+ Desktop): open sidebar actions from the header and show live shortcuts ( 6d73f277 ) — @austinpickett
+ Desktop): drag the tool panel closed without losing its width ( 4ac5da16 ) — @austinpickett
+ Models): add google/gemini-helium to OpenRouter curated list ( d1db4d7a ) — @unsupportedpastels
+ Gemini): add Gemini Helium and its minimal thinking floor ( d22452b0 ) — @unsupportedpastels
+ Persistence): add SessionMaintenance.session_change_window, the change watcher's one-snapshot read ( 2bc632ed ) — @yoniebans
+ Desktop): separate header controls from the pane tree ( 5a6f02df ) — @austinpickett
+ Desktop): cut multi-pane GPU backdrop blur, box-shadow repaints, and hidden-tab animations ( #166313 ) ( #166313 ) — @ghgoodreau
+ Tui): read session-change windows through the storage interface ( 64d2e982 ) — @yoniebans
+ Gateway): skip Markdown link scanning in chunks without an opening bracket ( 58f56959 )
+ Voice): progress lines on an unchanged status back off instead of repeating every 20 s ( 62d8d852 )
+ Cloud): judge bots in a child process; keep a replay's own upload; resumed sign-ins ( c5a3860d )
+ Gateway): an unserved member home pauses its queued turn instead of cancelling it ( f27b8303 )
+ Cron): staged commit keeps best-effort hash persistence; an edited-source recheck stages too ( 8b873403 )
+ Cron): stale monitor commits end the run; finished rows win; the probe echoes a nonce ( 0d9126b5 )
+ Update): bound the icacls fallback by the repair's deadline too ( 93eed3ea ) — @ikashana
+ Secrets): one profile's slow vault pull never stalls another profile's scope ( 8b834934 )
+ Desktop): derive custom accent ink against tinted selections ( 6a2cd82e ) — @austinpickett
+ Desktop): discard incomplete custom accent previews on close ( d4e6087e ) — @austinpickett
+ Desktop): use Tip instead of native title on custom accent swatch ( 1ea396b9 ) — @austinpickett
+ Gateway): keep Codex home files out of replies and uploads ( a4497700 ) — @c2h5oh
+ Desktop): put the primary button on the far right across Redesign and onboarding (HADESK-1084) ( #172792 ) ( #172792 ) — @ghgoodreau
+ Agent): reject stale reachability; the check at the limit still decides ( ec0e6f89 ) — @kshitijk4poor
+ Profiles): refuse saved approvals in redacted shared configs ( 3956897d ) — @c2h5oh
+ Gateway): a secondary platform with nothing to install never waits for a background install ( 5023da59 )
+ Gateway): a deferred install's verdict is passed to its adapter build, never left on the runner ( 552d168c )
+ Pm): pin explicit repair through cmd_repair under disabled lazy installs ( e4cf8a79 )
+ Pm): mark unfinished dependency generations ( 7548b67b ) — @gky051224
+ Pm): reclaim interrupted dependency builds without waiting a day ( ecac88bc ) — @gky051224
+ Browser): import the profile env builder at module top, drop the unused desktop import ( 88d27ef8 )
… diff truncated (403 added / 370 removed lines)
```

### openai.api.changelog

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/changelog
- Change: changed
- Prior hash: 416d9d678b343190da01e73f074a13a40b6339cb9be3f58fc45ebabe74aa4ed6
- Current hash: 523fdde1733a7f3b65a34aed3a3e4b76e48cae6bdffb72cf312f9953f9ad41d6

```diff
- Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
- Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6 model family](https://developers.openai.com/api/docs/guides/latest-model) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
- Start with [Using GPT-6 Astra](https://developers.openai.com/api/docs/guides/latest-model) for capabilities, prompting, and migration guidance. Explore [computer use](https://developers.openai.com/api/docs/guides/tools-computer-use) for browser and desktop workflows, and see [pricing](https://developers.openai.com/api/docs/pricing) for available inference tiers.
- Customers can now filter and group data by API key in the [Usage and Costs dashboards](https://platform.openai.com/settings/organization/usage). The [Usage API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage) and [Costs API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage/methods/costs) also support the API key dimension for programmatic reporting and analysis.
- Feature · Model: gpt-5.6-sol · Model: gpt-5.6-terra · Model: gpt-5.6-luna · API: v1/responses · API: v1/chat/completions · API: v1/batch
- Update · API: v1/responses · API: v1/chat/completions · API: v1/batch
- DALL·E model snapshots `dall-e-2` and `dall-e-3` were deprecated and removed from the API on May 12, 2026. We recommend using `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` instead.
- Feature · Model: gpt-5.5 · Model: gpt-5.5-pro · API: v1/responses · API: v1/chat/completions · API: v1/batch
- Feature · Model: gpt-image-2 · API: v1/images/generations · API: v1/images/edits · API: v1/batch
- Feature · Model: sora-2 · Model: sora-2-pro · API: v1/videos · API: v1/videos/characters · API: v1/videos/extensions · API: v1/batch
- Feature · Model: gpt-image-1.5 · Model: gpt-image-1 · Model: gpt-image-1-mini · Model: chatgpt-image-latest · API: v1/batch
- Added support for DTMF key presses in the Realtime API. You can now receive DTMF events while using a Realtime sideband connection. See [docs here](https://platform.openai.com/docs/api-reference/realtime-server-events/input_audio_buffer/dtmf_event_received) for more information.
- Feature · Model: gpt-5-pro · Model: gpt-realtime-mini · Model: gpt-audio-mini · Model: gpt-image-1-mini · Model: sora-2 · Model: sora-2-pro · API: v1/responses · API: v1/batch · API: v1/chat/completions · API: v1/videos · API: v1/realtime · API: v1/images/generations
- Feature · Model: o3-pro · API: v1/responses · API: v1/batch
- Added fine-tuning support with [direct preference optimization](https://developers.openai.com/api/docs/guides/direct-preference-optimization) for the models `gpt-4.1-2025-04-14`, `gpt-4.1-mini-2025-04-14`, and `gpt-4.1-nano-2025-04-14`.
- Launched support for [reinforcement fine-tuning](https://developers.openai.com/api/reference/resources/fine_tuning). Learn about available [fine-tuning methods](https://developers.openai.com/api/docs/guides/model-optimization). [gpt-4.1-nano](https://developers.openai.com/api/docs/models/gpt-4.1-nano) is now available for fine-tuning.
- Feature · Model: o1-pro · API: v1/responses · API: v1/batch
- Feature · Model: GPT-4.5 · API: v1/chat/completions · API: v1/assistants · API: v1/batch
- Launched [Admin API Key Rotations](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/admin_api_keys), enabling customers to programmatically rotate their admin api keys.
- Updated [Admin API Invites](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/invites), enabling customers to programmatically invite users to projects at the same time they are invited to organizations.
- Added [`reasoning_effort` parameter](https://developers.openai.com/api/reference/resources/chat#chat-create-reasoning_effort) for o1 models.
- Added [`developer` message role](https://developers.openai.com/api/reference/resources/chat#chat-create-messages) for o1 model. Note that o1-preview and o1-mini do not support system or developer messages.
- Launched Preference Fine-tuning using [Direct Preference Optimization (DPO)](https://developers.openai.com/api/docs/guides/direct-preference-optimization).
- Launched [Usage API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/usage), enabling customers to programmatically query activities and spending across OpenAI APIs.
- Released [Uploads](https://developers.openai.com/api/reference/resources/uploads) to upload large files in multiple parts.
- Added [`stream_options: {"include_usage": true}`](https://developers.openai.com/api/reference/resources/chat#chat-create-stream_options) parameter to the Chat Completions and Completions APIs. Setting this gives developers access to usage stats when using streaming.
- Added support for [seed](https://developers.openai.com/api/reference/resources/fine_tuning) in the fine-tuning API
- Added [`logprobs` and `top_logprobs` parameters](https://developers.openai.com/api/reference/resources/chat#chat-create-logprobs) to the Chat Completions API
- Changed [function parameters](https://developers.openai.com/api/reference/resources/chat#chat-create-tools) argument on a tool call to be optional
- Deprecated the Chat Completions `functions` parameter [in favor of `tools`](https://developers.openai.com/api/reference/resources/chat#chat-create-tools)
+ ## December, 2026
+ Feature · Model: gpt-live-1.2 · API: v1/live/sessions
+ [GPT-Live-1.2](https://developers.openai.com/api/docs/models/gpt-live-1.2) accepts live video input during a voice conversation. Set `session.model` to `gpt-live-1.2` and [include video in your WebRTC offer](https://developers.openai.com/api/docs/guides/voice-webrtc?api=live#share-video) so callers can share their camera without restarting the call.
+ To use one of ten new [built-in voices](https://developers.openai.com/api/docs/guides/live-conversations#voice-options), set `session.audio.output.voice` when you create the session.
+ - `tanyang` and `bailin` for Mandarin Chinese
+ - `senda` and `lino` for Spanish (Spain)
+ - `yaz` and `orkun` for Turkish
+ - `sandeul` for Korean
+ - `aabha` for Indian English
+ - `yomna` and `nader` for Egyptian Arabic
+ With [Responses delegation](https://developers.openai.com/api/docs/guides/live-delegation#include-the-callers-audio), set `session.delegation.responses.include_input_audio` to `true` to send audio from the latest caller turn alongside the transcript.
+ Set [`session.speech_eagerness`](https://developers.openai.com/api/docs/guides/live-conversations#choose-when-to-start-a-reply) at startup to give callers more time to finish (`"low"`) or encourage earlier replies (`"high"`). Omit it to keep the default, `"medium"`.
+ Feature · API: v1/organization/webhook_endpoints · API: v1/organization/webhook_event_types
+ Use an Admin API key to [list the webhook event types available to your organization](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/webhooks/subresources/event_types/methods/list), [create an endpoint](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/webhooks/methods/create), and [send a test event](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/webhooks/methods/test). Check `status_code` to see how your server responded. The test can return `success: true` even if your server returned HTTP 500.
+ Update · API: v1/fine_tuning
+ The [self-serve fine-tuning API](https://developers.openai.com/api/docs/deprecations#update-to-openais-self-serve-fine-tuning) shut down. You can no longer create jobs or retrieve job history. Use [`GET /v1/models`](https://developers.openai.com/api/reference/resources/models/methods/list) to find fine-tuned models your project can access. You can still use each one for inference until its base model shuts down.
+ Feature · API: v1/agents/sessions/{session_id}/events
+ In the Agents API public beta, you can [set an outcome](https://developers.openai.com/api/reference/resources/beta/subresources/agents/subresources/sessions/subresources/events/methods/create) to have a separate evaluator check the agent’s work. Send `agent.session.input.set_outcome` with your criteria in `outcome.input`. With `outcome.max_iterations` set to `2`, the agent gets one revision and a second check if the first verdict is [`needs_revision`](https://developers.openai.com/api/reference/resources/beta/subresources/agents/subresources/sessions/subresources/events/methods/stream).
+ Feature · Model: gpt-6.3-astra · API: v1/responses · API: v1/chat/completions
+ [GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra) is available in the Responses API and Chat Completions for complex coding, visual design, and research. In the Responses API, you can [send audio directly](https://developers.openai.com/api/docs/guides/audio-understanding) and ask about speech or other sounds without transcribing the recording first.
+ See how to [migrate from GPT-6.2 Astra](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.3-astra#gpt-6.3-astra-migration-quickstart).
+ Feature · Model: gpt-6.3-astra · API: v1/responses
+ Use the [video understanding tool](https://developers.openai.com/api/docs/guides/tools-video-understanding) (`video_read`) in the Responses API to let GPT-6.3 Astra choose which parts of a video to inspect. It can revisit a segment to sample more frames or listen to the audio.
+ Feature · Model: gpt-6.3-astra · API: v1/responses
+ [Persistent reasoning](https://developers.openai.com/api/docs/guides/persistent-reasoning) is now in beta in the Responses API. Give GPT-6.3 Astra a goal and up to 24 hours per turn to use tools, check its work, and try another approach.
+ Feature · Model: gpt-6.3-astra-healthcare · Model: gpt-6.1-terra-healthcare · Model: gpt-6-luna-healthcare · API: v1/responses
+ [Eligible customers](https://help.openai.com/en/articles/20001656-healthcare-model-configurations-in-the-openai-api) can now use [Healthcare model configurations](https://developers.openai.com/api/docs/pricing#healthcare-model-configurations) for GPT-6.3 Astra, GPT-6.1 Terra, and GPT-6 Luna in the Responses API. When these models use [web search](https://developers.openai.com/api/docs/guides/tools-web-search), they search a dedicated index of medical sources.
+ Feature · API: v1/organization/text_watermarking · API: v1/organization/projects/{project_id}/text_watermarking
+ If your organization has access to text watermarking, you can now use an Admin API key to read and update which models watermark their output. Projects inherit the [organization default](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/text_watermarking/methods/update/) unless you [set a project override](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/projects/subresources/text_watermarking/methods/update/).
+ ### Dec 6
+ Released [OpenAI Java SDK 5.0](https://github.com/openai/openai-java/releases/tag/v5.0.0) with improved extensibility, updated runtime dependencies, a standalone Responses API package, and removal of retired APIs.
+ Feature · API: v1/organization · API: v1/organization/service_tier_settings · API: v1/organization/api_key_settings
+ Use an Admin API key to [read](https://developers.openai.com/api/reference/resources/admin/subresources/organization/methods/retrieve) and [update](https://developers.openai.com/api/reference/resources/admin/subresources/organization/methods/update) your organization’s profile and settings. Set its display name and description, choose which [optional service tiers](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/service_tier_settings/methods/update) projects can use, and control creation of [user-owned project API keys and service account API keys](https://developers.openai.com/api/reference/resources/admin/subresources/organization/subresources/api_key_settings/methods/update).
+ Manage these settings through the Admin API, the [OpenAI CLI](https://github.com/openai/openai-cli), supported [OpenAI SDKs](https://developers.openai.com/api/docs/guides/admin-apis#use-an-admin-api-key-with-the-sdk), or the [OpenAI Terraform provider](https://github.com/openai/terraform-provider-openai).
+ ### Dec 3
+ Released [Health alerts](https://developers.openai.com/api/docs/guides/health-alerts) which allows platform users to get notified when certain metrics violate thresholds or when certain events are triggered, through the configured notification mechanisms.
+ ### Dec 2
+ Released [OpenAI Go SDK 4.0](https://github.com/openai/openai-go/releases/tag/v4.0.0) with support for base64-encoded embeddings, improved request serialization, stronger authentication and webhook verification, and removal of retired APIs.
+ Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
+ ### Nov 21
… diff truncated (70 added / 30 removed lines)
```

### openai.api.deprecations

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/deprecations
- Change: changed
- Prior hash: b1d0a377993893982200247b4754f3216408ea69b7c7d11dd91e35d3e3884839
- Current hash: dddc517ac8868cbd1cc728afbe59d9338b41ba4222019cbfb7943ad95ce8106c

```diff
- Each model has one of three lifecycle states.
- | ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------- | ------------ |
- | **Dec 1, 2026** | `gpt-image-1-mini` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `gpt-image-1.5`, `gpt-image-1.5-2025-12-16` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `chatgpt-image-latest` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 11, 2026** | `gpt-5`, `gpt-5-2025-08-07` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `gpt-5-mini`, `gpt-5-mini-2025-08-07` | Deprecated | `gpt-6.1-terra` | Jun 11, 2026 |
- | **Dec 11, 2026** | `gpt-5-nano`, `gpt-5-nano-2025-08-07` | Deprecated | `gpt-6-luna` | Jun 11, 2026 |
- | **Dec 11, 2026** | `gpt-5-pro`, `gpt-5-pro-2025-10-06` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3`, `o3-2025-04-16` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3-pro`, `o3-pro-2025-06-10` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Jan 6, 2027** | `tts-1` | Deprecated | `gpt-realtime-2.1-mini` | Oct 1, 2026 |
- | **Jan 14, 2027** | GPT-4o (`gpt-4o-2024-08-06`, `gpt-4o-2024-11-20`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4o mini (`gpt-4o-mini-2024-07-18`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4.1 (`gpt-4.1-2025-04-14`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4.1 mini (`gpt-4.1-mini-2025-04-14`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 20, 2027** | `gpt-realtime`, `gpt-realtime-2025-08-28` | Deprecated | `gpt-realtime-2.1` | Jul 20, 2026 |
- | **Feb 1, 2027** | `gpt-5.5-cyber-preview` | Deprecated | The most capable cyber model available to you. | Nov 5, 2026 |
- | **Feb 10, 2027** | `gpt-image-2`, `gpt-image-2-2026-04-21` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Nov 10, 2026 |
- | **Feb 26, 2027** | `whisper-1` | Deprecated | `gpt-live-transcribe` or `gpt-transcribe` | Aug 26, 2026 |
- | **Apr 1, 2027** | `gpt-5.3-codex` | Deprecated | `gpt-6-sol` | Oct 1, 2026 |
- | **Apr 1, 2027** | `gpt-5.1`, `gpt-5.1-2025-11-13` | Deprecated | `gpt-6-sol` | Oct 1, 2026 |
- For speech migrations, see the [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime) and the [transcription guide](https://developers.openai.com/api/docs/guides/transcription).
- | ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
- | **Nov 30, 2026** | `/v1/prompts` and reusable prompt objects | Deprecated | Move prompt content into your application code. [Migration guide](https://developers.openai.com/api/docs/guides/prompting/migrate-from-prompt-object) | Jun 3, 2026 |
- | **Nov 30, 2026** | Evals dashboard, API, and graders for eval workflows | Read-only | [Migrate to Promptfoo](https://developers.openai.com/cookbook/examples/evaluation/moving-from-openai-evals-to-promptfoo). For fine-tuning graders, see the [fine-tuning timeline](#update-to-openais-self-serve-fine-tuning). | Jun 3, 2026 |
- | **Nov 30, 2026** | Agent Builder | Deprecated | Agents SDK or ChatGPT Workspace Agents. [Migration guide](https://developers.openai.com/api/docs/guides/agent-builder/migrate-from-agent-builder). ChatKit remains available. | Jun 3, 2026 |
- | **Dec 15, 2026** | Self-serve fine-tuning job creation | Restricted access | See the [fine-tuning timeline](#update-to-openais-self-serve-fine-tuning). | May 7, 2026 |
- | **Jan 11, 2027** | GPT-5.2, GPT-5.4, and GPT-5.4 mini with EU data residency and `service_tier: fast` or `priority` | Deprecated | The same models with EU data residency and Standard processing (`service_tier: default`), or the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model). | Nov 18, 2026 |
- | **Feb 26, 2027** | `/v1/audio/translations` | Deprecated | [`/v1/realtime/translations`](https://developers.openai.com/api/docs/guides/realtime-translation) | Aug 26, 2026 |
- - To monitor model shutdowns **programmatically**, call the [List models endpoint](https://developers.openai.com/api/reference/resources/models/methods/list) (`GET /v1/models`) and check each model's optional `shutdown_date` field. The field is also available from the [Retrieve a model endpoint](https://developers.openai.com/api/reference/resources/models/methods/retrieve).
- - See the [**GPT-6 migration guide**](https://developers.openai.com/api/docs/guides/latest-model#gpt-6-astra-migration-quickstart).
- - Run representative requests against both models. Compare outputs, latency, and cost before switching production traffic to the replacement.
- We previously announced January 6, 2027, as the cutoff for creating new self-serve fine-tuning jobs. We’re moving that cutoff up to **December 15, 2026**.
- You can continue to run inference on each existing fine-tuned model until OpenAI retires its underlying base model.
- | Dec 15, 2026 | Starting on this date, no organization can create new self-serve fine-tuning jobs. |
- | **Oct 23, 2026** | `gpt-3.5-turbo-0125`, `gpt-3.5-turbo`, `gpt-3.5-turbo-completions` | `gpt-5.6-terra` | Apr 22, 2026 |
- | **Oct 1, 2026** | `gpt-5.4-cyber` | The most capable cyber model available to you. | Sep 11, 2026 |
- | **Sep 28, 2026** | `gpt-3.5-turbo-instruct` | `gpt-5.6-terra` | Sep 26, 2025 |
- | **Sep 24, 2026** | Videos API | No one-to-one replacement | Mar 24, 2026 |
+ These lifecycle states describe a model's availability through the OpenAI API. A retirement notice that covers only ChatGPT or Codex doesn't set an API shutdown date.
+ In [Upcoming deprecations](#upcoming-deprecations) and [Past deprecations](#past-deprecations), look for the exact model ID from your request in the **Affected model** column. For a fine-tuned model, use its base model ID. If you find a match, check the **Shutdown date** in that row. You can also [check shutdown dates in CI](#best-practices).
+ | ---------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------- | ------------ |
+ | **Jan 6, 2027** | <a id="2026-10-01-text-to-speech-models"></a>`tts-1` | Deprecated | `gpt-realtime-2.1-mini` | Oct 1, 2026 |
+ | **Jan 14, 2027** | <a id="2026-10-14-gpt-4-series-model-deprecations"></a>`gpt-4o`, `gpt-4o-2024-08-06`, `gpt-4o-2024-11-20` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4o-mini`, `gpt-4o-mini-2024-07-18` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4.1`, `gpt-4.1-2025-04-14` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4.1-mini`, `gpt-4.1-mini-2025-04-14` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 20, 2027** | <a id="2026-07-20-legacy-audio-realtime-and-transcription-models"></a>`gpt-realtime`, `gpt-realtime-2025-08-28` | Deprecated | `gpt-realtime-2.1` | Jul 20, 2026 |
+ | **Feb 1, 2027** | <a id="2026-11-05-gpt-55-cyber"></a>`gpt-5.5-cyber-preview` | Deprecated | The most capable cyber model available to you. | Nov 5, 2026 |
+ | **Feb 10, 2027** | <a id="2026-11-10-gpt-image-2"></a>`gpt-image-2`, `gpt-image-2-2026-04-21` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Nov 10, 2026 |
+ | **Feb 26, 2027** | <a id="2026-08-26-transcription-models"></a>`whisper-1` | Deprecated | `gpt-live-transcribe` or `gpt-transcribe` | Aug 26, 2026 |
+ | **Apr 1, 2027** | <a id="2026-10-01-gpt-53-codex-gpt-51-gpt-54-nano"></a>`gpt-5.3-codex` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Apr 1, 2027** | `gpt-5.1`, `gpt-5.1-2025-11-13` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Jun 1, 2027** | <a id="2026-12-01-gpt-realtime-2"></a>`gpt-realtime-2` | Deprecated | `gpt-realtime-2.1` | Dec 1, 2026 |
+ | **Jun 1, 2027** | <a id="2026-12-01-gpt-live-1"></a>`gpt-live-1` | Deprecated | `gpt-live-1.1` | Dec 1, 2026 |
+ For speech migrations, see the [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime.md), the [GPT-Live guide](https://developers.openai.com/api/docs/guides/live.md), and the [transcription guide](https://developers.openai.com/api/docs/guides/transcription.md).
+ | ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
+ | **Jan 11, 2027** | GPT-5.2, GPT-5.4, and GPT-5.4 mini with EU data residency and `service_tier: fast` or `priority` | Deprecated | The same models with EU data residency and Standard processing (`service_tier: default`), or the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md). | Nov 18, 2026 |
+ | **Feb 26, 2027** | `/v1/audio/translations` | Deprecated | [`/v1/realtime/translations`](https://developers.openai.com/api/docs/guides/realtime-translation.md) | Aug 26, 2026 |
+ - In CI, [retrieve each model](https://developers.openai.com/api/reference/resources/models/methods/retrieve) by its exact ID or [list models](https://developers.openai.com/api/reference/resources/models/methods/list). Check `shutdown_date` for both your current model and its proposed replacement. If the field is missing, check [Upcoming deprecations](#upcoming-deprecations) and [Past deprecations](#past-deprecations). A value of `null` means OpenAI hasn't announced a shutdown date.
+ Check which parameters and tools the recommended replacement supports.
+ - For `gpt-6.2-sol`, [check the API and model parameters](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md#update-api-and-model-parameters).
+ - For `gpt-6.1-terra` or `gpt-6-luna`, [follow the migration quickstart](https://developers.openai.com/api/docs/guides/latest-model/gpt-6-astra.md#migration-quickstart).
+ Before switching production traffic, use the same tasks to compare quality, latency, and cost per successful task, including usage from retries and corrections. If the old model has shut down, use saved outputs, timings, and usage as your baseline.
+ Look for model IDs in your eval assertions, including nested ones. If you replace a grader, [check how often the new grader agrees with human labels](https://developers.openai.com/api/docs/guides/evaluation-best-practices.md#llm-as-a-judge-and-model-graders). Use the same grader and rubric to score saved and new outputs.
+ If you have no saved results or only scores from a different grader, compare the replacement model against your application's targets.
+ The self-serve fine-tuning API and the **Fine-tuning** tab in the dashboard shut down on **December 15, 2026**, ahead of the original January 6, 2027 cutoff for new jobs.
+ You can still [list the models your project can access](https://developers.openai.com/api/reference/resources/models/methods/list) and [use each fine-tuned model for inference](https://developers.openai.com/api/docs/guides/supervised-fine-tuning.md#try-using-your-fine-tuned-model) until its base model shuts down.
+ Job history is no longer available. If you saved file IDs, use them to [download available training, validation, and result files](https://developers.openai.com/api/reference/resources/files/methods/content) that you have permission to keep.
+ These endpoints under `/v1/fine_tuning` return HTTP 410:
+ | Endpoint | What changes |
+ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
+ | `/jobs` and its subpaths | You can no longer create jobs, look up past jobs, or list events and checkpoints by job ID. |
+ | `/checkpoints/{fine_tuned_model_checkpoint}/permissions` and its subpaths | Organization owners can no longer list, grant, or revoke checkpoint access across projects through the API. Existing permissions remain in place. |
+ | `/alpha/graders/run` and `/alpha/graders/validate` | You can no longer run or validate standalone fine-tuning graders. |
+ | `/model_limits` | You can no longer retrieve training limits through the API. |
+ To revoke a project’s access to a checkpoint after the shutdown, an organization owner can [contact Support](https://help.openai.com/en/articles/6614161-how-can-i-contact-support) with the organization ID, checkpoint model ID, owning project ID, and ID of the project losing access.
+ | Dec 15, 2026 | The self-serve fine-tuning API and the **Fine-tuning** tab in the Platform dashboard are no longer available. |
+ | **Dec 15, 2026** | Self-serve fine-tuning API and dashboard | [Use existing models and manage checkpoint access](#update-to-openais-self-serve-fine-tuning) | May 7, 2026 |
… diff truncated (90 added / 74 removed lines)
```

### openai.api.evals

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/guides/evals
- Change: changed
- Prior hash: 28b6ba4c40cd07894fa0085f543200a6fc36d7fb714e92017ac72d4777886774
- Current hash: d1ac48faca9cb1a3fea567708baa2eca5a5ae197d8eb283ac2a2d0d4eb2ad601

```diff
- # Working with evals
- Evaluations (often called **evals**) test model outputs to ensure they meet style and content criteria that you specify. Writing evals to understand how your LLM applications are performing against your expectations, especially when upgrading or trying new models, is an essential component to building reliable applications.
- In this guide, we will focus on **configuring evals programmatically using the [Evals API](https://developers.openai.com/api/reference/resources/evals)**. If you prefer, you can also configure evals [in the OpenAI dashboard](https://platform.openai.com/evaluations).
- OpenAI is deprecating the Evals platform. Existing evals content remains
- available during the transition window. Evals will become read-only for
- existing users on October 31, 2026, and the platform is scheduled to shut down
- on November 30, 2026. See the [deprecations
- page](https://developers.openai.com/api/docs/deprecations#2026-06-03-evals-platform) for the current
- timeline.
- If you're new to evaluations, or want a more iterative environment to
- experiment in as you build your eval, consider trying
- [Datasets](https://developers.openai.com/api/docs/guides/evaluation-getting-started) instead.
- Broadly, there are three steps to build and run evals for your LLM application.
- 1. Describe the task to be done as an eval
- 1. Run your eval with test inputs (a prompt and input data)
- 1. Analyze the results, then iterate and improve on your prompt
- This process is somewhat similar to behavior-driven development (BDD), where you begin by specifying how the system should behave before implementing and testing the system. Let's see how we would complete each of the steps above using the [Evals API](https://developers.openai.com/api/reference/resources/evals).
- ## Create an eval for a task
- Creating an eval begins by describing a task to be done by a model. Let's say that we would like to use a model to classify the contents of IT support tickets into one of three categories: `Hardware`, `Software`, or `Other`.
- To implement this use case, you can use either the [Chat Completions API](https://developers.openai.com/api/reference/resources/chat) or the [Responses API](https://developers.openai.com/api/reference/resources/responses). Both examples below combine a [developer message](https://developers.openai.com/api/docs/guides/text) with a user message containing the text of a support ticket.
- Categorize IT support tickets
- ```typescript
- import OpenAI from "openai";
- const client = new OpenAI();
- const instructions = `
- You are an expert in categorizing IT support tickets. Given the support
- ticket below, categorize the request into one of "Hardware", "Software",
- or "Other". Respond with only one of those words.
- `;
- const ticket = "My monitor won't turn on - help!";
- const response = await client.responses.create({
- model: "gpt-6.2-astra",
- input: [
- { role: "developer", content: instructions },
- { role: "user", content: ticket },
- ],
- });
- console.log(response.output_text);
- ```
- ```python
+ # Migrate from OpenAI Evals
+ The OpenAI Evals API and dashboard shut down on November 30, 2026. See the [deprecation notice](https://developers.openai.com/api/docs/deprecations.md#2026-06-03-evals-platform) for scope and the separate fine-tuning timeline.
+ ## Recreate an evaluation in Promptfoo
+ Start with a few cases you can score by hand. The [Promptfoo CLI quickstart](https://developers.openai.com/api/docs/guides/promptfoo-codex.md#start-in-the-cli) creates a working `promptfooconfig.yaml` and shows how to run it and view the results.
+ 1. **Recover the inputs you already have.** Look for exported datasets, prompts, grader definitions, and results in your repository or saved CI artifacts. If you only have application requirements, write representative inputs and the outcome you expect for each one.
+ 2. **Configure the request.** Put the prompt in `prompts` and select an entry in `providers` for the model or application you want to evaluate. Match the prompt version, model, and settings from the original run where you have them.
+ 3. **Translate the cases and graders.** Add each case to `tests`, with its inputs in `vars`. Turn each grading criterion into an `assert` entry. For example, an exact-match grader for a classification task can use an `equals` assertion with the expected label.
+ 4. **Check the scores.** Run the small set and inspect individual outputs. Compare them with saved results or your hand-scored expectations. Resolve differences in the assertions before adding the rest of the dataset or using the scores in CI.
+ See [evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices.md) for help choosing cases and scoring criteria.
… diff truncated (9 added / 820 removed lines)
```

### openai.api.models

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/models/all
- Change: changed
- Prior hash: 1f48f73352271582ec633db749d17c01285984fa89ff8cad6e85b5834e6b0d12
- Current hash: ff31d612ffa28f41c6eba60eef61eb4f0364c0c4a61577478c8a32fc3d00d6dd

```diff
- Overview Models Agents Tools Audio & voice Production API reference
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Graders
- Fine-tuning Optimization cycle
- Supervised fine-tuning
- Vision fine-tuning
- Direct preference optimization
- Best practices
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Use ChatGPT
- Get started with Work
- ChatGPT Work
- Time awareness and async input for personal agents
- Prompting GPT-Live for languages and regional accents
- Our most capable model for your hardest projects, from start to finish.
- Our premier model for natural, expressive voice conversations with smooth interruption handling.
- Our previous image generation model
- Previous image model used in ChatGPT.
- A cost-efficient version of GPT Image 1
+ Overview Models Agents Tools Audio & voice Production Training API reference
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Tokenizer
+ Migrate from Agent Builder
+ Migrate from Evals
+ Prebuilt agents Code review agent
+ CI diagnosis agent
+ Security review agent
+ Outcomes
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Managed authorization
+ Plugin analytics
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Get started with ChatGPT
+ Use ChatGPT for work
+ Skydive
+ Dev box
+ Daybreak Red Team Quickstart
+ Training by role
+ Business users
+ Builders
+ Admins
+ Training by product
+ API Platform
+ Building a photorealistic browser game with GPT-6.3 Astra
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ GPT-6.3 Astra
```

### openai.api.token-counting

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/guides/token-counting
- Change: changed
- Prior hash: 9d53704b52b9fcc28df49785ee54c942eeb0a635042f87930f252b099e223479
- Current hash: f3c1780ef2b7e5dc9d85fd094d53d3db0d334ea99f9a8a5f83d9a24041e08215

```diff
- The token counting API handles all of these. Use the same payload you would send to `responses.create` and get an accurate count. Then plug the result into your message validation or cost estimation flow.
- model: "gpt-6.2-astra",
- model="gpt-6.2-astra", input="Tell me a joke."
- Model: openai.String("gpt-6.2-astra"),
- .model("gpt-6.2-astra")
- model: "gpt-6.2-astra",
- "model": "gpt-6.2-astra",
- --model gpt-6.2-astra \
- model: "gpt-6.2-astra",
- model="gpt-6.2-astra",
- Model: openai.String("gpt-6.2-astra"),
- .model("gpt-6.2-astra")
- model: "gpt-6.2-astra",
- "model": "gpt-6.2-astra",
- model: gpt-6.2-astra
- model: "gpt-6.2-astra",
- model="gpt-6.2-astra",
- Model: openai.String("gpt-6.2-astra"),
- .model("gpt-6.2-astra")
- model: "gpt-6.2-astra",
- "model": "gpt-6.2-astra",
- model: gpt-6.2-astra
- model: "gpt-6.2-astra",
- model="gpt-6.2-astra",
- Model: openai.String("gpt-6.2-astra"),
- .model("gpt-6.2-astra")
- model: "gpt-6.2-astra",
- "model": "gpt-6.2-astra",
- model: gpt-6.2-astra
- You can use `file_id` (from the [Files API](https://developers.openai.com/api/reference/resources/files)) or `image_url` (a URL or base64 data URL). See [images and vision](https://developers.openai.com/api/docs/guides/images-vision) for details.
- model: "gpt-6.2-astra",
- model="gpt-6.2-astra",
- Model: openai.String("gpt-6.2-astra"),
- .model("gpt-6.2-astra")
- model: "gpt-6.2-astra",
- "model": "gpt-6.2-astra",
- model: gpt-6.2-astra
- [File inputs](https://developers.openai.com/api/docs/guides/file-inputs) are supported. Pass `file_id`, `file_url`, or `file_data` as you would for `responses.create`. The token count reflects the model’s full processed input.
+ Use the same model and input for `responses.input_tokens.count` and `responses.create`. If you send instructions or tool definitions, include them in both requests. Pass `max_output_tokens` only to `responses.create`. The count endpoint doesn't accept it.
+ Add the input count to your planned output budget. The total must fit in the model's [context window](https://developers.openai.com/api/docs/guides/conversation-state.md#managing-the-context-window). The output budget must also fit within the model's output limit.
+ model: "gpt-6.3-astra",
+ model="gpt-6.3-astra", input="Tell me a joke."
+ Model: openai.String("gpt-6.3-astra"),
+ .model("gpt-6.3-astra")
+ model: "gpt-6.3-astra",
+ "model": "gpt-6.3-astra",
+ --model gpt-6.3-astra \
+ model: "gpt-6.3-astra",
+ model="gpt-6.3-astra",
+ Model: openai.String("gpt-6.3-astra"),
+ .model("gpt-6.3-astra")
+ model: "gpt-6.3-astra",
+ "model": "gpt-6.3-astra",
+ model: gpt-6.3-astra
+ model: "gpt-6.3-astra",
+ model="gpt-6.3-astra",
+ Model: openai.String("gpt-6.3-astra"),
+ .model("gpt-6.3-astra")
+ model: "gpt-6.3-astra",
+ "model": "gpt-6.3-astra",
+ model: gpt-6.3-astra
+ model: "gpt-6.3-astra",
+ model="gpt-6.3-astra",
+ Model: openai.String("gpt-6.3-astra"),
+ .model("gpt-6.3-astra")
+ model: "gpt-6.3-astra",
+ "model": "gpt-6.3-astra",
+ model: gpt-6.3-astra
+ You can use `file_id` (from the [Files API](https://developers.openai.com/api/reference/resources/files/methods/create)) or `image_url` (a URL or base64 data URL). See [images and vision](https://developers.openai.com/api/docs/guides/images-vision.md) for details.
+ model: "gpt-6.3-astra",
+ model="gpt-6.3-astra",
+ Model: openai.String("gpt-6.3-astra"),
+ .model("gpt-6.3-astra")
+ model: "gpt-6.3-astra",
+ "model": "gpt-6.3-astra",
+ model: gpt-6.3-astra
+ [File inputs](https://developers.openai.com/api/docs/guides/file-inputs.md) are supported. Pass `file_id`, `file_url`, or `file_data` as you would for `responses.create`. The token count reflects the model’s full processed input.
```

### openai.codex.changelog

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/changelog
- Change: changed
- Prior hash: 66bac4cd01313e59f3a08c158a2f0957229b6c4d675d0d76eb469f3072f083ad
- Current hash: b0134965cc0ea061c6b18ebecf9088052f4a20ffdf075cfece834f835b95dace

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Graders
- Fine-tuning Optimization cycle
- Supervised fine-tuning
- Vision fine-tuning
- Direct preference optimization
- Best practices
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Use ChatGPT
- Get started with Work
- ChatGPT Work
- Time awareness and async input for personal agents
- Prompting GPT-Live for languages and regional accents
- November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
- Codex CLI 0.150.1
- $ npm install -g @openai/codex@0.150.1
- Remote compaction now counts retained images toward its token budget by default, trimming older images as needed. ( #41003 )
- Full Changelog: rust-v0.150.0...rust-v0.150.1
- #41003 Backport retained-image compaction budgeting to 0.150 @rhan-oai
- Reference other Codex tasks with @ mentions, and ask agents to read, create, or message tasks from the terminal. ( #40308 , #40315 )
- /copy now offers a picker for full responses, individual code blocks, and blockquotes. ( #39997 )
- Unnamed terminal tasks receive descriptive titles automatically, and /rename suggests an editable title based on the conversation. ( #40492 , #40495 )
- Markdown links appear as clickable labels in supported terminals, with visible URLs retained elsewhere. ( #40471 )
- Bind shortcuts to cycle permission modes, and use . in Vim mode to repeat your last edit. ( #39873 , #40521 )
- New Interrupt hooks can run commands or MCP handlers when an active top-level turn is interrupted. ( #40511 )
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Tokenizer
+ Migrate from Agent Builder
+ Migrate from Evals
+ Prebuilt agents Code review agent
+ CI diagnosis agent
+ Security review agent
+ Outcomes
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Managed authorization
+ Plugin analytics
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Get started with ChatGPT
+ Use ChatGPT for work
+ Skydive
+ Dev box
+ Daybreak Red Team Quickstart
+ Training by role
+ Business users
+ Builders
+ Admins
+ Training by product
+ API Platform
+ Building a photorealistic browser game with GPT-6.3 Astra
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ December 2026 November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
+ December 2026
… diff truncated (1493 added / 1920 removed lines)
```

### openai.codex.models

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/models
- Change: changed
- Prior hash: 3eccb5eca3c95ee93999ca57b466a4ba2fb1ccd3275e65bb8ae22a02e94908c5
- Current hash: 0b57242ace1e7f45ee536df1b9fba74bbf1d6592ef6f7f9d78793d0c31a9de5e

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Graders
- Fine-tuning Optimization cycle
- Supervised fine-tuning
- Vision fine-tuning
- Direct preference optimization
- Best practices
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Use ChatGPT
- Get started with Work
- ChatGPT Work
- Time awareness and async input for personal agents
- Prompting GPT-Live for languages and regional accents
- Meet the AI models that power ChatGPT Work and Codex
- GPT-5.5 retirement: See replacement models and migration
- steps .
- In Work or Codex in the ChatGPT desktop app, use the model and reasoning control
- beneath the composer to choose an available model and adjust its reasoning effort.
- If you see the Power slider, open Advanced to choose a specific model,
- such as GPT-6.2 Astra.
- 6.2 Sol Light Selections in this preview don't change your ChatGPT settings. 6.2 Sol Light, 2 of 6. Use Left and Right arrow keys to adjust power.
- 6.2 Sol Light Selections in this preview don't change your ChatGPT settings. 6.2 Sol Light, 2 of 6. Use Left and Right arrow keys to adjust power.
- This example shows the Power slider for a ChatGPT Work account with access to
- both GPT-6.2 models. New Work chats start with GPT-6.2 Sol at Light on
- supported consumer plans or Medium in Enterprise workspaces with the model
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Tokenizer
+ Migrate from Agent Builder
+ Migrate from Evals
+ Prebuilt agents Code review agent
+ CI diagnosis agent
+ Security review agent
+ Outcomes
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Managed authorization
+ Plugin analytics
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Get started with ChatGPT
+ Use ChatGPT for work
+ Skydive
+ Dev box
+ Daybreak Red Team Quickstart
+ Training by role
+ Business users
+ Builders
+ Admins
+ Training by product
+ API Platform
+ Building a photorealistic browser game with GPT-6.3 Astra
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ Choose a model and thinking effort in ChatGPT or Codex
+ See the replacement models for GPT-5.6 Sol and
… diff truncated (113 added / 89 removed lines)
```

### openai.codex.plan-usage

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/pricing
- Change: changed
- Prior hash: fb719a26a5252a1de850f2af91ed1b68ec54a1fb06d41f78e872cc54c5b66c2c
- Current hash: 4db116fc5f94cbb59932109633fb27a058650d7aa0ee1711d7ad977d6502bfc2

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Graders
- Fine-tuning Optimization cycle
- Supervised fine-tuning
- Vision fine-tuning
- Direct preference optimization
- Best practices
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Use ChatGPT
- Get started with Work
- ChatGPT Work
- Time awareness and async input for personal agents
- Prompting GPT-Live for languages and regional accents
- ChatGPT Work and Codex are included in your ChatGPT Free, Go, Plus, Pro, Business, Edu, or Enterprise plan
- ChatGPT Work and Codex share pricing, credits, and usage limits.
- GPT-6.1 Sol and GPT-6 Luna
- access on Pro $500
- For model guidance, see GPT-6.1 Sol ,
- GPT-6.2 Sol , and Models .
- usage limits as Plus for most features.
- in Codex or ChatGPT Work.
- GPT-5.6 Sol, Terra, and Luna rates remain unchanged. Credit prices alone don’t determine
- included subscription usage; check your
- usage dashboard for current limits.
- 100 credits
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Tokenizer
+ Migrate from Agent Builder
+ Migrate from Evals
+ Prebuilt agents Code review agent
+ CI diagnosis agent
+ Security review agent
+ Outcomes
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Managed authorization
+ Plugin analytics
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Get started with ChatGPT
+ Use ChatGPT for work
+ Skydive
+ Dev box
+ Daybreak Red Team Quickstart
+ Training by role
+ Business users
+ Builders
+ Admins
+ Training by product
+ API Platform
+ Building a photorealistic browser game with GPT-6.3 Astra
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ Compare ChatGPT and Codex plans, usage limits, credits, and feature availability.
+ If your Plus, Pro, or Business plan shares an allowance between ChatGPT and
… diff truncated (471 added / 190 removed lines)
```

## Volatile noise (ignored)

_None._

## Sources not fetched (not reviewed this run; snapshots unchanged)

- `apify.sdk.javascript.changelog` — http_status: Unexpected HTTP status 404
- `hermes.docs.cli-commands` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
- `hermes.docs.fallback-providers` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
- `hermes.docs.mixture-of-agents` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
