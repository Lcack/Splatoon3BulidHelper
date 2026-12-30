# SplatoonGearBulidHelper

Splatoon 3 装备制作流程管理工具，纯静态单页应用，双击 `index.html` 用 Edge / Chrome 打开即可，不需要服务器、不需要构建。

A Splatoon 3 gear crafting planner. Plain static single-page app — just open `index.html` in Edge or Chrome. No server, no build step.

## 功能 / Features

- **首页** 汇总装备、待完成、已完成和收藏数量。点击路线图节点可前往对应页面，导入 JSON 入口指向设置中的观星数据。
- **经验与对局** 经验条显示导入时的 `stats.exp`。缺失时显示横线。按设置中的每局基础经验估算，计入饮料和星级加成，预练与最终升级分别统计。预推进种子的实际局数不确定，不计入合计。预测不会自动勾选步骤。
- **槽位与扩槽** 待完成装备、制作步骤和饮料券优化共用槽位编号。碎片直接安装占一槽，替换不占新槽。完整的两槽计划从第 1 槽开始，手动省略的开头根据预练等级和已有技能推断。装备库已知槽位不足时，在现有槽位填完后插入一条「其他 → 扩充槽位至目标槽数」。该步骤不推进种子、不计局数，勾选只记录进度，装备库仍保留导入时的槽数。后续局数按扩槽后的目标计算。
- **碎片** 两种预测共用空槽起步的计费逻辑。默认只允许首槽直接安装或替换，手动选择「全部槽位」可允许后续替换。按保留的同种小技能数量计费。
- **装备种子预测 → 装备种子找回** 在图标下拉框模糊搜索装备，从 SeedKey 派生或手填初始种子，按顺序输入连续获得的技能与当时的饮料。结果是完成全部观测后的候选种子。点开查看前后各 5 步，最早到初始种子。保存才改写装备并记录历史。
- **自动配装器** 按部位限制重排主技能，在三件装备间重新分配九个小技能。集中技能优先三连再双连，最低成本按路线总代价排序。已完成及库内匹配装备可直接复用。排除已占用和槽位不足的制作候选。展开装备查看所需操作，可以单独加入待完成，也可以一次加入剩余装备。配装分析不使用追加装备能力增倍。
- **待做技能组合** 在种子预测下新建目标，或从热门配装点「＋」选择部位与分组。主技能和部位限定技能必须兼容，空格不限，小技能不分先后。可拖动分组、勾选完成或直接检索。大组、目标清单和求解结果分别可折叠，按头、身、脚分列。分组、折叠状态、已选路线和预练调整随整站存档保存。切回页面时核对装备状态，种子或目标改变后需重新求解。
- **求解本组** 仅跳过手动勾选的目标。已完成、待完成标签只作提示，求解时仍从未占用的装备中另找候选。每件空闲装备最多分配一次，优先满足更多目标，再比较总代价。预览中可取消勾选，展开装备可查看路线或改选同代价装备。自动配装器和本组求解均可限制每件装备的预推进步数、饮料种类、喝饮料抽取次数和是否允许碎片。只允许首槽使用碎片。
- **配装收藏夹** 从已完成装备选择三件保存快照，支持对战模式、主副特殊武器图标和文字标签，可用名称或技能筛选，随全站存档导入导出。

- **装备库 / Gear Library** 支持按部位、技能、品牌和名称筛选。右上角「全装备」按累计导入的清单列出头、身、脚缺件和获取途径，不受当前筛选影响。
- **种子预测 / Seed Predictor** 根据当前种子、品牌和饮料券预测升级技能，可查看时间线或规划获取特定技能的路线。
- **装备种子预测 → 最快技能组合** 只计算当前装备，从空槽开始，分别列出每个小技能做成 0.2 和 0.3 的最低代价路线。「最多更新种子步数」默认 40，可输入 0 至 10000 的整数，填 0 只从当前种子开始。进入时默认比较全部饮料和不喝饮料的路线，清空饮料券可只看不喝饮料的路线。默认仅首槽允许用碎片，代价沿用设置中的制作路线权重。点开任意路线即可查看步骤并编辑加入待完成。
- **路线摘要** 「需更新」是开始抽取前的种子更新次数。饮料图标旁的倍数表示使用该饮料抽取技能的次数，碎片图标旁的数字表示消耗数量。窄屏上 0.2 和 0.3 上下排列。
- **正向与反向** 「显示所有结果」中的表格和时间线可分别折叠，饮料券筛选只影响表格，时间线固定显示所有饮料券。两者用相对当前种子的步数编号。0 是当前种子，不占抽取次数。正向不喝饮料或饮料命中走 1 步，未命中走 2 步。首抽未命中、第二抽命中时，列表依次显示 0、+2、+3。时间线保留经过的所有种子，箭头指向抽取后的位置。反向逐步列出 0、−1、−2 等位置，每个起点单独模拟下一抽，无法据此确认曾经使用的饮料。起始槽位设为 2 时，正向从 +2 开始，反向从 −2 开始。正向点「保存装备种子」保存新种子，反向点「回退装备种子」保存反推种子。两种操作都会写入装备库并记录变更。
- **种子同步** 勾选「更新种子」推进指定次数。不喝饮料、饮料命中推进一次，未命中推进两次。升级准备、碎片和备注不推进。取消勾选后按实际勾选顺序重算后续操作。新完成的装备可用「撤销完成」退回待完成并取消最后一次勾选。没有有效种子时只保存进度。
- **种子历史** 点击装备种子预测面板右下角的「装备种子历史」，可在当前装备和全部装备间切换，也可从装备卡片编辑弹窗进入。勾选、撤销、手动修改、预测保存和回退、种子库导入及补种产生的变更都保存在本机。「设置 → 导出全部数据」将完整历史和装备库一起写入存档，导入时会提示历史条数。另行改写种子后，撤销更早的步骤只撤销进度。旧存档中已经勾选的步骤不会自动补算。
- **撤销种子变更** 在记录右侧点「撤销」可撤回该装备最近一次变更。较早记录的「回到变更前」会同时还原这件装备之后的种子变更和能匹配的制作勾选，确认时可查看影响范围。还原本身也会写入历史，可再次撤销。其他装备、未关联种子的步骤和游戏内数据不受影响。
- **最优装备筛选 / Best Gear Filter** 可指定具体技能，也可用「最快技能组合」搜索一大三小的组合。两种模式都会在部位后用红色标签提示不足三个小技能槽的装备，空槽也计入槽位数。
- **饮料券选装 / Ticket picks** 选一种饮料和部位，从未安排、尚未装入小技能的装备中筛选对应的 0.2 或 0.3，主技能与所选技能不同。默认从当前种子开始，最多可预先更新 30 次。最大饮料次数为 0～3，默认 3，按喝饮料获得技能的次数计算。填 0 表示全程不喝。碎片默认关闭，开启后可选「仅首槽」或「全部槽位」。表格按实际顺序显示每槽的喝法、抽取结果和碎片用量。槽位不足的装备带红色标签，加入待完成时会在现有槽位做完后自动插入扩槽提醒。
- **待完成装备 / Pending Gear**：从预测或筛选结果加入时保留目标技能和步骤。选择「按部位分列」和一种饮料，点击头、身、脚的预计局数可查看未完成步骤。
- **饮料筛选** 待完成装备和装备制作步骤只看未勾选的升级取技能步骤。剩余步骤无需用饮料获得技能时归入「无饮料」，仍需至少两种不同饮料时归入「多饮料」。预练时用的饮料只参与步骤展示和局数估算。勾选、撤销和还原历史时都会重新分组。
- **优化饮料券** 待完成装备和制作步骤按部位分列后，选择一种饮料，点开某一部位的所需对局，在弹窗中选择「优化饮料券」。输入剩余局数（默认 20），仅预览、应用或撤销当前部位的调整。预留升级取技能的局数后，按每槽的预练节省量分配余量。连续升级也可以拆出预练，打开开关用券预练，关闭则不喝饮料预练。不会改变升级抽取的饮料。待做技能组合求解后也能先按部位优化，再将选中的计划导入待完成。「撤销上次优化」仅恢复该批仍未完成、未经改写的预练，刷新后仍可撤销。
- **分次更新种子** 在待完成装备或制作步骤用「＋」「−」记录已推进次数。勾选补齐剩余次数，取消勾选回退整步。每次变更同步装备种子并写入历史，进度和历史均随整站存档保存。已手动同步过的种子不要重复推进。
- **备忘录 / Notes**：支持全文编辑和自动保存。光标所在行和跨行选中的部分显示 Markdown 原文，其余行即时渲染。移开焦点后可预览全文。
- **配装分析 / Build Analyzer** 按武器显示对应的行动、耗墨、移动、伤害、副武器与特殊武器参数，主武器伤害、大招伤害、墨汁效率、次要武器伤害抗性使用表格显示。支持耗墨量网格、技能曲线、能量站与鱿鱼心流开关、两套配装对比。
- **对物分析 / Object Analyzer** 切换主、副、特殊武器及伤害类型，按目标对比「提升对物体攻击力」生效前后的伤害与破坏次数。对方的副武器和特殊武器性能点数可分别设置。
- **对枪分析 / Composition Analyzer** 按主要武器类型、次要武器或特殊武器分组筛选，悬停图标可查看名称。最多选择四把武器，可重复。比较射程、弹道、爆风范围及伤害组合，可切换射击方式、筛选伤害来源并调整对手的防爆和安全鞋 AP。
- **双语界面**：跟随浏览器语言，中文浏览器用中文，其余用英文；可在「设置」中切换

### 热门配装与装备能力数据

在「配装工具 → 热门配装」查看 [Sendou 公开配装](https://sendou.ink/builds) 的本地快照。按武器、模式和更新版本筛选。配装分析武器栏的「装备能力数据」直接打开当前武器的携带率、平均 AP、分布、同类武器对比和部位限定技能统计，参考 [Sendou 能力统计](https://sendou.ink/builds/sploosh-o-matic/stats)。

- 按上传记录去重，统计单位为配装份数。同一人可以上传多份。一份配装标注多把武器时，全武器只计一次。换肤版归入原版。本站排除不完整和装备能力倍增配装，统计时间和样本口径可能与源站不同。
- **集中排行**按整套九个小技能判断，优先保留三同。某技能至少三个可凑 0.3，扣去三同后剩两个可凑 0.2。每个榜单中同一技能每份最多计一次。例如头、身、脚都是 abc，0.3 榜的 a、b、c 各加一份。
- **组合搜索**从整套的三个主技能中选一个，从九个小技能中任取三个。点击圆圈可连续输入。✓ 表示勾选的槽位彼此相同，? 表示任意。两个小勾要求两个相同、第三格不同，可拆三同。例如「主省 ✓ ✓ ?」查看有主省大技能的配装能做出哪些 0.2，「? 主省 主省 主省」查看能凑出 0.3 主省的配装有哪些主技能。比例按满足搜索条件的配装份数计算，每套可支持多个组合。
- **主技能占比** 点开 0.3 或 0.2 后查看。按整套配装中出现过的主技能统计，重复技能只计一次，各项可重叠。0.2 可以切换查看第三格。悬停已完成、待完成标签预览装备和技能，点击定位对应装备。
- **第三格**点开 0.2 即可查看。以能凑出该对的配装为分母，剩余七格中每种不同于这对的技能每套只计一次，比例可重叠。悬停可查看其中多少套能留出该技能的一个散位。选定第三格后，右侧展示对应重排示例，不代表玩家实际穿法。
- 右侧整套配装按相同的主技能集合和小技能总量合并，一套中多件命中只计一份，占比以顶部条件下的全部配装为分母。图标汇总上传者标注的四种真格模式，可悬停查看计数。点击左侧组合或第三格可筛选整套配装，再点「筛选我的装备」即可带入指定技能组合。
- **武器 Top 500** 使用 Sendou 的逐武器标记。限定武器时只看该武器有标记的配装，全部武器时任一武器符合即可。该标记不能证明作者用这套配装取得排名。**Plus** 按上传者的 Plus 分组筛选。两者均可与版本和模式组合筛选。
- 点击「带入配装 1 / 2」送入分析器。选中具体武器时一并带入武器，选全部时沿用分析器中的武器。
- 快照默认覆盖全部版本，静态页面不会自动访问 Sendou。维护时可在项目根目录执行 `python scripts/import_sendou.py "E:\Splatoon\sendou.ink-main"`。脚本依赖 requests，按天缓存公开列表分页，用配装 ID 去重并核对各武器的记录数。发布的 `data/sendou-builds.js` 不含作者、标题、描述及记录 ID。后续版本需同步更新脚本内的版本日期和武器表。

### 路线代价与局数

「指定技能组合」和「最快技能组合」默认尝试从当前种子到推进 30 次的各个起点。可分别开启最大更新次数和最大饮料抽取次数，输入框初值为 3 和 2，填 0 即禁用该操作。每件装备保留代价最低的一条路线。在「设置 → 制作路线权重」调整七项得分。默认每次更新种子和抽取各 1 分，首次用券 2 分，之后重复使用同种券每次 1.5 分，每增加一种券 4 分，每消耗 10 个碎片 7 分。首槽不喝饮料抽取后立即用碎片替换，该次抽取按 0.25 分计，仍推进一次种子。以消耗 10 个碎片为例，直接安装为 7 分，自然抽取后替换为 7.25 分，更新一次种子再安装为 8 分。每件装备独立计分。鼠标悬停在代价数字上可查看计算明细。同分时依次优先选择推进次数少、饮料种类少、用券步骤少、碎片替换次数少的路线。两种筛选默认允许首槽使用碎片，并排除待完成和已完成装备。重置条件时恢复这些默认值。

「饮料券选装」的综合分为出现率 ÷（1 + 制作代价），从高到低排列。出现率使用热门配装的全部样本，按整套配装重排小技能，先凑三同，再取剩余两同。以能凑出所选技能 0.2 或 0.3 的配装为基数，统计同时含该主技能的套数，0.2 还需含搭配的另一格小技能。每套对同一组合只计一次。

主技能相同、三个小技能相同的候选合并显示，不区分部位和小技能顺序。每组先显示代价最低的装备。点击「还有 X 件」按代价从低到高查看其余装备，可单独加入待完成。搜索和部位筛选在分组前生效。

0.2 默认开启「0.2 + 0.1 连排优先」。用 A 表示所选技能、B 表示另一种技能。同一件装备的同一组合优先保留 AAB、BAA 中代价最低的路线。组间排序时，首行是连排的组优先。组内始终按代价排序。关闭后按最低代价选路线，三种排列一起排序。

「最快技能组合」从选中的小技能中依次取一种作为参照。大圆约束主技能，三个小圆不分先后。✓ 表示与参照相同，✕ 表示不同，多个 ✕ 之间允许相同，? 不限制也不增加制作步骤。默认的 `? ✓ ✓ ✓` 搜索 0.3，`? ✓ ✓ ?` 搜索 0.2，`✓ ✓ ✓ ✕` 搜索主技能和两个小技能相同、另一个小技能不同的装备。重置条件恢复默认组合和全部 14 种小技能。

「指定技能组合」和「最快技能组合」的装备列右侧会标出「更优技能组合」。只有其他 0.3 或 0.2 的代价严格低于当前目标才会显示，两者都有时优先提示 0.3。目标中已有的同技能组合不重复提醒。悬停可看代价、预推进次数和饮料顺序，加入待完成仍使用原目标。

两处提示均按空槽起步。0.2 和 0.3 只提示直接自然获取或自然预推进不超过三次的路线。0.3 额外允许从当前种子只用一次饮料或一次碎片，两者不可叠加。筛选结果还受当前饮料池、碎片开关和次数上限约束。加入待完成前展开「同件装备还能做」可查看其他符合条件的组合。

饮料局数只计算当前筛选范围内用到这瓶饮料的未完成步骤。按各槽剩余经验和每局预计装备经验分别向上取整，考虑导入的经验进度、星级与已勾选的步骤。「设置 → 对局经验」填写不喝饮料时的基础装备经验，任意技能饮料按 1.5 倍估算。不同部位可以同时练，三列不能直接相加。推进种子、使用碎片和其他饮料的步骤不计入这瓶饮料的局数。

设置中的眼睛按钮控制 UserKey、H 和玩家 ID 的显示，离开页面后自动隐藏。此操作只影响页面显示，完整备份可能包含这些数据，请勿公开。

## 用 GitHub 私有仓库同步

电脑上双击打开的 `index.html`、电脑上的 HTTPS 网页和 iPad Safari 网页都能连接同一个存档仓库。三个入口各自保留本地数据，分别完成首次同步后可以自动更新。网页端需要先部署包含此功能的代码。

1. 在进度最新的浏览器里打开原来的页面，先用「设置 → 数据备份 → 导出全部数据」保存离线副本。[本地文件的浏览器存储规则](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)会因环境不同而变化，移动文件或换浏览器前请备份。
2. [创建仓库](https://github.com/new?visibility=private)并确认可见性是 **Private**。可以创建 README，也可以用空仓库。请单独使用一个存档仓库，避免把网站源码放进去。
3. [创建 Fine-grained Token](https://github.com/settings/personal-access-tokens/new)。Resource owner 选仓库所有者，Repository access 选 Only select repositories，仅勾选存档仓库。在 Permissions 中将 Contents 设为 Read and write，其余保留默认。选择有效期并生成。推荐每台设备分别创建，方便单独撤销。详见 [GitHub 令牌说明](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)和[文件读写权限](https://docs.github.com/en/rest/repos/contents)。
4. 在最新的本地页面进入「设置 → GitHub 私有仓库同步」。填入 `用户名/仓库名` 或完整 SSH 地址，粘贴 Token，点「检查版本」。确认云端为空后点「一键同步 → 上传本机存档」。在其余设备打开新版网页，填入相同仓库和各自的令牌，点「一键同步 → 使用云端存档」。
5. 自动同步默认开启，网页在前台且有可用令牌时，每分钟检查一次，间隔可设为 1～60 分钟。连续保存操作会合并，停下 2 秒后尝试同步。仅本机更新时上传，仅云端更新时等编辑结束再载入并刷新。两边都改过会暂停，请先分别导出本地副本，再用「一键同步」选择保留哪一份。关掉自动同步后仍可手动同步。关闭页面或切换设备前可点「一键同步」确认。
6. 「历史版本」按提交时间展示，点开后先看摘要，再选「恢复到本机」。每次替换本机前保留一份副本。浏览历史时逐页比对内容，匹配的提交会标注「与本机副本同版本」。没有匹配时，最后一页会单独列出本机副本。云端不可用时仍可恢复本机副本。恢复后自动同步会暂停，请核对本机数据并点「一键同步」确认。清空浏览器数据会一并移除副本。

同步文件是默认分支上的 `splat3-helper.json`。装备库、玩家 ID、种子与变更记录、待完成和已完成装备、待做组合、配装分析和收藏、汇总自定义、备忘录、经验和路线权重以明文存储，旧提交仍保留历史内容。请一直保持仓库私有。SeedKey、Token、语言、主题、页面筛选及设备上的回退副本不随同步发送。需要从 SeedKey 派生初始种子时，请在对应设备单独配置。

默认只在当前页面使用令牌。自己的设备可以打开「记住 Token」，粘贴令牌并等到显示已保存。用眼睛按钮临时查看，离开页面后自动隐藏。关闭开关会删除本机保存的副本，当前页面仍可使用。「清除令牌」同时清空当前页面和保存的副本。GitHub 返回 401 时移除失效令牌，403 或 404 时检查仓库名和访问权限。

本地文件、电脑网站、iPad 网站需要分别设置一次。网页在浏览器的 IndexedDB 中保存加密的 Token 和不可导出的 Web Crypto 密钥，普通备份、同步文件和撤销副本都不读取这个数据库。浏览器清除站点数据后需要重新输入。按 [OWASP 对本地存储的说明](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html#client-side-storage)，同源脚本仍可使用密钥，只在受信任的页面和设备上启用。不要把令牌写进备忘录、源码、仓库地址或截图。

运行 `node scripts/check_cloud_sync.cjs` 可在独立浏览器环境中离线模拟本地文件和两个 HTTPS 客户端。测试使用合成数据和模拟接口，无需令牌。

## 目录 / Layout

```
index.html                主界面
data/
├─ game_data.js           游戏数据（武器、参数、装备、技能、品牌）
├─ analyzer-data.js       从本地 sendou.ink 计算模块生成的离线数据
├─ analyzer.js            配装词条、能力点及效果
├─ composition.js         对枪分析、弹道和伤害组合
├─ gear-data.js           装备数据存取层
├─ calc.js                计算模块（种子、配装、对物）
├─ settings.js            设置页
├─ gearlib.js             装备库
├─ collection.js          装备收集进度与获取途径
├─ seed-extra.js          时间线与路线搜索
└─ i18n.js                双语词典
       
assets/                   装备、武器、技能图标
scripts/                  数据生成及回归检查脚本
```

### 装备收集口径

按「部位 + 装备 ID」去重，旧存档缺少 ID 时用部位与名称匹配。12.0 装备表排除标记为 `Impossible` 的记录后共 870 件，其中[祭典 T 恤需在祭典结束后归还](https://splatoon.nintendo.com/ca/news/squid-research-lab-dives-deep-into-the-splatlands/)，默认只统计其余 869 件。弹窗可单独计入临时祭典 T 恤。导入种子库只能回填清单中已有装备的种子与技能。

商店标价、鱼鳞数量、目录等级、amiibo 对应关系和奖励分类来自本地 [Leanny/splat3](https://github.com/Leanny/splat3) 数据。活动奖励和原始赛季目录不代表当前仍可领取。数据更新时，可在已有 `data/source` 的项目根目录运行 `python scripts/build_game_data.py --rewards-from "E:\Splatoon\splat3-main"`，更新 `scripts/gear_rewards.json` 和 `data/game_data.js`。省略参数时复用现有奖励索引。

### 更新分析数据与检查

普通使用无需生成数据。在项目根目录用 Node.js 24 及以上版本运行以下命令，最后一个参数指向本地 sendou.ink 源码目录。第一条命令只比对当前数据，第二条会重写 `data/analyzer-data.js`。脚本按当前参考仓库的 TypeScript 结构读取计算模块，更新参考仓库后请重新比对。

```powershell
node scripts/check_reference.cjs 'E:\Splatoon\sendou.ink-main'
node scripts/export_analyzer.cjs 'E:\Splatoon\sendou.ink-main'
```

浏览器检查使用 Playwright 和临时浏览器上下文。默认使用 Chrome，PowerShell 中可先设置 `$env:BROWSER_CHANNEL='msedge'` 切换至 Edge。

```powershell
node scripts/check_planner.cjs
node scripts/check_analysis.cjs
node scripts/check_trends.cjs
node scripts/check_workshop.cjs
node scripts/check_seed_sync.cjs
node scripts/check_targets.cjs
node scripts/check_weights.cjs
```

运行 `node scripts/compare_routes.cjs` 可用项目内的个人快照比较不同打分方案。只输出汇总，独立浏览器上下文不会读取日常浏览器的存档。样本来自待完成装备中主技能和三个小技能明确的目标，排除已占用装备。换主技能按每次 45 个碎片计，开槽方案假定种子不变。试算用各组权重分别搜索路线，不会修改网页默认值。

## 个人数据 / Personal data

以下文件由 Git 忽略。手动或自动同步会发送已导入网页的存档数据，范围见上文。日常制作进度保存在浏览器中，移动项目不能迁移这份进度。发布时只部署公开代码，不要直接把整个工作目录作为公共网站或上传压缩包。Git 的忽略规则只管版本跟踪，无法限制静态服务器读取文件。

- `personal/data.js` —— 自己的待完成 / 已完成装备记录
- `personal/baked-gear.js` —— 自己账号的装备清单（754 件）
- `personal/baked-seed-db.js` —— 从 splat3seedchecker 导出的种子数据库
- `personal/cloud.js` —— 可选的本地仓库名称预填项，禁止填写令牌
- `data/source/` —— 游戏解包文件
- `screenshots/`

缺失这些文件时页面照常打开，只是装备库为空。可以：

1. 用「设置 → 观星数据 → 导入 gear json」导入自己的 nxapi 装备导出
2. 用「设置 → 观星数据」导入 splat3seedchecker 的 `gear_seed_database_*.json`

## 数据来源 / Credits

- 武器参数、技能效果：游戏解包（版本 12.0）
- 配装、对物与对枪分析使用本地 sendou.ink 仓库生成的计算结果。
- 种子算法：xorshift32 + 品牌权重表 + 饮料券 30% 判定，与 splat3seedchecker 行为一致
- 图标资源：游戏内素材

## 致谢 / Credits

这个项目能跑起来，绝大部分基础工作不是我做的。以下项目、工具和个人提供了算法、数据或接口，没有他们这个页面不可能存在。

This project stands on work that is not mine. The following projects, tools and people provided the algorithms, data or APIs that make it possible.

### Leanny

- **[splat3seedchecker](https://leanny.github.io/splat3seedchecker/)** —— 装备种子（RandomContext）的恢复算法、饮料券判定规则、品牌权重表，以及装备种子数据库的 JSON 格式，全部来自这个项目。本项目的种子预测、时间线、逆向搜索都以它为基准对齐。
  作者：**Leanny**（X / Twitter: [@LeanYoshi](https://x.com/LeanYoshi)）

- **[Leanny/splat3](https://github.com/Leanny/splat3)** —— Splatoon 3 的游戏数据整理仓库。本项目的武器参数表、技能参数、品牌权重等解包数据以此为基础。

- **The seed recovery algorithm, drink ticket rules, brand weight table and the seed database JSON format all come from splat3seedchecker.** The seed predictor, timeline and reverse search in this project are aligned against it.

### sendou.ink

- **[sendou.ink](https://sendou.ink)** / **[sendou-ink/sendou.ink](https://github.com/sendou-ink/sendou.ink)** 提供[配装分析](https://sendou.ink/analyzer)、[对物分析](https://sendou.ink/object-damage-calculator)和[对枪分析](https://sendou.ink/comp-analyzer)的参考实现。作者 **Sendou**（Sendouc），仓库许可 **AGPL-3.0**。

`scripts/export_analyzer.cjs` 在生成数据时调用参考仓库的计算模块，导出技能曲线、对物倍率与伤害、武器射程及弹道等。网页使用本地静态数据和原生 JavaScript 界面，运行时无需启动 sendou.ink。

The exporter runs the calculator modules in a local sendou.ink checkout. The static app uses the exported results for build stats, object damage and weapon comparisons.

### 其他 / Others

- **[nxapi](https://github.com/frozenpandaman/s3s)**（frozenpandaman 等）—— 通过 nxapi 导出的 `gear.json` 提供了装备清单和技能槽结构的参考格式。
- **Splatoon 3 解包社区** —— 武器参数、技能效果曲线等数据来自游戏文件解包，感谢所有公开分享解包方法与参数表的社区成员。
- **The Splatoon 3 datamining community** —— weapon parameters and ability effect curves come from unpacked game files. Thanks to everyone who published datamining tooling and parameter tables.

---

## 免责声明 / Disclaimer

### 中文

1. **本项目和任天堂没有任何关系。** 它不是官方产品，未经任天堂（Nintendo）授权、认可或赞助。Splatoon（斯普拉遁 / 喷射战士）及相关名称、角色、图像、音频等素材的著作权归任天堂所有。

2. **仅供个人学习与非商业使用。** 本项目用于帮助玩家规划自己的装备制作流程。请勿用于商业用途，也不要用于任何违反游戏服务条款的行为。

3. **不保证数据准确性。** 游戏数据来自解包文件与第三方整理，游戏版本更新后可能过时或出错。种子预测结果基于社区逆向出的随机数算法，可能因版本变化而失效。**任何基于本工具产生的装备制作决策，风险由使用者自行承担。**

4. **种子数据由用户自己提供。** 装备清单和种子默认保存在浏览器 `localStorage`。启用同步时，网页直接读写你授权的 GitHub 私有仓库。`personal/` 目录由 `.gitignore` 排除。

5. **关于随机数与种子。** 种子（Seed / RandomContext）是游戏内部用于决定装备升级时获得哪个技能的数值。本项目所做的只是「已知种子，推算后续结果」，并不能凭空算出未知装备的种子，也无法预测扭蛋、商店等其它随机内容。

6. **素材使用。** 仓库中的装备、武器、技能图标来自游戏资源，仅作为功能性展示使用。如果你认为某些内容侵犯了你的权利，请通过 Issue 联系，我会尽快处理。

### English

1. **This project is not affiliated with Nintendo.** It is an unofficial fan-made tool, not authorized, endorsed or sponsored by Nintendo. Splatoon and all related names, characters, images and audio are the property of Nintendo.

2. **Personal and non-commercial use only.** This tool exists to help players plan their own gear crafting. Do not use it commercially, and do not use it in any way that violates the game's terms of service.

3. **No guarantee of accuracy.** Game data comes from unpacked files and third-party datasets, and may be outdated or wrong after a game update. Seed predictions rely on a community-reverse-engineered RNG algorithm and may break with future patches. **Any crafting decision you make based on this tool is at your own risk.**

4. **You provide your own data.** This project does not upload, collect or store any player data. Gear lists and seeds live in your browser's `localStorage`. Personal data under `personal/` is excluded by `.gitignore` and never enters the repository.

5. **About seeds.** A seed (RandomContext) is the internal value that determines which ability a piece of gear rolls on level-up. This tool only predicts future results given a known seed — it cannot derive the seed of unknown gear, nor predict gacha, shop rotations or other random content.

6. **Asset usage.** Gear, weapon and ability icons in this repository come from game assets and are used for functional display only. If you believe something infringes your rights, please open an issue and it will be handled promptly.

---

## License

项目代码采用仓库根目录 `LICENSE` 中的许可。
Code in this repository is licensed under the terms in `LICENSE`.

第三方数据与素材不属于上述许可范围，其权利归各自所有者（见上方致谢与免责声明）。
Third-party data and assets are **not** covered by that license and remain the property of their respective owners (see Credits and Disclaimer above).
