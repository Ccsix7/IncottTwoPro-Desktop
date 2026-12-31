# Incott Two Pro Desktop

**因科特 Two Pro 非官方鼠标控制台 · 0.2 · Windows x64**

通过 2.4 GHz 接收器调整 DPI、回报率、灯光和按键，直接将宏写入鼠标，退出客户端后仍可使用。

[下载 0.2 便携版](https://github.com/Ccsix7/IncottTwoPro-Desktop/releases/download/v0.2/IncottTwoPro-0.2-win-x64.zip) · [发行记录](https://github.com/Ccsix7/IncottTwoPro-Desktop/releases) · [免责声明](DISCLAIMER.md) · [反馈问题](https://github.com/Ccsix7/IncottTwoPro-Desktop/issues)

> **厂商免责声明**　本声明由社区维护者发布。本软件与因科特（Incott）无隶属关系，未经厂商认证或背书。请向本项目反馈软件问题，保修与售后以适用法律及厂商正式条款为准。[查看完整声明](DISCLAIMER.md#厂商免责声明)

> **仅对 Two Pro 0207 无线版做过实机测试。** 接收器需匹配 VID/PID 25A7:FA7C、CID/MID 02/07 和指定 HID 接口。相同的 USB 编号不能证明兼容。请勿修改型号检查来试写其他设备。

![设备首页，离线演示](docs/home.png)

## 第一次使用

1. 下载上方便携包，完整解压到有写入权限的文件夹。双击 IncottTwoPro.exe，保留同目录的三个 DLL。程序未签名。运行需要 .NET Framework 4.8 和 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。
2. 退出其他鼠标配置工具，拔掉鼠标数据线，只保留一个无线接收器。移动鼠标唤醒，等程序读出配置编号。
3. 进入「配置与宏」，点击「手动备份」。需要长期保存时再下载 BIN。**BIN 只含当前 190 字节配置，不含宏。**
4. 在按键、性能、灯光或高级设置中修改一项后点「应用」。写入期间请勿断电、切换配置或拔出接收器。如提示未确认，先重新读取再判断。

## 录制和使用宏

在「配置与宏」选择配置编号，鼠标会立即切换到对应的板载配置。找到后侧键、前侧键或滚轮中键，点击「新建」或「编辑」。可以录制动作，也可以右键添加单击、按下或松开。选中图标按 Delete 只删除该动作。请在完成前补齐按下和松开。

**分配宏、完成已绑定宏的编辑或改变播放方式时，客户端会直接写入鼠标。** 同一配置内的多个按键如果绑定同一宏，修改动作也会更新关联的按键。点击「恢复原键」可移除绑定。

板载宏写入不自动备份。收到接收器应答后，客户端不再自动读回宏内容。请在写入结束后测试按键，确认效果再退出。

板载宏支持执行一遍、按住循环松开停止、指定 1–253 次。最多 68 个动作，按下和松开分别计数，每段间隔不超过 65535 毫秒。旧版本的「任意键停止」不适用于板载宏，请重新选择播放方式。各配置的宏编辑记录分开保存。首次替换可识别的旧宏会要求确认。遇到无法识别的映射或其他配置写入的宏，程序会拒绝覆盖。

**验证范围**　在一只 0207 无线鼠标上，后侧键按住循环、松开停止已在退出客户端后实测。鼠标关机再开机后读回的数据一致。不同固件、其他触发键、跨电脑和所有动作组合尚未逐项验证。首次测试请把光标停在空白区域。

## 数据与隐私

从 0.1.1 升级时，请先退出旧版，备份程序目录，再将新版解压到原目录。首次启动会把旧版 WebView2 中的界面动效偏好、灯光备份和配置备份迁移到「客户端数据/设置.json」。请在重启并核对设置后再决定是否移走旧的「客户端数据/EBWebView」目录。程序会保留该目录以便回退。

新版在运行时使用临时 WebView2 目录，正常退出后会等待浏览器进程结束并清理本次缓存。异常退出或等待超时可能留下临时文件。

客户端使用本地页面和 Windows HID。板载写入成功后，编辑记录会自动更新到程序目录的「宏配置.json」，界面数据位于「客户端数据」。升级前保留这些文件；移动程序目录时一并迁移。请勿公开上传上述内容、诊断日志、按键记录或含隐私的截图。

## 从源码构建

在 Windows x64 上安装 .NET Framework 4.8 和 WebView2 Runtime。在仓库根目录运行以下 PowerShell 命令。

~~~powershell
.\build.ps1
.\dist\IncottTwoPro.exe
~~~

首次构建从 NuGet 获取 Microsoft.Web.WebView2 1.0.2903.40，校验 SHA-256 后提取 x64 运行组件。运行时无需启动网页服务器。执行下列命令进行不接触真实设备的模拟测试。

~~~powershell
.\tests\test.ps1
~~~

## 来源和许可

基于 [1847bell/IncottTwoProWebDrive](https://github.com/1847bell/IncottTwoProWebDrive/tree/75f3d988c7158480de860b7f5e716990366f7a51) 开发，沿用 [GNU GPL v3.0](LICENSE)。本项目增加 Windows 桌面外壳、原生 HID 通信、自动连接、宏编辑及板载写入、手动配置备份，并调整界面和灯光控制。[上游协议笔记](docs/protocol.md) 描述原网页版本。

宏记录格式参考 [Raj Singh Chauhan 的 redragon-mouse-linux](https://github.com/rajchauhan28/redragon-mouse-linux/blob/d22aacbfed4b3dd069a9db358202bff12a084a37/PROTOCOL.md)（[MIT](MIT-reference.txt)）。0207 的按住循环采用实测值 0xFE，其他型号的重复模式不能直接套用。WebView2 组件见 [许可](WebView2-LICENSE.txt) 和 [第三方声明](WebView2-NOTICE.txt)。产品名称、商标和上游鼠标图片归各自权利人所有。

宏编辑器内嵌的圆体来自 [MaoKen TangYuan](https://github.com/NightFurySL2001/TangYuan-font/releases/tag/v0.12beta)，经子集化并改名，遵循 [SIL OFL 1.1](Font-LICENSE.txt)。

公开版 0.2 修改日期为 2027-01-01。对上游的修改包括界面、输入处理、设备配置和 Windows 桌面构建，详细变更以本仓库源码为准。
