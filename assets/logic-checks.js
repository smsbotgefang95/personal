window.logicChecks = [
  {
    lessonId: 10,
    scene: '旅行',
    text: '六位同行者事先说好，午餐地点由大家投票，超过半数就定下来。四人投了面馆，按约定今天就去面馆。',
    valid: true,
    rule: 'conditional',
    reasoning: ['约定以过半数为充分条件，四票达标，就能按约定确定午餐地点。',
      'A majority suffices under the agreed rule. Four votes meet that condition, so the group’s choice follows.'],
    why: '四票超过六人的一半，满足了大家约定的决定规则。这个票数能决定去哪儿吃，却不能证明哪家面最好吃。',
    better: '遇到多数意见，先分清大家是在共同做决定，还是在判断一个事实。'
  },
  {
    lessonId: 24,
    scene: '卖房',
    text: '这套房挂牌两个星期都没收到报价。昨天我把首图从客厅换成后院，今天就收到一份报价，看来是新首图促成了它。',
    valid: false,
    rule: 'cause',
    reasoning: ['把“换图后收到报价”当成“换图促成报价”，跳过了买家是否接触过新图这一步。',
      'The explanation assumes the new photo influenced the offer without establishing that the buyer ever saw it.'],
    why: '收到报价在换图之后，买家却可能早就看过房，甚至没见过新照片。时间顺序还无法确定是什么促成了报价。',
    better: '换图后收到了一份报价。可以先问买家何时注意到这套房，哪些因素影响了决定。'
  },
  {
    lessonId: 4,
    scene: '经营',
    text: '报表上，只要付过订金就算“成交”。上个月有三十单成交，经理说，既然成交了，就说明这三十单的货款已经全部收齐。',
    valid: false,
    rule: 'identity',
    reasoning: ['同一个“成交”从付订金变成了付清全款，结论用了比前提更强的定义。',
      'The argument silently changes “sale” from a deposit received to payment in full.'],
    why: '报表中的成交只要求付过订金，经理却把成交理解成付清全款。换回报表的定义，就能看出尾款情况还不清楚。',
    better: '上个月有三十单付过订金。要知道其中几单结清了，得另查收款记录。'
  },
  {
    lessonId: 2,
    scene: '看房',
    text: '这套预约系统只有在房主确认后才会生成入场码。我已经收到了系统为本次看房生成的入场码，所以房主确认过这次预约。',
    valid: true,
    rule: 'conditional',
    reasoning: ['规则的方向是“发码 → 已确认”。由发码推出房主已确认，符合肯定前件的推理形式。',
      '“A code was issued” implies “the owner confirmed.” The code establishes confirmation by modus ponens.'],
    why: '“只有确认后才生成”让房主确认成为生成入场码的必要条件。若只知道房主确认后就会发码，还不能排除其他发码途径。',
    better: '遇到“只有”和“只要”，试问自己，缺了这个条件，结果还可能出现吗？'
  },
  {
    lessonId: 22,
    scene: '收纳',
    text: '我在找一张纸质车票。刚把这个透明文件袋清空，逐张检查了取出的纸片，都不是车票。可见车票刚才没放在这个袋里。',
    valid: true,
    rule: 'conditional',
    reasoning: ['若票在袋里，逐张检查就能找到。检查没找到，按否定后件可排除票在袋里。',
      'If the ticket were in the bag, the exhaustive check would have found it. Modus tollens rules out that location.'],
    why: '文件袋的范围明确，里面的纸片已经逐张查过。如果车票在里面，这种检查就能发现它。结论也只涉及这个袋子。',
    better: '用“没发现”支持判断时，先说清搜过哪些地方，以及目标若在场能否被发现。'
  },
  {
    lessonId: 16,
    scene: '出行',
    text: '去会场要先坐火车再转接驳车。我查过两班车各自的运行记录，过去一个月都准点，所以只要明天也准点，就能顺利接上。',
    valid: false,
    rule: 'whole',
    reasoning: ['各段准点只是局部条件，判断全程能否接上还得比较到站和发车时间。',
      'Punctuality on each leg says nothing about whether the arrival and departure times allow a transfer.'],
    why: '即使两班车明天都准点，接驳车也可能在火车到站前就开走。各自准点没有说明两班车的衔接时间。',
    better: '对照到站和发车时刻，再给出站、步行和上车留出时间。'
  },
  {
    lessonId: 3,
    scene: '社团',
    text: '校报的每位编辑都是读书会会员，所有读书会会员都能借阅活动室的书。因此，校报的每位编辑都能借阅这些书。',
    valid: true,
    rule: 'syllogism',
    reasoning: ['“所有会员都能借书”让中项“会员”周延，借阅资格因此覆盖了编辑这个子集。',
      'The second premise covers all members, so the middle term is distributed and borrowing rights extend to the editors.'],
    why: '借阅资格覆盖全体会员，编辑又都在这个范围内。两个前提把编辑、会员和借阅资格完整地连在了一起。',
    better: '画两个套在一起的圈，检查较小那一圈是否完全落在规则适用的范围内。'
  },
  {
    lessonId: 13,
    scene: '装修',
    text: '这位设计师拿过多项室内配色大奖。他说附近明年就会新建地铁站，凭他的专业成就，我觉得开工日期已经可以确定了。',
    valid: false,
    rule: 'relevance',
    reasoning: ['设计师获奖能说明配色专长，与地铁何时开工这个判断无关。',
      'An award for color design provides no evidence about the start of subway construction.'],
    why: '配色方面的成就可以支持他的设计建议，却没有提供工程何时开工的依据。他也没有说明消息来源。',
    better: '把地铁站的说法当作线索，查询项目方发布的进度，分清计划日期和已确认的安排。'
  },
  {
    lessonId: 7,
    scene: '家庭',
    text: '姐姐提议吃晚饭时把手机放在一边。弟弟说，整天不用手机，朋友有急事怎么联系我？所以姐姐的提议行不通。',
    valid: false,
    rule: 'relevance',
    reasoning: ['反驳针对的是“整天不用”，所以即使反驳成功，也没有推翻“晚饭时放下”的提议。',
      'Objections to a full-day phone ban leave the dinner-only proposal untouched.'],
    why: '姐姐限定了晚饭的时段，弟弟反驳的却是整天不用手机。对后一种安排的反对不能直接推翻原建议。',
    better: '我担心晚饭时漏接急电。我们能不能保留来电铃声，吃饭时先不看消息？'
  },
  {
    lessonId: 14,
    scene: '客服',
    text: '用同一个计时标准统计上周全部来电，甲组平均等候四十秒，乙组平均等候六十秒。就平均等候时间看，甲组短了二十秒。',
    valid: true,
    rule: 'criteria',
    reasoning: ['两组用同一标准计时，结论只比较这一指标，没有把速度当成全部服务质量。',
      'The comparison uses the same measure for both teams and limits its conclusion to waiting time.'],
    why: '结论只比较了实际测量的等候时间，差值也算对了。要评价整体服务质量，还需了解问题是否解决等其他情况。',
    better: '给每个指标配上一句它能回答的问题，写总结时留意有没有扩大评价范围。'
  },
  {
    lessonId: 5,
    scene: '工作',
    text: '同事问这份客户名单为什么值得信赖。我说，因为上面的资料都很可靠。至于怎么知道资料可靠，当然是因为这份名单值得信赖。',
    valid: false,
    rule: 'support',
    reasoning: ['用名单本身的可信度给名单作证，理由已经预设了要证明的结论。',
      'The reason assumes the very reliability of the list that the argument is supposed to establish.'],
    why: '名单可信和名单上的资料可靠在这里表达同一个判断，后一个说法没有提供可独立核实的依据。',
    better: '从名单里随机抽取一批记录，核对来源和更新时间，报告查到的错误比例。'
  },
  {
    lessonId: 23,
    scene: '活动',
    text: '报名截止后，每份申请在系统里只可能标为“入选”或“候补”，且只能选一项。我的申请有标记，查过没有入选，所以是候补。',
    valid: true,
    rule: 'alternatives',
    reasoning: ['“入选或候补”已涵盖所有状态，排除入选即可推出候补，符合选言推理。',
      'The two statuses exhaust the possibilities. Ruling out acceptance leaves the waiting list by disjunctive syllogism.'],
    why: '系统规则明确限定了两种互斥状态，这份申请又确实有标记。排除入选后，只剩候补一种可能。',
    better: '面对二选一，先查规则是否允许待审核、空白或其他状态。'
  },
  {
    lessonId: 27,
    scene: '看房',
    text: '本周计划带看八次，核对签到记录后确认完成了七次。虽然还不知道最终能成交几套，但本周带看次数比计划少一次。',
    valid: true,
    rule: 'weight',
    reasoning: ['签到记录足以判断带看次数是否达标，结论恰好停在记录能证明的范围内。',
      'The sign-in records support a conclusion about the number of showings, and the claim goes no further.'],
    why: '计划和实际次数都已明确，可以直接算出差额。成交套数仍未确定，不影响对本周带看任务的判断。',
    better: '复盘时分开列出已经能判断的结果和仍需跟踪的问题。'
  },
  {
    lessonId: 1,
    scene: '通勤',
    text: '车站规定，持有月票的乘客可以免费带一辆自行车上车。小吴没有月票，所以他带自行车上车就得另外付费。',
    valid: false,
    rule: 'conditional',
    reasoning: ['从“没有月票”就推出“不能免费带车”，把一种免付费的途径当成了唯一途径。',
      'Denying the antecedent treats a monthly pass as the only way to bring a bike for free.'],
    why: '规则保证月票持有人有这项待遇，却没说只有他们能享受。小吴也可能持有其他包含这项待遇的车票。',
    better: '小吴不能凭月票享受这项待遇，是否要付费还要看他所持车票的规定。'
  },
  {
    lessonId: 28,
    scene: '配送',
    text: '商家承诺，工作日中午前下单的现货可当天发出。客服把它概括成“我们这儿的订单下单当天都会发出”。',
    valid: false,
    rule: 'scope',
    reasoning: ['原规则只覆盖同时满足三个条件的订单，概括却把保证扩大到每一单。',
      'The summary extends a promise limited by three conditions to every order.'],
    why: '工作日、中午前和现货都会改变承诺的适用范围。概括后的话连周末和缺货订单也一并保证了。',
    better: '现货在工作日中午前下单可当天发出，其他订单请另外确认发货时间。'
  },
  {
    lessonId: 6,
    scene: '读书会',
    text: '报名表上有二十四人，还没确认谁会到场。我说，如果二十四人全来，每桌最多坐六人，至少就要准备四张桌子。',
    valid: true,
    rule: 'scope',
    reasoning: ['“如果全员到场”始终限定着四张桌子的估算，没有把假设当成已确认的出席人数。',
      'The four-table minimum remains conditional on full attendance. It makes no claim about how many people will actually come.'],
    why: '全员到场是明确写出的假设，桌数的判断也只在这个假设下成立。三桌最多坐十八人，确实不够。',
    better: '做预案时把假设写在估算旁边，等实际人数确定后再调整。'
  }
];
