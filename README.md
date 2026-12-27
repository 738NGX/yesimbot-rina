# YesImBot Rina

面向单个 QQ 群的 YesImBot 定制模块。保留上游运行时，单独维护发言意愿、过期回复判断、图片上下文和群聊风格学习。这个仓库不能独立运行机器人。

| 文件 | 职责 |
| --- | --- |
| [rina-will](src/rina-will.cjs) | QQ 引用解析、兴趣延续、主动接话概率和发言冷却 |
| [rina-fresh](src/rina-fresh.cjs) | 发送前检查话题是否转移，保护直接提问，处理生成期间新收到的点名 |
| [rina-context](src/rina-context.cjs) | 最近 100 条消息、96,000 字节历史预算、当轮图片缓存 |
| [学习补丁](patches/learning.patch) | 后台提炼、发言后反思、筛选样本，接入上下文和过期检查 |
| [核心补丁](patches/core-cache.patch) | 读取图片后释放工具缓存，同时覆盖源码和已编译文件 |
| [人格](prompts/PERSONA.md) | 通用人格与表达偏好，未收录群友原话 |

## 已验证基线

- [YesImBot 4.0.0-beta.6](https://github.com/YesWeAreBot/YesImBot/tree/f7dea61ad076c61b78ed4f47e5eccd46a3fd3f1a)，chat-learning 0.0.1。上游许可见 [NOTICE](NOTICE)。
- 构建工具使用 Node.js 20 及以上版本和 Git。测试不依赖 QQ 或模型接口。
- Koishi 运行环境需要已配置的 QQ 适配器、YesImBot 和 DeepSeek provider。多模态依赖模型及 provider 支持图片输入。

## 构建

从匹配的原版安装目录取 **未经修改** 的学习插件编译文件。将最后一个参数换成本机路径。

```sh
npm test
npm run build -- /koishi/node_modules/koishi-plugin-yesimbot-chat-learning/lib/index.cjs
```

构建脚本校验上游和补丁产物的 SHA-256，在临时目录应用补丁，再将四个模块写入 `dist/`。不同构建可能使用相同版本号。校验失败时先核对版本、文件内容和换行符，避免直接跳过校验。构建不会更改 Koishi。

## 接入现有实例

1. 备份 Koishi 配置、原有模块、人格和核心文件。复制 `dist/` 下的四个文件到 `koishi.yml` 所在目录。
2. 在 **Koishi 进程** 的环境变量中设置 `RINA_QQ_CHANNEL_ID`，填入实际 QQ 频道 ID。将 [配置片段](config/koishi.example.yml) 合并进已有配置，替换频道占位符，并确保允许列表只包含同一频道。按实际 provider 修改模型名。不要重复启用原版 chat-learning。
3. 只注册 `rina-will.cjs` 和 `rina-learning.cjs`，另两个文件由它们加载。频道不匹配时，学习、过期判断与图片保护均不会加载。发言意愿模块匹配 QQ，务必核对允许列表。
4. 按需合并人格到 `data/yesimbot/PERSONA.md`，保留自己的私有示例。重启后核对 QQ 连接、模型注册、`rina_learning.background_ready` 和 `QQ context v2 delivery cooldown ready`。检查实际目标群是否触发 `rina_learning.updated`。
5. 在测试群使用无敏感信息的图片验收。图片应走视觉通道，下一轮不能残留编码文本。历史预算不包含系统提示、工具定义和后加的风格参考，也不等于模型的 token 上限。

### 核心缓存补丁

在与上述基线匹配、包含编译产物的 YesImBot 源码根目录下运行。使用补丁的绝对路径。

```sh
git apply --check /path/to/yesimbot-rina/patches/core-cache.patch
git apply /path/to/yesimbot-rina/patches/core-cache.patch
```

如果从源码重新编译，只需应用源码部分，在两条命令中都加上 `--include=core/src/agents/tools.ts`。若上游已释放缓存，跳过此补丁。改动后重启 Koishi。回滚时先执行 `git apply -R --check` 确认，再反向应用同一补丁或恢复备份。

## 学习与隐私

示例配置保留最多 60 天、5,000 条本地学习记录。模型可在有新数据时按 30 分钟间隔提炼，发言后可生成反思。学习结果作为后续提示参考，不训练模型权重。过期判断使用本地规则，可能误判。

启用前确认该频道允许将筛选过的文本、机器人回复与风格样本送到指定模型。昵称与敏感模式过滤可能遗漏，且学习过滤不等于普通聊天输入脱敏。使用独立的数据目录，避免沿用其他群的全局学习文件。不要提交真实配置、频道标识、聊天示例、模型密钥、学习存档、日志或媒体文件。

## 升级

先在副本上对比上游的工具输出格式、插件钩子及配置结构，再移植补丁、更新校验值并重跑测试。重点检查 `read`、`onAppend`、`prepareStep`、`beforeToolCall` 和 `onTurnFinish`。保留可回滚的旧模块与配置。仓库不包含 VPN、模型中继或线上状态。
