# Nexus vendor-intelligence review

Generated: 2026-12-05T17:17:46.895Z

Summary: 36 sources reviewed; 30 material; 0 volatile noise; 6 unchanged; 0 not fetched.

## Material changes

### anthropic.claude-code.changelog

- Vendor: Anthropic
- Source: https://code.claude.com/docs/en/changelog
- Change: changed
- Prior hash: 147e9981b145039d4092df560b72b7695f84db30173fe9858597bfbb85b6163a
- Current hash: 09f470b64fb0c9c94e26f7e026d13a890f3796d635a8fade4f5129609f3d890a

```diff
+ **2.1.337**
+ December 4, 2026
+ * Added `overflowY="scroll"` for a mod's pane, unbound chords in `ui.key`, a spinner for a running `Progress`, and clickable file paths in a mod's Markdown
+ * Added `/plugin install <git address>` in the terminal: type or paste a `git@`, `https://` or `owner/repo` address to install a plugin and use it right away
+ * Added picture cards for mods: in the terminal, a `Button` can hold `Box` and `Image` elements as one control
+ * Added `built_in` to the MCP server details that hooks receive: Claude Desktop sets it on its own servers, some of which run commands or control the computer
+ * Added "Run in background" for a running skill in Desktop, cloud and Remote Control sessions, except on third-party providers; `background: false` in its frontmatter keeps it in the conversation
+ * \[VSCode] Added a View button to the notification for a session that waits behind another one in the same panel
+ * Self-hosted runner: Changed a session re-opened with nothing to run to be released at `--release-idle-session-min` if that is sooner; a `ready_idle_sessions` metric counts such sessions
+ * Changed most warnings, errors and notices in the conversation to start with a ∷ mark, so they are easier to tell apart from Claude's replies
+ * Changed `claude plugin configure`, `claude plugin install --config` and `/plugin install` to refuse options for a plugin that your organization blocks
+ * Changed ← and `/background` to refuse a session that uses `CLAUDE_CODE_OAUTH_TOKEN` from your shell when your saved login belongs to another organization
+ * Changed number shortcuts above the prompt, such as a survey's, to ignore a digit that was pasted or recalled from history; it stays in the prompt as text
+ * Changed sign-in to an Enterprise Admin Console organization to keep the computer's managed allow rules and default mode, and its status line and MCP server list unless the console has its own
+ * Changed `claude -p` and SDK runs to end with `is_error: true` and exit 1 when auto mode could not check an action; set `CLAUDE_CODE_DISABLE_UNCHECKED_ACTIONS_ERROR=1` to opt out
+ * Changed `allowedMcpServers` to no longer block Claude Code's own Artifacts server; `deniedMcpServers` and your organization's Artifacts setting still do
+ * Changed a click that brings the terminal window to the front to also act on the tab, agent row or suggestion under the pointer, in fullscreen mode
+ * Changed `←` to open agent view on the first press right after you empty the prompt or move through prompt history, instead of asking for a second press
+ * Changed self-hosted runners to tell Anthropic's service when their host asks for another model provider, defaults to plan or accept edits mode, or bans auto mode in managed settings
+ * Changed dialogs to take fewer lines: text fields have no border, and the output style and theme menus are more compact
+ * \[VSCode] Changed proposed diffs: saving one accepts the edit with no click in it first, and its Accept and Reject icons show at once beside a Claude tab
+ * \[VSCode] Changed permission requests to show soon after you stop using an open menu, not up to 20 seconds later, unless a screen reader is in use
+ * \[VSCode] Changed `vscode://anthropic.claude-code/open` links to accept prompts over 5,000 characters again
+ * \[VSCode] Changed plugin installs to ask only for required options that have no default, with no restart banner after saving them
+ * \[VSCode] Removed the warning about reading outside the project from permission cards for reads and searches in the new look
+ * Improved memory use of terminal, desktop app and VS Code sessions and of `claude -p`
+ * Improved auto mode on gateways, cloud providers and self-hosted runners: when its safety check is refused or may be blocked, Claude or the session's error says so and who can fix it
+ * Improved detection of streamed replies damaged on the way, so fewer tool calls run on incomplete input
+ * Improved MCP tool calls after compaction on third-party providers or with telemetry or feature flags turned off: Claude now knows which tools it had loaded and can load them again
+ * Improved the file shown when you click a path: it scrolls to the end, ctrl+x tab lets you scroll and close it by keyboard, and paths in replies are underlined only where it can open
+ * Improved mod panes: tabs keep their scroll place, tabs that don't fit are counted (`+5 more`), and PgUp and PgDn scroll while a text field has focus
+ * Improved plugins installed by `claude plugin install` in another terminal or by a SessionStart hook: an open session can now load them without `/reload-plugins`
+ * Improved key hints in many dialogs: one order and wording, and the first Ctrl+C says what a second one does
+ * Improved auto mode to read a short reply such as "yes" together with Claude's question in more sessions, including Remote Control and Team and Enterprise cloud sessions
+ * Improved the spacing and wording of permission prompts: shorter for shell commands and plan mode, with the command set apart
+ * Improved memory use in long fullscreen sessions where Code Mode scripts make many MCP calls
+ * \[VSCode] Improved the new look: the sessions view follows VS Code's own lists with New session and New group in its title bar, and most tool text opens in an editor only from "Open in editor"
+ **85 bug fixes**
+ * Fixed more cases of Claude and artifact publish prompts calling an artifact private when other people can open it
+ * Fixed Claude losing the git branch and status after a compaction in folders where `git status` is slow
… diff truncated (996 added / 0 removed lines)
```

### anthropic.platform.access-transparency

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/access-transparency
- Change: changed
- Prior hash: 204227187b4518316d41a9b3fbbd6bcb4dd0abd70ac1246f9327f390ad5f2226
- Current hash: 12144afe10a48992094146a21b1469c5cb2aafd9ab4755da11da654f41183ff1
- Surface: Anthropic API compliance — Access Transparency (api-compliance)
- Surface note: Access Transparency is a human-access audit facility covering specific Anthropic API customer-data surfaces only. It is NOT Claude Max usage telemetry and does not cover the excluded consumer/application surfaces. Changes here classify strictly under the API-compliance surface and must never be reported as Max or consumer usage telemetry.
- Explicitly excludes: Claude Max plan usage telemetry; Claude consumer application (Claude.ai) surfaces; Claude Code local session telemetry; Claude mobile and desktop application usage

```diff
- Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. Anthropic also enables Access Transparency when it [approves your whole organization for customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You can’t turn Access Transparency off in the Claude Console or through the API.
- If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls and doesn’t already have Access Transparency, you don’t need to request it. On Claude Platform, it turns on automatically the first time you start connecting customer-owned storage, attach a customer-managed key, or turn off Anthropic Human Review.
- When Anthropic approves your whole organization for [customer-managed encryption keys](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), it also enables Access Transparency for the organization. This happens at approval, before you attach a key. On Claude Platform, if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You don’t need to request Access Transparency separately. Access Transparency still doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
- On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/settings/security) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
+ Access Transparency is available to eligible customers. For eligibility, refer to your contract terms or contact your Anthropic account representative. Anthropic also enables Access Transparency when it [approves your whole organization for customer-managed keys](https://platform.claude.com/docs/en/manage-claude/access-transparency#access-transparency-with-customer-managed-keys). On Claude Platform or Claude Models on Google Cloud (Anthropic managed), if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You can’t turn Access Transparency off in the Claude Console or through the API.
+ If your organization has [Enterprise Frontier Safeguards](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview) or Enterprise Data Controls and doesn’t already have Access Transparency, you don’t need to request it. On Claude Platform or Claude Models on Google Cloud (Anthropic managed), it turns on automatically the first time you start connecting customer-owned storage, attach a customer-managed key, or turn off Anthropic Human Review.
+ When Anthropic approves your whole organization for [customer-managed encryption keys](https://platform.claude.com/docs/en/manage-claude/cmek) (CMEK), it also enables Access Transparency for the organization. This happens at approval, before you attach a key. On Claude Platform or Claude Models on Google Cloud (Anthropic managed), if you got access through Enterprise Frontier Safeguards or Enterprise Data Controls, attaching your first key turns on Access Transparency instead, unless it’s already on. You don’t need to request Access Transparency separately. Access Transparency still doesn’t cover content in claude.ai. See [What Access Transparency does not cover](https://platform.claude.com/docs/en/manage-claude/access-transparency#what-access-transparency-does-not-cover).
+ On Claude Platform on AWS, sign in to the Claude Console from the AWS Console with the Admin role. Turn on the **Compliance API** toggle on the [Compliance](https://platform.claude.com/data-controls/compliance) page. Then, read the feed. Your IAM policy must allow `UpdateComplianceSettings` for the toggle and [`ListComplianceActivities`](https://platform.claude.com/docs/en/api/claude-platform-on-aws-iam-actions#compliance) for the feed. The `AnthropicFullAccess` policy includes both.
```

### anthropic.platform.authentication

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/authentication
- Change: changed
- Prior hash: 7978f68ef204153c1039a3f82fce995662b351af38d8b31950d3348d0b894014
- Current hash: b7a0ae941c25a886206c4c53f2337ca0e5b971967b3aed17944d87366fbec604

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
+ VERSION=2.16.0
+ OS=$(uname -s | tr '[:upper:]' '[:lower:]')
… diff truncated (98 added / 271 removed lines)
```

### anthropic.platform.data-retention

- Vendor: Anthropic
- Source: https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
- Change: changed
- Prior hash: 769d1a786063a9eaf2204224eeb7db7ec9eee8e55c43dcce90868dc8c891cd75
- Current hash: 825e3f9bd59fc689b8c75b094a6be164b07cc586a1d7534f8c235b1d8a6719dd

```diff
- Anthropic now offers three data handling arrangements for the Claude API: [legacy zero data retention (Legacy ZDR)](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#zero-data-retention-zdr-scope), [HIPAA readiness](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#hipaa-readiness), and [Enterprise Frontier Safeguards (EFS ZDR)](https://platform.claude.com/docs/en/manage-claude/enterprise-frontier-safeguards/overview). The [feature eligibility table](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) lists which API features Legacy ZDR and HIPAA readiness cover. For Anthropic’s standard retention policies outside these arrangements, see the [commercial data retention policy](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and the [consumer data retention policy](https://privacy.claude.com/en/articles/10023548-how-long-do-you-store-my-data).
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
+ * **Claude Platform on AWS:** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Platform on AWS supports. For requirements and setup, see [HIPAA readiness on Claude Platform on AWS](https://platform.claude.com/docs/en/build-with-claude/claude-platform-on-aws#hipaa-readiness).
+ * **Claude Models on Google Cloud (Anthropic managed):** HIPAA readiness applies to the [eligible features](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention#feature-eligibility) that Claude Models on Google Cloud (Anthropic managed) supports. For requirements and setup, see [HIPAA readiness on Claude Models on Google Cloud (Anthropic managed)](https://platform.claude.com/docs/en/build-with-claude/claude-models-on-google-cloud/anthropic-managed#hipaa-readiness).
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
- Current hash: 32430149308e0347197f66b142a534fa272a4e9447808e89ae4e5a7c0ea92d0b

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
+ ### December 4, 2026
+ * [File checks](https://platform.claude.com/docs/en/manage-claude/inference-hooks-file-checks) for Inference hooks are in beta for Claude Enterprise organizations. Your AI security server can allow or deny some files that members upload on claude.ai before they’re stored.
+ ### December 3, 2026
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
+ * With the `thinking-binding-controls-2026-08-01` beta header, `input_transformations` gains a second entry type, `thinking_mismatch_allowed`. It names a thinking block that failed the [prefix check](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#prefix-check) but reached the model unchanged, because the API didn’t enforce the check on that request. Log these entries to find edits to `system`, `tools`, or earlier messages before you enforce the check with [`prefix_mismatch_behavior`](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#preserved-thinking-controls). See [Watch production traffic](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#watch-production-traffic).
+ * Thinking blocks from Claude Fable 5.1 and Claude Mythos 5.1 are [preserved across turns](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking) only for the model that produced them or a newer one. The API drops a block replayed to an earlier model. On Claude Fable 5.1, the API also [checks that nothing before a block has changed](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#prefix-check). If `system`, `tools`, or an earlier message changed, replaying the block returns a 400 error for accounts that are new on or after August 31, 2026. On Claude Models on Google Cloud (Google managed) and Amazon Bedrock, that [goes by first use of any Claude model there](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#outcomes). The `thinking-binding-controls-2026-08-01` beta header reports dropped blocks in an `input_transformations` response field. It also lets you [set `prefix_mismatch_behavior`](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks#preserved-thinking-controls) to reject or drop blocks that fail the check.
+ * You can now create **personal keys** and **service account keys** in the Claude Console. They act as you or as a [service account](https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts), with that account’s permissions. They stop working when you leave the organization or the service account is archived. These keys let organization admins more easily track usage for each account and ensure key usage is legitimate. You can scope one of these keys to a single workspace or to the organization. A key scoped to the organization [works on admin endpoints and in any workspace](https://platform.claude.com/docs/en/manage-claude/api-keys#select-a-workspace) where its account is a member and can use the API. Workspace API keys remain supported as a legacy option. See [Key types](https://platform.claude.com/docs/en/manage-claude/api-keys#key-types) on the Developer API keys page.
+ * We’ve added the `anthropic-workspace-id` response header to the Claude API. It carries the `wrkspc_`-prefixed ID of the workspace that the request’s API key or access token resolved to, including your organization’s default workspace. See [Identify the workspace behind an API response](https://platform.claude.com/docs/en/manage-claude/workspaces#identify-the-workspace-behind-an-api-response).
+ * You can now set an expiration when you create an API key or an Admin API key. You create them on the Claude Console’s [API keys](https://platform.claude.com/settings/keys) and [Admin keys](https://platform.claude.com/settings/admin-keys) pages. Choose a preset, a custom duration, or **Never**. For keys with a lifetime of at least 7 days, Anthropic emails the creator before expiration. Existing keys are unaffected. The Admin API reports each key’s expiration in the `expires_at` field of [List API Keys](https://platform.claude.com/docs/en/api/beta/organization/api_keys/list). See [Key expiration](https://platform.claude.com/docs/en/manage-claude/api-keys#key-expiration) in the Developer API keys guide.
+ * We’ve added two new **Last used at** and **Cost** columns and the ability to sort by any column on the [API keys](https://platform.claude.com/settings/keys) page of the [Developer Console](https://platform.claude.com/).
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
- Current hash: 0576aaf2e38a2ee7d9784d170656d61594fb517ac70dae89ccd721c9b1afbca7

```diff
- Version: v2-2026-11-18T151559Z
- AI agents can authenticate and pay for Actor runs without an Apify account using agentic payments. Instead of an API token, the request carries a payment credential that both authorizes and pays for the call. Apify supports the [x402 protocol](https://docs.apify.com/platform/integrations/x402) (`PAYMENT-SIGNATURE` header) and [Skyfire](https://docs.apify.com/platform/integrations/skyfire) (`skyfire-pay-id` header).
- Agents can also pay once with x402 or the [Machine Payments Protocol (MPP)](https://docs.apify.com/integrations/mpp) and receive a temporary API token with a fixed spend cap from the Apify Agent General Interface (AGI) at [https://agi.apify.com](https://agi.apify.com). Use that token as a regular `Bearer` token.
+ Version: v2-2026-12-04T092717Z
+ AI agents can pay for Actor runs without an Apify account. An agent pays once with the [x402 protocol](https://docs.apify.com/integrations/x402), the [Machine Payments Protocol (MPP)](https://docs.apify.com/integrations/mpp), a card, or [Skyfire](https://docs.apify.com/integrations/skyfire), and receives a temporary API token with a fixed spend cap from the Apify Agent General Interface (AGI) at [https://agi.apify.com](https://agi.apify.com). Use that token as a regular `Bearer` token.
```

### apify.integrations.mcp

- Vendor: Apify
- Source: https://docs.apify.com/mcp
- Change: changed
- Prior hash: 8b6767ed8b9bf38984fc9d638342c003223c30cbf861d7ae2bff5bda8eb6f597
- Current hash: f2185e0149ac3ee7701ac806428b8c572a80d8417ad894ec8fe8ea0594c346ab

```diff
- To connect a coding agent such as Claude Code, Cursor, GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
- Structured output schemas
- The hosted Apify MCP server at `https://mcp.apify.com` supports *output schema inference* for structured Actor results. Actor tools automatically include inferred output schemas with field-level type information. This helps AI agents understand the expected result structure before calling an Actor. The local stdio server does not support this feature.
- | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input and output schema, README (summary when available, full otherwise), and pricing |
+ To connect a coding agent such as Claude Code, Grok Build (formerly Cursor), GitHub Copilot, or Codex, install the [Apify plugin](https://docs.apify.com/agents/plugins.md) instead. It sets up this server together with [Agent Skills](https://docs.apify.com/agents/skills.md) in one step.
+ | `fetch-actor-details` | `actors` | ✅ | Retrieve detailed information about a specific Actor, including its input schema, README (summary when available, full otherwise), and pricing. Returns the output schema on request |
+ ## Actor output schemas
+ The MCP server tells your AI what an Actor returns before the Actor runs. The output schema is the `fields` definition from the [dataset schema](https://docs.apify.com/storage/dataset-schema.md) that the Actor declares for its default dataset. The server never derives a schema from the results of past runs, so an Actor that declares no `fields` has no output schema.
+ The output schema is available in two places, on both the hosted server and the local stdio server:
+ * `fetch-actor-details` returns the declared schema as JSON Schema, with field descriptions and examples, when you set `outputSchema` to `true` in the `output` parameter. The tool leaves it out by default.
+ * Each Actor tool, such as `apify--instagram-scraper`, lists the declared field names and types in its `outputSchema`, under `storages.datasets.default.itemsSchema`. Descriptions and examples are left out to keep the tool list small.
+ The result of an Actor tool call doesn't repeat the schema. It returns the dataset ID, which is all `get-dataset-items` needs to read the results. When the platform reports them, it also returns `fields`, the list of fields the run produced, which you can use to select columns.
+ `fetch-actor-details` returns a declared schema of up to 64 KB in full. For a larger schema, it returns field names and types only and says so in the response. If the field names and types are larger than 64 KB as well, it returns no schema, and the Actor tool lists no fields in its `outputSchema`.
+ For an Actor with [multiple datasets](https://docs.apify.com/storage/dataset-schema/multiple-datasets.md), the output schema describes the `default` dataset only.
```

### apify.sdk.javascript.changelog

- Vendor: Apify
- Source: https://docs.apify.com/sdk/js/reference/changelog
- Change: changed
- Prior hash: 0a481d6a9b075eb0669655ce3a9ddc8ef5b132f6afd939aa0e087882e50ec72b
- Current hash: bfe92b7a8288c36730c40e089d18f88a19b8dd73a29cccda06c48f177613a429

```diff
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
- Current hash: 1ab53c76a155ba02f8873a6a8cc5266d13ae9ab61242e024fab16d7e4cf34c60

```diff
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
- Source: https://exa.ai/docs/contents/quickstart.md
- Change: changed
- Prior hash: 99d3a68ab85a58b98a45b51026f264cfd156901eabb0fec166ccd0cade89fb2f
- Current hash: 37a4c18165a4842b711e92808c94236dcee68d2f5e7ba476dfd2b8946aa70ecd

```diff
- Pass one or more URLs or document IDs and request highlights for the parts relevant to your task. In HTTP requests, provide them in `ids`:
- "ids": ["https://exa.ai/blog/dynamic-highlights"],
- > "ids": ["https://example.com/research-paper"],
- > "ids": ["https://example.com/technical-report"],
- > "ids": ["https://example.com/company"],
- > "ids": ["https://example.com/company"],
- "ids": ["https://docs.example.com"],
+ "urls": ["https://exa.ai/blog/dynamic-highlights"],
+ > "urls": ["https://example.com/research-paper"],
+ > "urls": ["https://example.com/technical-report"],
+ > "urls": ["https://example.com/company"],
+ > "urls": ["https://example.com/company"],
+ "urls": ["https://docs.example.com"],
```

### exa.docs.index

- Vendor: Exa
- Source: https://exa.ai/docs/llms.txt
- Change: changed
- Prior hash: edf6d30b764175bfdf4301c6dd622454168bd8ecffbe991e7bcedc36129963ca
- Current hash: 60db7aee8d5fe0c0f4e99e2bfb8a04ef92405b34626c6e2d0432d5c3f6dc92c6

```diff
- - [Managing Your Team](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
+ - [Exa Decisions](https://exa.ai/docs/search/decisions.md): Ask structured questions about the results a search retrieves and get typed answers your code can act on.
+ - [Podcasts](https://exa.ai/docs/search/data/podcasts.md): Find podcast episodes by topic, filter to podcast sources, and retrieve transcripts with Exa Search.
+ - [Team Management](https://exa.ai/docs/admin/team-management.md): Create a team for your organization, invite members, and manage billing in the Exa dashboard.
+ - [EU Data Residency](https://exa.ai/docs/admin/security/eu-data-residency.md): Send Exa Search and Contents requests to the EU endpoint, api.eu.exa.ai, so they are processed in the European Union.
```

### exa.docs.search

- Vendor: Exa
- Source: https://exa.ai/docs/reference/search
- Change: changed
- Prior hash: 8b10e4253253744f73eb5801abb3d96a63432b2667080d2091ded0cdd5fd06b6
- Current hash: 1960ebdfcd77a48fe578b90c39f1e88dc17d27ff2ebcd3bd8a0fcdb7ebaa51c2

```diff
- `startPublishedDate`, `endPublishedDate`, `moderation`, and
- `compliance`; a request that sets any other parameter is
- rejected. Lite serves content directly from Exa’s regularly
- refreshed search index, without fetching pages at query time.
- Freshness options that require live fetching are not supported.
- `endPublishedDate`, `moderation`, and `compliance`; a request that
- sets any other parameter is rejected. Lite serves content directly
- from Exa’s regularly refreshed search index, without fetching pages
- at query time. Freshness options that require live fetching are not
- field at `path` is accepted and has no effect. Codes are an open
- set: tolerate codes you do not recognize.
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
+ shut_down: Shut down or stopped operating
+ sells_to_businesses:
+ type: noul
+ instructions: Does Mailgun sell mainly to businesses rather than to consumers?
+ decisionPrompt:
+ maxLength: 5000
+ pattern: \S
+ Guidance applied to every question, such as which company the
… diff truncated (204 added / 11 removed lines)
```

### firecrawl.docs.index

- Vendor: Firecrawl
- Source: https://docs.firecrawl.dev/llms.txt
- Change: changed
- Prior hash: fe7fbbe39463ed0c4646eb9599a0128a616c9e851a3155b7e9e2c5b73dcb5c26
- Current hash: d35fff24236553f50108d0a1b47da997621704d9b9f38c9336cb279df641a0ef

```diff
- - [v1-openapi](/api-reference/v1-openapi.json)
- - [v1-openapi](/es/api-reference/v1-openapi.json)
- - [v0-openapi](/es/v0/api-reference/v0-openapi.json)
- - [v1-openapi](/fr/api-reference/v1-openapi.json)
- - [v0-openapi](/fr/v0/api-reference/v0-openapi.json)
- - [v1-openapi](/ja/api-reference/v1-openapi.json)
- - [v0-openapi](/ja/v0/api-reference/v0-openapi.json)
- - [v1-openapi](/pt-BR/api-reference/v1-openapi.json)
- - [v0-openapi](/pt-BR/v0/api-reference/v0-openapi.json)
- - [v0-openapi](/v0/api-reference/v0-openapi.json)
- - [v1-openapi](/zh/api-reference/v1-openapi.json)
- - [v0-openapi](/zh/v0/api-reference/v0-openapi.json)
+ > Firecrawl is the knowledge infrastructure to make your agents smarter. It connects your agents to the web, and to Alexandria, our library of everything else. Use Firecrawl for any question that needs current or sourced facts, like companies, people, laws, filings, papers, prices, or any page on the web. Connect through the MCP server, the CLI, the SDKs or the API, all with one key. In Alexandria, discover a data tool, check its inputs and price, then run it.
```

### firecrawl.product.changelog

- Vendor: Firecrawl
- Source: https://www.firecrawl.dev/changelog
- Change: changed
- Prior hash: 4b4cadaa85c24ab737494b2e0e5f2674058534b3c425870aac4d83f2ba6bf430
- Current hash: 559ca4e8adc20c77984d473a88d21fe35cb2ab50755cbde6d6a958e23548b931

```diff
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
- Current hash: dd0a1acfa1fb6a94938592603929363104e54e1443e21a9d781eb8cf7d449bec

```diff
+ ## December 4, 2026 {% id="12-04-2026" %}
+ * **Durable implicit caching (SSD) for Gemini 4 models**: Gemini 4 models can
+ now store evicted implicit cache prefixes in encrypted durable storage (SSD)
+ for up to 12 hours to increase cache hit rates, at no extra storage fee.
+ Projects with an approved zero data retention (ZDR) exception remain on
+ in-memory caching. See [Implicit caching](/docs/caching#implicit-caching)
+ [Zero data retention](/docs/zdr#customer-data-retention-and-achieving-zero-data-retention)
+ ## December 3, 2026 {% id="12-03-2026" %}
+ * **Mid-conversation system instructions (Public Preview)**: The Interactions
+ API now supports `system_input` steps (`v1beta`). Send new system
+ instructions or update function tools (`added_tools` and `removed_tools`)
+ mid-conversation without invalidating the prompt cache.
+ Mid-conversation system instructions work with Gemini 4 models
+ (`gemini-4-carbon`, `gemini-4-neon`, and `gemini-4-hydrogen`) in the
+ Interactions API. See the
+ [Mid-conversation system instructions](/docs/mid-conversation-instructions)
+ guide.
+ ## December 2, 2026 {% id="12-02-2026" %}
+ * **Gemini 4 Live (`gemini-4-live`)**: Released
+ [Gemini 4 Live](/docs/models/gemini-4-live) (`gemini-4-live`) on the
+ [Gemini Live API](/docs/live-api). It unifies fast default dialogue and
+ deeper background reasoning on one endpoint. Omit `thinking_level` (or set
+ `MINIMAL`) for over 3x faster Time to First Audio than Gemini 3.8 Live. Set
+ `thinking_level` to `LOW`, `MEDIUM`, or `HIGH` for multi-step reasoning and
+ asynchronous tool use.
+ New capabilities include the extended voice library (over 2,000 preset
+ voices), custom [voice replication](/docs/voice-replication) for Tier 3
+ projects (designed voices are not supported),
+ [Proactive Video](/docs/live-api/capabilities#proactive-video),
+ mid-session instruction and tool updates via
+ [`send_context_update`](/docs/live-api/session-management#context-updates),
+ and upgraded telephony VAD. Token
+ [pricing](/docs/pricing#gemini-4-live) matches Gemini 3.8 Live, with higher
+ paid-tier [rate limits](/docs/rate-limits#gemini-4-live). See
+ [Live API capabilities](/docs/live-api/capabilities) and
+ [Thinking in the Live API](/docs/live-api/thinking).
+ * **Gemini 4 Live Translate (`gemini-4-live-translate`)**: Released
+ [Gemini 4 Live Translate](/docs/models/gemini-4-live-translate)
+ (`gemini-4-live-translate`) on the [Gemini Live API](/docs/live-api) for
+ real-time speech-to-speech translation across more than 70 languages
… diff truncated (96 added / 0 removed lines)
```

### gemini.api.deprecations

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/deprecations
- Change: changed
- Prior hash: 7d4db66565922a2b13917cb365c318ceb3b6426dbb61203e82b973cfb87925e8
- Current hash: 6ab7d83884da10639f6efabd1971080e97766a70fb72db992d4e2c53e43b743c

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
+ * `gemini-4-live`
+ * December 2, 2026
+ * `gemini-4-live-translate`
+ * December 2, 2026
+ * `gemini-4-live`
+ * `gemini-4-live`
```

### gemini.api.models

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/models
- Change: changed
- Prior hash: 67811c9407eebf43ffa166970b323fe1c32a3cb6a004a7040b23915bee5d4ba6
- Current hash: 1550c3898f064df1051cfe0b277b9afd718acd5bfa0a3c6bd5e72360112dd8fa

```diff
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
- {% card badge="Preview" description="Low-latency, real-time speech to speech translation model that supports 70+ languages." href="/docs/models/gemini-3.5-live-translate-preview" icon="translate" title="Gemini 3.5 Live Translate" variant="model" /%}
- {% card badge="Preview" description="Legacy Live API preview model. We recommend updating to Gemini 3.8 Live." href="/docs/models/gemini-3.1-flash-live-preview" icon="settings_voice" title="Gemini 3.1 Flash Live" variant="model" /%}
- and is no longer available to select in Google AI Studio (API access to the 2.5
- models is limited to existing users). Effective December 1, 2026, all API
- requests to `gemini-2.5-flash` will automatically route to
- [Gemini 3.5 Flash-Lite migration guide](/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite)
- before December 1, 2026.
- * [Gemini 2.5 Flash](/docs/models/gemini-2.5-flash)
- * Our best price-performance model for low-latency, high-volume tasks that
- require reasoning.
- * `gemini-2.5-flash`
- is no longer available to select in Google AI Studio (API access to the 2.5
- models is limited to existing users). Effective December 1, 2026, all API
- requests to `gemini-2.5-pro` will automatically route to
- [Gemini 3.8 Flash migration guide](/docs/whats-new-gemini-3.8#migrate-to-gemini-3-8-flash)
- before December 1, 2026.
- * [Gemini 2.5 Pro](/docs/models/gemini-2.5-pro)
- * Our most advanced model for complex tasks, featuring deep reasoning and
- coding capabilities in the 2.5 family.
- * `gemini-2.5-pro`
- * The default option for most low-latency voice agent experiences and real-time
- dialogue without reasoning delays.
- * Our high-reasoning audio-to-audio model, recommended when higher background
- reasoning is required during live interactions.
- * Legacy audio-to-audio preview model. We recommend updating to Gemini 3.8 Live.
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ * *Modalities* **Text, Image, Audio, Video, Documents (PDF, Office, OpenDocument)**
+ {% card description="Real-time multimodal audio model with fast default responses, optional configurable thinking levels, over 2,000 expressive voices, and Proactive Video." title="Gemini 4 Live" variant="model-card" %}
+ * *Model code* **gemini-4-live**
+ * *Context* **128K tokens**
+ * *Max output* **64K tokens**
+ * *Modalities* **Audio, Video, Image, Text**
+ {% button href="https://aistudio.google.com/live?model=gemini-4-live" variant="primary" %}Try in AI Studio{% /button %} {% button href="/docs/models/gemini-4-live" icon="arrow_forward" tooltip="View models" variant="icon-primary" /%}
+ {% card description="Real-time speech-to-speech translation across 70+ languages, starting in under two seconds with instant voice replication or over 2,000 preset voices." title="Gemini 4 Live Translate" variant="model-card" %}
+ * *Model code* **gemini-4-live-translate**
+ * *Context* **16K tokens**
+ * *Max output* **32K tokens**
+ * *Modalities* **Audio (speech), Text (transcript)**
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
+ * [Gemini 4 Live](/docs/models/gemini-4-live)
+ * `gemini-4-live`
+ * [Gemini 4 Live Translate](/docs/models/gemini-4-live-translate)
+ * `gemini-4-live-translate`
+ {% card badge="Stable" description="Previous-generation Live API model for low-latency voice agent experiences." href="/docs/models/gemini-3.8-live" icon="settings_voice" title="Gemini 3.8 Live" variant="model" /%}
+ {% card badge="Stable" description="Previous-generation Live API model with background reasoning for voice interactions." href="/docs/models/gemini-3.8-live-extended-thinking" icon="psychology" title="Gemini 3.8 Live Extended Thinking" variant="model" /%}
+ {% card badge="Preview" description="Previous-generation real-time speech-to-speech translation model. We recommend updating to Gemini 4 Live Translate." href="/docs/models/gemini-3.5-live-translate-preview" icon="translate" title="Gemini 3.5 Live Translate" variant="model" /%}
+ {% card badge="Preview" description="Legacy Live API preview model. We recommend updating to Gemini 4 Live." href="/docs/models/gemini-3.1-flash-live-preview" icon="settings_voice" title="Gemini 3.1 Flash Live" variant="model" /%}
+ and no longer available to select in Google AI Studio. API requests to
+ `gemini-2.5-flash` automatically route to its replacement,
+ [Gemini 3.5 Flash-Lite migration guide](/docs/whats-new-gemini-3.6#migrate-to-gemini-3-5-flash-lite).
+ no longer available to select in Google AI Studio. API requests to
+ `gemini-2.5-pro` automatically route to its replacement,
… diff truncated (56 added / 35 removed lines)
```

### gemini.api.rate-limits

- Vendor: Gemini
- Source: https://aistudio.google.com/docs/rate-limits
- Change: changed
- Prior hash: 6d1dfd7d7189f913a806528d7d110606704a982a4b51bb7b38329ad4a782d1f9
- Current hash: bf98ca660b9b365978a327f8f0698f4f067adb4c90d98c4e49ae7c0239d02533

```diff
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
- * Gemini 2.5 Pro
- * Gemini 2.5 Flash
- * Gemini 2.5 Flash Preview
+ Toward the rolling 10-minute spend limit, cache-hit input tokens
+ (`cached_content_token_count` or `total_cached_tokens`) count at the discounted
+ cached token rate, while uncached input tokens and output tokens count at their
+ standard rates. By contrast, standard tokens per minute (TPM) limits count
+ cached input tokens at a 1:1 ratio toward total input tokens.
+ ### Gemini 4 Live rate limits {% id="gemini-4-live" %}
+ [`gemini-4-live`](/docs/models/gemini-4-live) on the
+ [Gemini Live API](/docs/live-api):
+ * Not set
+ * 65,000
+ * Not set
+ * Not set
+ * 250,000
+ * Not set
+ * Not set
+ * 600,000
+ * Not set
+ * Not set
+ * 15,000,000
+ * Not set
+ ### Gemini 4 Live Translate rate limits {% id="gemini-4-live-translate" %}
+ [`gemini-4-live-translate`](/docs/models/gemini-4-live-translate) on the
+ [Gemini Live API](/docs/live-api/live-translate):
+ * Not set
+ * 20,000
+ * Not set
+ * Not set
+ * Not set
+ * Not set
+ * Not set
+ * Not set
+ * Not set
```

### hermes.docs.cli-commands

- Vendor: Hermes
- Source: https://hermes-agent.nousresearch.com/docs/reference/cli-commands
- Change: changed
- Prior hash: 5bb4efb0a3d545beeff721e0479d8a04e34278bac1c0996b6bd03aafa090f2f2
- Current hash: a43c8662bd44135e23ebfd975c9ca44fd1d98bfe49978f70c946323e161d4cee

```diff
- Launch the web dashboard for managing config, API keys, and sessions.
- Start the Hermes backend server (headless; powers the desktop app and remote backends).
- Ignore ~/.hermes/config.yaml and use built-in defaults. Credentials in .env are still loaded. Useful for isolated CI runs, reproducible bug reports, and third-party integrations.
- Troubleshooting mode: disable ALL customizations — user config, rules/memory injection, plugins, shell hooks, and MCP servers (implies --ignore-user-config and --ignore-rules ). The gateway freezes code defaults plus your explicit options into the session and runs the turn in an isolated worker process that never reads the profile, so a broken config.yaml cannot block it. Requires an explicit --model (there is no profile default to inherit); pair with --provider custom --base-url <url> --api-key <key> for a fully explicit endpoint.
- 0 on success; 1 with a single stderr line when no credential is configured for the provider, the provider
- has no usage endpoint, or the fetch fails (stdout stays empty).
- hermes import ~/hermes-backup-20260423.zip --keep-host --messaging-off # Replace a cloud agent, keep its Nous sign-in, bots arrive off
- (none) or picker
- Interactive catalog picker — browse Nous-approved MCPs and install/enable/disable.
- catalog
- List Nous-approved MCPs (plain text, scriptable).
- install <name>
- Install a catalog entry (e.g. hermes mcp install deepwiki ).
- Add a custom MCP server with automatic tool discovery. --args passes the remaining argv to the stdio command, so put it last.
- Port conflicts: if the requested port (default 9119 ) is already held by another process (e.g. a second hermes serve or the gateway), the command prints a machine-readable sentinel line BACKEND_PORT_IN_USE port=<port> to stdout, a human hint naming the likely holder, and exits with code 75 ( EX_TEMPFAIL ) instead of a generic error — so scripts and the desktop app can tell "port occupied" apart from "backend broken". Pass --port 0 to bind a free ephemeral port (the successful boot announces the chosen port via HERMES_BACKEND_READY port=<port> ). When the holder is this profile's own gateway (a host whose Webapp the gateway now serves on that address), the hint says so and that the old command is no longer needed there, and the exit code is 78 ( EX_CONFIG ) instead: no retry can free the port. After a backend migration has retired the old backend ( backend_migration.json in the home), the old command gets the same exit 78 even where the operating system would allow the second bind (macOS lets 127.0.0.1:<port> bind beside the gateway's *:<port> ), so it never runs beside the gateway on its port (only then is the gateway asked before the bind). The sentinel line stays first. The gateway is asked only after the port is found held, so a free port starts exactly as before. A supervisor still restarts the old command on 78 unless it is told not to: a systemd unit needs RestartPreventExitStatus=78 ( Restart=always otherwise retries 78 as it retries 75), and a launchd job with KeepAlive relaunches on any exit, so unload and disable it ( launchctl bootout and launchctl disable ). On Windows, disable the Task Scheduler task or remove the Startup-folder entry that starts it.
- After an update, when this profile still runs an old hermes dashboard / hermes serve backend, hermes update prints one paragraph naming it and the command that shows the move to the gateway without changing anything: hermes -p <profile> gateway migrate --backends --apply --dry-run ( hermes -p default for the default profile). When HERMES_HOME names a root other than the platform default (such as /srv/team-hermes ), the command pins it, because -p looks profiles up under the shell's own HERMES_HOME : HERMES_HOME=/srv/team-hermes hermes -p default ... , or $env:HERMES_HOME='C:\team-hermes'; hermes -p default ... in PowerShell; a home that is not a profile is named the same way with its own path (see Planning a move to the gateway and Moving a dashboard backend to the gateway ). The paragraph is only a notice: it never stops, restarts, migrates or prompts. A backend the update did not restart may still run a Hermes older than v2026.7.30, which has no /api/health : the dry run then says to restart it with the updated hermes first. The update looks for such a backend (the way hermes gateway migrate --backends reports them) only when it already met a serve/dashboard backend of this profile (not a Desktop's, not another profile's) while restarting services, so an update without one prints and runs exactly what it did before. Once a backend migration has stopped the old backend ( backend_migration.json in the home, also when that file cannot be read), the update's dashboard restart leaves a stopped hermes-dashboard.service stopped.
+ Launch the web dashboard for managing config, API keys, and sessions. Deprecated: the gateway's Webapp and Hermes Desktop replace it.
+ Start the Hermes backend server (headless; powers the desktop app and remote backends). Deprecated as a way to host chats: the gateway is the supported backend.
+ Ignore ~/.hermes/config.yaml and use built-in defaults. Credentials in .env are still loaded. Only commands that leave settings alone run (chat, acp , config get / show / check , status , doctor without --fix or --ack , gateway run / status , logs , sessions list / browse / export , …); the rest, dashboard included, and any settings change attempted inside them, stop with an error. gateway run still reads its messaging-platform and gateway: settings from config.yaml. Config migrations wait for a normal start. Useful for isolated CI runs, reproducible bug reports, and third-party integrations.
+ Troubleshooting mode: disable user customizations — user config, rules/memory injection, user and third-party plugins, shell hooks, and MCP servers (implies --ignore-user-config and --ignore-rules ). Bundled provider profiles still run, so their request rules apply; a broken bundled provider cannot be isolated by safe mode. The gateway freezes code defaults plus your explicit options into the session and runs the turn in an isolated worker process that never reads the profile, so a broken config.yaml cannot block it. Requires an explicit --model (there is no profile default to inherit); pair with --provider custom --base-url <url> --api-key <key> for a fully explicit endpoint.
+ 0 on success; 1 with a single stderr line when nothing could be fetched (stdout stays empty). The line
+ names the cause: no credential is configured for it , every configured credential is cooling down or disabled , the provider has no usage endpoint , or the fetch failed: <error type> (an HTTP error adds its
+ status, for example HTTPStatusError: HTTP 401 Unauthorized ; a connect error is just ConnectError ).
+ Exception messages are never printed: they are free text a transport or plugin chose. A
+ failed fetch is also logged to agent.log and errors.log . When the usage endpoint rejects a stored OAuth
+ login with HTTP 401, the command refreshes that same pool entry once and retries before giving up.
+ --routines-paused
+ With --keep-host : every scheduled job the backup brings arrives paused. See below.
+ --routines-paused (the Desktop transfer always passes it) brings every scheduled job over paused, so a routine (a morning briefing, say) keeps running on the computer it came from and not on this one. In the root home and in each profile the backup carries, every job that could run is paused the way hermes cron pause pauses it, in the restored job list before it is put in place, so no scheduler tick on this agent ever sees a runnable copy; jobs that were already paused or have finished arrive as they were. A profile only the agent has keeps its jobs as they are. The import prints Routines paused: 2 (the jobs it paused; nothing when there are none) and the job names per profile. Resume each job on the Routines page, or with hermes cron resume <job> , once you have paused it on the old computer: a copy paused this way resumes at its next scheduled time, and runs it missed while paused are not caught up (a one-shot whose time passed stays paused). An undo does not pass the flag.
+ hermes import ~/hermes-backup-20260423.zip --keep-host --messaging-off --routines-paused # Replace a cloud agent, keep its Nous sign-in, bots arrive off, jobs paused
+ List configured MCP servers, then the subcommands.
+ Add an MCP server with automatic tool discovery. --args passes the remaining argv to the stdio command, so put it last.
+ reauth <name> or reauth --all
+ Re-authenticate one OAuth server, or every OAuth server in turn.
+ install , catalog , picker
+ Removed with the MCP catalog. They print the hermes mcp add command to use instead; install exits 1.
+ Deprecated as a way to host chats: the gateway is the supported backend for Hermes Desktop, the Webapp and the mobile apps. Started from a terminal, the command says so once on stderr after its ready line (also in --help ); the ready and port-in-use sentinels stay the first line, a refusal prints what it always did, and a backend an app starts for itself ( --isolated , or HERMES_DESKTOP set) prints no notice.
+ Chats a client opens over /api/ws run in the gateway for the same profile, which serve starts when none runs. That gateway also runs the profile's scheduled jobs and configured messaging platforms, and keeps running after serve exits when it has such work. Set dashboard.sessions: legacy to run them in serve's own process as before ( details ). The same applies to hermes dashboard .
+ Port conflicts: if the requested port (default 9119 ) is already held by another process (e.g. a second hermes serve or the gateway), the command prints a machine-readable sentinel line BACKEND_PORT_IN_USE port=<port> to stdout, a human hint naming the likely holder, and exits with code 75 ( EX_TEMPFAIL ) instead of a generic error — so scripts and the desktop app can tell "port occupied" apart from "backend broken". Pass --port 0 to bind a free ephemeral port (the successful boot announces the chosen port via HERMES_BACKEND_READY port=<port> ). When the holder is this profile's own gateway (a host whose Webapp the gateway now serves on that address), the hint says so, that the address serves the Webapp and not the Web Dashboard's pages, and that the old command cannot start on that port ( --port <other> runs it beside the gateway), and the exit code is 78 ( EX_CONFIG ) instead: no retry can free the port. After a backend migration has retired the old backend ( backend_migration.json in the home), the old command gets the same exit 78 even where the operating system would allow the second bind (macOS lets 127.0.0.1:<port> bind beside the gateway's *:<port> ), so it never runs beside the gateway on its port (only then is the gateway asked before the bind). The sentinel line stays first. The gateway is asked only after the port is found held, so a free port starts exactly as before. A supervisor still restarts the old command on 78 unless it is told not to: a systemd unit needs RestartPreventExitStatus=78 ( Restart=always otherwise retries 78 as it retries 75), and a launchd job with KeepAlive relaunches on any exit, so unload and disable it ( launchctl bootout and launchctl disable ). On Windows, disable the Task Scheduler task or remove the Startup-folder entry that starts it.
+ Deprecated: the gateway's Webapp ( hermes webapp ) and Hermes Desktop replace it. See what a move would do with hermes gateway migrate --backends --apply --dry-run . Started from a terminal, the command says so once on stderr after its ready line (also in --help ), and the dashboard shows a banner; the ready sentinel stays the first line.
+ After an update, when this profile still runs an old hermes dashboard / hermes serve backend, hermes update prints one paragraph naming it and the command that shows the move to the gateway without changing anything: hermes -p <profile> gateway migrate --backends --apply --dry-run ( hermes -p default for the default profile). When HERMES_HOME names a root other than the platform default (such as /srv/team-hermes ), the command pins it, because -p looks profiles up under the shell's own HERMES_HOME : HERMES_HOME=/srv/team-hermes hermes -p default ... , or $env:HERMES_HOME='C:\team-hermes'; hermes -p default ... in PowerShell; a home that is not a profile is named the same way with its own path (see Planning a move to the gateway and Moving a dashboard backend to the gateway ). The paragraph also says that a move makes the address serve the Webapp, that the Web Dashboard's pages are not served at that address, and that the dry run lists what changes (see What changes in the browser ). The paragraph is only a notice: it never stops, restarts, migrates or prompts. A backend the update did not restart may still run a Hermes older than v2026.7.30, which has no /api/health : the dry run then says to restart it with the updated hermes first. The update looks for such a backend (the way hermes gateway migrate --backends reports them) only when it already met a serve/dashboard backend of this profile (not a Desktop's, not another profile's) while restarting services, so an update without one prints and runs exactly what it did before. Once a backend migration has stopped the old backend ( backend_migration.json in the home, also when that file cannot be read), the update's dashboard restart leaves a stopped hermes-dashboard.service stopped.
```

### hermes.docs.fallback-providers

- Vendor: Hermes
- Source: https://hermes-agent.nousresearch.com/docs/user-guide/features/fallback-providers
- Change: changed
- Prior hash: b4fa771d833ea01a843ebc6bf763b8f87732d2d542dd43898a14b071e327d5a3
- Current hash: dc7a6141a91c6e19b405f603a71fa49bcd36edbdc3b8cc63b481d56f9a5bc66f

```diff
- model : gpt - 5.4
+ model : gpt - 6 - sol
```

### hermes.docs.mixture-of-agents

- Vendor: Hermes
- Source: https://hermes-agent.nousresearch.com/docs/user-guide/features/mixture-of-agents
- Change: changed
- Prior hash: 957ed6a3cb5004f2089cd01834635f2096796c547577e16cd7537c930932dc7a
- Current hash: b4e9afdd97705c990acedad5a49d6fa80499960ce45a39df39b7155650041754

```diff
- model : gpt - 5.5
- reference: openai-codex:gpt-5.5
+ model : gpt - 6.1 - sol
+ reference: openai-codex:gpt-6.1-sol ( gpt-6-luna on ChatGPT Free/Go plans)
+ The Codex advisor was gpt-5.5 until Codex with ChatGPT sign-in retired it. A saved preset still
+ naming openai-codex:gpt-5.5 moves to gpt-6.1-sol on the next config migration ( hermes update
+ or hermes config migrate ); other slots are left as they are.
```

### hermes.github.releases

- Vendor: Hermes
- Source: https://github.com/NousResearch/hermes-agent/releases
- Change: changed
- Prior hash: 6e002eca96fcb2c9419543b1547954e74513a170797ac1f26edd8ad8fe077f9c
- Current hash: d7b5d637a54a258890d601978b39d892aeb0ca8df72402de825afd24c915ac57

```diff
- 4 people reacted
- 35 people reacted
- Hermes Agent v0.23.4
- Hermes Agent v0.23.4
- 24 Nov 08:17
- v0.23.4
- 8fc0374
- Hermes Agent v0.23.4
- Release Date: November 23, 2026
- Patch release. This tag rolls up the ~229 PRs merged since v0.23.3 into a stable release for the GitHub release (CLI and installers), the Microsoft Store app, Docker and Hermes Cloud. Full curated notes for this window ship with v0.24.0.
- Measured at commit 8fc03744473 , the window since v0.23.3 contains 1,122 non-merge commits across 1,316 changed files (+96,873 / −6,703), 229 merged PRs and 281 closed issues .
- Also in the window, undocumented here on purpose: Gemini 4 Hydrogen, Neon and Carbon on Nous Portal, OpenRouter and Vertex, hermes gateway migrate --backends to move an old serve/dashboard backend onto the gateway (with a System page card in the dashboard), hermes plugins config to edit a plugin's settings from the terminal, approval cards in Desktop for a sandbox's folder and site requests, gateway clients announcing who they are so plugins can see which client sent a turn, a long run of Desktop streaming and transcript performance work, a retryable indicator for slow profile switches, hermes dashboard password without a TTY prompt, configurable skill index description length ( skills.index_desc_limit ), managed-scope config honored by security and URL-safety reads, and a large batch of new plugin-catalog entries.
- Full Changelog : v0.23.3...v0.23.4
- 56 people reacted
- Hermes Agent canary canary.20261124T064706Z-v0.23.3
- Hermes Agent canary canary.20261124T064706Z-v0.23.3
- 24 Nov 08:06
- canary.20261124T064706Z-v0.23.3
- b9b36c9
- Hermes Agent v0.23.3+canary.20261124T064706Z (canary.20261124T064706Z-v0.23.3)
- Release Date: November 24, 2026
- Plugin-catalog): add neocore memory provider ( 3b1e7816 ) — @VincentPorquet777
- Cron): morning brief stays read-only; setup test honours optional env ( b9b36c93 )
- Desktop): Linux presence uses input in the window, not the X11 idle clock ( 352b249f ) — @unsupportedpastels
- Desktop): release discovery barrier after populated refresh ( ff9420bd ) — @yuzilongleif-collab
- Desktop): a resume snapshot's request that names nothing does not stop the sender's cards from being restored ( 059436b9 ) — @emozilla
- Profiles): plugin cache and state writers never recreate a deleted profile home ( 31a161a6 ) — @kshitijk4poor
- Hosted-room): exhaust two-renewal response orderings ( 523b6a20 ) — @kshitijk4poor
- Catalog): review disclosure for anaella ( 53eeeccb )
- Catalog): review disclosure for ciphervault ( 8c0fe7fe )
- Plugin-catalog: bump loreconvo to 0.12.1 ( b4bacb95 ) — @labyrinth-analytics
- Plugin-catalog: bump anaella to 0.9.52 ( 59f43d99 ) — @isaacgounton
- Plugin-catalog: repin ciphervault to 0.8.2 ( 7929f4c5 ) — @samuel-1-avson
- Plugin-catalog: re-pin ciphervault to 0.8.1 ( e7acbf48 ) — @samuel-1-avson
- Neocore: pin 0.3.2 (Hermes CLI first for background facts) ( 26ce9550 ) — @VincentPorquet777
- Plugin-catalog/neocore: pin 0.3.1 (no provider keys passed to child processes) ( fbdb5252 ) — @VincentPorquet777
- Neocore 0.3.0: one memory for every harness ( cd679279 ) — @VincentPorquet777
- @BearHuddleston (16 commits)
- @VincentPorquet777 (4 commits)
- @samuel-1-avson (2 commits)
+ Hermes Agent canary canary.20261204T064749Z-v0.23.6
+ Hermes Agent canary canary.20261204T064749Z-v0.23.6
+ 04 Dec 08:03
+ canary.20261204T064749Z-v0.23.6
+ 709cf16
+ Hermes Agent v0.23.6+canary.20261204T064749Z (canary.20261204T064749Z-v0.23.6)
+ Release Date: December 04, 2026
+ MSIXBUNDLE (manual install and updates)
+ MSIXBUNDLE (manual install and updates)
+ Plugin-catalog): update compartment to 4.17.0 ( cd66e2af ) — @MaxFreedomPollard
+ Mcp): flip auto protocol to SDK v2 server/discover-first with 2026-07-28 404 handling, extract fail-closed policy.py, warn on deprecated timing knobs, diff-reconcile CLI reload ( 60c82ecb ) — @alt-glitch
+ Mcp): simplify hermes mcp CLI (6 verbs + get/logout/--json), kill --connect-timeout, switch reload.mcp to diff reconcile ( 04cd5a8f ) — @alt-glitch
+ Plugin-catalog): add atria plugin ( 7a40c3e0 ) — @RahulGoyalCo
+ Desktop): hydrate sidebar subagent popover tasks from live-work roster ( 86099dd3 ) — @BearHuddleston
+ Tui_gateway): include profile-fenced live child tasks on subagent.roster ( 4d7225ce ) — @BearHuddleston
+ Desktop): align Bot Mode group chat UI with redesigned Portal chat ( #163361 ) ( #163361 ) — @ghgoodreau
+ Ci): collapse 12 serial lint guards into one concurrent scripts/check step ( #163577 ) ( #163577 ) — @alt-glitch
+ Ci): cache main ruff + ty baseline in lint.yml ( #163585 ) ( #163585 ) — @alt-glitch
+ Mcp): unify auth under tools/mcp/auth, collapse state+runtime into 2 modules, delete 7 legacy modules, migrate all callers ( 1810da75 ) — @alt-glitch
+ Mcp): extract tools/mcp/reconcile.py (<1000L discovery.py), update tool_timeout on hot policy apply, scope tool deregistration per profile ( b1861003 ) — @alt-glitch
+ Mcp): fold schema_cache into schema, diff transport identity in reconcile, drop global discovery lock path, use system-reminder notices ( 57727657 ) — @alt-glitch
+ Mcp): unify server_run, health, and tool_rows into tools/mcp/connection with generation fencing and scoped OAuth suppression ( c0f8022a ) — @alt-glitch
+ Mcp): collapse OAuth coordinator, dashboard flows, device flow, and duplicate web worker into tools/mcp/auth ( 4bfc126f ) — @alt-glitch
+ Persistence): share store_home_key from persistence_assembly ( d518c024 ) — @BearHuddleston
+ Desktop): eliminate OverviewPane streaming churn, defer list search, and add content-visibility ( #163297 ) ( #163297 ) — @ghgoodreau
+ Gateway): store the full-disk note only for a reply that is lost ( 709cf161 )
+ Gateway): let a reader that missed the full-disk completion recover the turn ( 48d5361c )
+ Desktop): close a hover submenu only when its own row scrolls ( 87e7816a )
+ Mcp): request-local 404 tracking, wire classify_retry_safety, wake parked servers on reload, remove policy shims ( 4349d83d ) — @alt-glitch
+ Mcp): strip reverse-DNS io.modelcontextprotocol/* _meta keys and align legacy/auto header test ( 3a8a1c24 ) — @alt-glitch
+ Mcp): direct intra-package auth imports, drop unused helper, restore scope docstrings, redact plain mcp list ( 73b7de94 ) — @alt-glitch
+ Desktop): polish global nav resize reveal, icon-anchored alert dot, and drag release (HADESK-326) ( #163807 ) ( #163807 ) — @ghgoodreau
+ Desktop): send attach verbs to the owner a segment resumes as; resume before preview.restart ( 2654143a )
+ Whatsapp): ack top-level stanzas so inbound is not held for 50 minutes ( 24dc31bc )
+ Desktop): isolate same-named agent sidebar artwork across local and remote gateways (HADESK-291) ( #163428 ) ( #163428 ) — @ghgoodreau
+ Desktop): pass local skin customCSS through on the Electron boot path (HADESK-255) ( #163427 ) ( #163427 ) — @ghgoodreau
+ Desktop): prevent dead-session prune from deleting fresh new-chat drafts (HADESK-214) ( #163416 ) ( #163416 ) — @ghgoodreau
+ Desktop): settle only the project new chat a create was sent from ( 3be3ff65 ) — @BearHuddleston
+ Mcp): redact probe error text in get --json, enforce runs-elsewhere guard in logout, recover orphaned adopters after teardown ( bdb243fe ) — @alt-glitch
+ Mcp): redact credential URLs/args in list --json and get, clear plugin-provided servers in logout --all ( 5c5ca3f3 ) — @alt-glitch
… diff truncated (148 added / 122 removed lines)
```

### openai.api.changelog

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/changelog
- Change: changed
- Prior hash: 416d9d678b343190da01e73f074a13a40b6339cb9be3f58fc45ebabe74aa4ed6
- Current hash: f71773db3b274a886151d4114a05dc22a3b7f9f9e203d53a10684b3988c3175e

```diff
- DALL·E model snapshots `dall-e-2` and `dall-e-3` were deprecated and removed from the API on May 12, 2026. We recommend using `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` instead.
- Added fine-tuning support with [direct preference optimization](https://developers.openai.com/api/docs/guides/direct-preference-optimization) for the models `gpt-4.1-2025-04-14`, `gpt-4.1-mini-2025-04-14`, and `gpt-4.1-nano-2025-04-14`.
- Launched Preference Fine-tuning using [Direct Preference Optimization (DPO)](https://developers.openai.com/api/docs/guides/direct-preference-optimization).
+ ## December, 2026
+ ### Dec 3
+ Released [Health alerts](https://developers.openai.com/api/docs/guides/health-alerts) which allows platform users to get notified when certain metrics violate thresholds or when certain events are triggered, through the configured notification mechanisms.
+ DALL·E model snapshots `dall-e-2` and `dall-e-3` were deprecated and removed from the API on May 12, 2026. See the [image generation guide](https://developers.openai.com/api/docs/guides/image-generation) for supported models.
+ Added fine-tuning support with [direct preference optimization](https://developers.openai.com/api/docs/guides/model-optimization#fine-tuning-methods) for the models `gpt-4.1-2025-04-14`, `gpt-4.1-mini-2025-04-14`, and `gpt-4.1-nano-2025-04-14`.
+ Launched Preference Fine-tuning using [Direct Preference Optimization (DPO)](https://developers.openai.com/api/docs/guides/model-optimization#fine-tuning-methods).
```

### openai.api.deprecations

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/deprecations
- Change: changed
- Prior hash: b1d0a377993893982200247b4754f3216408ea69b7c7d11dd91e35d3e3884839
- Current hash: e8505fb05d37d645418d4891ecc5b785f1d923e40b91b440704e31f65ae8a689

```diff
- | **Dec 1, 2026** | `gpt-image-1-mini` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `gpt-image-1.5`, `gpt-image-1.5-2025-12-16` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 1, 2026** | `chatgpt-image-latest` | Deprecated | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
- | **Dec 11, 2026** | `gpt-5`, `gpt-5-2025-08-07` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `gpt-5-pro`, `gpt-5-pro-2025-10-06` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3`, `o3-2025-04-16` | Deprecated | `gpt-6.1-sol` | Jun 11, 2026 |
- | **Dec 11, 2026** | `o3-pro`, `o3-pro-2025-06-10` | Deprecated | `gpt-6.1-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
- | **Apr 1, 2027** | `gpt-5.3-codex` | Deprecated | `gpt-6-sol` | Oct 1, 2026 |
- | **Apr 1, 2027** | `gpt-5.1`, `gpt-5.1-2025-11-13` | Deprecated | `gpt-6-sol` | Oct 1, 2026 |
- For speech migrations, see the [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime) and the [transcription guide](https://developers.openai.com/api/docs/guides/transcription).
- | ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ |
- | **Nov 30, 2026** | `/v1/prompts` and reusable prompt objects | Deprecated | Move prompt content into your application code. [Migration guide](https://developers.openai.com/api/docs/guides/prompting/migrate-from-prompt-object) | Jun 3, 2026 |
- | **Nov 30, 2026** | Evals dashboard, API, and graders for eval workflows | Read-only | [Migrate to Promptfoo](https://developers.openai.com/cookbook/examples/evaluation/moving-from-openai-evals-to-promptfoo). For fine-tuning graders, see the [fine-tuning timeline](#update-to-openais-self-serve-fine-tuning). | Jun 3, 2026 |
- | **Nov 30, 2026** | Agent Builder | Deprecated | Agents SDK or ChatGPT Workspace Agents. [Migration guide](https://developers.openai.com/api/docs/guides/agent-builder/migrate-from-agent-builder). ChatKit remains available. | Jun 3, 2026 |
- | **May 12, 2026** | `dall-e-2` | `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` | Nov 14, 2025 |
- | **May 12, 2026** | `dall-e-3` | `gpt-image-2`, `gpt-image-1`, or `gpt-image-1-mini` | Nov 14, 2025 |
+ | **Dec 11, 2026** | `gpt-5`, `gpt-5-2025-08-07` | Deprecated | `gpt-6.2-sol` | Jun 11, 2026 |
+ | **Dec 11, 2026** | `gpt-5-pro`, `gpt-5-pro-2025-10-06` | Deprecated | `gpt-6.2-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
+ | **Dec 11, 2026** | `o3`, `o3-2025-04-16` | Deprecated | `gpt-6.2-sol` | Jun 11, 2026 |
+ | **Dec 11, 2026** | `o3-pro`, `o3-pro-2025-06-10` | Deprecated | `gpt-6.2-sol` (`reasoning.mode: pro`) in the Responses API | Jun 11, 2026 |
+ | **Apr 1, 2027** | `gpt-5.3-codex` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Apr 1, 2027** | `gpt-5.1`, `gpt-5.1-2025-11-13` | Deprecated | `gpt-6.2-sol` | Oct 1, 2026 |
+ | **Jun 1, 2027** | `gpt-realtime-2` | Deprecated | `gpt-realtime-2.1` | Dec 1, 2026 |
+ | **Jun 1, 2027** | `gpt-live-1` | Deprecated | `gpt-live-1.1` | Dec 1, 2026 |
+ For speech migrations, see the [Realtime API guide](https://developers.openai.com/api/docs/guides/realtime), the [GPT-Live guide](https://developers.openai.com/api/docs/guides/live), and the [transcription guide](https://developers.openai.com/api/docs/guides/transcription).
+ | ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
+ | **Dec 1, 2026** | `gpt-image-1-mini` | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
+ | **Dec 1, 2026** | `gpt-image-1.5`, `gpt-image-1.5-2025-12-16` | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
+ | **Dec 1, 2026** | `chatgpt-image-latest` | `gpt-image-2.6-sunburst` or `gpt-image-2.6-flare` | Jun 2, 2026 |
+ | **Nov 30, 2026** | `/v1/prompts` and reusable prompt objects | [Move prompts into code](https://developers.openai.com/api/docs/guides/prompting/migrate-from-prompt-object) | Jun 3, 2026 |
+ | **Nov 30, 2026** | Evals API and dashboard, Datasets, prompt optimizer, and graders for eval workflows | [Promptfoo](https://developers.openai.com/api/docs/guides/evals). [Fine-tuning](#update-to-openais-self-serve-fine-tuning) | Jun 3, 2026 |
+ | **Nov 30, 2026** | Agent Builder | [Agents SDK or ChatGPT Workspace Agents](https://developers.openai.com/api/docs/guides/agent-builder/migrate-from-agent-builder) | Jun 3, 2026 |
+ | **May 12, 2026** | `dall-e-2` | [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation) | Nov 14, 2025 |
+ | **May 12, 2026** | `dall-e-3` | [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation) | Nov 14, 2025 |
```

### openai.api.evals

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/guides/evals
- Change: changed
- Prior hash: 28b6ba4c40cd07894fa0085f543200a6fc36d7fb714e92017ac72d4777886774
- Current hash: 84ee2ecde66e2f935335143d84765e0c15ba2b879c973408158109d8897fac7f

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
+ The OpenAI Evals API and dashboard shut down on November 30, 2026. See the [deprecation notice](https://developers.openai.com/api/docs/deprecations#2026-06-03-evals-platform) for scope and the separate fine-tuning timeline.
+ ## Recreate an evaluation in Promptfoo
+ Start with a few cases you can score by hand. The [Promptfoo CLI quickstart](https://developers.openai.com/api/docs/guides/promptfoo-codex#start-in-the-cli) creates a working `promptfooconfig.yaml` and shows how to run it and view the results.
+ 1. **Recover the inputs you already have.** Look for exported datasets, prompts, grader definitions, and results in your repository or saved CI artifacts. If you only have application requirements, write representative inputs and the outcome you expect for each one.
+ 2. **Configure the request.** Put the prompt in `prompts` and select an entry in `providers` for the model or application you want to evaluate. Match the prompt version, model, and settings from the original run where you have them.
+ 3. **Translate the cases and graders.** Add each case to `tests`, with its inputs in `vars`. Turn each grading criterion into an `assert` entry. For example, an exact-match grader for a classification task can use an `equals` assertion with the expected label.
+ 4. **Check the scores.** Run the small set and inspect individual outputs. Compare them with saved results or your hand-scored expectations. Resolve differences in the assertions before adding the rest of the dataset or using the scores in CI.
+ See [evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) for help choosing cases and scoring criteria.
… diff truncated (9 added / 820 removed lines)
```

### openai.api.models

- Vendor: OpenAI
- Source: https://developers.openai.com/api/docs/models/all
- Change: changed
- Prior hash: 1f48f73352271582ec633db749d17c01285984fa89ff8cad6e85b5834e6b0d12
- Current hash: b0bfe0191768c2d34b6728faa21c1497bc8b9274775834b863da8241aac958c9

```diff
- Overview Models Agents Tools Audio & voice Production API reference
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
- Our premier model for natural, expressive voice conversations with smooth interruption handling.
- Our previous image generation model
- Previous image model used in ChatGPT.
- A cost-efficient version of GPT Image 1
+ Overview Models Agents Tools Audio & voice Production Training API reference
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Health alerts
+ Training
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Full-duplex voice model for natural conversations with smooth interruption handling.
```

### openai.codex.changelog

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/changelog
- Change: changed
- Prior hash: 66bac4cd01313e59f3a08c158a2f0957229b6c4d675d0d76eb469f3072f083ad
- Current hash: 793a255cf16115562c490885d96830598f373ed143a24ed4f521971720421c8a

```diff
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
- November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
- 2026-08-29
- Codex CLI 0.151.0
- $ npm install -g @openai/codex@0.151.0
- Added a configurable grace period for discovering tools from optional MCP servers. ( #41199 )
- Extensions can now inspect or replace MCP tool results before they reach the model. ( #41202 )
- Plugin catalogs now combine per-repository configuration and report invalid project marketplaces without hiding valid plugins. ( #41208 )
- Preserved restored permission profiles across TUI turns and prevented /cd from weakening sandbox restrictions. ( #41192 )
- Kept tool availability and reasoning effort correct when switching models or falling back to another model. ( #41195 , #41206 )
- Improved remote sandbox enforcement using the executor’s actual home directory, operating system, and path conventions. ( #41196 , #41204 , #41207 , #41209 )
- Preserved structured MCP tool and resource errors in app-server responses. ( #41196 )
- Counted nested subagent token usage toward root goal budgets. ( #41183 )
- Prevented stale Guardian classifications from authorizing actions after permission state changes. ( #41196 )
- Added telemetry for escalated stdin reviews and remote executor MCP discovery. ( #41189 , #41205 )
- Stabilized Guardian WebSocket and core fixture tests under slow or highly concurrent CI. ( #41191 , #41194 )
- Full Changelog: rust-v0.150.0...rust-v0.151.0
- #41183 Account subagent token usage toward root goals @copyberry
- #41189 Instrument stdin review size checks @copyberry
- #41191 Stabilize Guardian WebSocket tests @copyberry
- #41192 Preserve restored permission profiles in TUI sessions @copyberry
- #41193 Report affected capabilities from remote plugin syncs @copyberry
- #41194 Harden core test fixture startup assertions @copyberry
- #41195 Finalize model-specific tool plans in ToolRouter @copyberry
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Health alerts
+ Training
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ December 2026 November 2026 October 2026 September 2026 August 2026 July 2026 June 2026 May 2026 April 2026 March 2026 February 2026 January 2026 December 2025 November 2025 October 2025 September 2025 August 2025 June 2025 May 2025
+ December 2026
+ 2026-12-04
+ Codex CLI 0.174.0
+ $ npm install -g @openai/codex@0.174.0
+ Start a Cloud chat with codex --cloud , or reopen one with codex resume --cloud . Use --env <ENV_ID> to choose an environment for a new chat. The terminal also remembers the environment you select for each project. ( #65063 , #65033 )
+ Browse local and connected Cloud tasks together in the Agent Command Center. With features.tui_workspace enabled, you can dock and resize the task list beside a full-screen conversation on wide terminals. ( #64930 , #62986 , #62990 )
+ Review /diff beside your chat and open file citations with the entire cited line range highlighted. Supported terminals also preview local Markdown images directly in replies. ( #64258 , #64211 , #64254 )
+ Choose Auto, Concise, Detailed, or None for reasoning summaries in new chats under Sessions in /config . OpenAI models default to Auto in the terminal. ( #62904 , #62905 )
+ Terminal sign-in now offers guided setup for Google Cloud Vertex AI and custom gateways by default. Compatible HTTPS gateways can populate the model picker from their /models endpoint. ( #64795 , #64791 , #63807 )
+ /status opens a tabbed report with live usage, rate limits, and the active chat’s confirmed permissions. Copy an individual field or the whole report. ( #64772 , #64396 )
+ After a Cloud disconnect, the terminal can recover missed replies even in long chats, preserve your draft, and wait to send queued messages until history catches up. Press Ctrl+R if automatic reconnection fails. ( #64770 , #64932 , #63599 )
+ Read-only chats retain their restrictions across repeated resumes. Linux and Windows sandboxes also enforce filesystem restrictions when the same directory is reachable through a symlink or junction. ( #64829 , #64415 , #64416 )
+ codex exec honors configured approvals for new chats and inherits the saved policy and reviewer when resuming or forking. It warns when a human reviewer is required and declines requests that need interactive approval. ( #63515 )
+ Interrupting a turn during startup preserves the accepted prompt in history and stops a resumable shell command that was still starting. ( #63523 , #64753 )
+ Multiline pastes keep their line breaks and indentation in terminals that send pasted text as keystrokes, preventing a pasted newline from submitting the prompt early. ( #63785 )
+ Arabic and Hebrew text mixed with code, URLs, or numbers displays in the correct reading order in transcripts and resume previews. Copying preserves the original text. ( #63844 , #63845 )
+ The bundled MCP status line guide shows how to lay out fields and badges and provide a plain-text fallback for older clients. ( #64814 )
+ The CLI README now illustrates a code change with its inline diff and a side-by-side preview of the benchmark results. ( #63708 )
+ Remote plugin installs and updates verify the digest and signature of signed archives before extracting files. ( #63487 , #63489 )
+ Restoring long chats batches history pages and terminal writes, reducing repeated scrollback redraws. ( #64005 , #64204 )
+ The CLI now ships with ripgrep 16.0.0 for file searches. ( #63811 )
+ Full Changelog: rust-v0.173.0...rust-v0.174.0
+ #62863 Ask the Responses API to omit the echoed tool catalog @charliemarsh-oai
+ #62864 Keep agent concurrency guidance when native tools are disabled @rhan-oai
+ #62865 Defer Windows sandbox owner restoration until sign-in @chess-oai
+ #62867 Enable configuration server OAuth during app-server startup @arnavpatidar-OAI
+ #62870 Use runtime authentication for TUI WebRTC calls @cooper-oai
+ #62871 Preserve per-image metadata in app-server image generation items @sidlak-oai
… diff truncated (663 added / 1931 removed lines)
```

### openai.codex.models

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/models
- Change: changed
- Prior hash: 3eccb5eca3c95ee93999ca57b466a4ba2fb1ccd3275e65bb8ae22a02e94908c5
- Current hash: 72f9fd97e62ecfd21ee50262bc23dad9e4bbc0a1cbe692953501c01364392fb0

```diff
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
- GPT-5.5 retirement: See replacement models and migration
- steps .
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Health alerts
+ Training
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ See the replacement models for GPT-5.6 Sol and
+ Terra and GPT-5.5 .
+ GPT-5.6 Sol and Terra retirement
+ On December 2, 2026, Codex removed GPT-5.6 Sol and GPT-5.6 Terra from the
+ model picker for most users. Starting December 23, Codex will automatically
+ switch models the next time you send a message in an affected thread.
+ GPT-5.6 Sol → GPT-6.2 Sol
+ GPT-5.6 Terra → GPT-6.1 Terra
+ The Model Release Notes list exceptions for Daybreak Blue and workspaces with UAE inference residency.
```

### openai.codex.plan-usage

- Vendor: OpenAI
- Source: https://learn.chatgpt.com/docs/pricing
- Change: changed
- Prior hash: fb719a26a5252a1de850f2af91ed1b68ec54a1fb06d41f78e872cc54c5b66c2c
- Current hash: 3d7eed72f0f3de8015f1d216d3ab440a76db9698d1c81709687f71a01edd28f0

```diff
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
- access on Pro $500
- GPT-5.6 Sol, Terra, and Luna rates remain unchanged. Credit prices alone don’t determine
- included subscription usage; check your
- usage dashboard for current limits.
- 100 credits
- 500 credits
- 100 credits
- 500 credits
- A typical GPT-5.6 Sol task may use 2-15 credits.
- GPT-5.6 Sol’s promotional pricing is available at least through November 21, 2026.
+ Migrate from Agent Builder
+ Migrate from Evals
+ Memory and history
+ Server setup
+ Health alerts
+ Training
+ Widget origin migration
+ In your iOS or Android app
+ Upload creative assets
+ Insights queries
+ Introduction
+ Ultrafast (on eligible tiers)
+ Check your usage dashboard for your
+ plan’s current limits.
+ A typical Codex task with GPT-6.2 Sol may use 2–15 credits.
+ The GPT-5.6 Sol promotion for purchased credits ran at least through
+ November 21, 2026, and has now ended. For past usage, the rates in effect at
+ the time still apply.
```

## Volatile noise (ignored)

_None._
