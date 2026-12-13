# Nexus vendor-intelligence review

Generated: 2026-12-13T06:50:18.929Z

Summary: 36 sources reviewed; 32 material; 0 volatile noise; 1 unchanged; 3 not fetched.

## Material changes

### anthropic.claude-code.changelog

- Vendor: Anthropic
- Source: https://code.claude.com/docs/en/changelog
- Change: changed
- Prior hash: 147e9981b145039d4092df560b72b7695f84db30173fe9858597bfbb85b6163a
- Current hash: a9fc23eef7743b469ee0681909da73ded2f9078b49c92d918cfd921071c8e9c2

```diff
- * Changed `--add-dir` directories to register plugin marketplaces only once that directory's own trust dialog has been accepted
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://code.claude.com/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
+ **2.1.346**
+ December 11, 2026
+ * Added `sandbox.allowNewRepositories` for macOS: with it on, sandboxed commands can clone or create git repositories inside your project
+ * Added a warning to `claude plugin uninstall` and `/plugin` when a plugin's saved options or secrets may not have been deleted, with what to do next
+ * Added `OTEL_LOG_SYSTEM_PROMPTS`, which puts custom and appended system prompts on OpenTelemetry trace spans in terminal and SDK sessions; off by default
+ * Added `error.type`, request settings and tool names to OpenTelemetry spans. Failed turns now have the status error, so check dashboards and alerts that count it
+ * Added `cc_entrypoint`, the name of the Claude Code app in use, to `metadata.user_id` in requests through an LLM gateway; `CLAUDE_CODE_ATTRIBUTION_HEADER=0` leaves it out
+ * Self-hosted runner: Added a daily log warning, from 30 days before the environment secret expires, and a metric with its expiry time
+ * Self-hosted runner: Added `claude_code_self_hosted_runner_session_queue_wait_seconds`, how long sessions waited for a runner, to each runner's `/metrics`
+ * Self-hosted runner: Added a log line that says what to do when a session can't start because git has no credentials
+ * \[VSCode] Added support for MCP servers that ask you to open a link, such as a sign-in page, and for their forms in the panel's old look
+ * Changed auto mode to check Claude's edits to scripts that your `PreToolUse` and `PermissionRequest` hooks run
+ * Changed `claude -p` with text or JSON output to exit with status 1, not 0, when a skill or custom command can't build its prompt, such as when its shell command fails
+ * Changed `claude mcp get` to hide secret header and environment values, such as `Authorization` tokens; scripts that read them now get `[REDACTED]`
+ * Changed results of background MCP tools over 50,000 characters to be saved to a file, to use less context; a tool can raise this with `anthropic/maxResultSizeChars`
+ * Changed the sandbox on macOS and Linux to keep Claude Code's own program read-only; if your project installs Claude Code or the Agent SDK, run `npm ci` or update that package outside the sandbox
+ * Changed `OTEL_LOG_TOOL_DETAILS` to also put the names of the tools offered to the model on OpenTelemetry trace spans
+ * Changed `claude plugin validate` to report files in a plugin's `bin/` folder as a note, not a warning, so `--strict` no longer fails on them
+ * Changed Bedrock on AWS GovCloud, where `ANTHROPIC_BEDROCK_BASE_URL` names its host, to show long file writes as they're made; `CLAUDE_CODE_ENABLE_FINE_GRAINED_TOOL_STREAMING=0` turns it off
+ * Linux: Changed (breaking) the sandbox to start your system's `bwrap` and `socat` even if others come first on `PATH`; managed `sandbox.bwrapPath` and `sandbox.socatPath` pick others
+ * \[VSCode] Changed a turn that a window reload interrupts to go on in the mode you sent it in, instead of in Manual
+ * \[VSCode] Changed the usage bars to warn at the same percentages as claude.ai
+ * Improved npm 12 installs: when npm skips Claude Code's install script, the error now gives the command that fixes it, and `claude` exits with status 126
+ * Improved cloud sessions: when your network settings block a site, Claude can now use an allowed official source for the same thing, or ask you to allow the site
+ * macOS: Improved home-folder searches to cause fewer "access data from other apps" prompts: Claude's built-in `rg` now skips `~/Library/Containers` and `~/Library/Group Containers`
+ * Windows: Improved how soon PowerShell commands start on Bedrock, Vertex and Foundry, and with telemetry off; `CLAUDE_CODE_DISABLE_SHELL_HEAD_START=1` turns this off
+ * \[VSCode] Improved how quickly chats open when git is slow to start
+ * Fixed Claude often ignoring your next message after you press Esc on `/compact` or a `!` command, or `/rewind` to a command
+ * Fixed "Summarize from here" in `/rewind` losing part of the conversation when you pick a message that comes before an earlier summary
+ * Fixed long conversations failing with "Prompt is too long" after a large `CLAUDE.md` changes, and summaries being cut off at the end when the model reaches its output limit
+ * Fixed deleting a background session in `claude agents` also deleting a worktree that another session uses, with its uncommitted changes
+ * Fixed cloud and self-hosted sessions sometimes running an old message again after you press Stop, and Stop not ending a `/loop` that sets its own pace
+ * Fixed subagents ending early, without a result, after they start a Monitor, and sometimes losing their task when they're resumed
… diff truncated (1491 added / 1 removed lines)
```

### anthropic.claude-code.legal

- Vendor: Anthropic
- Source: https://code.claude.com/docs/en/legal-and-compliance
- Change: changed
- Prior hash: d932c93b6a564bf3e9bc967627eef920224ee318907921ffe8e217f6dc6962d6
- Current hash: a5373141c34f52750b12046b1686ee0c91a526ad6fcb02aafa2f960cf95848e4

```diff
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://code.claude.com/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
```

### anthropic.platform.access-transparency

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/access-transparency
- Change: changed
- Prior hash: 204227187b4518316d41a9b3fbbd6bcb4dd0abd70ac1246f9327f390ad5f2226
- Current hash: 61faae7f17af98e633ad3162643b26af3e361d3031980e9d8e4b8083159046ce
- Surface: Anthropic API compliance — Access Transparency (api-compliance)
- Surface note: Access Transparency is a human-access audit facility covering specific Anthropic API customer-data surfaces only. It is NOT Claude Max usage telemetry and does not cover the excluded consumer/application surfaces. Changes here classify strictly under the API-compliance surface and must never be reported as Max or consumer usage telemetry.
- Explicitly excludes: Claude Max plan usage telemetry; Claude consumer application (Claude.ai) surfaces; Claude Code local session telemetry; Claude mobile and desktop application usage

```diff
- Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. Anthropic also enables Access Transparency when it [approves your whole organization for customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You can’t turn Access Transparency off in the Claude Console or through the API.
- If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls and doesn’t already have Access Transparency, you don’t need to request it. On Claude Platform, it turns on automatically the first time you start connecting customer-owned storage, attach a customer-managed key, or turn off Anthropic Human Review.
- `anthropic_access` activities appear in your existing Activity Feed under your existing Compliance Access Key; no new endpoint or credentials are required.
- Access Transparency is enabled at the organization level and covers all workspaces. Per-workspace enrollment is not currently available.
- When Anthropic approves your whole organization for [customer-managed encryption keys](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), it also enables Access Transparency for the organization. This happens at approval, before you attach a key. On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You don’t need to request Access Transparency separately. Access Transparency still doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
- On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/settings/security) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
- Access Transparency applies from the time it is enabled for your organization. Content already in your retention window at enablement might also generate events when accessed, but Anthropic does not guarantee coverage for content written before enablement. Treat your enablement date as the start of reliable coverage. There might be a delay of up to 2 hours between enabling Access Transparency and your content being covered.
- <Accordion title="Can I enable Access Transparency for a single workspace?">
- Access Transparency is enabled at the organization level and covers all workspaces.
+ Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. You can’t turn Access Transparency off in the Claude Console or through the API.
+ * **Workspaces without Access Transparency:** If Access Transparency is on for only some of your workspaces, your other workspaces get no records.
+ If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls and doesn’t already have Access Transparency, you don’t need to request it. On Claude Platform or Claude Models on Google Cloud (Anthropic managed), it turns on automatically the first time you start connecting customer-owned storage, attach a customer-managed key, or turn off Anthropic Human Review.
+ On Claude Platform on AWS, it turns on for one workspace at a time, when you turn on Enterprise Frontier Safeguards or attach a key.
+ `anthropic_access` activities appear in your existing Activity Feed under your existing Compliance Access Key; no new endpoint or credentials are required. If the Compliance API is off for your organization, see [Set up the Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api-access#set-up-the-compliance-api) to turn it on and create a key.
+ When Anthropic enables Access Transparency for your organization, it covers all workspaces.
+ When Anthropic approves your whole organization for [customer-managed encryption keys](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), it also enables Access Transparency for the organization. This happens at approval, before you attach a key. On Claude Platform or Claude Models on Google Cloud (Anthropic managed), if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You don’t need to request Access Transparency separately. Access Transparency still doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
+ On Claude Platform on AWS, with access through Enterprise Frontier Safeguards, attaching a key to a workspace turns on Access Transparency for that workspace only.
+ On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/data-controls/compliance) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
+ Access Transparency applies from the time it is enabled for your organization or workspace. Content already in your retention window at enablement might also generate events when accessed, but Anthropic does not guarantee coverage for content written before enablement. Treat your enablement date as the start of reliable coverage. There might be a delay of up to 2 hours between enabling Access Transparency and your content being covered.
```

### anthropic.platform.authentication

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/authentication
- Change: changed
- Prior hash: 7978f68ef204153c1039a3f82fce995662b351af38d8b31950d3348d0b894014
- Current hash: 4b37061f162869b1479a317b7108f9231c96dd21397c4aacc9d07a6e23557f38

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
+ <Tab title="Homebrew (macOS)">
+ ```bash
+ brew install anthropics/tap/ant
+ </Tab>
+ <Tab title="curl (Linux/WSL)">
+ For Linux environments, download the release binary directly.
+ ```bash
+ VERSION=2.19.0
+ OS=$(uname -s | tr '[:upper:]' '[:lower:]')
… diff truncated (98 added / 271 removed lines)
```

### anthropic.platform.data-retention

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- Change: changed
- Prior hash: 769d1a786063a9eaf2204224eeb7db7ec9eee8e55c43dcce90868dc8c891cd75
- Current hash: a49a7ab82d472e659092a4a7b20dd1a089beb144d05b5517da10862e6f4ca7ee

```diff
- Anthropic now offers three data handling arrangements for the Claude API: [legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope), [HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness), and [Enterprise Frontier Safeguards (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview). The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) lists which API features Legacy ZDR and HIPAA readiness cover. For Anthropic’s standard retention policies outside these arrangements, see the [commercial data retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and the [consumer data retention policy](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data).
- Several retention models sit outside the Legacy ZDR and HIPAA arrangements described on this page. Data accessible through the [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) follows its own retention model. The [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) retains data for 6 years. Chat, file, and project content from claude.ai follows your organization’s retention policy set in [claude.ai > Organization settings > Data and privacy](https://claude.ai/admin-settings/data-privacy-controls), unless a user deletes it sooner. [Local session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-local-sessions) come from sessions on users’ machines, in apps such as Cowork and Claude Code. These transcripts are stored for 6 years by default, or for your organization’s custom conversation retention period when a finite one is set (the same claude.ai setting). [Remote session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-remote-sessions) (Cowork in the cloud and Claude Tag) have no default retention period. See [Retention and deletion](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retention-and-deletion). The Compliance API does not capture local sessions for which ZDR is in effect. For organizations with HIPAA readiness enabled, it captures Cowork and Claude Code local sessions only and stores their transcripts for 30 days.
- * **Claude Platform on AWS:** HIPAA readiness is not available on Claude Platform on AWS.
- In the Claude Console, go to the [Data privacy](https://platform.claude.com/settings/data-privacy) page (`platform.claude.com/settings/data-privacy`). Organization admins with the HIPAA management permission see a **HIPAA compliance** card there. If the address opens a different page, the card is on that page. If that page has a dropdown menu at the top and you don’t see the card, select **Organization** from it. If your organization is eligible but you can’t open the page or find the option, ask an organization admin to complete these steps.
- <Step title="Enablement takes effect immediately">
- HIPAA readiness controls are applied to your organization as soon as you accept. Once HIPAA readiness is enabled for your organization, the configuration is permanent and cannot be disabled by an administrator. The API automatically enforces feature restrictions, returning an error for requests that use non-eligible features. See [HIPAA error handling](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-error-handling) for the error and the client-side tool exception.
- In the Claude Console, go to the [Data retention](https://platform.claude.com/settings/privacy) page (`platform.claude.com/settings/privacy`) and select the workspace from the dropdown menu at the top of the page.
- The following tables list which Claude API features are eligible for Legacy ZDR and HIPAA readiness arrangements. They split the features as the [Features overview](https://platform.claude.com/docs/en/build-with-claude/overview) does.
- * **No:** The feature is not eligible. Under HIPAA readiness, the API blocks requests that include a “No” feature and returns a `400` error, unless the feature’s Details column says otherwise. Under Legacy ZDR, the API does **not** block these features; using one is a choice to step outside your Legacy ZDR arrangement for that specific data, and the feature’s own documented retention policy applies. However, in a workspace with [Anthropic Human Review](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) off, such as any workspace on [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview), the Batch API refuses new batches. Anthropic’s Claude Managed Agents service doesn’t run sessions there either. Features marked “No” for Legacy ZDR are typically stateful (they store jobs, files, or container state), which is why they cannot be zero-retention.
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing) | `/v1/messages/batches` | No | No | 29-day retention; async storage required. [Learn more](https://platform.claude.com/docs/en/build-with-claude/batch-processing#data-retention) |
- | [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) | `/v1/messages` | Yes (qualified) | Yes | Your prompts and Claude’s outputs are not stored. Only the JSON schema is cached, for up to 24 hours since last use. This also covers strict tool use (`strict: true` on tools), which uses the same grammar pipeline. [Learn more](https://platform.claude.com/docs/en/build-with-claude/structured-outputs#data-retention) PHI must not be included in JSON schema definitions; see PHI handling guidelines. [Learn more](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#phi-handling-guidelines) |
- | [Web fetch tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool) | `/v1/messages` with `web_fetch` tool | Yes | No | Fetched web content returned in the API response. Dynamic filtering for web fetch is not eligible for ZDR or HIPAA. Website publishers might retain request data (such as fetched URLs and request metadata) according to their own policies. |
- | [Web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool) | `/v1/messages` with `web_search` tool | Yes | Yes | Real-time web search results returned in the API response. Dynamic filtering for web search is not eligible for ZDR or HIPAA. |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Message threads](https://platform.claude.com/docs/en/build-with-claude/message-threads) | `/v1/messages` with `thread` | No | No | A thread’s contents (the conversation, system prompt, and tools) are held in memory, encrypted under a server-managed key, never written to durable storage, and deleted no more than 1 hour after the thread’s last use. Using this feature does not affect your use of other ZDR eligible features. [Learn more](https://platform.claude.com/docs/en/build-with-claude/message-threads#data-retention) |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- | [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview) | `/v1/agents`, `/v1/sessions`, `/v1/environments` | No | No | Not eligible for ZDR, except for self-hosted Managed Agents. Sessions are stateful resources; transcripts persist until you delete them. [Learn more](https://platform.claude.com/docs/en/managed-agents/self-hosted-data-and-access#how-long-data-is-kept) Not eligible for HIPAA. Applies to all Managed Agents sub-features. |
- | Feature | Endpoint | Legacy ZDR eligible | HIPAA eligible | Details |
- Nothing blocks the request. But in a workspace with [Anthropic Human Review](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) off, such as any workspace on [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview), the Batch API refuses new batches. Anthropic’s Claude Managed Agents service doesn’t run sessions there either. Features marked “No” for Legacy ZDR are fundamentally stateful: the Batch API stores your jobs, the Files API stores your files, and code execution runs in persistent containers. Data for these features is retained according to the feature’s documented policy. Using them is a choice to step outside your Legacy ZDR arrangement for that specific data.
- Eligible organizations can enable HIPAA readiness directly in the Claude Console: an organization admin reviews and executes Anthropic’s standard BAA on the [Data privacy](https://platform.claude.com/settings/data-privacy) page (`platform.claude.com/settings/data-privacy`). If you can’t open that page or find the option, ask an organization admin to enable HIPAA readiness for you. For the steps, see [Getting started with HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#getting-started-with-hipaa-readiness). If your organization requires a negotiated BAA, contact the [Anthropic sales team](https://claude.com/contact-sales). If an organization admin can’t enable HIPAA readiness in the Console, see [Get help enabling in the Console](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#get-help-enabling-in-the-console).
- [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed) follows the same data retention policy as the first-party Claude API, and Anthropic is the data processor. ZDR is available there on request. On Claude Models on Google Cloud (Google managed) and Amazon Bedrock, the cloud provider is the data processor; refer to those platforms’ data retention and compliance policies for their equivalent controls.
- Claude Platform on AWS follows the same data retention policy as the first-party Claude API. ZDR is available on request; contact your Anthropic account representative to enable it. HIPAA readiness is not available on Claude Platform on AWS. See [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws) for details.
+ Anthropic now offers three data handling arrangements for the Claude API: [legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope), [HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness), and [Enterprise Frontier Safeguards (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview). The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) lists which API features each arrangement covers. For Anthropic’s standard retention policies outside these arrangements, see the [commercial data retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and the [consumer data retention policy](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data).
+ Several retention models sit outside the Legacy ZDR and HIPAA arrangements described on this page. Data accessible through the [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) follows its own retention model. The [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) retains data for 6 years. Chat, file, and project content from claude.ai follows your organization’s retention policy unless a user deletes it sooner. The policy is set on the [Data and privacy](https://claude.ai/admin-settings/data-privacy-controls) page under **Organization settings** in claude.ai. [Local session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-local-sessions) come from sessions on users’ machines, in apps such as Cowork and Claude Code. These transcripts are stored for 6 years by default. If your organization sets a finite custom conversation retention period (the same claude.ai setting), they’re stored for that period instead. [Remote session transcripts](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-remote-sessions) (Cowork in the cloud and Claude Tag) have no default retention period. See [Retention and deletion](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retention-and-deletion). The Compliance API does not capture local sessions for which ZDR is in effect. For organizations with HIPAA readiness enabled, it captures Cowork and Claude Code local sessions only and stores their transcripts for 30 days.
+ * **Claude Platform on AWS:** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Platform on AWS supports. For requirements and setup, see [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
+ * **Claude Models on Google Cloud (Anthropic managed):** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Models on Google Cloud (Anthropic managed) supports. For requirements and setup, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness).
+ * **[Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) (EFS):**
+ EFS is not a [HIPAA-eligible service](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness) and is not covered under your Business Associate Agreement (BAA). Do not send protected health information (PHI) to a workspace that uses EFS.
+ The self-serve HIPAA configuration isn’t available to an organization with a ZDR arrangement. For how the BAA applies to an organization with ZDR, see the [HIPAA Implementation Guide](https://trust.anthropic.com/resources).
+ For more requirements on cloud platforms, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness) or [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
+ In the Claude Console, go to the [Data privacy](https://platform.claude.com/data-controls/privacy) page (`platform.claude.com/data-controls/privacy`). Organization admins with the HIPAA management permission see a **HIPAA compliance** card there. If the address opens a different page, the card is on that page. If that page has a dropdown menu at the top and you don’t see the card, select **Organization** from it. If your organization is eligible but you can’t open the page or find the option, ask an organization admin to complete these steps.
+ After you enable HIPAA readiness for your organization, the configuration is permanent. An administrator can’t disable it.
+ <Step title="Wait for HIPAA readiness to apply">
+ HIPAA readiness controls can take up to an hour to apply after you accept the agreement. The API automatically enforces feature restrictions, returning an error for requests that use non-eligible features. See [HIPAA error handling](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-error-handling) for the error and the client-side tool exception.
+ In the Claude Console, go to the [Data retention](https://platform.claude.com/data-controls/retention) page (`platform.claude.com/data-controls/retention`) and select the workspace from the dropdown menu at the top of the page.
+ The following tables list which Claude API features are eligible for Legacy ZDR, [Enterprise Frontier Safeguards ZDR (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview), and HIPAA readiness arrangements. They split the features as the [Features overview](https://platform.claude.com/docs/en/build-with-claude/overview) does. For EFS ZDR, the tables cover `api.anthropic.com` only. Under EFS ZDR, “not stored” means not stored by Anthropic: [Sealed Safety Data](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/customer-owned-storage#what-is-stored) goes to your own storage. EFS ZDR applies once your setup takes effect. See [How long changes take](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/faq#how-long-changes-take).
+ * **No:** The feature is not eligible. These rules apply unless the Details column says otherwise:
+ * Under HIPAA readiness, the API blocks requests that include the feature and returns a `400` error.
+ * Under Legacy ZDR and EFS ZDR, don’t rely on the API to block the feature. Any data that the feature handles falls outside your arrangement and follows the feature’s documented retention policy.
+ ZDR eligibility is not the same as coverage under your BAA. For example, the web fetch tool is marked “Yes” for ZDR and “No” for HIPAA, and the [HIPAA Implementation Guide](https://trust.anthropic.com/resources) marks it as not covered. A ZDR arrangement doesn’t block such a feature, so a request that succeeds isn’t proof of coverage. Before you send PHI through a feature, check the guide, not only these tables, for what your BAA covers.
+ | Feature | Endpoint | ZDR eligible (Legacy and EFS) | HIPAA eligible | Details |
+ | [Batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing) | `/v1/messages/batches` | No | No | 29-day retention; async storage required. [Learn more](https://platform.claude.com/docs/en/build-with-claude/batch-processing#data-retention) Under EFS ZDR or with Anthropic Human Review off, the Batch API refuses new batches. [Learn more](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) |
+ | [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) | `/v1/messages` | Yes (qualified) | Yes | Your prompts and Claude’s outputs are not stored. Only the JSON schema is cached, for up to 24 hours since last use. This also covers strict tool use (`strict: true` on tools), which uses the same grammar pipeline. [Learn more](https://platform.claude.com/docs/en/build-with-claude/structured-outputs#data-retention) Under EFS ZDR, a customer-managed key turns off structured outputs with Covered Models. [Learn more](https://platform.claude.com/docs/en/manage-claude/cmek-coverage-claude-platform#turned-off-or-changed) PHI must not be included in JSON schema definitions; see PHI handling guidelines. [Learn more](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#phi-handling-guidelines) |
+ | [Web fetch tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool) | `/v1/messages` with `web_fetch` tool | Yes | No | `web_fetch_20260209` and later versions are not eligible for Legacy ZDR or EFS ZDR by default because they use dynamic filtering. To turn off dynamic filtering, set `"allowed_callers": ["direct"]` on the tool. Fetched web content returned in the API response. Website publishers might retain request data (such as fetched URLs and request metadata) according to their own policies. [Learn more](https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools#zdr-and-allowed-callers) |
+ | ↳ [Dynamic filtering](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool#dynamic-filtering) | `/v1/messages` with `web_fetch_20260209` or later | No | No | Relies on code execution. [Learn more](https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool#data-retention) |
+ | [Web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool) | `/v1/messages` with `web_search` tool | Yes | Yes | `web_search_20260209` and later versions are not eligible for Legacy ZDR, EFS ZDR, or HIPAA readiness by default because they use dynamic filtering. To turn off dynamic filtering, set `"allowed_callers": ["direct"]` on the tool. Real-time web search results returned in the API response. [Learn more](https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools#zdr-and-allowed-callers) |
+ | ↳ [Dynamic filtering](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool#dynamic-filtering) | `/v1/messages` with `web_search_20260209` or later | No | No | Relies on code execution. [Learn more](https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool#data-retention) |
+ | Feature | Endpoint | ZDR eligible (Legacy and EFS) | HIPAA eligible | Details |
+ | [Async tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools) | `/v1/messages` with the wait tool or `status: "running"` tool results | Yes | No | Without a message thread, async tools add no storage of their own. On a message thread, which isn’t ZDR eligible, the thread’s own retention applies to the whole conversation, running calls included. |
+ | [Message threads](https://platform.claude.com/docs/en/build-with-claude/message-threads) | `/v1/messages` with `thread` | No | No | A thread’s contents (the conversation, system prompt, and tools) are held in memory, encrypted under a server-managed key, never written to durable storage, and deleted no more than 1 hour after the thread’s last use. Using this feature does not affect your use of other ZDR eligible features. [Learn more](https://platform.claude.com/docs/en/build-with-claude/message-threads#data-retention) Under Legacy ZDR and EFS ZDR, the API blocks some requests that include `thread` and returns a `400` `thread_unsupported_request` error. Send the full conversation without `thread` instead. |
+ | Feature | Endpoint | ZDR eligible (Legacy and EFS) | HIPAA eligible | Details |
+ | [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview) | `/v1/agents`, `/v1/sessions`, `/v1/environments` | No | No | Not eligible for ZDR, except for self-hosted Managed Agents under Legacy ZDR. Sessions are stateful resources; transcripts persist until you delete them. [Learn more](https://platform.claude.com/docs/en/managed-agents/self-hosted-data-and-access#how-long-data-is-kept) Under EFS ZDR or with Anthropic Human Review off, Anthropic’s Claude Managed Agents service doesn’t run sessions. [Learn more](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/human-review-and-access-transparency#turn-off-anthropic-human-review) Not eligible for HIPAA. Applies to all Managed Agents sub-features. |
+ | Feature | Endpoint | ZDR eligible (Legacy and EFS) | HIPAA eligible | Details |
+ Nothing blocks the request unless the [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) says otherwise. Features marked “No” for Legacy ZDR are fundamentally stateful: the Batch API stores your jobs, the Files API stores your files, and code execution runs in persistent containers. Data for these features is retained according to the feature’s documented policy. Using them is a choice to step outside your Legacy ZDR arrangement for that specific data.
+ Eligible organizations can enable HIPAA readiness directly in the Claude Console: an organization admin reviews and executes Anthropic’s standard BAA on the [Data privacy](https://platform.claude.com/data-controls/privacy) page (`platform.claude.com/data-controls/privacy`). If you can’t open that page or find the option, ask an organization admin to enable HIPAA readiness for you. For the steps, see [Getting started with HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#getting-started-with-hipaa-readiness). If your organization requires a negotiated BAA, contact the [Anthropic sales team](https://claude.com/contact-sales). If an organization admin can’t enable HIPAA readiness in the Console, see [Get help enabling in the Console](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#get-help-enabling-in-the-console).
+ It depends on who the data processor is:
+ * **[Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed):** Anthropic is the data processor, and the data retention policy is the same as for the first-party Claude API. ZDR is available on request. HIPAA readiness is also available. For its requirements, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness).
+ * **Claude Models on Google Cloud (Google managed) and Amazon Bedrock:** The cloud provider is the data processor. Refer to those platforms’ data retention and compliance policies for their equivalent controls.
+ Claude Platform on AWS follows the same data retention policy as the first-party Claude API. ZDR is available on request; contact your Anthropic account representative to enable it. HIPAA readiness is also available. For its requirements, see [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
```

### anthropic.platform.release-notes

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/release-notes/overview
- Change: changed
- Prior hash: b615a23c77302aeaab282196f3d1ce742c481b9831fdc449af7711c1509f6aa6
- Current hash: e7dfdd6bbf6884706f22f93ec454d17ff2b6ee3749c621ff81db73e35d5da78d

```diff
- * We’ve launched **Claude Fable 5.2** (`claude-fable-5-2`), built for demanding reasoning and long-horizon agentic work. **Claude Mythos 5.2** (`claude-mythos-5-2`) offers the same capabilities only to organizations verified through Anthropic’s verification programs, such as the [Cyber Verification Program](https://support.claude.com/en/articles/14604842). Both models have a [1M token context window](https://platform.claude.com/docs/en/build-with-claude/context-windows), 128k max output tokens, and always-on [adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking). They cost $8 USD per MTok of input and $40 USD per MTok of output (Claude Fable 5.1 and Claude Mythos 5.1 cost $10 USD per MTok of input and $50 USD per MTok of output). Claude Fable 5.2 is available on the Claude API, [Amazon Bedrock (`bedrock-runtime`)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws), [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed), [Claude Models on Google Cloud (Google managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/google-managed), and [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry). See [What’s new in Claude Fable 5.2](https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2) for API changes and migration guidance. For model-specific prompting patterns, see [Prompting Claude Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2).
- * Claude Fable 5.2 and Claude Mythos 5.2 enforce the [prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#prefix-check) for every account, whatever its age. Claude Fable 5.1 returns the error by default on accounts created on or after August 31, 2026 (see [When `prefix_mismatch_behavior` is unset](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#enforcement)). If your code edits the `system` prompt, `tools`, or an earlier message and then sends back a Claude Fable 5.2 or Claude Mythos 5.2 thinking block from a later turn, the request returns a 400 error. Before you switch, [check whether your code edits the prefix](https://platform.claude.com/docs/en/models/fable-5-2/migration-guide#fable-5-2-preserved-thinking).
- * Claude Fable 5.2 and Claude Mythos 5.2 read other models’ thinking blocks on the Claude API and Claude Models on Google Cloud (Google managed). So on those platforms, a conversation that moves onto either model keeps its reasoning. The other models include Claude Opus 5.5, Claude Sonnet 5.5, and Claude Haiku 5.5.
- * No other model reads thinking blocks from Claude Fable 5.2 or Claude Mythos 5.2. When a conversation moves from either one to a model outside this pair, the API drops those blocks. That includes a move to Claude Opus 5.5 or Claude Fable 5.1. The request still succeeds. See [Switching models mid-conversation](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#switching-models).
- * Claude Fable 5.2 and Claude Mythos 5.2 support computer use through the `computer_toolset_20260801` toolset. A request that declares the earlier `computer_20251124` tool returns a 400 error on every platform except Amazon Bedrock, where the earlier tool still works. See [Migrate from `computer_20251124`](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#migrate-from-computer-20251124).
- * With the [advisor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool), which is in beta, a Claude Fable 5.2 or Claude Mythos 5.2 executor accepts only Claude Fable 5.2 or Claude Mythos 5.2 as its advisor. Any other advisor returns a 400 error, so set the advisor’s `model` to one of these two models when you move an executor to them. Every executor model accepts Claude Fable 5.2 as its advisor. See [Model compatibility](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool#model-compatibility).
- * Both models require 30-day data retention, like Claude Fable 5.1 and Claude Mythos 5.1. They aren’t available under zero data retention unless expressly authorized by Anthropic. See [Model-specific data retention requirements](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements).
- * Thinking blocks that Claude Fable 5.2 and Claude Mythos 5.2 produce work only in the account that produced them, or in an account linked to it. See [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#account-bound-thinking).
- * With the `thinking-binding-controls-2026-08-01` beta header, the `input_transformations` response field gains a second entry type, `thinking_mismatch_allowed`. It names a thinking block that failed the prefix check on a request where the API doesn’t enforce that check: on Claude Fable 5.1, for example, a request from an account created before August 31, 2026, with `prefix_mismatch_behavior` unset. The block still reaches the model unchanged. Log these entries to find history edits in production traffic before you opt into enforcement. See [Set the mismatch behavior and read `input_transformations`](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#preserved-thinking-controls).
- * Thinking blocks produced by Claude Fable 5.1 and Claude Mythos 5.1 are preserved only for the model that produced them or a newer one: earlier models can’t read them, and the API drops one replayed to an earlier model. Claude Fable 5.1 accepts thinking blocks from Claude Opus 5, Claude Fable 5, Claude Mythos 5, and earlier Claude models. On Claude Fable 5.1, the API also [checks that nothing before a block has changed](https://platform.claude.com/docs/en/build-with-claude/thinking#preserved-in-conversation): for new accounts created on or after August 31, 2026, replaying one after the `system` prompt, `tools`, or an earlier message changed returns a 400 error. With the `thinking-binding-controls-2026-08-01` beta header, dropped blocks are reported in an `input_transformations` response field, and `thinking.block_binding.prefix_mismatch_behavior` chooses between rejecting and dropping blocks whose history changed. See [Preserved thinking](https://platform.claude.com/docs/en/build-with-claude/thinking#preserved-thinking).
- * You can now create **personal keys** and **service account keys** in the Claude Console. They act as you or as a [service account](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts), with the same permissions, and stop working when the linked account is removed from an organization. This lets organization admins more easily track usage for each account, and ensure key usage is legitimate. These API keys can be scoped to a specific workspace or [work on admin endpoints and across any workspace](https://platform.claude.com/docs/en/manage-claude/authentication#select-a-workspace) the account has access to. Workspace API keys remain supported as a legacy option. See [API keys in Authentication](https://platform.claude.com/docs/en/manage-claude/authentication#api-keys) for more information.
- * We’ve added the `anthropic-workspace-id` response header to the Claude API. It carries the `wrkspc_`-prefixed ID of the workspace that the request’s API key or access token resolved to, including your organization’s Default Workspace. See [Identify the workspace behind an API response](https://platform.claude.com/docs/en/manage-claude/workspaces#identify-the-workspace-behind-an-api-response).
- * You can now set an expiration when you create an API key or an Admin API key in the [Claude Console](https://platform.claude.com/settings/keys). Choose a preset, a custom duration, or **Never**. For keys with a lifetime of at least 7 days, Anthropic emails the creator before expiration. Existing keys are unaffected. The Admin API reports each key’s expiration in the [`expires_at`](https://platform.claude.com/docs/en/api/beta/organization/api_keys/list) field. See [Key expiration in Authentication](https://platform.claude.com/docs/en/manage-claude/authentication#key-expiration).
- * We’ve added two new **Last used at** and **Cost** columns and the ability to sort by any column on the [API keys](https://console.anthropic.com/settings/keys) page of the [Developer Console](https://console.anthropic.com).
+ ### December 11, 2026
+ * The [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) can delete projects in the new projects experience and their files. Deleting such a project also deletes its remote sessions, which can affect chats that continue in them. Export what you must keep first. See [Delete a project or file in the new projects experience](https://platform.claude.com/docs/en/manage-claude/compliance-content-data#delete-a-project-or-file-in-the-new-projects-experience).
+ ### December 10, 2026
+ * You can now use the Admin API to manage the project tags that classify your Claude Enterprise organization’s usage and cost. List your tag keys, add values to a tag key’s list, and set the tags on claude.ai projects from your own systems. The Admin API for project tags is in beta. See [Classify Claude Enterprise usage and cost with project tags](https://platform.claude.com/docs/en/manage-claude/project-tags).
+ * The API emits [`anthropic.messages.create`](https://platform.claude.com/docs/en/api/opentelemetry/spans#anthropic-messages-create-in-a-message-batch) spans for the requests in a [Message Batch](https://platform.claude.com/docs/en/build-with-claude/batch-processing) when it processes them. A large batch can send many spans. With Full content, these spans include the requests’ prompts and replies. To turn off these spans for a batch, send its create request with a `traceparent` header with the sampled flag off.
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
+ ### December 8, 2026
+ * [Centralized Management](https://support.claude.com/en/articles/18232924-get-started-with-centralized-management) is out of beta. Once your parent organization is enrolled and includes a Claude Enterprise organization, you can create Admin API keys at admin.claude.com that work across all its organizations. New Admin API keys from claude.ai and the Claude Console cover one organization. Existing keys keep their access. See [Keys under Centralized Management](https://platform.claude.com/docs/en/manage-claude/admin-api-keys#keys-under-centralized-management).
+ * Compliance API keys restricted to one organization can read more of the [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed). They return sign-ins, sign-outs, and changes to the parent organization’s security settings. The change reaches parent organizations gradually. Keys for the parent organization return the same activities as before. A page can hold fewer than `limit` activities, so keep paging until `has_more` is `false`. See [Activities copied to each organization](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed#activities-copied-to-each-organization).
+ * We’ve launched [workload authorization grants](https://platform.claude.com/docs/en/managed-agents/workload-authorization-grants) in beta for Claude Managed Agents on the Claude API, as part of agent identity. An agent can call an OAuth-protected MCP server as itself, with no secret for you to store. To use them, [request access](https://claude.com/form/workload-authorization-grants).
+ ### December 4, 2026
+ * [File checks](https://platform.claude.com/docs/en/manage-claude/inference-hooks-file-checks) for Inference hooks are in beta for Claude Enterprise organizations. Your AI security server can allow or deny some files that members upload on claude.ai before they’re stored.
+ ### December 3, 2026
+ * The Compliance API’s [remote session list](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#retrieve-remote-sessions) can now return only the sessions with activity since a given time: use `order_by=updated_at` with `updated_at.gte` or `updated_at.gt`. See [Poll for sessions with new activity](https://platform.claude.com/docs/en/manage-claude/compliance-sessions#poll-for-sessions-with-new-activity).
+ * We’ve launched the [Terraform provider](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform) in beta, so you can manage Claude Platform resources as code. It manages organization resources, such as workspaces, service accounts, Workload Identity Federation issuers, and federation rules. It also manages Claude Managed Agents resources, such as agents, environments, vaults, and skills. On [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform/authentication#claude-models-on-google-cloud-anthropic-managed) and [Claude Platform on AWS](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform/authentication#claude-platform-on-aws), you can manage [many of these resources](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform/behavior#resources-on-each-cloud-platform). On [Claude Managed Agents on Amazon Bedrock](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/terraform/authentication#claude-managed-agents-on-amazon-bedrock), you can manage agents, memory stores, and memories. Install it from the Terraform Registry with the source address `anthropics/anthropic`.
+ ### December 1, 2026
+ * We’ve launched [Claude Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview) in beta on Amazon Bedrock. AWS operates it and bills your usage, and AWS IAM controls access. See [Claude Managed Agents for Amazon Bedrock](https://platform.claude.com/docs/en/managed-agents/amazon-bedrock).
+ ### November 30, 2026
+ * The [Claude Enterprise Analytics API](https://platform.claude.com/docs/en/manage-claude/analytics-api) now reports daily usage of the new projects experience, in beta for Claude Enterprise organizations, at `GET /v1/organizations/analytics/projects`. The classic project usage endpoint reports classic projects only. See [How metrics are defined](https://platform.claude.com/docs/en/manage-claude/analytics-api#how-metrics-are-defined).
+ * We’ve retired the Claude Sonnet 4.5 model (`claude-sonnet-4-5-20250929` and `claude-sonnet-4-5`) on the Claude API. All requests to this model on the Claude API will now return an error. We recommend upgrading to Claude Sonnet 5.5. See [Migrating from Claude Sonnet 4.5 or earlier](https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide#migrating-from-sonnet-45). To check which dates apply on other platforms, see [Model deprecations](https://platform.claude.com/docs/en/about-claude/model-deprecations).
+ * The [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) now covers the new projects experience, in beta for Claude Enterprise organizations. The project endpoints return these projects with `is_coordinated` set to `true` and IDs that start with `chan_`, and the remote session endpoints return their sessions. A new `project_ids[]` filter on the remote session list returns the sessions of the projects that you name, and takes only these projects’ IDs. See [The new projects experience](https://platform.claude.com/docs/en/manage-claude/compliance-content-data#the-new-projects-experience).
+ * We’ve removed [fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode) for Claude Opus 4.8. Requests to `claude-opus-4-8` with `speed: "fast"` now return an error. Claude Opus 4.8 itself remains available. To stay on it, remove `speed` from your requests to that model. To continue using fast mode, migrate to Claude Opus 5.5 and keep `speed: "fast"`. See [Migrating to Claude Opus 5.5 from Claude Opus 4.8](https://platform.claude.com/docs/en/models/opus-5-5/migration-guide#migrating-from-claude-opus-4-8) and [Availability of fast mode](https://platform.claude.com/docs/en/build-with-claude/fast-mode#feature-availability).
+ * In Claude Managed Agents, update each agent that sets `speed: "fast"` on Claude Opus 4.8 (see [Update semantics](https://platform.claude.com/docs/en/managed-agents/agent-setup#update-semantics)). To stay on that model, send a `model` object that leaves out `speed` and repeats the settings that you want to keep. The update creates a new agent version. To use that version, make the same changes as in [When a model is retired](https://platform.claude.com/docs/en/managed-agents/migration#when-a-model-is-retired).
+ * If your fast mode requests can fall back to Claude Opus 4.8, check that model’s fallback entry. [Fallback for fast mode requests](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback#falling-back-from-fast-mode) says what to set for `speed` with server-side fallback and with the SDK middleware.
+ ### November 13, 2026
+ * The Compliance API [Activity Feed](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed) no longer records activities that belong to a member’s account for every member. It records them only when the member’s email address is on a domain that your parent organization has verified. These activities include sign-outs, account deletions, and sign-ins by email link or social login. Activities recorded before this change stay in the feed, and SSO sign-ins are recorded as before. To record these activities for members on other domains, verify those domains. See [Activities that belong to an account](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed#activities-that-belong-to-an-account) for the full list and for how verifying a domain can affect SSO.
+ * We’ve launched **Claude Fable 5.2** (`claude-fable-5-2`) and **Claude Mythos 5.2** (`claude-mythos-5-2`), built for demanding reasoning and long-horizon agentic work. Claude Mythos 5.2 is available only to organizations verified through Anthropic’s verification programs, such as the [Cyber Verification Program](https://support.claude.com/en/articles/14604842). Both cost $8 USD per MTok of input and $40 USD per MTok of output. Claude Fable 5.2 is available on the Claude API, [Amazon Bedrock (`bedrock-runtime`)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws), [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed), [Claude Models on Google Cloud (Google managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/google-managed), and [Claude in Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry). See [What’s new in Claude Fable 5.2](https://platform.claude.com/docs/en/models/fable-5-2/whats-new-fable-5-2), the [Claude Fable 5.2 and Claude Mythos 5.2 migration guide](https://platform.claude.com/docs/en/models/fable-5-2/migration-guide), and [Prompting Claude Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2).
+ * Four changes from Claude Fable 5.1 can break code on these models. With `prefix_mismatch_behavior` unset, a request that fails the [prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#outcomes) gets a 400 error on every account. Before you switch, [check whether your code changes `system`, `tools`, or earlier messages](https://platform.claude.com/docs/en/models/fable-5-2/migration-guide#fable-5-2-preserved-thinking). No other model reads their thinking blocks, so the API [drops those blocks on a switch](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#switching-models), with no error. The earlier `computer_20251124` tool returns a 400 error everywhere except Amazon Bedrock, so [move to the computer use toolset](https://platform.claude.com/docs/en/agents-and-tools/tool-use/computer-use-tool#migrate-from-computer-20251124). As [advisor tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/advisor-tool#model-compatibility) executors, they accept only Claude Fable 5.2 or Claude Mythos 5.2 as the advisor, and any other advisor returns a 400 error.
+ * Thinking blocks from both models [work only in the account that produced them](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking#account-bound-thinking) or in an account linked to it. Both models require [30-day data retention](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#model-specific-data-retention-requirements) and aren’t available under zero data retention unless expressly authorized by Anthropic.
+ * The [Compliance API](https://platform.claude.com/docs/en/manage-claude/compliance-api) Activity Feed now records a `system_actor` on memory activities from Anthropic’s bulk migration off the [legacy memory experience](https://support.claude.com/en/articles/11817273). The actor’s `service` is `memory-migration`. These memory activities used to have a `user_actor` for the user who owns the memory. The change did not relabel activities that were already recorded. See [Understand the Activity object](https://platform.claude.com/docs/en/manage-claude/compliance-activity-feed#understand-the-activity-object).
```

### anthropic.platform.token-counting

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/build-with-claude/token-counting
- Change: changed
- Prior hash: 04bfd2b8be302420a0484135758a1af75664424e1bd97f22d8523393136368e7
- Current hash: f5f335f67b69b17916145f12c5045555bf1fface6aa6055265bfa31b5cadff6a

```diff
- - claude-sonnet-4-5-20250929
- Amazon Bedrock (bedrock-runtime): stable
- All [active models](https://platform.claude.com/docs/en/models/overview) support token counting.
- #!/bin/sh
- import anthropic
- Token counting is available on every model and eligible for zero data retention and HIPAA readiness.
- | Status | Models |
- | Available | [All models](https://platform.claude.com/docs/en/models/overview) |
+ Amazon Bedrock (bedrock-runtime):
+ availability: stable
+ note: Through Amazon Bedrock's `CountTokens` API.
+ All [active models](https://platform.claude.com/docs/en/models/overview) support token counting on the Claude API. For cloud platforms, see [Availability of token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting#feature-availability).
+ # ...
+ Token counting is available on select models and eligible for zero data retention and HIPAA readiness.
+ | Status | Cloud platforms | Models |
+ | Available | Claude API, [Amazon Bedrock](https://platform.claude.com/docs/en/build-with-claude/claude-in-amazon-bedrock), [Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws), [Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed), [Claude Models on Google Cloud (Google managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/google-managed), [Microsoft Foundry](https://platform.claude.com/docs/en/build-with-claude/claude-in-microsoft-foundry) | [All models](https://platform.claude.com/docs/en/models/overview) |
+ | Available<sup>1</sup> | [Amazon Bedrock (bedrock-runtime)](https://platform.claude.com/docs/en/build-with-claude/claude-on-amazon-bedrock-legacy) | [Claude Haiku 4.5](https://platform.claude.com/docs/en/models/haiku-4-5/overview), [Claude Opus 4.6](https://platform.claude.com/docs/en/models/opus-4-6/overview), [Claude Sonnet 4.6](https://platform.claude.com/docs/en/models/sonnet-4-6/overview), [Claude Opus 4.5](https://platform.claude.com/docs/en/models/opus-4-5/overview) |
+ 1. Through Amazon Bedrock’s `CountTokens` API.
```

### apify.api.v2

- Vendor: Apify
- Source: https://docs.apify.com/api/v2
- Change: changed
- Prior hash: 18654a81371504c2fc7b5845a37b5084a1308df458eaa0f06a907d1b03cf5c72
- Current hash: 75e42b18fc96ccf6c4c9eb9bb1e7c653439abbf702255049828a6e9faef8b8f8

```diff
- Version: v2-2026-11-18T151559Z
- **You can create an API token on the [Integrations](https://console.apify.com/settings/integrations) page in the Apify Console.** The Console shows the token only once, right after you create or rotate it, so copy it and store it somewhere safe. For details, see [API token](https://docs.apify.com/integrations/api#api-token).
- AI agents can authenticate and pay for Actor runs without an Apify account using agentic payments. Instead of an API token, the request carries a payment credential that both authorizes and pays for the call. Apify supports the [x402 protocol](https://docs.apify.com/platform/integrations/x402) (`PAYMENT-SIGNATURE` header) and [Skyfire](https://docs.apify.com/platform/integrations/skyfire) (`skyfire-pay-id` header).
- Agents can also pay once with x402 or the [Machine Payments Protocol (MPP)](https://docs.apify.com/integrations/mpp) and receive a temporary API token with a fixed spend cap from the Apify Agent General Interface (AGI) at [https://agi.apify.com](https://agi.apify.com). Use that token as a regular `Bearer` token.
- If you're using Node.js, the best way to run an Actor is using the `Apify.call()` method from the [Apify SDK](https://sdk.apify.com/docs/api/apify#apifycallactid-input-options). It runs the Actor using the account you are currently logged into (determined by the [secret API token](https://console.apify.com/account#/integrations)). The result is an [Actor run object](https://sdk.apify.com/docs/typedefs/actor-run) and its output (if any).
+ Version: v2-2026-12-11T143942Z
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
- Current hash: 54c508fe28cd26db0441510ef578845c632d99d995e5827ad7457f5bffb42277

```diff
+ ### [1.15.0](https://github.com/apify/apify-cli/releases/tag/v1.15.0) (2026-12-10)[](#1150-2026-12-10)
+ * **feedback:** Add apify feedback command ([#1645](https://github.com/apify/apify-cli/pull/1645)) ([f92a877](https://github.com/apify/apify-cli/commit/f92a877b2c8db06c96d7d3d938a28358c7c37676)) by [@patrikbraborec](https://github.com/patrikbraborec)
+ * **pull:** Reject Git metadata paths in pulled Actor files ([#1639](https://github.com/apify/apify-cli/pull/1639)) ([22f43fa](https://github.com/apify/apify-cli/commit/22f43faa62ab955d6481806ea07e7fc1bd753170)) by [@l2ysho](https://github.com/l2ysho)
+ * Read and write local Actor storage in the default folders by removing memory-storage ([#1673](https://github.com/apify/apify-cli/pull/1673)) ([d01bf3d](https://github.com/apify/apify-cli/commit/d01bf3d16033fccdb8d9923e465c993b6d711651)) by [@ligockym](https://github.com/ligockym), closes [#1668](https://github.com/apify/apify-cli/issues/1668)
+ * Write CLI state files atomically ([#1667](https://github.com/apify/apify-cli/pull/1667)) ([fb043a5](https://github.com/apify/apify-cli/commit/fb043a512efb947da3e338fe66b9e8e73d09800a)) by [@ligockym](https://github.com/ligockym)
+ * **push:** Keep Apify Console env vars when environmentVariables is empty ([#1595](https://github.com/apify/apify-cli/pull/1595)) ([3311c9b](https://github.com/apify/apify-cli/commit/3311c9b24c6b66fb0c43ac2a239865a148fe8e47)) by [@kuntal1461](https://github.com/kuntal1461), closes [#1566](https://github.com/apify/apify-cli/issues/1566)
+ * Keep SDK 4 layout when the store only holds the CLI-written INPUT ([#1677](https://github.com/apify/apify-cli/pull/1677)) ([78efdac](https://github.com/apify/apify-cli/commit/78efdac0b7fd7239c74d2645befe673c6c3e198e)) by [@ligockym](https://github.com/ligockym)
+ #### 🚀 Features[](#-features-20)
+ #### 🐛 Bug Fixes[](#-bug-fixes-27)
```

### apify.integrations.mcp

- Vendor: Apify
- Source: https://docs.apify.com/mcp
- Change: changed
- Prior hash: 8b6767ed8b9bf38984fc9d638342c003223c30cbf861d7ae2bff5bda8eb6f597
- Current hash: 696d8ed17b9778d0a160ce2f4c5b7c4ec196879142270609081c985294ef3872

```diff
- To connect a coding agent such as Claude Code, Cursor, GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
- * *Apify API token* (optional) - Only needed for the local stdio server or the Bearer token option. The recommended remote connection signs you in with OAuth instead. [Create an API token](https://docs.apify.com/integrations/api.md#create-api-token) in Apify Console.
- Structured output schemas
- The hosted Apify MCP server at `https://mcp.apify.com` supports *output schema inference* for structured Actor results. Actor tools automatically include inferred output schemas with field-level type information. This helps AI agents understand the expected result structure before calling an Actor. The local stdio server does not support this feature.
- Replace `<APIFY_TOKEN>` with your [Apify API token](https://docs.apify.com/integrations/api.md#create-api-token).
- | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input and output schema, README (summary when available, full otherwise), and pricing |
- * *Check your API token*: Verify that your Apify API token is correct. Apify Console doesn't show the value of an existing token, so if you're unsure, [rotate it](https://docs.apify.com/integrations/api.md#rotation) or [create a new one](https://docs.apify.com/integrations/api.md#create-api-token). Without a valid token, the server cannot start Actor runs.
+ To connect a coding agent such as Claude Code, Grok Build (formerly Cursor), GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
+ * *Apify API token* (optional) - Only needed for the local stdio server or the Bearer token option. The recommended remote connection signs you in with OAuth instead. [Create an API token](https://docs.apify.com/account/api-tokens.md#create-api-token) in Apify Console.
+ Replace `<APIFY_TOKEN>` with your [Apify API token](https://docs.apify.com/account/api-tokens.md#create-api-token).
+ | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input schema, README (summary when available, full otherwise), and pricing. Returns the output schema on request |
+ ## Actor output schemas
+ The MCP server tells your AI what an Actor returns before the Actor runs. The output schema is the `fields` definition from the [dataset schema](https://docs.apify.com/storage/dataset-schema.md) that the Actor declares for its default dataset. The server never derives a schema from the results of past runs, so an Actor that declares no `fields` has no output schema.
+ The output schema is available in two places, on both the hosted server and the local stdio server:
+ * `fetch-actor-details` returns the declared schema as JSON Schema, with field descriptions and examples, when you set `outputSchema` to `true` in the `output` parameter. The tool leaves it out by default.
+ * Each Actor tool, such as `apify--instagram-scraper`, lists the declared field names and types in its `outputSchema`, under `storages.datasets.default.itemsSchema`. Descriptions and examples are left out to keep the tool list small.
+ The result of an Actor tool call doesn't repeat the schema. It returns the dataset ID, which is all `get-dataset-items` needs to read the results. When the platform reports them, it also returns `fields`, the list of fields the run produced, which you can use to select columns.
+ `fetch-actor-details` returns a declared schema of up to 64 KB in full. For a larger schema, it returns field names and types only and says so in the response. If the field names and types are larger than 64 KB as well, it returns no schema, and the Actor tool lists no fields in its `outputSchema`.
+ For an Actor with [multiple datasets](https://docs.apify.com/storage/dataset-schema/multiple-datasets.md), the output schema describes the `default` dataset only.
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

### apify.sdk.javascript.changelog

- Vendor: Apify
- Source: https://docs.apify.com/sdk/js/reference/changelog
- Change: changed
- Prior hash: 0a481d6a9b075eb0669655ce3a9ddc8ef5b132f6afd939aa0e087882e50ec72b
- Current hash: 322b0ced1fc59fe5a4e388b981954c0335ef02327f6acb398f2c19feedf7ad18

```diff
- See [the Got Scraping guide](https://crawlee.dev/docs/guides/got-scraping).
+ ## [4.0.0](https://github.com/apify/apify-sdk-js/releases/tag/v4.0.0) (2026-12-03)[](#400-2026-12-03)
+ * Export ApifyStorageClient (+ fix v4 e2e storage reads) (#633) ([be86ac9](https://github.com/apify/apify-sdk-js/commit/be86ac9c71926aee50815815fe550e8d0a7adb25)) by [@B4nan](https://github.com/B4nan)
+ * Resolve storage aliases natively in the Apify storage backend ([3f32509](https://github.com/apify/apify-sdk-js/commit/3f32509aa311f3cc4ee442c3a959f41c5e714361)) by [@B4nan](https://github.com/B4nan)
+ * Single and shared request queue access modes ([b2b4df6](https://github.com/apify/apify-sdk-js/commit/b2b4df61ee3619dd4957843e156fad6f1f5cfff5)) by [@B4nan](https://github.com/B4nan)
+ * Helper turning `globs`/`pseudoUrls` inputs into a `transformRequestFunction` (#689) ([fcb7c31](https://github.com/apify/apify-sdk-js/commit/fcb7c31f6e605d4cb8db3769c5e9ddb35add2258)) by [@barjin](https://github.com/barjin)
+ * Add default storage id configuration options (#731) ([2037b8b](https://github.com/apify/apify-sdk-js/commit/2037b8bf41035d61cae50af3216fbe90594befa5)) by [@janbuchar](https://github.com/janbuchar)
+ * \[**breaking**] Make `Actor.getInput()` throw `ActorInputError` when there is no input (#746) ([cd433fd](https://github.com/apify/apify-sdk-js/commit/cd433fd5b2c96067f908cc04dd00f1d200a0ac6b)) by [@vladfrangu](https://github.com/vladfrangu)
+ * \[**breaking**] Do not attempt to maintain single-node forefront-ordering in shared RQ mode ([#766](https://github.com/apify/apify-sdk-js/pull/766)) ([cd371b0](https://github.com/apify/apify-sdk-js/commit/cd371b06ae1e4bb47ce11eee8189eea4bdc7756e)) by [@janbuchar](https://github.com/janbuchar), closes [#747](https://github.com/apify/apify-sdk-js/issues/747)
+ * Add `Actor.startTask` to start task without waiting for it to finish ([#775](https://github.com/apify/apify-sdk-js/pull/775)) ([8ad518a](https://github.com/apify/apify-sdk-js/commit/8ad518a6c02aaa97563f6d6716057f687674e378)) by [@vdusek](https://github.com/vdusek), closes [#764](https://github.com/apify/apify-sdk-js/issues/764)
+ * Add `Actor.resurrect()` ([#769](https://github.com/apify/apify-sdk-js/pull/769)) ([2746985](https://github.com/apify/apify-sdk-js/commit/274698563c8c843296e8d74a355507c6a7c071cd)) by [@barjin](https://github.com/barjin), closes [#765](https://github.com/apify/apify-sdk-js/issues/765)
+ * Support named child runs that survive migration and resurrection ([#759](https://github.com/apify/apify-sdk-js/pull/759)) ([9235254](https://github.com/apify/apify-sdk-js/commit/923525446abb5ddf936cd926bf5663dd63442047)) by [@barjin](https://github.com/barjin), closes [#738](https://github.com/apify/apify-sdk-js/issues/738), [#740](https://github.com/apify/apify-sdk-js/issues/740)
+ * **charging:** Track deduplicated charges under an idempotency key ([#777](https://github.com/apify/apify-sdk-js/pull/777)) ([11a8e5c](https://github.com/apify/apify-sdk-js/commit/11a8e5c597a3fe663c76b48f628f6d8eece51ada)) by [@vladfrangu](https://github.com/vladfrangu), closes [#733](https://github.com/apify/apify-sdk-js/issues/733), [#786](https://github.com/apify/apify-sdk-js/issues/786)
+ * Accept a default value in Actor.getValue() ([#809](https://github.com/apify/apify-sdk-js/pull/809)) ([2304796](https://github.com/apify/apify-sdk-js/commit/2304796a5bbed968ae6375aec80883cbd2994e96)) by [@vladfrangu](https://github.com/vladfrangu), closes [#799](https://github.com/apify/apify-sdk-js/issues/799)
+ * Re-export apify-client error classes ([#808](https://github.com/apify/apify-sdk-js/pull/808)) ([c24387c](https://github.com/apify/apify-sdk-js/commit/c24387cd9390fec59b62e9578e2c471afcc91f82)) by [@vladfrangu](https://github.com/vladfrangu), closes [#798](https://github.com/apify/apify-sdk-js/issues/798)
+ * Abort named child runs when the parent is gracefully aborted ([#813](https://github.com/apify/apify-sdk-js/pull/813)) ([e114fe0](https://github.com/apify/apify-sdk-js/commit/e114fe08d42393b895de2bbc5059deaa8348a89f)) by [@barjin](https://github.com/barjin), closes [#739](https://github.com/apify/apify-sdk-js/issues/739)
+ * Fix Google Sheets sharing links in `requestsFromUrl` input ([#859](https://github.com/apify/apify-sdk-js/pull/859)) ([e58b713](https://github.com/apify/apify-sdk-js/commit/e58b7136fc014f1b5403fcddb4aa09d1a4397caa)) by [@barjin](https://github.com/barjin)
+ * Thread the requestId parameter through Actor.charge ([#831](https://github.com/apify/apify-sdk-js/pull/831)) ([2babbb3](https://github.com/apify/apify-sdk-js/commit/2babbb32252b3ad628c4cb8930f1a208d6d4d489)) by [@janbuchar](https://github.com/janbuchar), closes [#776](https://github.com/apify/apify-sdk-js/issues/776)
+ * \[**breaking**] Always write the local charging log to `charging-log` ([#890](https://github.com/apify/apify-sdk-js/pull/890)) ([d971068](https://github.com/apify/apify-sdk-js/commit/d97106870010ff9f92cf94e74d99e17d5de809f5)) by [@vdusek](https://github.com/vdusek), closes [#792](https://github.com/apify/apify-sdk-js/issues/792), [#847](https://github.com/apify/apify-sdk-js/issues/847)
+ * Track every child run and drop runName ([#907](https://github.com/apify/apify-sdk-js/pull/907)) ([837997d](https://github.com/apify/apify-sdk-js/commit/837997d10f008b019420f4fdf1e19b9541e16524)) by [@barjin](https://github.com/barjin)
+ * **storage:** Fix storage alias resolution (#708) ([402bd64](https://github.com/apify/apify-sdk-js/commit/402bd6439af60ece818daad7bdc222b2460633ec)) by [@janbuchar](https://github.com/janbuchar)
+ * \[**breaking**] Reconnect to platform events websocket after connection drop ([#778](https://github.com/apify/apify-sdk-js/pull/778)) ([5e3142b](https://github.com/apify/apify-sdk-js/commit/5e3142bbc20a9997b47aa99b5afd284ef337b22a)) by [@vladfrangu](https://github.com/vladfrangu), closes [#642](https://github.com/apify/apify-sdk-js/issues/642)
+ * \[**breaking**] Pass main() options to exit() when the user function throws ([#804](https://github.com/apify/apify-sdk-js/pull/804)) ([1ecac89](https://github.com/apify/apify-sdk-js/commit/1ecac89f4738a330eb8b843d6beb2e4594ffbe69)) by [@vladfrangu](https://github.com/vladfrangu), closes [#782](https://github.com/apify/apify-sdk-js/issues/782)
+ * Honor exitCode in Actor.fail({ exitCode }) ([#803](https://github.com/apify/apify-sdk-js/pull/803)) ([51c142b](https://github.com/apify/apify-sdk-js/commit/51c142b98c45f7ef7baa74c767aca59f721857e2)) by [@vladfrangu](https://github.com/vladfrangu), closes [#781](https://github.com/apify/apify-sdk-js/issues/781)
+ * \[**breaking**] Return undefined from setStatusMessage() when no run was updated ([#807](https://github.com/apify/apify-sdk-js/pull/807)) ([b6fe672](https://github.com/apify/apify-sdk-js/commit/b6fe672b2bc17fe705e9d30b7ace5b78149dabbe)) by [@vladfrangu](https://github.com/vladfrangu), closes [#795](https://github.com/apify/apify-sdk-js/issues/795)
+ * Queue Actor.on() listeners registered before init() ([#805](https://github.com/apify/apify-sdk-js/pull/805)) ([7ce0b9d](https://github.com/apify/apify-sdk-js/commit/7ce0b9dd23f37dfa6c706d76963881c4cab2e7a0)) by [@vladfrangu](https://github.com/vladfrangu), closes [#790](https://github.com/apify/apify-sdk-js/issues/790)
+ * \[**breaking**] Set abort() statusMessage on the correct aborted run([#806](https://github.com/apify/apify-sdk-js/pull/806)) ([e08633c](https://github.com/apify/apify-sdk-js/commit/e08633cb86177530255a9ff06f5e4333690746a9)) by [@vladfrangu](https://github.com/vladfrangu), closes [#794](https://github.com/apify/apify-sdk-js/issues/794)
+ * \[**breaking**] Parse userIsPaying as a boolean ([#810](https://github.com/apify/apify-sdk-js/pull/810)) ([c4fddbf](https://github.com/apify/apify-sdk-js/commit/c4fddbf28094fc1790a2bd4bcd41237826b94e27)) by [@vladfrangu](https://github.com/vladfrangu), closes [#800](https://github.com/apify/apify-sdk-js/issues/800)
+ * \[**breaking**] Remove `maxItems` from the run options in favor of `maxTotalChargeUsd` ([#814](https://github.com/apify/apify-sdk-js/pull/814)) ([ee507d3](https://github.com/apify/apify-sdk-js/commit/ee507d3242e8c32a707306fb5fa050a7d71a734b)) by [@barjin](https://github.com/barjin), closes [#768](https://github.com/apify/apify-sdk-js/issues/768)
+ * Use the Actor's configuration in useState() ([#823](https://github.com/apify/apify-sdk-js/pull/823)) ([32dac83](https://github.com/apify/apify-sdk-js/commit/32dac8388b2eae8c4c0aed2841135f7c988b4c97)) by [@vladfrangu](https://github.com/vladfrangu), closes [#793](https://github.com/apify/apify-sdk-js/issues/793)
+ * Fix re-opening a dropped storage via alias ([#840](https://github.com/apify/apify-sdk-js/pull/840)) ([d32ff09](https://github.com/apify/apify-sdk-js/commit/d32ff097df4d9f137b5eed7b3241ad406cfffea8)) by [@janbuchar](https://github.com/janbuchar), closes [#784](https://github.com/apify/apify-sdk-js/issues/784)
+ * Accept `checkAccess` in `ProxyConfiguration` constructor ([#850](https://github.com/apify/apify-sdk-js/pull/850)) ([f5767f2](https://github.com/apify/apify-sdk-js/commit/f5767f27052af58a5028c74b17059ba33a7c5ba1)) by [@barjin](https://github.com/barjin), closes [#789](https://github.com/apify/apify-sdk-js/issues/789)
+ * Ignore non-positive Actor.charge count like the Python SDK ([#854](https://github.com/apify/apify-sdk-js/pull/854)) ([e67d586](https://github.com/apify/apify-sdk-js/commit/e67d586bce913b2e9fb9191dd00a85d5a1315ad8)) by [@dheerajitbhu](https://github.com/dheerajitbhu), closes [#787](https://github.com/apify/apify-sdk-js/issues/787)
+ * Let Actor.reboot() be retried and time out on hanging listeners ([#827](https://github.com/apify/apify-sdk-js/pull/827)) ([98fe698](https://github.com/apify/apify-sdk-js/commit/98fe69832402fc0277ba15f83875fadeb8ae35d7)) by [@barjin](https://github.com/barjin), closes [#783](https://github.com/apify/apify-sdk-js/issues/783)
+ * Run without proxy locally when the proxy password is missing ([#824](https://github.com/apify/apify-sdk-js/pull/824)) ([b3d24bf](https://github.com/apify/apify-sdk-js/commit/b3d24bfab41605b62a50ae398403c6f93492e6c7)) by [@vladfrangu](https://github.com/vladfrangu), closes [#785](https://github.com/apify/apify-sdk-js/issues/785)
+ * Persist the charged event counts across container restarts ([#843](https://github.com/apify/apify-sdk-js/pull/843)) ([32d494a](https://github.com/apify/apify-sdk-js/commit/32d494a1ad22f34d2ee8b5b95ac75b8d6a6b9973)) by [@Pijukatel](https://github.com/Pijukatel), closes [#1209](https://github.com/apify/apify-sdk-js/issues/1209)
+ * Use prices from ACTOR_PRICING_INFO when running locally ([#900](https://github.com/apify/apify-sdk-js/pull/900)) ([07a50e8](https://github.com/apify/apify-sdk-js/commit/07a50e8f69ece344c5675ac2bcc62ed50e281f24)) by [@janbuchar](https://github.com/janbuchar), closes [#788](https://github.com/apify/apify-sdk-js/issues/788)
+ * Fix opening aliased storages ([#930](https://github.com/apify/apify-sdk-js/pull/930)) ([b9c35b9](https://github.com/apify/apify-sdk-js/commit/b9c35b990193e2e58c389b41a147a8a5a8632bf8)) by [@janbuchar](https://github.com/janbuchar), closes [#865](https://github.com/apify/apify-sdk-js/issues/865)
+ ### 🚜 Refactor[](#-refactor)
+ * \[**breaking**] Drop got-scraping, fs-extra, and ow dependencies (#636) ([fc9a473](https://github.com/apify/apify-sdk-js/commit/fc9a4733fbf34fd84446d7cd9ff96eb5695dbb39)) by [@B4nan](https://github.com/B4nan)
+ * \[**breaking**] Rename config accessors to configuration ([f9926ec](https://github.com/apify/apify-sdk-js/commit/f9926ec68cde57eb47ecbcecb6a5af032a13482c)) by [@B4nan](https://github.com/B4nan)
```

### exa.docs.changelog

- Vendor: Exa
- Source: https://exa.ai/docs/changelog
- Change: changed
- Prior hash: 00823dda0dc4a9694bf68a4fe48210076f4d11daf8860602ece1948964658d79
- Current hash: 028923dcb4baa3b61fe3e8b845749065ca6a8a3e1ab732d4563944a69f8ea873

```diff
+ ---
+ agent:
+ instructions: Use this search API to find relevant content across this site with keywords or natural-language queries, instead of crawling individual pages. Results are returned in Markdown.
+ endpoint: https://exa.ai/docs/.well-known/search?q={query}
+ method: GET
+ documentation: https://developers.cloudflare.com/ai-search/how-to/search-for-agents/
+ ---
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
- Current hash: ff637e9c0aa5e011b86233c437179fa26fcaf02b1ea60351081ad958b579616a

```diff
- All contents features are also available in [Exa Search](https://exa.ai/docs/search/quickstart.md) for returned URLs, at no extra charge up to 10 results per search (\$1/1000 pages afterwards). We recommend using Search in this way instead of Contents for web search tool use cases.
- Pass one or more URLs or document IDs and request highlights for the parts relevant to your task. In HTTP requests, provide them in `ids`:
- "ids": ["https://exa.ai/blog/dynamic-highlights"],
- > "ids": ["https://example.com/research-paper"],
- > "ids": ["https://example.com/technical-report"],
- > "ids": ["https://example.com/company"],
- > "ids": ["https://example.com/company"],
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
+ > "urls": ["https://example.com/technical-report"],
+ > "urls": ["https://example.com/company"],
+ > "urls": ["https://example.com/company"],
+ If you use `livecrawl`, see [how to switch to `maxAgeHours`](https://exa.ai/docs/reference/deprecations#livecrawl).
+ "urls": ["https://docs.example.com"],
```

### exa.docs.index

- Vendor: Exa
- Source: https://exa.ai/docs/llms.txt
- Change: changed
- Prior hash: edf6d30b764175bfdf4301c6dd622454168bd8ecffbe991e7bcedc36129963ca
- Current hash: 62a314757ef6cb0cc6bd879aa6f7e9107d56e445a0f2febea73d3f7ba3d984e4

```diff
- - [Managing Your Team](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
- - [Enterprise Managed Auth for MCP](https://exa.ai/docs/admin/mcp-enterprise-managed-auth.md): Set up Enterprise Managed Auth (EMA) so supported MCP clients connect to Exa MCP through your identity provider, including Okta Cross App Access (XAA).
+ - [Exa Decisions](https://exa.ai/docs/search/decisions.md): Ask structured questions about the results a search retrieves and get typed answers your code can act on.
+ - [Podcasts](https://exa.ai/docs/search/data/podcasts.md): Find podcast episodes by topic, filter to podcast sources, and retrieve transcripts with Exa Search.
+ - [Team Management](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
+ - [EU Data Residency](https://exa.ai/docs/admin/security/eu-data-residency.md): Send Exa Search and Contents requests to the EU endpoint, api.eu.exa.ai, so they are processed in the European Union.
+ - [Enterprise Managed Auth for MCP](https://exa.ai/docs/admin/mcp-enterprise-managed-auth.md): Set up Enterprise Managed Auth (EMA) so supported MCP clients connect to Exa MCP through Okta Cross App Access or through ChatGPT- and Claude-issued identity assertions.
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
- Current hash: 9bc94d26db57f77d41eff7dc6da76b08a541bb3f3edf7146088d979330e31843

```diff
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
+ > Firecrawl is the knowledge infrastructure to make your agents smarter. It connects your agents to the web, and to Alexandria, our library of everything else. Use Firecrawl for any question that needs current or sourced facts, like companies, people, laws, filings, papers, prices, or any page on the web. Connect through the MCP server, the CLI, the SDKs or the API, all with one key. In Alexandria, discover a data tool, check its inputs and price, then run it.
+ - [Changelog](https://www.firecrawl.dev/changelog)
```

### firecrawl.product.changelog

- Vendor: Firecrawl
- Source: https://www.firecrawl.dev/changelog
- Change: changed
- Prior hash: 4b4cadaa85c24ab737494b2e0e5f2674058534b3c425870aac4d83f2ba6bf430
- Current hash: fa1658924d2af6da5a542c0278e8e30a1f1f50ce97fb7d9d43d4a1b06de867be

```diff
+ - [Marketing Teardown skill](/changelog/marketing-teardown-skill.md) (December 11, 2026): Reverse-engineer any brand's marketing in ChatGPT and Claude: ads, keywords and backlinks from public data, AI citations, and playbooks to copy.
+ - [Job search for ChatGPT & Claude](/changelog/job-search-for-agents.md) (December 10, 2026): Match your resume to 7.5M+ roles, compare pay for your location and skills, and find hiring managers from 250M+ people in ChatGPT or Claude.
+ - [Free search for Firecrawl Local](/changelog/firecrawl-local-free-search.md) (December 9, 2026): Search the web via keyless API in Firecrawl Local with 1,000 free credits/mo, plus 100% local Rust scrape and crawl 37x faster than self-hosted.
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
- Current hash: fc6f56cc9bad233d727b9a1b0968e39142a3f820b4f7f54d8a40a912a130d542

```diff
- * **Gemini Omni 1.1 Flash automatic routing notice**: Effective **December 3,
- 2026**, API requests to `gemini-omni-1.1-flash` will automatically route to
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ ## December 11, 2026 {% id="12-11-2026" %}
+ * **Upcoming Gemini 4 prompt caching updates and pricing changes (effective
+ January 12, 2027)**: Starting January 12, 2027, cache writes on all Gemini
+ 4 models cost 1.25x your service tier's base input rate. In exchange,
+ prompt caching becomes more predictable with a default minimum 5-minute TTL
+ for the 95% read discount (0.05x). See
+ [Upcoming Gemini 4 caching and pricing changes](/docs/caching#gemini-4-caching-pricing-changes)
+ for details and how to opt out ahead of time.
+ ## December 10, 2026 {% id="12-10-2026" %}
+ * **Gemini Transcribe 1 (`gemini-transcribe-1`)**: Released
+ [Gemini Transcribe 1](/docs/models/gemini-transcribe-1) on the
+ [Interactions API](/docs/transcribe) and
+ [`generateContent`](/docs/transcribe?generate-content=true) API as a drop-in
+ upgrade from `gemini-3.5-transcribe`. Supports up to 8 hours of audio and
+ word-level timestamps, 8-speaker diarization (up to 15 minutes), 1,000-term
+ custom vocabulary, up to 93 languages, and Smart transcription with voice
+ editing (`source_text`). Paid-tier pricing is 37% lower than
+ `gemini-3.5-transcribe` ($1.25 audio input / $7.50 text output per 1M
+ tokens, ~$0.0032/min). See the [Audio transcription guide](/docs/transcribe),
+ [Pricing](/docs/pricing#gemini-transcribe-1), and
+ [rate limits](/docs/rate-limits#gemini-transcribe-1).
+ * **Gemini Transcribe Live 1 (`gemini-transcribe-live-1`)**: Released
+ [Gemini Transcribe Live 1](/docs/models/gemini-transcribe-live-1) on the
+ [Gemini Live API](/docs/live-api/live-transcribe) as a drop-in upgrade from
+ `gemini-3.5-transcribe-live`. Delivers lower turn-taking latency, improved
+ 8 kHz (`audio/pcm;rate=8000`) and 16 kHz (`audio/pcm;rate=16000`) telephony
+ and noisy-environment accuracy, 1,000-term custom vocabulary, 88 languages,
+ and Smart transcription with multi-turn voice editing across sessions up to
+ 10 minutes. See the
+ [Live transcription guide](/docs/live-api/live-transcribe),
+ [Pricing](/docs/pricing#gemini-transcribe-live-1), and
+ [rate limits](/docs/rate-limits#gemini-transcribe-live-1).
+ * **Gemini Omni 1.1 Flash deprecation**: `gemini-omni-1.1-flash` is
+ [deprecated](/docs/deprecations#gemini-omni-flash-deprecated-models) and is
+ no longer available to select in Google AI Studio. Effective December 10,
+ 2026, API requests to `gemini-omni-1.1-flash` route to
+ [`gemini-omni-1.2-flash`](/docs/models/gemini-omni-flash) at
+ [Gemini Omni 1.2 Flash rates](/docs/pricing#gemini-omni-1.2-flash). Update
+ your model string to `gemini-omni-1.2-flash` and review the
… diff truncated (203 added / 2 removed lines)
```

### gemini.api.deprecations

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/deprecations
- Change: changed
- Prior hash: 7d4db66565922a2b13917cb365c318ceb3b6426dbb61203e82b973cfb87925e8
- Current hash: 66a2d5273c8787c8a2abbd49667befe91f9b3baad63886750233858de971e37f

```diff
- Studio. Access through the API is limited to existing users who have actively
- used it in the past. Effective December 1, 2026, all API requests to
- `gemini-2.5-pro` will automatically route to
- [`gemini-3.8-flash`](/docs/models/gemini-3.8-flash) and be billed at
- [Gemini 3.8 Flash rates](/docs/pricing#gemini-3.8-flash). Review the breaking
- API changes in the
- [Gemini 3.8 Flash migration guide](/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash)
- before December 1, 2026.
- * `gemini-3.8-flash` (`gemini-2.5-pro` is no longer available in Google AI Studio; effective December 1, 2026, API requests to `gemini-2.5-pro` will automatically route to `gemini-3.8-flash`)
- AI Studio. Effective December 1, 2026, all API requests to `gemini-2.5-flash`
- will automatically route to
- [`gemini-3.5-flash-lite`](/docs/models/gemini-3.5-flash-lite) and be billed at
- [Gemini 3.5 Flash-Lite rates](/docs/pricing#gemini-3.5-flash-lite). Review the
- breaking API changes in the
- [Gemini 3.5 Flash-Lite migration guide](/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite)
- before December 1, 2026. Access to the 2.5 models is limited to users who have
- actively used them in the past. `gemini-2.5-flash-lite` is not deprecated and
- remains available through the API until further notice.
- * `gemini-3.5-flash-lite` (`gemini-2.5-flash` is no longer available in Google AI Studio; effective December 1, 2026, API requests to `gemini-2.5-flash` will automatically route to `gemini-3.5-flash-lite`)
- * December 3, 2026
- * `gemini-omni-1.2-flash` (Effective December 3, 2026, the endpoint is
- automatically routing API requests to
- `gemini-omni-1.2-flash`)
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ `gemini-4-argon` is deprecated. Effective December 15, 2026, it will no longer
+ be available to select in Google AI Studio. API requests to `gemini-4-argon`
+ will automatically route to [`gemini-4-carbon`](/docs/models/gemini-4-carbon) at
+ [Gemini 4 Carbon rates](/docs/pricing#gemini-4-carbon). Update your model string
+ to `gemini-4-carbon`, or use [`gemini-4-neon`](/docs/models/gemini-4-neon) for
+ faster responses. Review the
+ [Gemini 4 Carbon migration guide](/docs/whats-new-gemini-4-carbon#migrate-from-gemini-4-argon)
+ or the
+ [Gemini 4 Neon migration guide](/docs/whats-new-gemini-4-neon#migrate-from-gemini-4)
+ before December 15, 2026.
+ * `gemini-4-live`
+ * December 2, 2026
+ * `gemini-4-live-translate`
+ * December 2, 2026
+ * December 15, 2026
+ * `gemini-4-carbon` (`gemini-4-argon` is deprecated. Effective December 15, 2026, API requests will automatically route to `gemini-4-carbon`. Consider `gemini-4-neon` for faster responses.)
+ * `gemini-4-live`
+ * `gemini-4-live`
+ Studio. API requests to `gemini-2.5-pro` automatically route to the replacement
+ model, [`gemini-3.8-flash`](/docs/models/gemini-3.8-flash), at
+ [Gemini 3.8 Flash rates](/docs/pricing#gemini-3.8-flash). Update your model
+ string to `gemini-3.8-flash` and review the breaking API changes in the
+ [Gemini 3.8 Flash migration guide](/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash).
+ * `gemini-3.8-flash` (`gemini-2.5-pro` is deprecated and is no longer available in Google AI Studio. Effective December 1, 2026, the endpoint automatically routes API requests to `gemini-3.8-flash`.)
+ AI Studio. API requests to `gemini-2.5-flash` automatically route to the
+ replacement model, [`gemini-3.5-flash-lite`](/docs/models/gemini-3.5-flash-lite),
+ at [Gemini 3.5 Flash-Lite rates](/docs/pricing#gemini-3.5-flash-lite). Update
+ your model string to `gemini-3.5-flash-lite` and review the breaking API changes
+ in the
+ [Gemini 3.5 Flash-Lite migration guide](/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite).
+ Access to `gemini-2.5-flash-lite` requires prior Gemini 2.5 model usage.
+ `gemini-2.5-flash-lite` is not deprecated and remains available through the API
+ until further notice.
+ * `gemini-3.5-flash-lite` (`gemini-2.5-flash` is deprecated and is no longer available in Google AI Studio. Effective December 1, 2026, the endpoint automatically routes API requests to `gemini-3.5-flash-lite`.)
+ * `gemini-transcribe-live-1`
+ * December 10, 2026
+ * `gemini-4-live`
+ * December 2, 2026
+ * `gemini-4-live-translate`
… diff truncated (84 added / 23 removed lines)
```

### gemini.api.models

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/models
- Change: changed
- Prior hash: 67811c9407eebf43ffa166970b323fe1c32a3cb6a004a7040b23915bee5d4ba6
- Current hash: d6c737c124eeefb532991006105eef2fd666328f844be440eec41e9fae8fa4d9

```diff
- Not sure where to start? Read [Choosing a model](/docs/choosing-a-model) to compare reasoning depth, speed, and cost across Gemini models, or see [Latest Gemini models](/docs/latest-model).
- * *Modalities* **Text, Image, Audio, Video, PDF**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% card description="Our efficient Gemini 4 frontier reasoning model, delivering faster responses and lower token spend per turn compared to Gemini 4 Carbon across complex coding, agentic, math, and science tasks." title="Gemini 4 Argon" variant="model-card" %}
- * *Model code* **gemini-4-argon**
- * *Modalities* **Text, Image, Audio, Video, PDF**
- {% button href="https://aistudio.google.com/prompts/new_chat?model=gemini-4-argon" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-argon" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
- * [Gemini 4 Argon](/docs/models/gemini-4-argon)
- {% card badge="New" description="Default Live API model for most low-latency voice agent experiences without reasoning delays." href="/docs/models/gemini-3.8-live" icon="settings_voice" title="Gemini 3.8 Live" variant="model" /%}
- {% card badge="New" description="High-reasoning Live API model for voice interactions, recommended when higher background reasoning is required." href="/docs/models/gemini-3.8-live-extended-thinking" icon="psychology" title="Gemini 3.8 Live Extended Thinking" variant="model" /%}
- {% card badge="New" description="High-efficiency image generation and editing model with improved visual quality, typography, and multi-turn consistency." href="/docs/models/gemini-nano-banana-2.1" icon="banana_spark" title="Nano Banana 2.1" variant="model" /%}
- {% card badge="Stable" description="Low-latency speech-to-text model with utterance-based language detection, speaker diarization, and word timestamps." href="/docs/models/gemini-3.5-transcribe" icon="speech_to_text" title="Gemini 3.5 Transcribe" variant="model" /%}
- {% card badge="Preview" description="Low-latency, real-time speech to speech translation model that supports 70+ languages." href="/docs/models/gemini-3.5-live-translate-preview" icon="translate" title="Gemini 3.5 Live Translate" variant="model" /%}
- {% card badge="Preview" description="Legacy Live API preview model. We recommend updating to Gemini 3.8 Live." href="/docs/models/gemini-3.1-flash-live-preview" icon="settings_voice" title="Gemini 3.1 Flash Live" variant="model" /%}
- `gemini-omni-1.1-flash`
- `gemini-2.5-flash` is [deprecated](/docs/deprecations#gemini-2.5-flash-models)
- and is no longer available to select in Google AI Studio (API access to the 2.5
- models is limited to existing users). Effective December 1, 2026, all API
- requests to `gemini-2.5-flash` will automatically route to
- [Gemini 3.5 Flash-Lite migration guide](/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite)
- before December 1, 2026.
- * [Gemini 2.5 Flash](/docs/models/gemini-2.5-flash)
- * Our best price-performance model for low-latency, high-volume tasks that
- require reasoning.
- * `gemini-2.5-flash`
- To ensure reliable performance for everyone, we are limiting access to the 2.5
- models to users who have actively used them in the past. `gemini-2.5-flash-lite`
- is not deprecated and will continue to be served until further notice through
- the API. For any new projects, use our latest models: Gemini 4 Hydrogen or 3.5
- Flash-Lite. This helps us maintain sufficient capacity for both ongoing legacy
- workflows and new applications.
- `gemini-2.5-pro` is [deprecated](/docs/deprecations#gemini-2.5-pro-models) and
- is no longer available to select in Google AI Studio (API access to the 2.5
- models is limited to existing users). Effective December 1, 2026, all API
- requests to `gemini-2.5-pro` will automatically route to
- [`gemini-3.8-flash`](/docs/models/gemini-3.8-flash). Update your model string to
- `gemini-3.8-flash` and review the
- [Gemini 3.8 Flash migration guide](/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash)
- before December 1, 2026.
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ Not sure where to start? Read [Choosing a model](/docs/choosing-a-model) to
+ compare reasoning depth, speed, and cost across Gemini models, or see
+ [Latest Gemini models](/docs/latest-model).
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ {% card description="Real-time multimodal audio model with fast default responses, optional configurable thinking levels, over 2,000 expressive voices, and Proactive Video." title="Gemini 4 Live" variant="model-card" %}
+ * *Model code* **gemini-4-live**
+ * *API* **Live API (WebSocket) only**
+ * *Context* **128K tokens**
+ * *Max output* **64K tokens**
+ * *Modalities* **Audio, Video, Image, Text**
+ {% button href="https://aistudio.google.com/live?model=gemini-4-live" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-live" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
+ {% card description="Real-time speech-to-speech translation across 70+ languages, starting in under two seconds with instant voice replication or over 2,000 preset voices." title="Gemini 4 Live Translate" variant="model-card" %}
+ * *Model code* **gemini-4-live-translate**
+ * *API* **Live API (WebSocket) only**
+ * *Context* **16K tokens**
+ * *Max output* **32K tokens**
+ * *Modalities* **Audio input (speech); Audio & Text (transcript) output**
+ {% button href="https://aistudio.google.com/live?model=gemini-4-live-translate" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-live-translate" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
+ `gemini-4-argon` is [deprecated](/docs/deprecations#gemini-4-models). Effective
+ December 15, 2026, it will no longer be available to select in Google AI
+ Studio. API requests to `gemini-4-argon` will automatically route to
+ [`gemini-4-carbon`](/docs/models/gemini-4-carbon) at
+ [Gemini 4 Carbon rates](/docs/pricing#gemini-4-carbon). Update your model string
+ to `gemini-4-carbon`, or use [`gemini-4-neon`](/docs/models/gemini-4-neon) for
+ faster responses. Review the
+ [Gemini 4 Carbon migration guide](/docs/whats-new-gemini-4-carbon#migrate-from-gemini-4-argon)
+ or the
+ [Gemini 4 Neon migration guide](/docs/whats-new-gemini-4-neon#migrate-from-gemini-4)
+ before December 15, 2026.
+ * [Gemini 4 Argon](/docs/models/gemini-4-argon) (Deprecated)
+ * [Gemini 4 Live](/docs/models/gemini-4-live) (Live API / WebSocket only)
+ * `gemini-4-live`
+ * [Gemini 4 Live Translate](/docs/models/gemini-4-live-translate) (Live API / WebSocket only; audio input)
+ * `gemini-4-live-translate`
+ {% card badge="Stable" description="Previous-generation Live API model for low-latency voice agent experiences." href="/docs/models/gemini-3.8-live" icon="settings_voice" title="Gemini 3.8 Live" variant="model" /%}
+ {% card badge="Stable" description="Previous-generation Live API model with background reasoning for voice interactions." href="/docs/models/gemini-3.8-live-extended-thinking" icon="psychology" title="Gemini 3.8 Live Extended Thinking" variant="model" /%}
+ {% card badge="New" description="Image generation and editing model with native alpha transparency, layer decomposition, and object segmentation across 1K, 2K, 4K, and 8K resolutions." href="/docs/models/gemini-nano-banana-3" icon="banana_spark" title="Nano Banana 3" variant="model" /%}
… diff truncated (121 added / 60 removed lines)
```

### gemini.api.rate-limits

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/rate-limits
- Change: changed
- Prior hash: 6d1dfd7d7189f913a806528d7d110606704a982a4b51bb7b38329ad4a782d1f9
- Current hash: 170ca56237a5ea53e951d7a11f5e0aad50d13e9c28eae1795b80500d7e694d92

```diff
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
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
- Once your project meets the [specified criteria](/docs/rate-limits#usage-tiers), it will be
- automatically upgraded to the next tier. Tier upgrades from the Free to Tier 1
- will typically take effect instantly, and subsequent tier upgrades will take
- effect within 10 minutes. Navigate to the [Projects page](https://aistudio.google.com/projects) in AI Studio to check your tiers.
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
+ Toward the rolling 10-minute spend limit, cache-hit input tokens
+ (`cached_content_token_count` or `total_cached_tokens`) count at the discounted
+ cached token rate, while uncached input tokens and output tokens count at their
+ standard rates. By contrast, standard tokens per minute (TPM) limits count
+ cached input tokens at a 1:1 ratio toward total input tokens.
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
+ | **Tier 1** | [Set up billing](/docs/billing#setup-billing) and add at least $5 to your Prepay balance | [Set up and link an active billing account](/docs/billing#setup-billing) | $250 |
+ | **Tier 2** | Add $100 total to your Prepay balance (no waiting period) | Paid $100 + 3 days from first successful payment | $2,000 |
+ | **Tier 3** | Add $1,000 total to your Prepay balance (no waiting period) | Paid $1,000 + 30 days from first successful payment | $20,000 - $100,000+ |
+ ### Gemini Transcribe 1 rate limits {% id="gemini-transcribe-1" %}
+ [`gemini-transcribe-1`](/docs/models/gemini-transcribe-1) on the
+ [Interactions API](/docs/transcribe) and
+ [`generateContent`](/docs/transcribe?generate-content=true) API:
+ * 30
+ * 300
+ * 150
+ * 4,000
+ Gemini Transcribe 1 doesn't support the [Batch API](/docs/batch-api),
+ [Flex inference](/docs/flex-inference), or
+ ### Gemini Transcribe Live 1 rate limits {% id="gemini-transcribe-live-1" %}
+ [`gemini-transcribe-live-1`](/docs/models/gemini-transcribe-live-1) on the
+ [Gemini Live API](/docs/live-api/live-transcribe):
+ * Not set
+ * Not set
+ * Not set
+ * 200,000
… diff truncated (95 added / 25 removed lines)
```

### gemini.api.tokens

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/tokens
- Change: changed
- Prior hash: 14bf8d9d8f983b03e7590b0bd800f653bfc44122def850b915b79df68e2a0e4d
- Current hash: 1d2deea0d3e8dd054d25c2164b6f772efaab092d2f2e46ebf72b9be67e5821fd

```diff
+ > - Step-by-step agent setup instructions: https://aistudio.google.com/docs/agent-setup-prompt.md
```

### hermes.github.releases

- Vendor: Hermes
- Source: https://github.com/NousResearch/hermes-agent/releases
- Change: changed
- Prior hash: 6e002eca96fcb2c9419543b1547954e74513a170797ac1f26edd8ad8fe077f9c
- Current hash: a35e810e4eb53b3ed64ad4278cda32977d5b6793f8c378191d635909170e6432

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
- Pin OpenMail 0.3.4 and declare the folder tools ( 2fae79d0 ) — @KOnaitis
- @KOnaitis (2 commits)
- @harrylabsj (1 commit)
- @BearHuddleston (1 commit)
- Full Changelog : canary.20261129T064533Z-v0.23.5...canary.20261129T161541Z-v0.23.5
+ Hermes Agent v1.0.3
+ Hermes Agent v1.0.3
+ 12 Dec 20:35
+ v1.0.3
+ 0d11464
+ Hermes Agent v1.0.3
+ Release Date: December 12, 2026
+ Patch release. This tag rolls up the ~372 PRs merged since v1.0.2 into a stable release for every channel: the desktop apps (macOS .dmg/.zip, Windows installers, Linux AppImages), the Microsoft Store app, the CLI, Docker and Hermes Cloud. Full curated notes for this window ship with v1.1.0.
+ Windows app on v1.0.0–v1.0.2: updating to this release
+ Windows Store-style app (App Installer / Store) on v1.0.0–v1.0.2: updating to this release. The in-app update fails while the background gateway is running (error 0x80073D02; #167580 ). To update: click Update now ; when it fails, leave the "Update Hermes Agent?" window open, end the Hermes gateway ( python.exe ) in Task Manager, then click Update . From this release on, in-app updates drain the gateway themselves ( #168133 ).
+ Measured at commit 0d1146454c , the window since v1.0.2 contains 1,660 non-merge commits across 2,366 changed files (+133,324 / −28,734), 372 merged PRs and 145 closed issues .
+ Also in the window, undocumented here on purpose: Gemini Transcribe 1 as a built-in speech-to-text provider, microphone and speaker selection for CLI/TUI voice, ElevenLabs Realtime and Grok as live voice engines, GPT-Live on a ChatGPT subscription sign-in, spoken progress lines and voice-answered approvals in Voice Chat, the next compaction summary prepared ahead of time by default and reused by /compress , goals that re-check their blocker and resume themselves, hot-reload of an updated plugin's platform adapter, a model search box in the Desktop model sheet, a faster code highlighter and many Desktop sidebar and composer speedups, and openai/gpt-6.3-astra in the OpenRouter and Nous Portal pickers.
+ Full curated release notes for this window ship with v1.1.0 , which will document everything from v1.0.0 onward — highlights, feature areas, and complete contributor credits. Nothing in this window is skipped.
+ Desktop app (.dmg / .exe / AppImage): updates itself, or download it from the table above.
+ Full Changelog : v1.0.2...v1.0.3
+ Note
+ Published with auto-waived test: Full CI pipeline / Desktop core E2E / Desktop core E2E (Linux, 9/10) (failed in the release run ; accepted at publish)
+ Hermes Agent canary canary.20261212T203744Z-v1.0.3
+ Hermes Agent canary canary.20261212T203744Z-v1.0.3
+ 12 Dec 21:13
+ canary.20261212T203744Z-v1.0.3
+ 0d11464
+ Hermes Agent v1.0.3+canary.20261212T203744Z (canary.20261212T203744Z-v1.0.3)
+ Release Date: December 12, 2026
+ MSIXBUNDLE (manual install and updates)
+ MSIXBUNDLE (manual install and updates)
+ Stt): Gemini Transcribe 1 is a built-in speech-to-text provider ( 0d0f1d66 )
+ Compression): CLI/TUI/Desktop /compress (session.mutate) splices the resident agent's prepared summary ( 1d196aa5 )
+ Desktop): an unchanged sidebar refresh no longer rewrites its ~240 KB saved chat list ( #168547 ) ( #168547 ) — @ghgoodreau
+ Voice): a progress line skipped behind a nudge never sends its instruction ( 0d114645 )
+ Gateway): a restated TTS MEDIA tag keeps the voice-bubble directive ( b0f11a4e )
+ Voice): every audio probe shares the PortAudio-safe sounddevice importer ( 1b664052 )
+ Tts): report and log write denials accurately ( 0cc2518e ) — @fangliquanflq
+ Cli): a live voice call's hints say the record key pauses listening ( c067a192 )
+ Desktop): anchor the composer's status-drawer relations on the drawer, not the dock ( 5c8a81ba )
+ Desktop): an unchanged sidebar save still marks its scope as recently used ( b99e7e41 )
+ Desktop): language packs translate the redesigned shell's own copy ( 0960afe6 )
+ Desktop): restore sidebar session click gestures ( 2946b8b4 ) — @Liz-Lian
+ Desktop): Hermes Market's Show more reads as a button ( 44cec4b1 )
+ Desktop): retry the roster avatar read after a failed asset fetch ( f19467b5 ) — @pxxD1998
… diff truncated (409 added / 354 removed lines)
```

### openai.api.changelog

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/changelog
- Change: changed
- Prior hash: 416d9d678b343190da01e73f074a13a40b6339cb9be3f58fc45ebabe74aa4ed6
- Current hash: 4e694443595324139f4f63d0919118906ee436db620cd161a3e304d9e0550680

```diff
- Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
- Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6 model family](https://developers.openai.com/api/docs/guides/latest-model) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
- Start with [Using GPT-6 Astra](https://developers.openai.com/api/docs/guides/latest-model) for capabilities, prompting, and migration guidance. Explore [computer use](https://developers.openai.com/api/docs/guides/tools-computer-use) for browser and desktop workflows, and see [pricing](https://developers.openai.com/api/docs/pricing) for available inference tiers.
- DALL·E model snapshots `dall-e-2` and `dall-e-3` were deprecated and removed from the API on May 12, 2026. We recommend using `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` instead.
- Added fine-tuning support with [direct preference optimization](https://developers.openai.com/api/docs/guides/direct-preference-optimization) for the models `gpt-4.1-2025-04-14`, `gpt-4.1-mini-2025-04-14`, and `gpt-4.1-nano-2025-04-14`.
- Launched Preference Fine-tuning using [Direct Preference Optimization (DPO)](https://developers.openai.com/api/docs/guides/direct-preference-optimization).
+ ## December, 2026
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
+ Use an Admin API key to read and update your organization’s profile and settings. Set its display name and description, choose which optional service tiers projects can use, and control creation of user-owned project API keys and service account API keys.
+ Manage these settings through the [Admin API](https://developers.openai.com/api/reference/resources/admin/subresources/organization/), the [OpenAI CLI](https://github.com/openai/openai-cli), supported [OpenAI SDKs](https://developers.openai.com/api/docs/guides/admin-apis#use-an-admin-api-key-with-the-sdk), or the [OpenAI Terraform provider](https://github.com/openai/terraform-provider-openai).
+ ### Dec 3
+ Released [Health alerts](https://developers.openai.com/api/docs/guides/health-alerts) which allows platform users to get notified when certain metrics violate thresholds or when certain events are triggered, through the configured notification mechanisms.
+ ### Dec 2
+ Released [OpenAI Go SDK 4.0](https://github.com/openai/openai-go/releases/tag/v4.0.0) with support for base64-encoded embeddings, improved request serialization, stronger authentication and webhook verification, and removal of retired APIs.
+ Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
+ ### Nov 21
+ Released [OpenAI Ruby SDK 1.0](https://github.com/openai/openai-ruby/releases/tag/v1.0.0) with stronger compatibility guarantees, improved Responses API types, support for named graders, and removal of retired APIs.
+ Updated the **chat-latest** snapshot, which points to the latest model available in ChatGPT for Plus, Pro, Business and Enterprise users. We recommend leveraging the [GPT-6 model family](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6-astra) for production API usage, but feel free to use this model to test the latest improvements for chat use cases. The underlying model snapshot will be regularly updated. Read more [here](https://developers.openai.com/api/docs/models/chat-latest).
+ Start with [Using GPT-6 Astra](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6-astra) for capabilities, prompting, and migration guidance. Explore [computer use](https://developers.openai.com/api/docs/guides/tools-computer-use) for browser and desktop workflows, and see [pricing](https://developers.openai.com/api/docs/pricing) for available inference tiers.
+ DALL·E model snapshots `dall-e-2` and `dall-e-3` were deprecated and removed from the API on May 12, 2026. See the [image generation guide](https://developers.openai.com/api/docs/guides/image-generation) for supported models.
+ Added fine-tuning support with [direct preference optimization](https://developers.openai.com/api/docs/guides/model-optimization#fine-tuning-methods) for the models `gpt-4.1-2025-04-14`, `gpt-4.1-mini-2025-04-14`, and `gpt-4.1-nano-2025-04-14`.
+ Launched Preference Fine-tuning using [Direct Preference Optimization (DPO)](https://developers.openai.com/api/docs/guides/model-optimization#fine-tuning-methods).
```

### openai.api.deprecations

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/deprecations
- Change: changed
- Prior hash: b1d0a377993893982200247b4754f3216408ea69b7c7d11dd91e35d3e3884839
- Current hash: 99b7f390eabd3fcfe3b8ab3890001d93db2d79c715ca3836b731eda3a22bb325

```diff
- Each model has one of three lifecycle states.
- | **Dec 1, 2026** | `gpt-image-1-mini` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `gpt-image-1.5`, `gpt-image-1.5-2025-12-16` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `chatgpt-image-latest` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 11, 2026** | `gpt-5`, `gpt-5-2025-08-07` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `gpt-5-pro`, `gpt-5-pro-2025-10-06` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3`, `o3-2025-04-16` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3-pro`, `o3-pro-2025-06-10` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Jan 14, 2027** | GPT-4o (`gpt-4o-2024-08-06`, `gpt-4o-2024-11-20`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4o mini (`gpt-4o-mini-2024-07-18`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4.1 (`gpt-4.1-2025-04-14`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
- | **Jan 14, 2027** | GPT-4.1 mini (`gpt-4.1-mini-2025-04-14`) | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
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
- | **Aug 26, 2026** | Assistants API | Responses API and Conversations API ([migration guide](https://developers.openai.com/api/docs/assistants/migration)) | Aug 26, 2025 |
- | **May 12, 2026** | `dall-e-2` | `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` | Nov 14, 2025 |
- | **May 12, 2026** | `dall-e-3` | `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` | Nov 14, 2025 |
- | **May 12, 2026** | OpenAI-Beta: realtime=v1 | [Realtime API migration guide](https://developers.openai.com/api/docs/guides/realtime#beta-to-ga-migration) | Sep 15, 2025 |
- | **Dec 18, 2024** | OpenAI-Beta: assistants=v1 | OpenAI-Beta: assistants=v2 ([migration guide](https://developers.openai.com/api/docs/assistants/migration)) | Oct 2, 2024 |
- - Fine-tuned versions of the [legacy GPT models shut down in October 2026](https://developers.openai.com/api/docs/deprecations#2026-04-22-legacy-gpt-model-snapshots) followed the same shutdown schedule as their underlying base models.
- - The [`codex-mini-latest` shutdown](https://developers.openai.com/api/docs/deprecations#2025-11-17-codex-mini-latest-model-snapshot) also ended support for the legacy local shell tool. For new integrations, use the [shell tool](https://developers.openai.com/api/docs/guides/tools-shell).
- - The [Assistants API notice](https://developers.openai.com/api/docs/deprecations#2025-08-20-assistants-api) followed the release of the Responses API in [March 2025](https://developers.openai.com/api/docs/changelog). We first announced plans to retire the Assistants API v1 beta when we [released v2 in April 2024](https://developers.openai.com/api/docs/assistants/migration).
- - The October 2024 shutdown for [fine-tuning training on `babbage-002` and `davinci-002`](https://developers.openai.com/api/docs/deprecations#2024-08-29-fine-tuning-training-on-babbage-002-and-davinci-002-models) applied to creating new fine-tuned models. Existing fine-tuned models were unaffected by that change.
- - The [legacy fine-tunes endpoint shutdown](https://developers.openai.com/api/docs/deprecations#2023-08-22-fine-tunes-endpoint) also removed access to models trained with that endpoint. Developers had to train new models through the [updated fine-tuning API](https://openai.com/blog/gpt-3-5-turbo-fine-tuning-and-api-updates).
- - The [June 2023 announcement](https://openai.com/blog/function-calling-and-other-api-updates) gave an earliest retirement date of June 13, 2024 for the original chat models. Starting January 10, 2024, access was limited to existing users. See the [March 2026 shutdown notice](https://developers.openai.com/api/docs/deprecations#2025-09-26-legacy-gpt-model-snapshots-march-2026-shutdown) for the final shutdown date of `gpt-4-0314`.
+ These lifecycle states describe a model's availability through the OpenAI API. A retirement notice that covers only ChatGPT or Codex doesn't set an API shutdown date.
+ In [Upcoming deprecations](#upcoming-deprecations) and [Past deprecations](#past-deprecations), look for the exact model ID from your request in the **Affected model** column. For a fine-tuned model, use its base model ID. If you find a match, check the **Shutdown date** in that row. You can also [check shutdown dates in CI](#best-practices).
+ | **Dec 11, 2026** | `gpt-5`, `gpt-5-2025-08-07` | Deprecated | `gpt-6.2-sol` | Jun 11, 2026 |
+ | **Dec 11, 2026** | `gpt-5-pro`, `gpt-5-pro-2025-10-06` | Deprecated | `gpt-6.2-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
+ | **Dec 11, 2026** | `o3`, `o3-2025-04-16` | Deprecated | `gpt-6.2-sol` | Jun 11, 2026 |
+ | **Dec 11, 2026** | `o3-pro`, `o3-pro-2025-06-10` | Deprecated | `gpt-6.2-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
+ | **Jan 14, 2027** | `gpt-4o`, `gpt-4o-2024-08-06`, `gpt-4o-2024-11-20` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4o-mini`, `gpt-4o-mini-2024-07-18` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4.1`, `gpt-4.1-2025-04-14` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Jan 14, 2027** | `gpt-4.1-mini`, `gpt-4.1-mini-2025-04-14` | Deprecated | `gpt-6-luna` | Oct 14, 2026 |
+ | **Apr 1, 2027** | `gpt-5.3-codex` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Apr 1, 2027** | `gpt-5.1`, `gpt-5.1-2025-11-13` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Jun 1, 2027** | `gpt-realtime-2` | Deprecated | `gpt-realtime-2.1` | Dec 1, 2026 |
+ | **Jun 1, 2027** | `gpt-live-1` | Deprecated | `gpt-live-1.1` | Dec 1, 2026 |
+ For speech migrations, see the [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime.md), the [GPT-Live guide](https://developers.openai.com/api/docs/guides/live.md), and the [transcription guide](https://developers.openai.com/api/docs/guides/transcription.md).
+ | ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
+ | **Dec 15, 2026** | Self-serve fine-tuning API and dashboard | Restricted access | See the [fine-tuning timeline](#update-to-openais-self-serve-fine-tuning). | May 7, 2026 |
+ | **Jan 11, 2027** | GPT-5.2, GPT-5.4, and GPT-5.4 mini with EU data residency and `service_tier: fast` or `priority` | Deprecated | The same models with EU data residency and Standard processing (`service_tier: default`), or the [GPT-6.2 model family](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md). | Nov 18, 2026 |
+ | **Feb 26, 2027** | `/v1/audio/translations` | Deprecated | [`/v1/realtime/translations`](https://developers.openai.com/api/docs/guides/realtime-translation.md) | Aug 26, 2026 |
+ - In CI, [retrieve each model](https://developers.openai.com/api/reference/resources/models/methods/retrieve) by its exact ID or [list models](https://developers.openai.com/api/reference/resources/models/methods/list). Check `shutdown_date` for both your current model and its proposed replacement. If the field is missing, check [Upcoming deprecations](#upcoming-deprecations) and [Past deprecations](#past-deprecations). A value of `null` means OpenAI hasn't announced a shutdown date.
+ Check which parameters and tools the recommended replacement supports.
+ - For `gpt-6.2-sol`, [check the API and model parameters](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.2-astra.md#update-api-and-model-parameters).
+ - For `gpt-6.1-terra` or `gpt-6-luna`, [follow the migration quickstart](https://developers.openai.com/api/docs/guides/latest-model/gpt-6-astra.md#migration-quickstart).
+ Before switching production traffic, use the same tasks to compare quality, latency, and cost per successful task, including usage from retries and corrections. If the old model has shut down, use saved outputs, timings, and usage as your baseline. If you have no saved results, compare the replacement against your application's targets.
+ On **December 15, 2026**, OpenAI will stop accepting new self-serve fine-tuning jobs and remove the **Fine-tuning** tab from the Platform dashboard. This moves the cutoff for new jobs up from January 6, 2027.
+ **Before December 15**, submit any new jobs and save any job details, training events, or checkpoint metrics you’ll need. After the shutdown, you won’t be able to check job status or history in the dashboard or through the API.
+ Save the job and file IDs together so you know which files each job used or produced.
+ 1. [List your jobs](https://developers.openai.com/api/reference/resources/fine_tuning/subresources/jobs/methods/list). While `has_more` is `true`, pass the last job's `id` as `after` to get the next page. If you only need one job and know its ID, [retrieve that job](https://developers.openai.com/api/reference/resources/fine_tuning/subresources/jobs/methods/retrieve) instead.
+ 2. Save one record per job with `id`, `model` (the base model), `fine_tuned_model`, `training_file`, `validation_file`, and the full `result_files` array. The `fine_tuned_model` and `validation_file` fields can be `null`, and `result_files` can be empty.
+ 3. If you use checkpoint models, [list the job's checkpoints](https://developers.openai.com/api/reference/resources/fine_tuning/subresources/jobs/subresources/checkpoints/methods/list) and save each `fine_tuned_model_checkpoint` with the job's `id`. To get the next page, pass the last checkpoint's `id` as `after`.
+ 4. Use the training, validation, and result file IDs to [download any available files](https://developers.openai.com/api/reference/resources/files/methods/content) you need and are allowed to keep.
+ The following endpoints under `/v1/fine_tuning` will shut down on December 15.
+ | Endpoint | What changes |
+ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
+ | `/jobs` and its subpaths | You can no longer create jobs, look up past jobs, or list events and checkpoints by job ID. |
+ | `/checkpoints/{fine_tuned_model_checkpoint}/permissions` and its subpaths | Organization owners can no longer list, grant, or revoke checkpoint access across projects through the API. Existing permissions remain in place. |
+ | `/alpha/graders/run` and `/alpha/graders/validate` | You can no longer run or validate standalone fine-tuning graders. |
+ | `/model_limits` | You can no longer retrieve training limits through the API. |
+ Use [`GET /v1/models`](https://developers.openai.com/api/reference/resources/models/methods/list) to find fine-tuned models your project can access. You can continue to use each model ID for inference through the Chat Completions and Responses APIs until its base model shuts down.
+ | Dec 15, 2026 | The self-serve fine-tuning API and the **Fine-tuning** tab in the Platform dashboard are no longer available. |
… diff truncated (57 added / 39 removed lines)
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
- Current hash: 9ff19fcbff873a22fc23429c7cbac05e201b4340d136b126cd814cbfe64ff94a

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
- Direct preference optimization
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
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
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Dev box
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ GPT-6.3 Astra
+ Our flagship model for your hardest projects
+ A reasoning model for coding, computer use, and document editing.
+ Full-duplex voice model for natural conversations with smooth interruption handling.
```

### openai.api.token-counting

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/guides/token-counting
- Change: changed
- Prior hash: 9d53704b52b9fcc28df49785ee54c942eeb0a635042f87930f252b099e223479
- Current hash: 7e385eae3d6f3e002bb0321b3fefa9a370ddfe3af270835731a86ab1a42a0370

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
+ You can use `file_id` (from the [Files API](https://developers.openai.com/api/reference/resources/files)) or `image_url` (a URL or base64 data URL). See [images and vision](https://developers.openai.com/api/docs/guides/images-vision.md) for details.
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
- Current hash: 485398e4877c0a2c48a3334b088798374a3ac6676f7773093aeaf93bd01d90b9

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Direct preference optimization
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Prompting GPT-Live for languages and regional accents
- November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
- Codex CLI 0.152.1
- $ npm install -g @openai/codex@0.152.1
- Guardian approval review now honors Node REPL policies provided through model metadata.
- Full Changelog : rust-v0.152.0...rust-v0.152.1
- Codex CLI 0.152.0
- $ npm install -g @openai/codex@0.152.0
- Vim mode supports / and ? searches within drafts, highlighted matches, and repeat navigation with n and N . ( #41586 )
- Rate-limit banners offer actions for checking usage, managing credits, resetting limits, and managing plans. ( #41742 )
- The terminal UI and codex exec show credential-refresh progress, including Amazon Bedrock reauthentication. ( #41239 )
- MCP server names can contain : , @ , / , and . , supporting package-style names throughout CLI commands and authentication. ( #41700 )
- Individual MCP tools support an output_token_limit setting, with consistent truncation across session resumes. ( #41421 )
- App-server clients can configure thread/shellCommand timeouts, including deadlines longer than one hour. ( #41384 )
- Vim-enabled composers now start fresh drafts in Insert mode, including after submitting messages or dispatching slash commands. ( #41921 )
- Automatic approval reviews can retain longer messages and a larger conversation transcript. ( #41931 )
- Automatic approval reviews preserve user instructions, answers, and valid authorizations across history compaction. ( #41660 , #41846 , #41852 )
- Resumed threads restore their saved working directory when none is supplied, and client metadata updates preserve filesystem permissions. ( #41567 , #41464 )
- MCP tools remain available through cache refreshes and remote plugin changes; authentication retries use refreshed helper-provided headers. ( #41336 , #41344 , #41396 , #41400 )
- Opening the model picker refreshes available models without losing the highlighted choice. ( #41467 )
- Fixed Windows sandbox execution with Microsoft Store PowerShell, subprocess hangs on terminal queries, and cursor-related display corruption in older JediTerm terminals. ( #41227 , #41436 , #41673 )
- Cloud task requests reject untrusted backend URLs and disable redirects to protect saved credentials. ( #41403 )
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Dev box
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ December 2026 November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
+ December 2026
+ 2026-12-12
+ Codex CLI 0.177.4
+ $ npm install -g @openai/codex@0.177.4
+ Full Changelog: rust-v0.177.3...rust-v0.177.4
+ 2026-12-11
+ Codex CLI 0.177.3
+ $ npm install -g @openai/codex@0.177.3
+ GPT-6.3 Astra is now the default model in the bundled catalog and is available on Amazon Bedrock and Google Vertex AI. ( #67276 )
+ Hide unsupported Persistent reasoning options on Bedrock and Vertex AI, and Fast mode on Vertex AI. ( #67276 )
+ Full Changelog: rust-v0.177.1...rust-v0.177.3
+ 2026-12-11
+ Codex CLI 0.177.1
+ $ npm install -g @openai/codex@0.177.1
+ Full Changelog: rust-v0.177.0...rust-v0.177.1
+ 2026-12-11
+ Codex CLI 0.176.1
+ $ npm install -g @openai/codex@0.176.1
+ Full Changelog: rust-v0.176.0...rust-v0.176.1
… diff truncated (1053 added / 2045 removed lines)
```

### openai.codex.models

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/models
- Change: changed
- Prior hash: 3eccb5eca3c95ee93999ca57b466a4ba2fb1ccd3275e65bb8ae22a02e94908c5
- Current hash: 34cc5330d46b09e0d77896294e809b86742c24faedd48709e99ce194bca2fc80

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Direct preference optimization
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Prompting GPT-Live for languages and regional accents
- GPT-5.5 retirement: See replacement models and migration
- steps .
- such as GPT-6.2 Astra.
- both GPT-6.2 models. New Work chats start with GPT-6.2 Sol at Light on
- supported consumer plans or Medium in Enterprise workspaces with the model
- enabled. Move the Power slider toward Smarter for deeper reasoning or
- Faster for faster, lower-cost work. Open Advanced to choose a specific
- model or reasoning effort from the options available to your account.
- GPT-6.2 Astra and GPT-6.2 Sol are now available in ChatGPT Work and Codex on
- supported plans and clients . For demanding
- work across code, apps, or research, choose GPT-6.2 Astra. In Codex, try Astra to
- trace a bug across services, fix it, and test the change. See
- Prompting GPT-6.2 in Codex .
- Choose GPT-6.2 Sol for
- everyday coding, writing, and work across several sources. It costs fewer credits
- per token than GPT-6.2 Astra at Standard speed .
- Choose GPT-6.2 Astra for demanding projects, such as diagnosing a bug across services or turning research into a presentation that follows your template.
- Astra
- Performance close to GPT-6 Astra for complex work at a lower cost. Consider it for repeated, long-running work across code, apps, and documents.
- To use a longer context window in Codex, set model_context_window in
- GPT-6.2 Astra and GPT-6.2 Sol each support a context window of up to 1 million tokens.
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Dev box
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ See the replacement models for GPT-5.6 Sol and
+ Terra and GPT-5.5 .
+ such as GPT-6.3 Astra.
+ With GPT-6.3 Astra, use Persistent mode
+ when you want Codex to work through several stages of a task on its own.
+ GPT-6.3 Astra and GPT-6.2 Sol. The starting model and effort can vary by plan
+ and workspace. Move the Power slider toward Smarter for deeper reasoning
+ or Faster for faster, lower-cost work. Open Advanced to choose a
+ specific model or reasoning effort from the options available to your account.
+ If GPT-6.3 Astra appears in your model picker,
+ choose it for demanding work across code, apps, or research. In Codex, try
+ Astra to trace a bug across services, fix it, and test the change.
+ Choose GPT-6.2 Sol for everyday coding, writing, and work across several sources.
+ 6.3 Astra
+ Build a screen from a mockup, refine an animation to match a storyboard, or check a study’s assumptions against its data.
+ codex -m gpt-6.3-astra
+ Additional models
+ An earlier Astra model for complex coding and research tasks.
+ 6 Astra
+ An earlier Sol model with a default context window of 500,000 tokens in Codex and ChatGPT Work.
… diff truncated (67 added / 56 removed lines)
```

### openai.codex.plan-usage

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/pricing
- Change: changed
- Prior hash: fb719a26a5252a1de850f2af91ed1b68ec54a1fb06d41f78e872cc54c5b66c2c
- Current hash: 3a2227a353b2bcd0afa58f6b8113bccc9e3d1dde9ef7761e661fa254a66802df

```diff
- Using GPT-6.2
- Agent Builder Overview
- Node reference
- Safety in building agents
- Evals Getting started
- Working with evals
- Prompt optimizer
- External models
- Direct preference optimization
- Advanced integrations
- Ad Account
- Audit Logs
- Campaigns
- Ad Groups
- Ads
- Insights
- Files
- Conversion Setup
- Prompting GPT-Live for languages and regional accents
- GPT-6.1 Sol and GPT-6 Luna
- access on Pro $500
- For model guidance, see GPT-6.1 Sol ,
- GPT-6.2 Sol , and Models .
- usage limits as Plus for most features.
- GPT-5.6 Sol, Terra, and Luna rates remain unchanged. Credit prices alone don’t determine
- included subscription usage; check your
- usage dashboard for current limits.
- 100 credits
- 500 credits
- 100 credits
- 500 credits
- A typical GPT-5.6 Sol task may use 2-15 credits.
- For USD usage-based billing, GPT-6.2 Astra at Standard speed costs $8
- per million input tokens, $0.40 per million cached input tokens, and
- $40 per million output tokens. GPT-6.2 Sol costs $2, $0.10, and $10
- per million input, cached input, and output tokens, respectively. See
- GPT-5.6 Sol’s promotional pricing is available at least through November 21, 2026.
- GPT-6.2 Astra and GPT-6.2 Sol are available on Plus, Pro, Business, Enterprise,
- and Edu in ChatGPT Work on web, mobile, and desktop, and in the Codex app and CLI.
- Both models are off by default in Enterprise and Edu workspaces. An administrator
+ Using GPT-6.3
+ Persistent reasoning
+ Audio understanding
+ Video understanding
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Video understanding
+ Audio understanding
+ Health alerts
+ Training
+ Security and Guardrails
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Dev box
+ Evaluating and tuning GPT-Live conversations with Audio Understanding
+ Model options include GPT-6.3 Astra,
+ GPT-6.2 Sol, and GPT-6 Luna
+ Ultrafast (on eligible tiers)
+ Compare GPT-6.3 Astra and
+ GPT-6.2 Sol , or see all models .
+ GPT-6.3 Astra
+ 18-150
+ 18-150
+ usage limits as Plus for most features. GPT-6.3 Astra usage limits
+ differ on these plans.
+ On ChatGPT Business, Fast uses the Standard rate through December 31, 2026.
+ GPT-6.3 Astra
+ With GPT-6.3 Astra, audio and video use input tokens. For video, sampled frames
+ count as image input. Any audio processed counts as 20 input tokens per second.
+ There’s no separate video fee.
+ Check your usage dashboard for your
+ plan’s current limits.
+ GPT-6.3 Astra
+ A typical Codex task with GPT-6.2 Sol may use 2–15 credits.
+ For USD usage-based billing at Standard speed, GPT-6.3 Astra and
… diff truncated (55 added / 47 removed lines)
```

## Volatile noise (ignored)

_None._

## Sources not fetched (not reviewed this run; snapshots unchanged)

- `hermes.docs.cli-commands` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
- `hermes.docs.fallback-providers` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
- `hermes.docs.mixture-of-agents` — unsafe_redirect: Redirect target host is not allowlisted: hermesagent.com
