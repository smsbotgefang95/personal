window.logicLessons.push(
  {
    id: 19,
    title: '混淆视听',
    en: 'The Red Herring',
    alias: 'Red Herring',
    page: 121,
    english: {
      gist: 'Where did the original question go?',
      lesson: 'Someone brings up an issue that stirs strong feelings, and the discussion veers off course. The new issue may matter a great deal. To see whether it belongs in this discussion, ask how resolving it would help answer the original question.',
      example: 'You want to know if we billed you twice for that repair? People park wherever they like out front and nobody does a thing. Let’s deal with that first!',
      fix: 'Let’s set a separate time to talk about parking. First, let’s compare the dates and work order numbers on the two invoices and check the payment records.',
      ask: 'Even if every word of this is true, how does it help us answer the question we started with?'
    },
    gist: '话题越聊越热，原来的问题却丢了',
    lesson: '有人抛出一件容易引发情绪的事，把讨论带离原来的问题。新话题可能很重要。判断它是否相关，要看弄清这件事能不能帮助回答原来的问题。',
    example: '你问这笔维修费是不是收了两次？楼下乱停车都没人管，先管好那个吧！',
    fix: '停车的事另约时间谈。先把两张维修单的日期、工单号和付款记录对一下。',
    ask: '就算这件事完全属实，它能帮我们回答刚才的问题吗？',
    questions: [
      {
        scene: '社区',
        text: '居民问泳池为什么提前闭馆。负责人说，公园里还有人乱扔垃圾，大家倒是说说这种行为有多可气！',
        choices: ['用另一件惹人气愤的事岔开了原问题', '把少数人的行为说成了全体居民的习惯', '认定乱扔垃圾导致了泳池提前闭馆'],
        rule: 'relevance',
        reasoning: ['对乱扔垃圾再气愤，也不能据此判断泳池为何提前关门。',
          'Anger about litter tells us nothing about why the pool closed early.'],
        why: '负责人引大家去评判乱扔垃圾的行为，却没解释闭馆原因。他甚至没说两件事有因果关系。',
        better: '把问题拉回来，先问当天的闭馆通知写明了什么原因。'
      },
      {
        scene: '职场',
        text: '同事问上周的订单有没有按时发出。组长说，竞争对手刚抄了我们的海报，大家难道不生气吗？',
        choices: ['物流揽收时是否已过发货期限？', '对方的海报和我们那张具体哪里相同？', '大家觉得这次抄袭会让客户转单吗？'],
        rule: 'relevance',
        reasoning: ['海报是否被抄袭，对上周订单是否按时发货没有证明力。',
          'A copied poster tells us nothing about whether last week’s orders shipped on time.'],
        why: '判断发货是否准时，需要约定日期和实际记录。即使查清海报的归属，也回答不了订单何时发出。',
        better: '先查这批订单的发货记录，再单独处理海报争议。'
      },
      {
        scene: '家长会',
        text: '家长问春游费里有没有包含午餐。组织者说，孩子们盼这趟旅行盼了多久啊，别让这些事扫了兴。',
        choices: ['我先核对费用明细，再告诉大家要不要带午餐。', '孩子们确实很期待，我们先听听他们想吃什么。', '春游是为了让孩子开心，餐费不妨等回来再说。'],
        rule: 'relevance',
        reasoning: ['孩子有多期待春游，和午餐是否计入收费是两个问题。',
          'The children’s excitement gives no clue about whether the trip fee covers lunch.'],
        why: '孩子的期待值得重视，但家长需要据此决定是否备餐。征求口味偏好仍会让费用问题悬着。',
        better: '把餐费是否包含、是否另收费和是否要自备午餐一起写进出行通知。'
      }
    ]
  },
  {
    id: 20,
    title: '以笑饰非',
    en: 'Laughter as Diversionary Tactic',
    alias: 'Appeal to Ridicule',
    page: 122,
    english: {
      gist: 'What’s left after the laughter?',
      lesson: 'A joke can make an idea sound so silly that people feel embarrassed to bring it up again. Humor can also expose a real contradiction. Take away the punch line and see whether the speaker has identified a false premise or a flaw in the reasoning.',
      example: 'You want to check the opening hours before we leave? How thorough! Why don’t you write a dissertation on the museum while you’re at it?',
      fix: 'I just checked the museum’s website. It’s open as usual today. All we need to check now is the last admission time.',
      ask: 'Once I take away the joke, what reason is left to doubt the suggestion?'
    },
    gist: '笑声能让人尴尬，却不能反驳观点',
    lesson: '用戏谑把一个主张显得可笑，让人不好意思再提。幽默也可以揭示矛盾。试着去掉笑话，看剩下的理由有没有指出前提不实或推理有错。',
    example: '出门前还要查开放时间？真严谨，干脆给博物馆写篇论文吧！',
    fix: '我刚看过官网，今天正常开放。我们只要再确认最晚入场时间就行。',
    ask: '把笑话拿掉，还剩什么理由能说明这个建议有问题？',
    questions: [
      {
        scene: '装修',
        text: '我建议刷整面墙前先试一小块颜色。师傅笑道，您这是要办画展啊！大家都乐了，没人再提试色。',
        choices: ['用调侃带过了试色有没有用的问题', '用其他人家的试色结果替我家做决定', '断言只要试过色就不会选错颜色'],
        rule: 'relevance',
        reasoning: ['把试色比作办画展，没指出试色这一步有什么不妥。',
          'Comparing a paint test to an art show leaves the case for testing a small patch unanswered.'],
        why: '画展的玩笑让建议听起来夸张，却没说明试色能否减少返工。师傅也没有提供别家的经验。',
        better: '讨论白天和夜晚的光线会怎样影响墙面效果，再估算试色的成本。'
      },
      {
        scene: '协作',
        text: '有人建议发给客户的报价多交给一人复核。经理笑着说，盖几枚大印才够隆重啊？这事就算了。',
        choices: ['复核能查出哪些错，要多花多久？', '以前大家听到复核的建议也会笑吗？', '如果不叫复核，换个轻松的名字如何？'],
        rule: 'relevance',
        reasoning: ['把复核说成讲排场，并没有说明第二个人能否发现报价错误。',
          'Joking about official seals sidesteps whether a second reader could catch a pricing error.'],
        why: '建议值不值得采纳，取决于它能避免的损失和增加的工作量。换个名字解决不了这两个问题。',
        better: '拿最近几份更正过的报价试一次复核，记录发现的错误和用时。'
      },
      {
        scene: '旅行',
        text: '朋友建议把酒店地址打印一份，以防手机没电。我说，干脆带个指南针去探险吧，打印就免了！',
        choices: ['两人都存了地址，另有充电宝，可以不打印。', '大家出门都靠手机，打印地址只会让人看笑话。', '这趟行程又不去野外，哪用得着做这种准备。'],
        rule: 'relevance',
        reasoning: ['拿指南针打趣，不能反驳手机没电时纸质地址能派上用场。',
          'The compass joke gives no reason to doubt that a printed address could help if the phone dies.'],
        why: '两部手机和备用电源直接降低了找不到地址的风险。行程在市区也不能保证手机随时有电。',
        better: '先确定手机没电时还有什么办法找到酒店，再决定是否需要纸质备份。'
      }
    ]
  },
  {
    id: 21,
    title: '以泪掩过',
    en: 'Tears as Diversionary Tactic',
    alias: 'Appeal to Pity',
    page: 123,
    english: {
      gist: 'You can sympathize and still check the facts',
      lesson: 'A story of hardship can draw so much sympathy that we skip a necessary fact check. Someone’s difficulties may be a good reason to offer help or grant an extension. On their own, they tell us little about whether a disputed event took place.',
      example: 'I spent three nights on that spreadsheet. After all that work, how can you say I got the total wrong?',
      fix: 'I’m exhausted. Let’s check the rows we disagree about together. Once we know where the totals differ, we can plan the corrections.',
      ask: 'Does my sympathy tell me how to help this person, or does it establish that their claim is true?'
    },
    gist: '同情一个人的处境，也要核对事实',
    lesson: '用令人心疼的遭遇争取认同，借此绕开需要查证的问题。困难可以成为提供帮助或酌情宽限的理由，却不能单凭它判定一件事是否发生。',
    example: '我熬了三个晚上才把表做完，你怎么还好意思说总数算错了？',
    fix: '我确实很累。我们一起复核有争议的几行，确认差额后再安排修改。',
    ask: '这份同情该影响我们怎样帮助他，还是能证明他的说法属实？',
    questions: [
      {
        scene: '校园',
        text: '评委问参赛作品有没有用过别人的照片。队长红着眼说，队员天天赶末班车回家，大家就认定全是原创吧。',
        choices: ['拿团队的辛苦作照片原创的证明', '把摄影师的资历当作作品质量的保证', '把赶末班车说成了作品获奖的原因'],
        rule: 'relevance',
        reasoning: ['赶末班车说明队员忙到很晚，却证明不了照片出自谁手。',
          'Catching the last bus suggests the team worked late but tells us nothing about who took the photos.'],
        why: '队员可能付出了很多心血，也可能使用过外部素材。评委要查的是照片来源，还没有谈到获奖原因。',
        better: '肯定队员的投入，再请他们出示原始文件和素材来源。'
      },
      {
        scene: '网购',
        text: '我说包裹里少了一只杯子。店主说，自己一个人带孩子又开店，实在太难了，就当这箱货是齐的吧。',
        choices: ['我理解你的难处，能一起核对打包记录吗？', '你每天要照顾孩子多久，还要处理多少单？', '这次要是补寄一只，你还负担得起运费吗？'],
        rule: 'relevance',
        reasoning: ['店主的难处可以影响我们怎样协商，却不能当作杯子装齐的证据。',
          'The shopkeeper’s hardships may guide a compromise but cannot establish that every cup was packed.'],
        why: '核对打包记录能帮助查明数量。运费负担可以影响商量补救办法的方式，却无法确认当时装了几只。',
        better: '双方先对照订单、打包记录和开箱照片，确认是否少件后再谈补寄。'
      },
      {
        scene: '工作',
        text: '考勤系统显示我昨天迟到半小时。我最近照顾家人太辛苦了，你们看在这个份上，就说我准点到了吧。',
        choices: ['请按实际到岗时间登记，我想另行申请弹性上班。', '照顾家人也很辛苦，昨天那半小时就按在岗算。', '如果同事们都体谅我，就把记录改成准点到岗。'],
        rule: 'relevance',
        reasoning: ['照顾家人可以成为请求通融的理由，却不能用来认定准时到岗。',
          'Caring for family may justify asking for leniency but cannot establish an on-time arrival.'],
        why: '申请弹性上班正面回应了现实困难。是否体谅当事人和他几点到岗，是两个可以分别处理的问题。',
        better: '先核实到岗时间，再按实际困难商量请假、调班或其他安排。'
      }
    ]
  },
  {
    id: 22,
    title: '无力反驳不算证明',
    en: 'An Inability to Disprove Does Not Prove',
    alias: 'Appeal to Ignorance',
    page: 124,
    english: {
      gist: 'An unrefuted claim still needs evidence',
      lesson: 'It’s tempting to treat someone else’s failure to disprove a claim as proof that it’s true. Finding nothing can be informative if a careful search would probably have found what you were looking for. Ask what people checked and what their method could have detected.',
      example: 'Nobody can prove there are no old gold coins in the attic, so there must be some hidden up there.',
      fix: 'Nobody has searched the attic yet. We still don’t know whether there are any coins up there.',
      ask: 'Besides the fact that nobody has proved me wrong, what evidence supports my claim?'
    },
    gist: '别人还没推翻，不等于自己已证明',
    lesson: '提出主张后，把对方找不到反例当作主张成立的证据。若检查方法足以发现问题，没查到才有相应的分量。先问清楚查过什么、能查到什么。',
    example: '谁也没法证明阁楼里没有旧金币，所以那儿肯定藏着金币。',
    fix: '阁楼还没检查过。现在只能说是否有金币尚不清楚。',
    ask: '除了别人没能反驳，我有什么证据支持自己的说法？',
    questions: [
      {
        scene: '收藏',
        text: '卖家说，这把旧椅子是名师亲手做的。你们又拿不出证据说不是他做的，当然得按真品算。',
        choices: ['把买家没法否定当成了真品证明', '把名师的个人声望当成椅子耐用的保证', '把价格高当成椅子出自名师之手的证据'],
        rule: 'support',
        reasoning: ['卖家要为名师制作的说法举证，买家无力证伪并不能替代鉴定。',
          'The seller must substantiate the attribution. The buyer’s inability to disprove it cannot authenticate the chair.'],
        why: '买家没能排除名师制作的可能，仍然无法确定制作者是谁。争议在作品归属，和椅子是否耐用无关。',
        better: '请卖家提供制作标记、流转记录或能独立核实的鉴定依据。'
      },
      {
        scene: '看房',
        text: '房主说地下室从来没进过水。你只看了一趟房，肯定证明不了哪年进过水，可见我说的没错。',
        choices: ['有哪些往年的检查或维修记录可以核对？', '我今天没看到积水，这一点你也同意吗？', '你觉得看几次房就能把过去的事全查清？'],
        rule: 'support',
        reasoning: ['买家无法举出进水的年份，不能替房主证明地下室从未进水。',
          'The buyer’s inability to name a year when the basement flooded cannot establish that it has always stayed dry.'],
        why: '历史记录能为过去的情况提供线索。今天干燥只说明眼下的状态，争论看房次数也不能补上缺失的信息。',
        better: '区分当日观察、房主陈述和已有记录，注明哪些年份的情况还无法核实。'
      },
      {
        scene: '职场',
        text: '公司还没公布下月排班。群里有人说周五要放假，没人能证明这消息是假的，那就确定放假了。',
        choices: ['目前只有群里的说法，等排班公布再确认。', '既然没有人辟谣，就可以放心按放假安排。', '正式排班还没出来，足以断定周五照常上班。'],
        rule: 'support',
        reasoning: ['说周五放假的人仍需拿出依据，不能要求同事先证明传言为假。',
          'Whoever claims Friday is a holiday still owes evidence even if colleagues cannot disprove the rumor.'],
        why: '同事没有反驳，可能只是大家都不知情。同样，排班没公布也不能证明周五一定上班。',
        better: '向排班负责人核实，在答复前把当天的安排标为待定。'
      }
    ]
  },
  {
    id: 23,
    title: '两难陷阱',
    en: 'The False Dilemma',
    alias: 'False Dilemma',
    page: 125,
    english: {
      gist: 'Look for a third option',
      lesson: 'Presenting two choices as the only possibilities can hide a compromise, a gradual approach, or another solution altogether. Sometimes the rules really do allow just two choices. Try to find a third option that fits the actual constraints.',
      example: 'Either we replace this computer today or we’ll have to put up with it freezing forever.',
      fix: 'Let’s find out what’s slowing it down. If we’re running low on storage, clearing out some files might be enough.',
      ask: 'What rules out a third option?'
    },
    gist: '眼前的两个选项，未必是全部出路',
    lesson: '把两种选择说成全部可能，挡住了折中、分步或另找办法的空间。有时规则确实只允许二选一。检验的关键是找出一个符合实际限制的第三种做法。',
    example: '这台电脑要么今天换新，要么以后就只能忍着它卡顿。',
    fix: '先看卡顿原因。如果是存储空间不足，清理文件也许就够了。',
    ask: '什么条件排除了第三种办法？',
    questions: [
      {
        scene: '学习',
        text: '最近晚上太忙，抽不出整整一小时练英语。要么每天完整练一小时，要么就得把英语彻底放下。',
        choices: ['忽略了每次练习时间可以缩短', '把最近抽不出时间等同于永远没空', '把最近的忙碌归咎于英语练习太多'],
        rule: 'alternatives',
        reasoning: ['按排中律，“练满一小时”的否定是“没练满一小时”，其中也包括练十分钟。',
          'The exact negation of practicing for a full hour includes practicing for ten minutes. Quitting is only one possibility.'],
        why: '缺少整块时间仍然允许短时练习。原话只说晚上忙，也没有交代忙碌的原因。',
        better: '试试午休听十分钟，晚上再用五分钟复述，观察一周能否坚持。'
      },
      {
        scene: '经营',
        text: '这套客户管理系统明天涨价。老板说，今晚要么买下全公司的年费套餐，要么往后就只能用纸笔记客户。',
        choices: ['可以按月试用，或换一家供应商吗？', '年费套餐在明天之后具体会贵多少？', '团队里现在有多少人习惯用纸笔记录？'],
        rule: 'alternatives',
        reasoning: ['不买全员年费套餐，并不能排除按月订阅其他系统的可能。',
          'Even if the company declines the annual plan, it could still subscribe to another system by the month.'],
        why: '涨价影响购买成本，不能自动排除试用或其他产品。问清涨幅有助于比较价格，却没有检验选项是否齐全。',
        better: '把按月、按人数和更换产品的可行性查清，再比较总成本。'
      },
      {
        scene: '家庭',
        text: '爸妈来住两周，家里只有一间书房。要么我把工作全部停掉，要么就只好让他们取消这次探亲。',
        choices: ['能否白天另找工位，把书房留给爸妈住？', '与其耽误两周工作，还是直接取消探亲更稳妥。', '既然亲情更重要，这两周的工作都应该推掉。'],
        rule: 'alternatives',
        reasoning: ['只有一间书房，并不能排除我换个地方工作、爸妈照常来住的安排。',
          'The parents could still visit if the person who uses the study found another place to work.'],
        why: '重新安排工作地点可能兼顾探亲和工作。直接比较亲情和工作谁更重要，仍默认两者只能保住一个。',
        better: '列出工作必须安静的时段和家人的住宿需求，再核实可用的空间。'
      }
    ]
  },
  {
    id: 24,
    title: '以先后论因果',
    en: 'Post Hoc Ergo Propter Hoc',
    page: 125,
    english: {
      gist: 'Timing gives you a clue',
      lesson: 'When one event follows close behind another, it’s easy to assume the first caused the second. The timing gives us a hypothesis to test. Check what else changed around then and compare similar cases where the first event never happened.',
      example: 'I changed the font on my résumé and got an interview invitation the next day. The new font must have impressed them.',
      fix: 'Let me check which application led to the interview. The recruiter may have seen the old version of my résumé.',
      ask: 'What might have happened if I’d left the font alone?'
    },
    gist: '发生在前面，只提供了一条因果线索',
    lesson: '一件事紧跟着另一件事发生，我们很容易把前一件当成原因。时间顺序能帮我们提出猜想。要验证它，还得查同期变化，看看没有这项改变时结果怎样。',
    example: '我换了简历字体，第二天就收到面试邀请，一定是新字体打动了对方。',
    fix: '先核对邀请来自哪次投递。招聘方可能看到的还是旧版简历。',
    ask: '如果当时没做这件事，结果会有什么不同？',
    questions: [
      {
        scene: '销售',
        text: '周一我们换了电话开场白，周二预约就翻倍了。主管说，这足以证明新开场白让预约翻了倍。',
        choices: ['单凭更换话术后预约上涨就认定了原因', '把预约数量增加误当成最终成交数量增加', '根据客户的评价推断所有人都喜欢新话术'],
        rule: 'cause',
        reasoning: ['周二预约翻倍，只凭这点还分不出新开场白和其他变化各起了多大作用。',
          'The jump in bookings on Tuesday tells us little about how much the new opening line contributed.'],
        why: '名单、拨打次数或星期几都可能影响预约量。原话始终谈预约，没把预约和成交混为一谈。',
        better: '把同一批名单随机分给两种话术，尽量平衡人员和时段，比较预约率。'
      },
      {
        scene: '园艺',
        text: '我给阳台上的番茄换了新肥料，一周后果子红了一大片。看来就是新肥料让它们提前成熟了。',
        choices: ['同期没换肥的同批番茄何时变红？', '从换肥料那天到果子变红一共隔了几天？', '以前买这种肥料的人最看重它的哪项特点？'],
        rule: 'cause',
        reasoning: ['要说新肥料让番茄早熟，得先估计不换肥料时它们何时会熟。',
          'To claim the fertilizer sped up ripening, we need an estimate of when the tomatoes would have ripened without it.'],
        why: '相近植株的同期表现有助于判断果子是否原本就快成熟了。把时间间隔记得更准，仍然只有先后顺序。',
        better: '下次选长势相近的植株分组，保持光照和浇水条件相近，记录成熟时间。'
      },
      {
        scene: '门店',
        text: '咖啡店换了招牌，当周客流就涨了三成。那周附近正好有音乐节，店长仍说涨幅全是新招牌带来的。',
        choices: ['换招牌后客流上涨，音乐节也可能贡献了客流。', '既然附近办了音乐节，涨幅就与招牌完全无关。', '招牌比音乐节早一天亮相，主要功劳应归招牌。'],
        rule: 'cause',
        reasoning: ['要把三成增幅全归给招牌，得排除同期音乐节等因素对客流的影响。',
          'Attributing the entire rise to the sign requires ruling out other causes, including the festival.'],
        why: '两件事都可能影响客流。发现另一个可能原因，也不足以直接排除招牌的作用。',
        better: '对比附近没换招牌的门店，再观察音乐节结束后的几个同类营业日。'
      }
    ]
  },
  {
    id: 25,
    title: '情感误导',
    en: 'Special Pleading',
    page: 127,
    english: {
      gist: 'Look for evidence against your favorite conclusion',
      lesson: 'When we favor a conclusion, we may hold evidence against it to a stricter standard than evidence for it. A short account always leaves some details out. Watch for equally reliable facts that disappear just because they weaken the case we want to make.',
      example: 'This is my favorite store. I’ll leave the two incorrect deliveries out of my annual review and give the store a perfect record for the year.',
      fix: 'I still like this store. Of my twelve deliveries this year, two contained the wrong items. The store sent replacements both times.',
      ask: 'If the same facts concerned someone I disliked, would I still leave out the same details?'
    },
    gist: '越想维护一个观点，越要找出反例',
    lesson: '这里说的是偏爱某个结论，因而选择性地略去对它不利的重要事实。篇幅有限当然可以取舍。值得警惕的是，同样可靠的材料，仅因不合心意就被排除。',
    example: '我最喜欢这家店。写全年测评时，两次送错货就不记了，给它评个全年零差错。',
    fix: '我依然喜欢这家店。全年收货十二次，其中两次送错，后来都补发了。',
    ask: '如果这些材料说的是我不喜欢的对象，我还会这样筛选吗？',
    questions: [
      {
        scene: '评选',
        text: '我很想让好友拿服务奖。整理全年回访时，我收录了每条好评，却特意删掉三条已核实的投诉，说他全年零投诉。',
        choices: ['为了维护好友，主动筛掉了反面证据', '把回访中未表态的顾客都算成满意客户', '没采用统一量表给每一条好评打分'],
        rule: 'fairness',
        reasoning: ['好评全收，核实过的投诉却因不利于好友而被剔除，取舍标准随结果改变。',
          'Keeping every compliment while discarding verified complaints lets loyalty decide which evidence counts.'],
        why: '三条已核实的投诉直接推翻了全年零投诉的说法。即使给好评打了分，删去投诉造成的失真仍在。',
        better: '列出完整的回访情况和投诉处理结果，再按同一标准评选。'
      },
      {
        scene: '房产',
        text: '我很希望自家的房子能卖个好价。附近同期六套相似房子已成交，我只拿出最贵的两套，说这就是通常的成交水平。',
        choices: ['其余四套不符合哪一条可比标准？', '最贵的两套里，哪一套的成交单价更高？', '你愿意把房子挂多久来等心目中的价格？'],
        rule: 'fairness',
        reasoning: ['按成交价高低筛掉四套可比房，样本就偏向了房主想要的高价。',
          'Selecting only the top two sales excludes four comparable homes solely because they sold for less.'],
        why: '如果较低的成交价源于房况差异，可以说明理由。若只是嫌价格低，筛选出来的两套就无法代表通常水平。',
        better: '先定好地段、面积、房况和日期范围，再列出所有符合条件的成交记录。'
      },
      {
        scene: '读书会',
        text: '新活动是我策划的，我特别想保留它。调查有十二人支持、八人反对，我打算只展示支持意见，写成全员赞成。',
        choices: ['十二人赞成，八人反对，我仍建议保留活动。', '既然赞成票已过半，简报可以写成大家一致支持。', '为了给活动更多机会，这次先把反对票按弃权算。'],
        rule: 'fairness',
        reasoning: ['只让十二张赞成票算数，就把“支持我的方案”变成了计票条件。',
          'Counting only the twelve votes in favor makes support for the proposal a condition for being counted.'],
        why: '完整披露票数仍然可以提出自己的建议。多数赞成和全员赞成含义不同，更改票的类别也会扭曲结果。',
        better: '保留反对意见的主要理由，说明建议继续活动时如何应对这些顾虑。'
      }
    ]
  },
  {
    id: 26,
    title: '功利误导',
    en: 'The Fallacy of Expediency',
    alias: 'Fallacy of Expediency',
    page: 127,
    english: {
      gist: 'What does success cost?',
      lesson: 'A method can achieve its goal and still be a poor choice. Once you know it works, consider who bears the costs, which promises you might break, and what other methods could achieve the goal.',
      example: 'Hiding the cancellation button will keep people subscribed. That’s obviously good design.',
      fix: 'Cancellations might drop, but customers could lose trust in us. Let’s find out why people cancel and use what we learn to improve the service.',
      ask: 'Even if this works, who might it hurt and what promises might it break?'
    },
    gist: '办法能奏效，还要看付出了什么代价',
    lesson: '只因一种做法能实现目标，就认定它值得采用。有效性当然要看，还要评估过程中谁受影响、付出什么代价、是否违背承诺，以及还有哪些替代办法。',
    example: '把取消订阅的入口藏起来就能留住用户，这当然是个好设计。',
    fix: '取消量可能会降，但用户也可能因此失去信任。先了解退订原因，再改善服务。',
    ask: '即使这招真管用，采用它会损害谁的利益或违背什么承诺？',
    questions: [
      {
        scene: '营销',
        text: '店里库存充足。有人提议每天挂上“仅剩一件”，说测试已经证实这能增加下单量，光凭这一点就值得长期用。',
        choices: ['只看下单效果，忽略了误导顾客的代价', '没有查清库存就认定店里只剩一件商品', '误把下单量的增长当成了总利润的增长'],
        rule: 'value',
        reasoning: ['订单增加能说明办法有效，却不足以证明误导顾客是正当的。',
          'Higher sales alone cannot justify misleading customers about stock.'],
        why: '即使测试结果可靠，虚假的库存提示依然会误导顾客。这里已经知道库存充足，并非库存数量不明。',
        better: '试用真实的库存提示或明确的优惠期限，同时关注退款与顾客反馈。'
      },
      {
        scene: '团队',
        text: '项目组连续三个周末加班，总算赶上了交付日。经理说，既然这招能保交付，以后每个项目都这么排。',
        choices: ['长期这样排班，团队和质量会受什么影响？', '这次项目具体比客户要求的交付时间早了几小时？', '这三个周末里，哪一天完成的任务数量最多？'],
        rule: 'value',
        reasoning: ['一次按期交付，不足以证明每个项目都值得牺牲员工的周末。',
          'Meeting one deadline does not establish that every project warrants weekend overtime.'],
        why: '早交几小时和一天做了多少任务都在衡量产出。要把应急办法变成常规安排，仍需评估疲劳、返工和人员流失。',
        better: '比较调整范围、提前补人和周末加班的工时、差错率及可持续性。'
      },
      {
        scene: '教育',
        text: '把全班错题最多的同学名字贴在门口后，交作业的人多了。老师说，单看这点，这办法就应该一直用。',
        choices: ['即使交作业的人变多，也要评估公开点名的伤害。', '只要交作业的人继续增多，就说明公开名单合适。', '先确认交作业的人确实增多，再永久保留这项措施。'],
        rule: 'value',
        reasoning: ['只凭作业提交量上升就主张长期点名，默认了多收作业足以抵消学生受辱的代价。',
          'The recommendation assumes that collecting more homework outweighs the harm of publicly shaming students.'],
        why: '核实人数变化有意义，但再准确的交作业人数也衡量不了公开点名带来的羞辱和学习压力。',
        better: '可以先尝试私下反馈或个别提醒，同时观察作业完成情况和学生的感受。'
      }
    ]
  },
  {
    id: 27,
    title: '避免结论',
    en: 'Avoiding Conclusions',
    page: 128,
    english: {
      gist: 'What can we already say with confidence?',
      lesson: 'It makes sense to suspend judgment when evidence is thin. The mistake is to let doubt about one issue spread to everything, even a narrower conclusion the evidence already supports. Separate what you know from what you still need to check.',
      example: 'Both tickets show the same seat number. Until we know who made the mistake, we can’t even tell whether the number appears twice.',
      fix: 'The same seat number appears on both tickets. We’ll need to check the ticketing records to find out how that happened.',
      ask: 'Setting the open questions aside, what does the evidence already establish?'
    },
    gist: '还有疑点，也可以先说清已经知道的事',
    lesson: '证据不足时暂缓判断是合理的。问题在于笼统地认定一切都说不准，连证据已经足以支持的有限结论也拒绝承认。试着把已知和待查的部分分开。',
    example: '两张票都写着同一个座位。还不知道谁弄错了，连座号是否重复也没法判断。',
    fix: '两张票上的座号确实重复了。至于怎么造成的，还要查出票记录。',
    ask: '撇开暂时查不清的部分，现有证据已经足够确定什么？',
    questions: [
      {
        scene: '库存',
        text: '仓库两人独立清点都是九十件，同一时刻账上记着一百件。主管说，原因还没查明，连账实是否相符也不能判断。',
        choices: ['因为还没查明原因，连已核出的差异也不愿确认', '仅凭清点结果就认定有人拿走了十件货', '因为两个人意见一致就断定账本一定记错了'],
        rule: 'weight',
        reasoning: ['主管把解释差额所需的证据，也当成了确认十件差额的必要条件。',
          'The supervisor demands an explanation for the discrepancy before acknowledging that 90 and 100 differ.'],
        why: '清点数和账面数相差十件，可以先报告这个差异。至于货物去了哪里、哪一方记错，主管还没有作出判断。',
        better: '记录账面一百件、实点九十件，差额十件待查。'
      },
      {
        scene: '活动',
        text: '本次讲座目标是至少五十人到场，核实后实际到场六十二人。负责人说，长期影响看不清，连到场目标是否达成都先别说。',
        choices: ['对照原定人数目标，现在能确定什么？', '要过多久才能知道讲座对听众产生了哪些影响？', '下一次讲座的到场目标还要不要定为五十人？'],
        rule: 'weight',
        reasoning: ['六十二人已超过五十人的门槛，对长期效果的疑问不影响这个判断。',
          'The turnout of 62 clears the target of 50 regardless of uncertainty about the talk’s lasting impact.'],
        why: '眼前的问题有明确门槛和实测人数，已经能回答。追踪长期影响有价值，却不影响本次人数是否达标。',
        better: '到场人数超过目标十二人。讲座的长期影响还需后续回访。'
      },
      {
        scene: '出行',
        text: '车票写着八点发车，车站记录显示这班车八点二十分才开。朋友说，没弄清调度情况，咱们就别说它有没有晚发。',
        choices: ['这班车比票面时间晚发二十分钟，原因尚未核实。', '先等调度报告出来，再说它是否比票面时间晚发。', '这班车晚发了二十分钟，肯定是调度人员出了错。'],
        rule: 'weight',
        reasoning: ['八点二十分比八点晚二十分钟，确认这点无需先弄清调度经过。',
          'The timetable and departure log establish a twenty-minute delay even if the dispatcher’s reasons are unknown.'],
        why: '比较时间就能确定晚发了多久。认定谁有责任需要更多证据，等待责任认定也不会改变两个时间的差值。',
        better: '把可直接核实的时间差写下来，另列需要车站解释的问题。'
      }
    ]
  },
  {
    id: 28,
    title: '简化推理',
    en: 'Simplistic Reasoning',
    page: 128,
    english: {
      gist: 'Keep the conditions that matter',
      lesson: 'A short, memorable answer can make a claim sound absolute by dropping conditions, exceptions, or uncertainty. A good summary keeps the details that affect a decision. Put the missing conditions back and see whether you would choose differently.',
      example: 'This store gives members free shipping on Wednesday mornings. In short, everything ships free here.',
      fix: 'Members get free shipping on orders placed on Wednesday mornings. For any other order, check the shipping charge at checkout.',
      ask: 'Which missing detail could change someone’s decision?'
    },
    gist: '把话讲短时，别把关键条件也删了',
    lesson: '为了让答案干脆好记，把原本有条件、有例外或仍不确定的结论说得过于绝对。好的简化保留影响判断的细节。把省略的条件补回去，看看决定会不会变。',
    example: '这家店每周三上午对会员免运费。简单说，来这儿买都包邮。',
    fix: '会员周三上午下单包邮，其他情况要看结算页。',
    ask: '补回哪个被省略的条件，会让听者改变决定？',
    questions: [
      {
        scene: '租房',
        text: '公寓规定一居室可养一只猫，合租房不允许养宠物。经纪人图省事，把整栋楼的规定概括成“宠物随便养”。',
        choices: ['省掉关键限制，扩大了允许养宠物的范围', '把住户普遍喜欢宠物当成允许养宠物的依据', '拿一位租客的经历推测房东将来会更改规定'],
        rule: 'scope',
        reasoning: ['把一居室养一只猫的许可，扩大成了所有房型都能养任意数量的宠物。',
          'Permission for one cat in a one-bedroom apartment becomes blanket permission for any number of pets in every unit.'],
        why: '房型、种类和数量都会改变租客能否养宠物的判断。原话已经给出规定，没有引用其他住户的偏好。',
        better: '把摘要写成“一居室限养一只猫，合租房禁养宠物”。'
      },
      {
        scene: '通勤',
        text: '新开快车工作日早高峰只从北站直达市中心，比慢车快十五分钟。同事直接说，以后坐这条线出门都能省十五分钟。',
        choices: ['周末或从中途站上车，也有这班直达快车吗？', '快车首发那天，北站有多少乘客排队？', '你个人更喜欢坐快车还是更喜欢坐慢车？'],
        rule: 'scope',
        reasoning: ['北站出发的工作日早高峰快车能省十五分钟，不能据此保证整条线每趟车都能省这么久。',
          'A claim about every trip on the line goes beyond the evidence for weekday morning express trips from North Station.'],
        why: '换一个时段或上车站，就能检查这句概括是否还成立。首日排队人数不能说明其他时段有没有这项服务。',
        better: '把节省时间的说法限定在工作日早高峰从北站直达市中心的行程。'
      },
      {
        scene: '软件',
        text: '测试显示，新版软件处理小文件通常快一半，处理大文件时有快有慢。发布会上打算用一句话说“新版速度一律提升一半”。',
        choices: ['测试中小文件通常快一半，大文件表现不一。', '新版本整体快一半，个别用户的感觉可能不同。', '新版本至少快一半，大文件的表现还有提升空间。'],
        rule: 'scope',
        reasoning: ['把“小文件通常”改成“所有文件一律”，同时扩大了对象范围和适用频率。',
          'The claim turns a typical gain for small files into a guaranteed gain for every file.'],
        why: '数据只支持小文件通常有这项提升。写成整体、至少或一律都会扩大结论，大文件的实测差异也不能说成个人感受。',
        better: '把不同文件大小的实测结果分开列，再用一句保留适用范围的摘要。'
      }
    ]
  }
);
