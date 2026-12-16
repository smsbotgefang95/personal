window.logicLessons.push(
  {
    id: 10,
    title: '民主谬误',
    en: 'The Democratic Fallacy',
    alias: 'Appeal to Popularity',
    page: 114,
    english: {
      gist: 'Does wider agreement make a claim more reliable?',
      lesson: 'A vote can settle what a group wants to do or tell us what most people believe. To find out whether a claim is true, we need to look at the evidence. Everyone in the group may have heard the same rumor.',
      example: 'Eighty percent of the people in our group chat say parking is free on weekends. We can definitely skip the meter.',
      fix: 'Most people in the chat think it’s free. Let’s check the weekend hours on the parking sign before we decide whether to pay.',
      ask: 'Are we trying to find out what people believe or what’s actually true?'
    },
    gist: '赞成的人越多，结论就越可靠吗？',
    lesson: '投票可以决定大家想怎么做，也能反映流行看法。但要判断一件事是否属实，还得看支持它的证据。很多人也可能都听信了同一个传言。',
    example: '群里八成的人都说周末停车免费，那肯定不用缴费。',
    fix: '八成群友认为免费。看看停车牌上周末的收费时段，再决定是否缴费。',
    ask: '我们要查的是大家怎么想，还是事情究竟怎样？',
    questions: [
      {
        scene: '通勤',
        text: '全办公室的人都投了票，七成认为早高峰走沿河路最快。既然大家这么一致，沿河路就一定最快。',
        choices: [
          '把多数人的判断当成了实际用时的证明',
          '没有区分经常开车和偶尔开车的投票者',
          '把办公室的意见当成了全市司机的意见'
        ],
        rule: 'relevance',
        reasoning: ['把沿河路得到的七成选票，当成了它在早高峰用时最短的证明。',
          'The argument treats a 70 percent vote for the riverside route as proof that it takes the least time at rush hour.'],
        why: '他们要比较的是车程，票数只记录了判断。发言人并未声称全市司机也这么想，即便全市投票也无法取代计时。',
        better: '固定起点、终点和出发时段，比较多天的实际车程。'
      },
      {
        scene: '社区',
        text: '居民调查中，九成人都相信新路灯更省电。看这个结果，我敢肯定换灯后小区每晚的用电量降了。',
        choices: [
          '同样亮一夜，换灯前后各耗多少电？',
          '这次调查覆盖了小区里多少栋楼的住户？',
          '当初表决同意换灯的居民也占九成吗？'
        ],
        rule: 'relevance',
        reasoning: ['把九成居民对新灯的信心，当成了小区每晚实际省电的证据。',
          'The claim about lower nightly power use rests entirely on what 90 percent of residents believe about the new lights.'],
        why: '扩大调查能更准确地描述居民看法，却测不出路灯的耗电量。比较同等照明时长下的电表记录，才直接检验了结论。',
        better: '把居民预期和换灯前后的用电记录分开报告。'
      },
      {
        scene: '消费',
        text: '在读者投票中，六成读者觉得这款行李箱最耐摔。我们就在测评里写它的抗摔能力排名第一吧。',
        choices: [
          '六成读者看好它，耐摔排名还要看同条件测试',
          '六成读者都投给它，耐摔排名至少能进前三',
          '等到八成读者认可，就可以认定它最耐摔'
        ],
        rule: 'relevance',
        reasoning: ['把行李箱在读者心中的排名，直接当成了它实际抗摔能力的排名。',
          'The review would turn a reader poll into a ranking of how well the suitcases actually withstand drops.'],
        why: '投票能排出读者心中的名次，却给不出产品实际耐摔的名次。把第一放宽到前三，仍然缺少性能证据。',
        better: '把栏目命名为“读者印象票选”，另列相同装载重量和跌落高度下的测试结果。'
      }
    ]
  },
  {
    id: 11,
    title: '对人不对事',
    en: 'The Ad Hominem Fallacy',
    alias: 'Ad Hominem',
    page: 115,
    english: {
      gist: 'Does finding fault with the speaker refute the argument?',
      lesson: 'Criticizing a speaker’s character leaves their evidence unexamined. If we can check the evidence directly, that’s the place to start. When a claim depends entirely on someone’s testimony, their reliability as a witness becomes relevant.',
      example: 'He says the two invoices have the same number. He’s such a cheapskate. Ignore him.',
      fix: 'Let’s compare the invoice numbers and check the payment records to see if we paid twice.',
      ask: 'If I covered up the speaker’s name, what fault could I find with the evidence itself?'
    },
    gist: '挑出说话人的缺点，驳倒观点了吗？',
    lesson: '当别人给出了可核实的理由，攻击他无关的性格或私生活，不能推翻那些理由。若结论只靠个人证词，才需要特别考察他在这件事上的可信度。',
    example: '他指出两张发票的编号相同。这个人特别小气，别听他的。',
    fix: '先对照发票编号和付款记录，查清有没有重复付款。',
    ask: '把名字遮住，眼前的证据还有什么问题？',
    questions: [
      {
        scene: '看房',
        text: '小林拿着户型图说，广告把阳台算进了室内面积。他上次看房还跟人抢车位，这种人的分析肯定有错。',
        choices: [
          '用抢车位的行为否定可核实的面积分析',
          '把小林对阳台的看法夸大成对整套房的否定',
          '默认了所有广告都采用相同的面积算法'
        ],
        rule: 'relevance',
        reasoning: ['用抢车位的事否定面积计算，跳过了阳台究竟算在哪一栏这个关键问题。',
          'The parking dispute gives no reason to reject Lin’s claim that the advertised indoor area includes the balcony.'],
        why: '抢车位和读图计算是两回事。发言人没有改写小林的主张，直接凭对小林的反感判定分析有错。',
        better: '对照广告的面积说明和图上尺寸，分别算出含阳台和不含阳台的面积。'
      },
      {
        scene: '亲子',
        text: '女儿说这周的家务表漏排了周四倒垃圾。她自己的房间那么乱，凭什么说我排错了？',
        choices: [
          '表上周四倒垃圾这一项写的是谁？',
          '她上次轮值时有没有按时倒垃圾？',
          '她平常多久才会主动整理一次房间？'
        ],
        rule: 'relevance',
        reasoning: ['用女儿房间的整洁程度来判断家务表有没有漏掉周四的任务，依据与争议无关。',
          'The state of the daughter’s room has no bearing on whether Thursday’s trash duty is missing from the schedule.'],
        why: '就算女儿从来没按时做过家务，表格也可能确实漏了一项。她能否履行安排和她能否看出漏排，需要分开判断。',
        better: '先一起查看周四那一栏，家务执行情况留到另一次讨论。'
      },
      {
        scene: '协作',
        text: '同事截了两张图，说报名页和确认邮件里的截止时间不同。他讲话总爱挖苦人，这个问题肯定是他瞎编的。',
        choices: [
          '先核对页面和邮件的时间，再判断他说得对不对',
          '等换个说话客气的人报告，再判断时间有没有冲突',
          '他确实爱挖苦人，所以时间冲突的说法只可信一半'
        ],
        rule: 'relevance',
        reasoning: ['拿同事爱挖苦人的习惯来否定两张截图，根本没有触及两个截止时间。',
          'Rejecting the screenshots because of a coworker’s sarcasm leaves the two deadlines unexamined.'],
        why: '语气让人不舒服，截图却可以独立核验。把可信度打个折看似折中，依旧没有检查时间是否一致。',
        better: '核对同一场活动的页面和邮件原文，再单独沟通说话方式。'
      }
    ]
  },
  {
    id: 12,
    title: '压制理性',
    en: 'Substituting for the Force of Reason',
    alias: 'Appeal to Force',
    page: 115,
    english: {
      gist: 'Have you persuaded people if they’re afraid to disagree?',
      lesson: 'A threat can make people go along with a decision while leaving the claim behind it unproven. Even a manager with the final say still needs evidence to show that the chosen plan works best.',
      example: 'Anyone who doubts this is the fairest schedule gets the night shift from now on. We’re all agreed, right?',
      fix: 'Let’s list how many night shifts each person has and who wants to swap. Then we can judge together whether the scheduling rules are fair.',
      ask: 'If I take away the threat, how strong is the case that remains?'
    },
    gist: '让人不敢反对，就算说服了吗？',
    lesson: '用惩罚、威胁或手里的权力迫使别人点头，最多能换来服从，无法证明主张正确。有权决定采用哪个方案，也仍需拿出理由证明它效果最好。',
    example: '谁再怀疑这套排班最公平，以后就都值晚班。大家现在同意了吧？',
    fix: '把每个人的晚班次数和换班意愿列出来，一起检验排班标准是否公平。',
    ask: '拿掉威胁，剩下的理由还够吗？',
    questions: [
      {
        scene: '职场',
        text: '经理说，谁质疑新流程更快就取消谁的调休。会上再没人反对，他便宣布大家已经验证了提速效果。',
        choices: [
          '把惩罚压力下的沉默当成了验证结果',
          '把员工对调休的偏好当成了对流程的偏好',
          '没有把新流程的操作步骤讲得足够详细'
        ],
        rule: 'relevance',
        reasoning: ['威胁能解释大家为何沉默，却无法证明新流程更快。',
          'The threat of losing time off explains the silence but gives no evidence that the new process is faster.'],
        why: '员工可能只是想保住调休。即使操作步骤讲得很清楚，受威胁后的沉默也不能说明处理时间缩短了。',
        better: '允许员工提出反例，抽取同一类任务，对比新旧流程的完成时间。'
      },
      {
        scene: '社团',
        text: '社长说，再有人说这份预算漏了场租，就取消他的演出资格。既然现在都签字了，预算肯定一项都没漏。',
        choices: [
          '先放下签字结果，预算哪一行计入了场租？',
          '有多少签字的成员下个月要参加演出？',
          '社长按章程有没有权决定演出名单？'
        ],
        rule: 'relevance',
        reasoning: ['把威胁取消演出资格后收集的签名，当成了场租已经列入预算的凭据。',
          'The argument treats signatures obtained under threat of exclusion from the show as proof that the budget includes the venue fee.'],
        why: '章程能说明社长能否调整名单，却说明不了预算有没有漏项。直接找出场租对应的记录，才能检验争议。',
        better: '拿场地报价单逐项对照预算，并给成员一个能自由报告遗漏的渠道。'
      },
      {
        scene: '供应商',
        text: '采购主管要求供货商承认这批货全都合格，否则暂停下单。对方终于点头了，可见这批货确实全都合格。',
        choices: [
          '对方有续单压力，整批是否合格要核对逐件检验记录',
          '对方为保住订单才点头，可见这批货一定有不合格品',
          '供货商愿意为订单作出承诺，说明整批货的质量有保障'
        ],
        rule: 'relevance',
        reasoning: ['主管把供货商受迫点头当成了每件货都符合质量标准的证据。',
          'The buyer treats a supplier’s agreement under pressure as proof that every item meets the quality standard.'],
        why: '压力让这次表态缺乏证明力，但也不能据此断言货品有问题。正反两个判断都需要质量证据。',
        better: '先明确合格标准，再检查每件产品是否都有对应的合格记录。'
      }
    ]
  },
  {
    id: 13,
    title: '滥用专家意见',
    en: 'The Uses and Abuses of Expertise',
    alias: 'Misuse of Expertise',
    page: 116,
    english: {
      gist: 'Does this question fall within the expert’s field?',
      lesson: 'An expert’s opinion can be valuable when their expertise fits the question. Check what evidence they offer and whether it applies here. A prestigious title alone can make a personal guess sound like a professional judgment.',
      example: 'A famous architect says a bakery on this street is sure to turn a profit. We can take his word for it.',
      fix: 'He can assess the layout of the shop. To estimate profits, we also need figures for foot traffic, rent and gross profit per order.',
      ask: 'What exactly is this person an expert in, and what supports this particular judgment?'
    },
    gist: '专家的专长和证据能管到这里吗？',
    lesson: '相关领域的专家意见值得参考。先核对他的专长是否对口，再看他给出的依据能否用在眼前的情况。只引头衔，容易把个人猜测说成专业结论。',
    example: '知名建筑师说这条街的面包店一定赚钱，听他的准没错。',
    fix: '他能评估店面布局。要估算盈利，还得调查客流、租金和每笔订单的毛利。',
    ask: '他在哪件事上是专家，这次的判断又依据什么？',
    questions: [
      {
        scene: '选课',
        text: '一位拿过多次翻译大奖的译者说，这套背词法对所有初学者都最有效。凭他的翻译水平，我看用不着比较别的方法了。',
        choices: [
          '把翻译成就当成了背词法最有效的证据',
          '没有核实他获得的翻译奖项是不是同一类奖',
          '把译者对初学者的建议扩大到了所有熟练译者'
        ],
        rule: 'weight',
        reasoning: ['翻译奖项不足以支持“这套方法对每一位初学者都最有效”这么强的结论。',
          'Translation awards are too weak a basis for claiming that one method works best for every beginner.'],
        why: '翻译水平高可以让他的经验值得一听，奖项却没有比较不同学习方法的效果。这里的结论也只谈到了初学者。',
        better: '了解方法适合哪类初学者，再比较同等练习时间后的记忆效果。'
      },
      {
        scene: '营销',
        text: '这位顾问做了二十年零售营销。他说我们把纸质传单换成短信就能多一倍到店客人，资历这么深，我信这个数。',
        choices: [
          '翻倍的估计来自哪些门店，和我们的客群有多像？',
          '他做零售营销的二十年里，带过多大的团队？',
          '他参与过的项目里，规模最大的客户是哪一家？'
        ],
        rule: 'weight',
        reasoning: ['从二十年的营销经验直接推出客流会翻倍，预测的精度超出了资历所能支持的范围。',
          'A twenty-year marketing career alone cannot support a forecast as precise as doubling store visits.'],
        why: '顾问的领域对口，仍需知道“翻倍”怎么算出来。客户或团队规模能体现经历，却不能说明相似门店换渠道后的结果。',
        better: '请顾问提供相似门店的对比数据，再安排一次小范围试验。'
      },
      {
        scene: '装修',
        text: '给我家做设计的室内设计师拿过很多美学大奖。她说这两种地板里浅色那款更耐磨，我就按她的获奖履历认定了。',
        choices: [
          '她的审美经验可供选色，耐磨性要看测试结果',
          '她设计过许多漂亮的房间，浅色款很可能也更耐磨',
          '她得的是美学奖，她对地板材料的意见都不值得听'
        ],
        rule: 'relevance',
        reasoning: ['把评审对设计美感的认可，当成了浅色地板更耐磨的依据。',
          'The argument treats awards for visual design as evidence that the lighter flooring resists wear better.'],
        why: '美学奖没比较这两款地板的耐磨程度，当然也不能证明设计师不懂材料。关键在于她判断耐磨性的依据。',
        better: '请她指出两款地板在相同测试标准下的耐磨数据。'
      }
    ]
  },
  {
    id: 14,
    title: '质的量化',
    en: 'The Quantifying of Quality',
    alias: 'Quantifying Quality',
    page: 117,
    english: {
      gist: 'What does that precise number actually measure?',
      lesson: 'Before using a number to describe a quality, ask what the number measures. It may capture one aspect of an experience, skill or value and leave others out. Adding decimal places won’t fill those gaps.',
      example: 'I spend two hours a day with my child. My neighbor spends only one hour with hers, so my relationship with my child must be twice as good.',
      fix: 'I spend twice as much time with my child. To learn whether my child feels understood, I can pay attention to our conversations and ask how they feel.',
      ask: 'Could two people report exactly the same number and still have very different experiences?'
    },
    gist: '数字很精确，测到的却是哪种品质？',
    lesson: '用数字描述一种品质时，先看指标实际测到了什么。数字能帮助比较某个侧面，却未必能完整表达感受、能力或价值。小数位再多也不能补上这段距离。',
    example: '我每天陪孩子两小时，邻居只陪一小时，我的亲子关系一定好一倍。',
    fix: '陪伴时间是两倍。孩子是否感到被理解，还要看互动方式和孩子的感受。',
    ask: '如果两个数字完全一样，实际体验还可能不同吗？',
    questions: [
      {
        scene: '客服',
        text: '两位客服每通电话的平均时长都是四分半，精确到秒也一样。看来他们倾听客户的耐心完全相同。',
        choices: [
          '把通话时长相同当成了倾听的耐心相同',
          '比较了平均通话时长却没有比较总通话时长',
          '只比较了两位客服就断定全组的耐心都一样'
        ],
        rule: 'criteria',
        reasoning: ['从平均通话时间相等推到耐心相同，默认了通话时长能准确衡量倾听的耐心。',
          'Inferring equal patience from equal average call times assumes that call length reliably measures patient listening.'],
        why: '四分半钟里，有人耐心听完，有人一直打断。改比总时长仍然分不清这两种行为，结论也没有涉及全组。',
        better: '抽听相似问题的通话，观察客服是否让客户说完、是否准确复述了需求。'
      },
      {
        scene: '旅行',
        text: '两间客房都是二十五平方米。我把面积核对过了，住起来肯定一样宽敞，没必要再看房间布局。',
        choices: [
          '摆好床和行李后，两间房各有多少空间能走动？',
          '两间房标的面积能不能都精确到小数点后两位？',
          '同一家酒店有多少间面积相同的客房？'
        ],
        rule: 'criteria',
        reasoning: ['把相同的客房面积当成宽敞感相同的充分依据，漏掉了布局对空间利用的影响。',
          'The claim that equal floor areas guarantee equal spaciousness overlooks how the layout affects usable space.'],
        why: '面积即使量得分毫不差，家具和动线仍会改变宽敞感。追问可活动的空间，有机会找到面积相同而体验不同的反例。',
        better: '结合平面图和入住照片，比较放好行李后走动是否方便。'
      },
      {
        scene: '阅读',
        text: '我和朋友读了同一篇文章。我标了二十处重点，他只标了十处，可见我的理解比他深一倍。',
        choices: [
          '我的标注多一倍，理解深浅还要看能否解释和运用',
          '我的标注多一倍，即使没有深一倍也肯定理解得更深',
          '按每千字的标注数换算，就能准确比较理解深度'
        ],
        rule: 'criteria',
        reasoning: ['把标注次数的两倍关系搬到理解深度上，缺少两者成正比的依据。',
          'The reader assumes without evidence that doubling the number of highlights doubles the depth of understanding.'],
        why: '标注次数适合描述阅读习惯。无论换算成密度还是只比较高低，仍然没有检验读者是否把握了文章的论证。',
        better: '各自合上文章，说出作者的结论、证据和一种可能的反例。'
      }
    ]
  },
  {
    id: 15,
    title: '以出身论英雄',
    en: 'Consider More Than the Source',
    alias: 'Genetic Fallacy',
    page: 119,
    english: {
      gist: 'Can you judge something by its origin alone?',
      lesson: 'Where something comes from and how that source has performed in the past can guide our first checks. A reputation, good or bad, tells us only so much about a particular person, product or claim. We still need evidence about the case in front of us.',
      example: 'This store has sold defective goods before, so there must be something wrong with the chair they just delivered.',
      fix: 'Given the store’s track record, I’ll check the joints, see if the chair wobbles and make sure it supports my weight.',
      ask: 'Beyond where it came from, what evidence do I have about this particular item?'
    },
    gist: '凭来源就能给眼前的东西定论吗？',
    lesson: '来源和以往的表现可以提醒我们优先查什么。仅凭出处的好坏，就断定某个具体的人、产品或说法一定如何，会把总体印象误用到个体身上。',
    example: '这家店以前卖过次品，所以刚送来的这把椅子也一定有毛病。',
    fix: '这家店有过质量问题，先检查这把椅子的接缝、平稳度和实际承重表现。',
    ask: '除了它从哪里来，我还掌握了哪些关于它本身的证据？',
    questions: [
      {
        scene: '资讯',
        text: '这个小区论坛以前传过假消息。今天有人在上面贴出图书馆延长开放的通知，光看发布平台就知道是假的。',
        choices: [
          '用平台的过往记录直接判定这一条消息为假',
          '只看了延长时间的好处，没考虑运营成本',
          '把论坛里的个人意见误认成了多数人的意愿'
        ],
        rule: 'weight',
        reasoning: ['从论坛曾经传过假消息推到今天的通知必假，把怀疑的理由升级成了定论。',
          'The argument turns past misinformation on the forum into certainty that today’s library notice is false.'],
        why: '平台传过假消息是值得核查的提醒。它无法决定新通知的真假，这里也没有人统计或引用多数意见。',
        better: '查图书馆官网的当期公告，核对分馆、日期和时段。'
      },
      {
        scene: '二手房',
        text: '这个开发商以前盖的楼口碑特别好。眼前这套房也是他们盖的，交付十年了，室内肯定没有渗过水。',
        choices: [
          '这套房的维修记录和现场检查显示过水迹吗？',
          '开发商十年前交付的其他楼盘现在口碑如何？',
          '当年的购房人里有多少是冲着开发商品牌来的？'
        ],
        rule: 'weight',
        reasoning: ['把开发商的好口碑当成这套房十年从未渗水的保证，结论超出了口碑能证明的范围。',
          'The developer’s reputation cannot establish that this particular home has stayed leak-free for ten years.'],
        why: '其他项目的表现能补充品牌背景，无法还原这套房十年来的情况。针对这套房的记录和现场证据更直接。',
        better: '把开发商口碑当作背景信息，单独核查房屋的渗水和修缮历史。'
      },
      {
        scene: '采购',
        text: '这批文具来自我们一直合作的老厂。他们往年产品都很好，所以这批笔肯定每支都能正常出墨。',
        choices: [
          '老厂记录不错，这批笔的出墨情况还要实际检查',
          '只要确认确实出自老厂，就能保证每支笔都好用',
          '往年的表现和这批货毫无关系，以后选厂也不用看'
        ],
        rule: 'weight',
        reasoning: ['把老厂往年的好表现当成这批笔零次品的保证，把概率判断说成了绝对结论。',
          'The buyer turns a factory’s good track record into a guarantee that every pen in this batch will work.'],
        why: '老厂的历史表现有助于估计风险，却担保不了每一支笔。把过往记录全部丢掉，又失去了一条有用的选厂线索。',
        better: '按需要安排抽检。若要对每支笔作保证，就得有覆盖每一支的依据。'
      }
    ]
  },
  {
    id: 16,
    title: '止于分析',
    en: 'Stopping Short at Analysis',
    page: 120,
    english: {
      gist: 'How do the parts work together?',
      lesson: 'Analysis takes a whole apart so we can study its pieces. Synthesis puts them back together to see how they interact. Even a thorough study of each piece can miss how the pieces fit together or why their order matters.',
      example: 'I’ve learned the melody of every voice part in the piece, so I know exactly how the choir will sound.',
      fix: 'I need to hear the parts sung together to judge whether the singers come in on cue and the voices balance.',
      ask: 'If I walk through the whole process, where might one step fail to connect with the next?'
    },
    gist: '拆开都看懂了，合起来能运转吗？',
    lesson: '分析把整体拆开，综合则把各部分放回去，检查彼此的关系。即使每一部分都研究得很透，也可能遗漏它们怎样衔接、先后顺序有什么影响。',
    example: '我学会了合唱曲里每个声部的旋律，肯定知道合唱时的效果了。',
    fix: '还得听各声部同时唱，才能判断进拍是否整齐、音量是否平衡。',
    ask: '把各个环节连起来走一遍，哪一步最可能接不上？',
    questions: [
      {
        scene: '旅行',
        text: '我把当天的火车班次、接驳车时刻和景点开放时间分别查清楚了。三张表都没错，这趟行程就一定走得通。',
        choices: [
          '核实了各项时间，却没检查能否顺利换乘',
          '查了当天的时间表，却没比较前后几天的班次',
          '把景点的开放时间误当成了景点最受欢迎的时段'
        ],
        rule: 'whole',
        reasoning: ['从三张表各自准确推到全程可行，遗漏了换乘和抵达景点所需的时间。',
          'The traveler assumes three accurate timetables guarantee a workable trip without checking the time needed to transfer and reach the attraction.'],
        why: '即使每张表都准确，火车到站时接驳车也可能已经开走。查看其他日期的班次，仍然无法判断当天能否衔接。',
        better: '按时间线排出到站、换乘、抵达景点的时刻，给步行和候车留出时间。'
      },
      {
        scene: '销售',
        text: '接线员会记录需求，调度员会排时间，顾问会做咨询。三个岗位都单独考核过了，客户从来电到见面一定很顺畅。',
        choices: [
          '跟一条真实预约走完全程，信息和时间能对上吗？',
          '把这三个岗位的单项考核再做一次，成绩稳定吗？',
          '各岗位的培训课时和考核题量是否完全一样？'
        ],
        rule: 'whole',
        reasoning: ['从三个岗位各自合格推到预约全程顺畅，缺少对岗位间信息交接的检验。',
          'The argument assumes individual skills guarantee a smooth booking without checking how staff pass information between roles.'],
        why: '复测能验证个人技能是否稳定，却看不到交接时的遗漏。跟踪一条预约，可以发现调度员是否收到了接线员记录的需求。',
        better: '选一条预约从头追到尾，核对每次交接的客户信息、时间和负责人。'
      },
      {
        scene: '网店',
        text: '购物车、优惠券和付款页面分开测试都通过了。既然每块都正常，顾客结账时扣款的金额肯定也正确。',
        choices: [
          '单项测试都通过了，还要下单核对折后价和实际扣款',
          '把付款页面单独多测几次，就能保证折扣传递正确',
          '只要每块都换人复查，整笔订单的金额就不会有错'
        ],
        rule: 'whole',
        reasoning: ['把三个页面分别通过测试当成结账正确的保证，遗漏了折后金额能否传到付款页。',
          'Passing three separate tests leaves open whether the discounted total reaches the payment page.'],
        why: '优惠券算出了折扣，付款页却可能仍收到原价。换人做同样的单项测试，仍然看不见金额在页面间传递的过程。',
        better: '跑一笔带券的测试订单，逐步核对购物车原价、折后价和最终扣款。'
      }
    ]
  },
  {
    id: 17,
    title: '简化主义',
    en: 'Reductionism',
    page: 120,
    english: {
      gist: 'Can one feature tell the whole story?',
      lesson: 'Reductionism treats a complex whole as if a few of its features explained everything about it. Focusing on one feature can be a useful way to study it. The mistake is ruling out even the possibility that other features matter.',
      example: 'Managing a team is just assigning tasks. Once everyone has an assignment, my work as a manager is done.',
      fix: 'Assigning tasks is one part of the job. The team also needs help coordinating resources, resolving disagreements and adjusting plans in response to feedback.',
      ask: 'If I held this feature constant and changed the others, could the overall result change?'
    },
    gist: '抓住了一个特点，就抓住了全部吗？',
    lesson: '简化主义把复杂的整体说成仅仅是某些成分或特征。聚焦一面来研究很有用，问题在于把这一面当成全部，连其他方面可能有影响都不承认。',
    example: '带团队无非就是分派任务，任务分完，管理工作就全部完成了。',
    fix: '分派任务只是其中一项。团队还需要协调资源、处理分歧、根据反馈调整计划。',
    ask: '保留我看重的这一面，改变其他方面，整体会不同吗？',
    questions: [
      {
        scene: '友谊',
        text: '朋友的价值说到底就是帮你解决麻烦。一个朋友只要帮不上忙，哪怕懂你、愿意陪你，也谈不上有价值。',
        choices: [
          '把解决麻烦这一种作用当成了友谊的全部价值',
          '把朋友有没有能力帮忙等同于愿不愿意帮忙',
          '根据某位朋友的一次表现预测了他以后的行为'
        ],
        rule: 'whole',
        reasoning: ['把解决麻烦当成友谊的全部价值，预先排除了理解和陪伴本身的意义。',
          'Reducing friendship to solving problems dismisses the value of understanding and companionship from the outset.'],
        why: '这段话直接排除了理解和陪伴的价值。它没有猜测朋友是否愿意帮忙，也没有从一次经历推断以后。',
        better: '我现在很需要实际帮助，同时也珍惜另一些朋友带来的理解和陪伴。'
      },
      {
        scene: '看房',
        text: '房子住起来舒不舒服，归根到底就是采光好不好。两套房只要采光一样，其他方面再怎么变，舒适度也一样。',
        choices: [
          '采光一样，临高架和住静巷一样舒服吗？',
          '你比较采光时，是在上午还是下午去看的房？',
          '这两套房在冬天和夏天的日照差别有多大？'
        ],
        rule: 'whole',
        reasoning: ['把采光当成舒适度的唯一决定因素，等于认定隔音再差也无关紧要。',
          'Treating daylight as the sole source of comfort assumes that even poor sound insulation makes no difference.'],
        why: '换季复看可以把采光调查得更准，但仍然只看采光。固定采光再改变噪声，才能检验“只看采光就够了”这个说法。',
        better: '比较采光接近的房子，另外记录噪声、通风和室内布局带来的感受。'
      },
      {
        scene: '电影',
        text: '一部悬疑片的全部看点就在最后揭晓真相的那一下。既然朋友已经告诉我结局，这部电影就毫无可看之处了。',
        choices: [
          '知道结局会少一份惊喜，铺垫和表演仍可能值得看',
          '即便表演再精彩，知道结局也一定会失去所有乐趣',
          '真正的看点全在演员表现，结局是否意外毫无影响'
        ],
        rule: 'whole',
        reasoning: ['把揭晓真相时的惊喜当成全部观影价值，忽略了知道结局后仍能欣赏的伏笔。',
          'Reducing the entire film to the surprise ending overlooks the pleasure of spotting clues once you know the solution.'],
        why: '反转只是可能的看点之一。把全部价值改归给表演，仍然把一种特征当成了整部电影。',
        better: '我最期待的是猜结局，所以这次兴趣减了几分。重看时可以留意前面藏了哪些线索。'
      }
    ]
  },
  {
    id: 18,
    title: '分类错误',
    en: 'Misclassification',
    page: 121,
    english: {
      gist: 'Does it actually fit the category?',
      lesson: 'Before you put something in a category, identify what it is and check whether it meets the criteria. A familiar look, word or gesture can lead you to give it the wrong label. That error can carry over into later counts and decisions.',
      example: 'The subject line says “invoice,” so let’s file this email under “Awaiting payment.”',
      fix: 'Read the message first. It says the invoice has been voided, so the email belongs with the records of voided invoices.',
      ask: 'What qualifies something for this category, and does this record meet those criteria?'
    },
    gist: '看着像一类，就符合入类条件吗？',
    lesson: '分类前先弄清对象是什么，再看它是否符合这一类的判定标准。一个相似的外观、词语或动作容易让人贴错标签，后续的统计和决定也会跟着出错。',
    example: '这封邮件标题里有“发票”两个字，归到待付款吧。',
    fix: '先读正文。它通知的是一张已作废的发票，应该归到作废记录里。',
    ask: '这个类别的判定标准是什么，眼前的记录满足了吗？',
    questions: [
      {
        scene: '门店',
        text: '店里规定原路退钱才算退款。顾客把小码外套换成同价的大码，没退钱。店员看见衣服退回来了，就记了一笔退款。',
        choices: [
          '只看商品退回，便把同价换货归入了退款',
          '没有根据外套尺码的变化重新核定售价',
          '把退回的小码外套直接当成了质量有问题的商品'
        ],
        rule: 'criteria',
        reasoning: ['店员用“退回衣服”代替了退款必须满足的“原路退钱”条件。',
          'The clerk counts a returned coat as a refund even though the store requires money to go back to the original payment method.'],
        why: '这家店以是否退钱来区分两类业务。商品退回也可能是换货，题里并没有说店员判定了质量问题。',
        better: '记为同价换货，分别更新两个尺码的库存，退款额保持为零。'
      },
      {
        scene: '预约',
        text: '我们把双方敲定具体日期和时间的看房计为“已预约”。客户回了句“下周可以看看”，我马上把他算进已预约名单。',
        choices: [
          '双方敲定了哪天、几点见面？',
          '客户之前来这个街区看过几次房子？',
          '客户对这套房最满意的是价格还是户型？'
        ],
        rule: 'criteria',
        reasoning: ['把客户大致有空当作双方已敲定看房时段，放宽了“已预约”的门槛。',
          'Counting general availability as a booking drops the requirement that both parties agree on a specific date and time.'],
        why: '看房经验和喜好能反映兴趣，却不能确认日程。按这里的规则，还需要找到双方同意的具体日期和时刻。',
        better: '先记为“有意向，待定时间”，双方确认时段后再更新为“已预约”。'
      },
      {
        scene: '活动',
        text: '读书会按现场签到统计实际到场人数。小周提前领了电子票，虽然当晚没来，我看名单上有他，就把他算作到场了。',
        choices: [
          '小周领过票但未到场，只计入领票人数',
          '小周确实领过票，所以仍应计入现场人数',
          '小周当晚没来，领票记录也应该一并撤销'
        ],
        rule: 'criteria',
        reasoning: ['统计到场人数时，用提前领票替代了读书会规定的现场签到。',
          'The attendance count substitutes getting a ticket in advance for the book club’s required check-in at the event.'],
        why: '领票和到场对应两个不同的事实。纠正到场统计时删除领票记录，反而会让另一项统计失真。',
        better: '把领票和签到分成两列，分别统计报名情况与实际出席情况。'
      }
    ]
  }
);
