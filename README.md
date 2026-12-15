# ai-weapon · 你不在场，别人能做完吗？

这是一套中文在线手册教程，也是一间**不需要后台的交接实训室**。讲师或流程负责人写下步骤，让一名没听过讲解的同伴独立试做，带回哪里需要提示、哪里做不下去的证据。

**开始：** 下载并解压本仓库，双击 `index.html` 读 29 页教程，点封面或目录里的「交接实测」。也可直接打开 `studio.html`。保留 `css/`、`js/`，无需搭服务器或安装依赖。只需新版浏览器支持 Web Crypto、文件读写和下载；部分聊天软件内置预览器不会运行脚本。

**English handoff:** open `studio.html` → **打开 .md** → choose [example.en.md](./example.en.md) → review the text, tick the rights/privacy check and download the HTML. The author interface is in Chinese. The exported reader uses English for a source with a `> Goal:` line; your text is not machine-translated.

## 用两个浏览器走一遍

1. **作者**：默认是三步工作坊签到演练。试着删掉某步「验收」，点击错误提示定位原稿。补回后，下载 Markdown 和试读 HTML。**前者留给自己，后者给可信试读者**，不要把客户信息或凭据写进去。页面不会代为发布。
2. **第一次试读**：仅打开下载的 HTML。第一步独立完成，第二步选「缺少条件」停止。下载 JSON 回条。
3. **第二次试读**：在另一个浏览器中打开同一文件，第二步先看提示再完成，走完三步后下载回条。可打印所有步骤及提示。
4. **作者**：回到「看试读结果」，选上两份回条。第二步应该有 1 次停止、1 次看提示后完成；第三步只有 1 次到达，不把未到达者算成失败。点击「先改第 2 步」直接选中源稿对应标题。改完重新试读，旧版数据不会混进新版。

## 写一份自己的稿子

```md
# 讲师离场前
> 目标：把现场情况交给下一位讲师。

## 检查后排是否看得清投影
- 站到最后一排，读出第一条操作。
> 验收：不靠近屏幕也能读完。
> 卡住：请讲师放大页面，再从后排看一遍。
```

- 主标题和目标各一行，每个二级标题代表一步。每步 1–12 条操作、一个验收条件和一个提示。英文标签为 `Goal:`、`Check:` 和 `Hint:`。
- 只解析上述结构及简单编号列表；不是通用 Markdown 编辑器。行内 HTML、链接和图像语法按原文字显示，不执行，不抓取。UTF-8，源稿不超过 64 KiB、每行 420 个字符、最多 24 步。
- 课堂提示词：「把我的经验拆成上面的格式。验收只写接手人看得到的结果。不要补造联系人、权限和判断阈值。不清楚的地方先问我。」请自行核对 AI 输出。

## 数据和使用边界

- **文件之间没有自动同步。** 工作台不保存源稿和结果，刷新会清空。重新载入同一份 Markdown 才能合并对应回条。版本依据标题、目标、阅读界面语言、步骤及提示的规范化内容计算 SHA-256，而非文件名、行号或原始字节。
- 回条仅含格式版本、手册版本、随机试读号、逐步选择代码；不含姓名、正文、浏览时间。由试读者主动交回。一个会话内重复下载保留同一试读号，刷新后重建。最多同时汇总 150 份，每份 ≤4 KiB，整批验证；重复号、跨版本和错误格式会被拒绝。
- **次数不等于人数，选择不等于操作证明。** 仅收到自愿提交的回条，未提交者不可见。文件可以修改，版本校验不是签名。试读手册包含全部正文和提示，不能用作保密考试。只运行可信来源的离线 HTML。
- 原教程仅在浏览器记忆阅读页码；实训不需要上传、模型密钥、GitHub 账号或在线课堂。仓库文件与[网站](https://ai-weapon.aichi.food/)上线版本可能不同。

## 为什么做成这样

[H5P 教师讨论](https://h5p.org/node/280936) 中有人希望学生在弱网时下载材料直接学习；[Lumi 的导出反馈](https://github.com/Lumieducation/Lumi/issues/2726) 提醒我们真正在下载文件上测试。已知的选择包括 [Scribe 导出指南](https://support.scribehow.com/hc/en-us/articles/9235742409501-Exporting-a-Scribe-to-PDF)、[H5P 分支场景](https://h5p.org/branching-scenario) 和 [Material for MkDocs 离线构建](https://github.com/squidfunk/mkdocs-material/blob/master/docs/plugins/offline.md)。这里聚焦一次窄任务：不用 LMS 或命令行，让作者拿到可回查到原稿的操作反馈。不录屏、不做复杂分支或托管分析。

## 验证

```sh
node --test tests/handoff.test.cjs
node tests/field.cjs
```

第一个命令用 Node 22+；第二个须有 Playwright 和 Chromium，可通过 `PLAYWRIGHT_MODULE` 指定包目录、`CHROMIUM_PATH` 指定可执行文件。浏览器测试从教程进入，实际下载并独立打开试读文件，覆盖中英文、窄屏、打印样式、回条合并、跨版本和重复拒绝，不代表真实课堂试验。

## 联系我

- 个人主页：[aichi.food](https://aichi.food)
- 公众号「**算力白肉**」：微信搜索同名 ID
- 项目承接 / 商务合作：[rayda-tech.com](https://www.rayda-tech.com)
- Twitter/X: [@HANK_G_](https://twitter.com/HANK_G_)
- GitHub: [@HankGuo](https://github.com/HankGuo)

---

## 📄 License

CC BY-NC 4.0 — 转发请署名、非商用。

如需商用授权 / 私有部署 / 商务合作，请走上面的 B 端联系方式。
