window.logicLessons.push(
  {
    id: 1, title: '否定前件', en: 'Denying the Antecedent',
    page: 104,
    english: {
      gist: 'Is there another way in?',
      lesson: '“If A, then B” tells us that A is enough to guarantee B. Even without A, B could still happen some other way. Before we rule out B just because A is missing, we need to show that A is necessary for B.',
      example: 'Anyone who signs up for swim lessons gets into the pool. I didn’t sign up, so there’s no way I can get in.',
      fix: 'I won’t have a class pass, so I’ll see if the pool sells day passes.',
      ask: 'Could the result still occur without this condition?'
    },
    gist: '一条路没走通，别急着说到不了',
    lesson: '“只要有甲，就会有乙”说明甲足以带来乙。没有甲时，乙也可能通过别的途径出现。想排除乙，还得证明甲是必不可少的条件。',
    example: '报了游泳班就能进泳池。我没报班，肯定进不去。',
    fix: '我不能凭报名记录进场，先看看能否买单次票。',
    ask: '没有这个条件，结果还可能出现吗？',
    questions: [
      {
        scene: '房产',
        text: '凡是从官网预约看房的人，系统都会给他建档。林先生没在官网约过，我们肯定查不到他的档案。',
        choices: ['把官网预约当成了建档的唯一途径', '看到有档案就认定是在官网约的', '把预约看房和实际到场混为一谈'],
        rule: 'conditional',
        reasoning: ['把足以触发建档的官网预约当成了建档的必要条件。',
          'Booking online guarantees a record, but the argument treats it as a requirement for having one.'],
        why: '林先生可能打过电话，由经纪人手动建档。这里从没预约推到没档案，推理的起点是预约记录，方向与从档案反推预约不同。',
        better: '用姓名和电话查一下全部客户记录，再决定要不要建档。'
      },
      {
        scene: '出行',
        text: '这家酒店的行政套房都含早餐。咱们订的是普通双人间，明早吃饭肯定要另外付钱。',
        choices: ['普通房有没有含早的套餐或会员礼遇？', '每间行政套房都包含双人早餐吗？', '行政套房比普通房每晚贵多少钱？'],
        rule: 'conditional',
        reasoning: ['从“订行政套房就含早餐”推成“只有订行政套房才含早餐”，擅自加了排他条件。',
          'The argument turns “all executive suites include breakfast” into “only executive suites include breakfast.”'],
        why: '就算每间套房都含双早，普通房也可能有含早套餐。要判断这次是否另付，关键是找出套房以外的途径。',
        better: '打开这笔订单的餐食说明，再核对会员权益。'
      },
      {
        scene: '配送',
        text: '店家承诺，上午十点前下单就能当天送到。我十点半才下单，这件包裹今天绝对到不了。',
        choices: ['这单不在承诺范围内，今天仍有可能送到', '错过承诺时段，最早也要明天才能送到', '只晚了半小时，今天送到的概率应该很高'],
        rule: 'conditional',
        reasoning: ['十点是当天送达承诺的截止时间，推理却把它当成了当天送达的必要条件。',
          'The argument turns a guarantee for early orders into a requirement that every same-day order be placed before ten.'],
        why: '店家只承诺了早下单的结果，没交代晚下单的配送情况。相差半小时也不足以估算送达概率。',
        better: '我没赶上当日达的保证时段，先查这单的预计送达时间。'
      }
    ]
  },
  {
    id: 2, title: '肯定后件', en: 'Affirming the Consequent',
    page: 105,
    english: {
      gist: 'Does the result pinpoint the cause?',
      lesson: 'Suppose we know that if A happens, B follows. Seeing B makes A one possible explanation. Before we can be sure A happened, we need evidence that rules out other ways B could have happened.',
      example: 'When my phone is on silent, calls come in without a ring. That last call didn’t ring, so I must have put my phone on silent.',
      fix: 'Silent mode is one possibility. I’ll check both the silent setting and the ringer volume.',
      ask: 'What else could produce the same signs?'
    },
    gist: '看到了结果，能锁定原因吗？',
    lesson: '已知“如果甲，就会有乙”，看到乙可以把甲列为一种解释。除非另有证据说明只有甲才会出现乙，否则不能断定甲发生了。',
    example: '开了静音，来电就没铃声。刚才没响，我肯定开了静音。',
    fix: '静音是一种可能，先看看静音开关和铃声音量。',
    ask: '还有哪种情况也会留下同样的迹象？',
    questions: [
      {
        scene: '客户沟通',
        text: '客户只要点了邮件里的预约按钮，日历上就会多一条预约。现在多了一条，看来客户肯定点过按钮。',
        choices: ['从新增预约反推了唯一的预约渠道', '把没有点击当成没有预约的证据', '把邮件送达当成客户读过的证据'],
        rule: 'conditional',
        reasoning: ['“点击就会新增预约”只保证从点击推到新增记录，反向推断还缺少依据。',
          'The rule lets us infer a new booking from a click, but the argument runs that inference backward.'],
        why: '日历条目也可能由同事代约产生。这里看到的是一条新增记录，至于客户有没有打开邮件，题中没有交代。',
        better: '先核对日历条目的创建人和来源，再统计邮件带来的预约。'
      },
      {
        scene: '园艺',
        text: '后院的喷灌只要启动，露台边这排花盆就会被淋湿。今早花盆都湿了，昨夜喷灌一定启动过。',
        choices: ['昨夜下过能淋湿这些花盆的雨吗？', '喷灌每次启动都会淋到整排花盆吗？', '这套喷灌设备当初是哪家店安装的？'],
        rule: 'conditional',
        reasoning: ['从花盆湿了倒推喷灌开过，暗中假定只有喷灌能淋湿花盆。',
          'Wet pots establish that the sprinklers ran only if nothing else could have wet the pots.'],
        why: '一场雨也能解释湿花盆。反复核实喷灌能把花盆淋湿，只能确认原来的条件句，无法排除其他解释。',
        better: '把天气记录和喷灌运行日志对照一下。即使下过雨，喷灌也可能同时开过。'
      },
      {
        scene: '购物',
        text: '这张优惠券用成功就会减十元。结账时总价刚好少了十元，我可以确定优惠券已经用掉了。',
        choices: ['少了十元可能是用券，也可能是店内促销', '优惠金额完全吻合，足以认定券已核销', '没看到用券明细，就能断定券还在账户里'],
        rule: 'conditional',
        reasoning: ['用券能减十元，按减免金额倒推用过券，还得证明这十元优惠只有用券才能拿到。',
          'Inferring coupon use from the ten-yuan saving requires showing that only the coupon could produce that discount.'],
        why: '少十元与用券成功相符，但别的折扣也能减十元。缺少明细同样不能证明券还在。',
        better: '查小票上的优惠项目或账户中的核销记录。'
      }
    ]
  },
  {
    id: 3, title: '中项不周延', en: 'The Undistributed Middle Term',
    page: 106,
    english: {
      gist: 'Does a shared trait put us in the same group?',
      lesson: 'The middle term in a syllogism links the two premises. In the example below, it means “people who can read music.” Neither premise covers everyone who can read music, so the two groups might have no members in common.',
      example: 'All violinists can read music. All choir members can read music. So all choir members are violinists.',
      fix: 'Both groups can read music. To find out which singers play the violin, I’ll ask what instruments they’ve played.',
      ask: 'Could two entirely separate groups share this trait?'
    },
    gist: '有共同特征，就属于同一类吗？',
    lesson: '把两类事物联系起来的词叫中项。如果两个前提都没有谈到中项所指的全部对象，就可能各说各的。两类事物即便共享特征，也未必重合。',
    example: '所有小提琴手都会识谱，合唱团员也都会识谱，所以合唱团员都是小提琴手。',
    fix: '两组人都会识谱。要知道谁会拉小提琴，得另查演奏经历。',
    ask: '符合这个共同特征的，会不会是两拨人？',
    questions: [
      {
        scene: '招聘',
        text: '我们公司的预算分析师都能熟练使用表格，仓库主管也都能熟练使用表格。所以仓库主管全是预算分析师。',
        choices: ['把两种岗位共有的技能当成相同身份的证明', '从少数主管的表现推断了所有主管的能力', '把熟练使用表格解释成了精通所有软件'],
        rule: 'syllogism',
        reasoning: ['两个“都”分别覆盖分析师和主管，中项“熟练使用表格的人”却一次也没有周延。',
          'The two uses of “all” cover analysts and supervisors respectively, leaving the middle term “skilled spreadsheet users” undistributed.'],
        why: '即便全体主管和全体分析师都会用表格，他们也可能是完全不同的两组人。这里可以接受两条前提，结论依然推不出来。',
        better: '比较岗位职责和任命记录，确认有没有人同时担任两个职务。'
      },
      {
        scene: '读书会',
        text: '周末读书会的成员都有图书证，社区写作班的学员也都有图书证。可见写作班的学员都参加了读书会。',
        choices: ['写作班有持证但没入会的学员吗？', '读书会的成员每个人都办了图书证吗？', '两项活动的人数和开课时间一样吗？'],
        rule: 'syllogism',
        reasoning: ['两个前提都没有覆盖全体持证者，持证这个共同点不足以推出写作班学员都入了读书会。',
          'Neither premise covers all library cardholders, so the shared middle term cannot establish that every writing student belongs to the book club.'],
        why: '只要找到一名持证但没入会的学员，“全都参加”就不成立。两边人数相同也可能名单完全不同。',
        better: '征得同意后核对两份名单，区分有图书证和参加读书会。'
      },
      {
        scene: '选房',
        text: '河景小区的房子都有阳台，刚收到的这批房源也都有阳台，所以这批房源全部来自河景小区。',
        choices: ['阳台是共同特征，具体小区还得看地址', '这批房源至少有一套属于河景小区', '这批房源与河景小区的房子肯定没有重合'],
        rule: 'syllogism',
        reasoning: ['“有阳台的房子”这个中项没有周延，不能据此把整批房源归入河景小区。',
          'Both premises place homes in the category of homes with balconies, but neither covers that entire category.'],
        why: '别的小区也可能每户都有阳台。两批房子可能全部重合、部分重合或完全分开，连“至少一套”都缺证据。',
        better: '核对每套房的地址和小区边界，再按所属小区分组。'
      }
    ]
  },
  {
    id: 4, title: '偷换概念', en: 'Equivocation',
    page: 106,
    english: {
      gist: 'Does the word keep the same meaning?',
      lesson: 'A word can have several meanings. If we quietly switch meanings partway through an argument, two unrelated ideas can seem to fit together. Try replacing the word with its precise meaning each time and read the argument again.',
      example: 'This house is cheap compared with the one next door. Since it’s cheap, I can definitely afford it.',
      fix: 'The comparison tells me which house costs less. I still need to compare the price with my budget.',
      ask: 'Does the argument hold up once I spell out what the word means in each place?'
    },
    gist: '同一个词，前后说的是一回事吗？',
    lesson: '一个词可以有多种含义。推理时如果悄悄从一种含义换到另一种，就会把原本无关的两件事接在一起。试着把关键词换成具体定义，再读一遍。',
    example: '这套房比旁边那套便宜。既然是便宜的房子，我肯定买得起。',
    fix: '比邻居家便宜，只表示两套房的价格有高低。能不能买得起还得看我的预算。',
    ask: '把这个词在两处各自的意思写出来，推理还通吗？',
    questions: [
      {
        scene: '经营',
        text: '店长说今年的“收入”涨了两成，指的是全店销售额。那我这个店员今年的收入自然也涨了两成。',
        choices: ['把店铺营业收入换成了个人劳动报酬', '把销售额的增长误读成了商品涨价', '把今年的收入增幅直接套到了明年'],
        rule: 'identity',
        reasoning: ['把“收入”的主体从店铺换成了店员，销售额的涨幅也就失去了套用到工资上的依据。',
          'The argument switches whose income is being measured and carries the store’s growth rate over to the employee’s pay.'],
        why: '前一个“收入”归店铺，后一个指店员拿到的钱。即使商品价格没变、销售额确实上涨，工资也可能保持原样。',
        better: '分别查看销售报表和自己的工资单，核对薪酬是否与销售额挂钩。'
      },
      {
        scene: '买房',
        text: '平台给这套房贴了“热门”标签，说最近有很多人点开看。既然这么热门，肯定已经有不少人递了报价。',
        choices: ['浏览量高就等于收到的报价多吗？', '这些浏览主要集中在工作日还是周末？', '挂牌照片里哪个房间最能吸引人点开？'],
        rule: 'identity',
        reasoning: ['推理中途把“热门”的判定标准从浏览量换成了报价数。',
          'The meaning of “popular” shifts from attracting many views to receiving many offers.'],
        why: '“热门”最初只指浏览多，后来却被用来表示报价多。浏览时间和照片吸引力可以解释点击量，却没有给出报价数。',
        better: '这套房在网上关注度高，实际收到了多少份报价还需要核实。'
      },
      {
        scene: '课程',
        text: '培训班说的“通过率”是指通过结课测验的比例。既然通过率高达九成，学员参加行业资格考试也有九成能过。',
        choices: ['九成是结课测验通过率，资格考试成绩另查', '两种考试都在课程结束后，九成可以通用', '结课测验更贴近教材，资格考试肯定低于九成'],
        rule: 'identity',
        reasoning: ['保留“九成”这个数字却换了考试，“通过率”前后指向了两个不同的指标。',
          'Keeping the 90 percent figure while changing the exam gives “pass rate” two different meanings.'],
        why: '通过哪场考试决定了数字的含义。换了一场考试，通过率可能高、可能低，也可能碰巧相同。',
        better: '问清实际参加资格考试的人数和通过人数，按同一批学员计算。'
      }
    ]
  },
  {
    id: 5, title: '窃取论题', en: 'Begging the Question',
    page: 109,
    english: {
      gist: 'The reason leads right back to the claim',
      lesson: 'Sometimes a reason simply restates the conclusion. Sometimes a chain of claims loops back to the first one, with each claim relying on the next. This is circular reasoning. Even if the conclusion happens to be true, it still needs support we can check independently.',
      example: 'This ranking is authoritative because its results are the most trustworthy. How do we know we can trust the results? Because the ranking is authoritative.',
      fix: 'Before I trust the ranking, I’ll check the criteria, how the sample was chosen, and who reviewed the results.',
      ask: 'If I set the conclusion aside, can I still verify the reason?'
    },
    gist: '绕了一圈，理由还是原来的结论',
    lesson: '有时理由只是结论换了个说法，有时几个说法互相担保，绕回原点。这也叫循环论证。即使结论碰巧正确，仍需要一条能独立核实的理由。',
    example: '这张排行榜很权威，因为它列出的名次最值得信赖。名次可信，因为榜单权威。',
    fix: '先查排名依据、样本来源和复核流程，再判断这份榜单是否可靠。',
    ask: '如果我暂时不信结论，还能独立验证这条理由吗？',
    questions: [
      {
        scene: '团队',
        text: '为什么说这次任务分配公平？因为每个人分到的工作都很合理。怎么知道合理？因为分配得很公平。',
        choices: ['公平与合理互相担保，没给出独立依据', '用多数成员的满意度证明了分配公平', '把每人任务数量相同当作了工作量相同'],
        rule: 'support',
        reasoning: ['“分得合理”本身就靠“分得公平”来证明，无法独立支持公平这个结论。',
          'The claim that the assignments are reasonable depends on the very fairness it is meant to establish.'],
        why: '追问“合理”的依据，又回到了“公平”。人数、任务件数和实际工时都没有出现，不能把它们当成已经给出的理由。',
        better: '先约定分工标准，再对照任务难度、预计工时和每个人可用的时间。'
      },
      {
        scene: '信息核实',
        text: '甲公众号说市集要搬家，消息来自乙公众号。乙也发了通知，说是甲证实的。两家都这么说，看来消息确凿。',
        choices: ['主办方有没有独立发布搬迁通知？', '两个账号发布消息的时间相差多少分钟？', '哪条通知下面有更多人留言说打算去？'],
        rule: 'support',
        reasoning: ['甲乙互相引用，推理却把相互依赖的两条通知当成了两份独立证据。',
          'The argument counts two announcements as independent evidence even though each cites the other.'],
        why: '两条通知可能只是同一条消息绕了一圈。先发几分钟不等于拥有独立证据，留言人数也不能证实场地变更。',
        better: '直接找主办方的场地通知，或向原场地核实安排。'
      },
      {
        scene: '采购',
        text: '为什么推荐这家供货商？因为它是最值得选的一家。凭什么说最值得选？因为它就是我们的首选。',
        choices: ['按同一标准比较报价和交付记录，再决定首选', '它一直排在候选名单首位，说明最值得推荐', '既然我们最看好它，就暂时认定它是最佳选择'],
        rule: 'support',
        reasoning: ['用“我们选了它”证明“它值得选”，把需要解释的选择本身当成了依据。',
          'Citing our own choice as proof of the supplier’s merits uses the decision itself to justify that decision.'],
        why: '“最值得选”和“我们的首选”都在重复偏好。名单上的名次若只是这个偏好的记录，依旧缺少能检验的事实。',
        better: '预先写清预算、最迟到货日和质量要求，再把各家的资料并排比较。'
      }
    ]
  },
  {
    id: 6, title: '虚假假设', en: 'False Assumptions',
    page: 111,
    english: {
      gist: 'Check the starting point before doing the math',
      lesson: 'Every step in an argument can follow logically from a false premise. An assumption can help us explore a possibility, but we need to check it before relying on it for a real decision. Even a false premise can lead to a conclusion that happens to be true.',
      example: 'The old floor plan says the room is four meters wide. I measured it again and got 3.6 meters, but I’m ordering four meters of cabinets anyway.',
      fix: 'The plan and my measurement disagree. I’ll double-check the usable width where the cabinets will go before I order them.',
      ask: 'What am I assuming here? Do the records support it?'
    },
    gist: '推算再精确，也得先核对起点',
    lesson: '有些推理每一步都顺，却从一个与事实不符的前提出发。可以先作假设来探索，但要拿它支撑实际判断，就得核实前提。前提有误时，结论也可能碰巧为真。',
    example: '手里的旧图写着房间宽四米，虽然复测只有三米六，我还是按四米订柜子。',
    fix: '旧图尺寸和现场不符，先复核安装位置的净宽，再定柜长。',
    ask: '这一步默认了什么事实？现有记录支持它吗？',
    questions: [
      {
        scene: '活动',
        text: '报名表有八十行，其中有人重复提交过。我按每行代表一位不同来宾来算，预计有八十位不同来宾报名。',
        choices: ['明知有人重复，仍假定每行都对应不同的人', '把报名人数当成了当天实际到场的人数', '用本次报名情况预测了下一场活动的人数'],
        rule: 'premise',
        reasoning: ['把八十行直接换算成八十人，依赖于已被重复报名记录推翻的前提。',
          'Counting eighty rows as eighty people relies on a one-to-one match that the duplicate entries disprove.'],
        why: '重复提交直接推翻了“一行一人”的前提。这里算的是不同报名者的人数，还没涉及现场出席率。',
        better: '先确认重复记录并合并，再统计不同来宾人数。'
      },
      {
        scene: '旅行',
        text: '行程表写着火车九点到站，铁路刚通知改点。我仍按原定到站时间，加上步行二十分钟，约了九点二十见面。',
        choices: ['通知里新的到站时间是几点？', '平时从车站到见面地点走路要多久？', '上一次乘这趟车时有没有按时到站？'],
        rule: 'premise',
        reasoning: ['把见面时间定在九点二十，依赖于改点后尚未核实的“九点到站”。',
          'The meeting time rests on a nine o’clock arrival that became uncertain when the railway announced a schedule change.'],
        why: '即便二十分钟走得完，出发时刻也要以新通知为准。上一次是否准点无法核实今天的时刻表。',
        better: '核对改点后的到站时间，留出出站和步行时间，再约见面。'
      },
      {
        scene: '预算',
        text: '这份每月五十元的订阅，确认单写明首月免费。我按十二个月每月都扣五十元计算，首年订阅费是六百元。',
        choices: ['首月免费，余下十一个月按原价算，首年五百五十元', '按每月五十元乘十二算，首月免费只影响扣款日期', '首月免费说明以后还有优惠，首年一定低于五百五十元'],
        rule: 'premise',
        reasoning: ['年费计算采用了“全年有十二个付费月”这个与确认单冲突的前提。',
          'The yearly total assumes twelve paid months, a premise that conflicts with the subscription confirmation.'],
        why: '乘法没有算错，错在把免费的首月也算成付费月。首月优惠也不能用来推断后续必有折扣。',
        better: '按确认单逐月列出应付金额，再核对是否有其他已明确的优惠。'
      }
    ]
  },
  {
    id: 7, title: '稻草人谬误', en: 'The Straw-Man Fallacy',
    page: 112,
    english: {
      gist: 'An easier claim to knock down',
      lesson: 'We can make a proposal easier to attack by exaggerating it, watering it down, or changing what it says. Even a convincing reply to that version leaves the original proposal unanswered. First, try restating the other person’s point in words they would agree with.',
      example: 'Qi says, “Let’s use a little less salt at dinner.” Zhou replies, “Who wants to eat food with no salt at all?”',
      fix: 'Qi wants us to cut back a little. Let’s try a pinch less, taste the food, and adjust.',
      ask: 'Did the other person actually make the claim I’m arguing against?'
    },
    gist: '先改掉对方的主张，再轻松驳倒',
    lesson: '把对方有限的建议夸大、削弱或改写成另一个更容易攻击的主张，再去反驳它。哪怕反驳得很有道理，原来的问题仍然存在。先把原话复述到对方点头。',
    example: '小齐说晚饭少放点盐。小周说，菜里一点盐都没有，谁吃得下？',
    fix: '小齐想减少用量。咱们可以先少放一勺，尝过再调。',
    ask: '对方真的主张我正在反驳的这件事吗？',
    questions: [
      {
        scene: '职场',
        text: '同事建议把周一例会从一小时缩到半小时。主管回应，团队怎么能完全不沟通？这个建议行不通。',
        choices: ['把缩短一次例会改成了取消全部沟通', '用主管的职位代替了对会议效果的分析', '从一次低效的例会推断所有会议都低效'],
        rule: 'relevance',
        reasoning: ['主管反驳的是“取消沟通”，这个反驳无法说明半小时的例会为什么不够。',
          'The manager objects to ending communication altogether, leaving the adequacy of a thirty-minute meeting unexamined.'],
        why: '沟通确有必要，但半小时例会也能沟通。主管没有拿职位作理由，他反驳的是同事没有提出的“完全不沟通”。',
        better: '列出本周必须讨论的事项，试试半小时能否完成。'
      },
      {
        scene: '家庭',
        text: '姐姐提议这次旅行留一个下午自由活动。弟弟说，到了陌生城市连行程都不做，万一迷路怎么办？',
        choices: ['姐姐提议留半天，还是全程自由活动？', '这座城市有哪些街区容易走错路？', '我们以前有没有在陌生城市的街头迷过路？'],
        rule: 'relevance',
        reasoning: ['把“一个下午自由活动”扩大成“全程不做计划”，让反驳偏离了提议的时间范围。',
          'The objection changes the scope of the proposal from one free afternoon to an entire trip without a plan.'],
        why: '先澄清提议的范围，才能判断迷路的顾虑该如何处理。即使过去迷过路，也无法证明姐姐想取消全部安排。',
        better: '确认要留空的是哪半天，再约好集合地点和时间。'
      },
      {
        scene: '经营',
        text: '合伙人建议把一个月内效果最差的那组广告暂停一周。我说，生意哪能一点广告都不做，所以我反对。',
        choices: ['先估算暂停这组广告一周会少多少有效咨询', '既然完全停投会影响获客，任何一组都不该停', '既然有一组效果差，不妨把所有广告都停一周'],
        rule: 'relevance',
        reasoning: ['用“广告不能全停”来反对暂停一组广告一周，反驳的对象已经换了。',
          'An objection to stopping all advertising misses the proposal to pause a single campaign for one week.'],
        why: '需要评估的是一组广告、一个星期。扩大到所有广告，无论支持还是反对，都偏离了合伙人的提议。',
        better: '把这一组的预算、有效咨询量和暂停期间的其他获客渠道列出来。'
      }
    ]
  },
  {
    id: 8, title: '误用传统', en: 'Using and Abusing Tradition',
    page: 112,
    english: {
      gist: 'How well does the tradition work today?',
      lesson: 'A long-standing practice may reflect years of useful experience. Its age alone gives us too little reason either to keep it or to throw it out. Ask what problem it originally solved and whether we still face that problem today.',
      example: 'Our family always books this restaurant for Lunar New Year. Of course it’s still the best choice this year.',
      fix: 'Everyone liked it last year. This year I’ll check how many people are coming, whether we’ll all fit, and what new dietary needs we have.',
      ask: 'Why did we start doing this? Do those reasons still apply?'
    },
    gist: '用了多少年，代替不了效果如何',
    lesson: '一项做法沿用多年，可能积累了有价值的经验。仅凭年头长就认定它好，或因它老旧就断定该淘汰，都跳过了关键一步。要看它解决的问题今天是否仍在。',
    example: '我们家过年一直订这家餐厅，今年当然还是它最合适。',
    fix: '去年大家喜欢这里，今年还要确认人数、座位和新添的饮食需求。',
    ask: '当初为什么这么做？那些理由现在还成立吗？',
    questions: [
      {
        scene: '办公',
        text: '公司从创办起就要求每周五打印一份销售报表。我们这样做了十五年，足以说明纸质报表最有效。',
        choices: ['把沿用年限当成了效果最好的证据', '把全体员工的偏好当成了效率指标', '把打印报表当成销售额增长的原因'],
        rule: 'weight',
        reasoning: ['把沿用纸质报表的年数当成比较各种报表效果的证据，推不出“最有效”。',
          'The company’s long history of printing reports offers no comparison with other formats to support the claim that paper works best.'],
        why: '沿用十五年只说明做法延续了很久。员工是否偏爱纸张、销售额是否增长，原话都没有说。',
        better: '确认谁还需要纸质版，比较两种报表的查阅时间、差错和成本。'
      },
      {
        scene: '社区',
        text: '社区新开了消息群，楼下的公告栏用了二十年，太老派了。这样过时的办法肯定没用，明天就撤掉吧。',
        choices: ['还有居民没进群，靠公告栏看通知吗？', '这块公告栏是哪一年安装在楼下的？', '附近新建的小区还流行装公告栏吗？'],
        rule: 'weight',
        reasoning: ['从公告栏用了二十年推到它现在毫无用处，结论超出了年限能说明的范围。',
          'The noticeboard’s age alone cannot establish that it has lost all usefulness.'],
        why: '能否覆盖没进群的居民，直接关系到公告栏的用途。知道它有多老或别处流行什么，仍不能判断本小区是否需要它。',
        better: '调查居民获取通知的渠道，再决定保留、改造或撤下公告栏。'
      },
      {
        scene: '学习',
        text: '我们几代人背单词都要把每个词抄十遍。既然这个办法传了这么久，对现在的孩子也一定是最有效的。',
        choices: ['可以试试抄写和自测，用相同时间比较一周后的记忆', '几代人都坚持了下来，说明抄写对大多数孩子最好', '既然抄十遍是老办法，换成新软件就会记得更牢'],
        rule: 'weight',
        reasoning: ['从几代人都用过抄写法推到它对今天的孩子效果最好，缺少针对这批孩子的比较证据。',
          'Generations of use cannot establish that copying words works best for today’s children without comparing their results across methods.'],
        why: '几代人都用过，只能说明有使用经验。新软件也不能靠“新”取胜，要用同样的学习时间和测验标准来比较。',
        better: '选两组难度相近的生词，轮换练习方法，观察孩子在延迟测验中的表现。'
      }
    ]
  },
  {
    id: 9, title: '以暴易暴', en: "Two Wrongs Don't Make a Right",
    page: 113,
    english: {
      gist: 'Does their mistake justify mine?',
      lesson: 'Being wronged can explain why we feel angry. It doesn’t justify doing the same thing to the other person. Stopping the behavior or seeking compensation may be reasonable, but our response needs a justification of its own.',
      example: 'He cut in front of me in line yesterday, so I’m entitled to cut in front of him today.',
      fix: 'When he cut in yesterday, I could have asked for my place back. Today I’ll wait my turn.',
      ask: 'Apart from “they did it first,” what reason do I have for responding this way?'
    },
    gist: '别人做错了，我照做就合理吗？',
    lesson: '对方先做错，能解释自己为什么生气，却不能自动证明照样伤害对方有道理。制止不当行为、争取补偿都有可能合理，关键在于回应本身是否有独立依据。',
    example: '他昨天插我的队，我今天插他的队就天经地义。',
    fix: '昨天他插队，我可以要求恢复原来的顺序。今天我照常排队。',
    ask: '除了“他先这样做”，还有什么理由支持我的回应？',
    questions: [
      {
        scene: '同事相处',
        text: '上次汇报，小孙把我做的图表说成是他做的。这回我把他的分析署上自己的名字，也就合情合理了。',
        choices: ['把对方冒领成果当成自己也能冒领的理由', '把同事过去的表现当成这次分析有错的证据', '把两份工作的难度相同当成贡献相同的证据'],
        rule: 'value',
        reasoning: ['即使小孙冒领过我的图表，我也不能据此主张自己有权冒领他的分析。',
          'Even if Sun took credit for my chart, that gives me no right to claim his analysis as my own.'],
        why: '就算两份工作同样费力，署名仍应反映实际贡献。争议在冒领是否合理，和分析本身是否正确无关。',
        better: '保留原始文件，要求更正上次的署名，这次按实际贡献列作者。'
      },
      {
        scene: '邻里',
        text: '楼上昨晚放音乐吵到很晚。今晚我也要把音响开到最大吵回去，既然是他们先扰民，我这么做就没错。',
        choices: ['对方先吵，就能让我们也有理由扰民吗？', '昨晚他们的音响比你家的最大音量还响吗？', '楼上住户是从几点开始播放音乐的？'],
        rule: 'value',
        reasoning: ['“楼上先扰民”说明了谁先做错，却没有给今晚故意扰民提供正当理由。',
          'Knowing who made noise first does not justify deliberately disturbing the neighbors tonight.'],
        why: '时间和音量可以帮助记录昨晚的问题，却无法证明今晚再扰民是合适的回应。回应还可能牵连无关住户。',
        better: '说明昨晚受影响的时段，约定安静时间，必要时请物业协调。'
      },
      {
        scene: '球赛',
        text: '对手上半场有个出界球没主动承认。下半场我们的球明明出了界，也可以坚持说没出，这样才算公平。',
        choices: ['上次判罚可以申诉，这一球仍按实际落点处理', '只要双方各占一次便宜，第二次误报就合理', '只要两球影响的分数相同，瞒报就能恢复公平'],
        rule: 'value',
        reasoning: ['对手没有主动承认出界，并不能使我们故意说谎变得公平。',
          'The opponent’s failure to admit the ball was out cannot justify a deliberate false call of our own.'],
        why: '漏判可以通过规则允许的方式纠正。就算分值相同，也不能让明知出界却报界内的做法变得诚实。',
        better: '如实报告本球落点，对前一次争议按比赛程序申请复核。'
      }
    ]
  }
);
