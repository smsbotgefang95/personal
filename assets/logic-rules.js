// Each pair contains independent Chinese and English study notes.
// The guide has its own stable routes. It never creates a scored question or a progress ID.
(() => {
  const sections = [
    ['逻辑基本规律', 'First principles'],
    ['演绎推理规则', 'Deductive reasoning'],
    ['论证与证据', 'Arguments and evidence']
  ];
  const checklist = [
    ['同一个词，前后指的是同一件事吗？', 'Does each key term keep the same meaning?'],
    ['在相同条件下，两句话能同时成立吗？', 'Can both statements hold under the same conditions?'],
    ['列出的选项有没有遗漏？', 'Do the options cover every possibility?'],
    ['前提有什么依据？有没有相反的证据？', 'What supports the premises? What evidence counts against them?'],
    ['如果前提全真，结论还能是假的吗？', 'Could all the premises be true and the conclusion false?'],
    ['给出的理由能直接回答眼前的问题吗？', 'Do these reasons bear on the question at hand?']
  ];
  const rules = [
    {
      key:'identity', section:0, name:['同一律','Law of identity'], formula:'a = a',
      body:['每个对象都与自身同一。在论证中应用这个原则时，要固定关键词的含义和指代。一个词可以有多种意思，但换了意思，就要重新说明两者的联系。',
        'Each thing is identical to itself. In an argument, track what each key term means and refers to. When a word changes meaning, the link between the two meanings needs its own justification.'],
      question:['“这个软件是免费的，所以用它完成项目没有成本。”两处说的费用一样吗？',
        '“The software is free, so completing the project with it costs nothing.” Is the same cost at issue throughout?'],
      answer:['前面说的是软件费，后面算的是项目总成本。即使软件费为零，也可能有培训和人工成本。',
        'The first claim concerns the software fee. The second covers the whole project, which may still require training and staff time.']
    },
    {
      key:'contradiction', section:0, name:['矛盾律（不矛盾律）','Law of non-contradiction'], formula:'¬(P ∧ ¬P)',
      body:['在同一时间、同一方面、同一含义下，一个命题 P 和它的否定 ¬P 不能同时为真。核对矛盾时，先把对象、时间和判断标准写清楚。',
        'A claim P and its negation ¬P cannot both be true at the same time and in the same respect. Check the subject, time and criteria before calling two statements contradictory.'],
      question:['同一间会议室，“上午九点是空的”和“上午十点有人用”矛盾吗？',
        'Do “The meeting room was empty at nine” and “The same room was occupied at ten” contradict each other?'],
      answer:['时间不同，两句可以都真。如果说同一间房在九点整既有人又无人，才构成矛盾。',
        'Both can be true at different times. Saying the same room was both occupied and empty at exactly nine would be a contradiction.']
    },
    {
      key:'excluded', section:0, name:['排中律','Law of excluded middle'], formula:'P ∨ ¬P',
      body:['在经典逻辑中，命题 P 与它的否定 ¬P 至少有一个为真。我们可能还不知道哪一个真。要用这一规律，第二项必须恰好否定第一项。',
        'In classical logic, at least one of P and its negation ¬P is true. We may have no way to tell which. To use this law, the second option must be the exact negation of the first.'],
      question:['“你要么赞成，要么反对。”如果允许弃权，这两个选项穷尽了吗？',
        '“You either vote for the proposal or vote against it.” Do these options cover a vote that allows abstentions?'],
      answer:['还有弃权。“投了赞成票”的否定是“没有投赞成票”，其中也包括弃权。',
        'An abstention is possible. The negation of “voted for” is “did not vote for,” which includes abstaining as well as voting against.']
    },
    {
      key:'reason', section:0, name:['莱布尼茨与充足理由律','Leibniz and the principle of sufficient reason'],
      body:['莱布尼茨认为，任何事实之所以如此而非别样，都有充分的解释。这是一条哲学原则。讨论论证时，还要另问一句，我们手头的证据足以相信这个解释吗？',
        'Leibniz held that every fact has a sufficient explanation for why it holds rather than some alternative. This philosophical principle leaves a further question open. What evidence warrants believing a particular explanation?'],
      question:['门外的地面湿了。即使它一定有原因，能断定刚下过雨吗？',
        'The pavement outside is wet. Even if there must be an explanation, can you conclude that it just rained?'],
      answer:['不能。洒水器也能打湿地面。对照附近没被喷到的地方，再查天气记录，才有机会区分两种解释。',
        'A sprinkler could explain it too. Check nearby ground beyond the sprinkler’s reach and compare it with local weather records.']
    },
    {
      key:'conditional', section:1, name:['充分条件与必要条件','Sufficient and necessary conditions'], formula:'P → Q',
      body:['“如果 P，那么 Q”表示 P 足以保证 Q，Q 是 P 成立的必要条件。可以从 P 推出 Q，也可以从没有 Q 排除 P。其余两个方向单靠这个前提都推不出来。',
        '“If P, then Q” makes P sufficient for Q and Q necessary for P. You can infer Q from P or rule out P when Q is false. The conditional alone does not license the other two moves.'],
      forms:[
        ['P ∴ Q',true,'肯定前件','Modus ponens'],
        ['¬Q ∴ ¬P',true,'否定后件','Modus tollens'],
        ['¬P ∴ ¬Q',false,'否定前件','Denying the antecedent'],
        ['Q ∴ P',false,'肯定后件','Affirming the consequent']
      ],
      question:['假设“只要下雨，露天台阶就会湿”成立。现在台阶是干的，能推断此刻没下雨吗？',
        'Assume that whenever it rains, the exposed steps are wet. The steps are dry. Can you infer that it is not raining now?'],
      answer:['可以。这是有效的否定后件。反过来，台阶湿了还可能是刚清洗过。',
        'Yes. That is modus tollens. Wet steps, on the other hand, could also be the result of cleaning.']
    },
    {
      key:'syllogism', section:1, name:['三段论的中项周延','Distribution of the middle term'],
      body:['在直言三段论里，中项出现在两个前提中，却不出现在结论中。“周延”指谈到这个词所指的全部对象。中项至少要周延一次，它才能把两端连起来。这只是有效推理的必要条件之一。',
        'In a categorical syllogism, the middle term appears in both premises and drops out of the conclusion. A term is distributed when the statement covers every member of its class. The middle term must be distributed at least once. Other conditions also matter.'],
      question:['“所有麻雀都是鸟，所有鸟都有羽毛，所以所有麻雀都有羽毛。”哪个前提谈到了全部的鸟？',
        '“All sparrows are birds. All birds have feathers. So all sparrows have feathers.” Which premise covers every bird?'],
      answer:['第二个。“所有鸟”覆盖了整个中项。第一个前提只把麻雀放进鸟这个大类。',
        'The second premise covers all birds. The first places sparrows within the group and leaves other birds unaccounted for.']
    },
    {
      key:'alternatives', section:1, name:['选言推理与选项穷尽','Disjunctive reasoning'], formula:'P ∨ Q,  ¬P  ∴ Q',
      body:['已知 P 和 Q 至少一个成立，排除 P 后就能推出 Q。先要有理由相信两项覆盖了所有可能。如果两项能同时成立，肯定 P 也不能排除 Q。',
        'If at least one of P and Q holds, ruling out P establishes Q. First justify that the options cover every possibility. When both could hold, establishing P leaves Q open.'],
      question:['“钥匙在背包或抽屉里。背包里没有，所以在抽屉里。”最值得核实哪句话？',
        '“The keys are in the bag or the drawer. The bag is empty, so they are in the drawer.” Which claim deserves a closer look?'],
      answer:['推理形式有效。要相信结论，还得知道为什么只可能在这两处，例如是否已经排除了外套口袋。',
        'The form is valid. To trust the conclusion, ask how the search ruled out every other location, including a coat pocket.']
    },
    {
      key:'scope', section:1, name:['量词与适用范围','Quantifiers and scope'],
      body:['一条全称规则可以用于符合条件的个案。把“有些”推成“全部”，或把“在条件成立时”改成“任何时候”，都需要额外依据。',
        'A universal rule applies to each case that meets its conditions. Moving from “some” to “all,” or dropping a condition, requires additional grounds.'],
      question:['“所有周末场次都打折。”据此，周三一定不打折吗？',
        '“Every weekend performance is discounted.” Does that rule out a Wednesday discount?'],
      answer:['没有。规则覆盖周末，对周三没有作出承诺。周三是否打折还要查另一条信息。',
        'No. The rule covers weekends and leaves Wednesdays open. We need more information about Wednesday’s price.']
    },
    {
      key:'premise', section:2, name:['前提的可靠性','Reliability of premises'],
      body:['演绎有效指前提全真时，结论不可能为假。有效的演绎论证还要有真实的前提，才是健全的论证。核实来源、日期和适用条件能帮助我们判断前提是否可信。',
        'An argument is deductively valid if its premises cannot all be true while its conclusion is false. A sound argument also has true premises. Check the source, date and conditions of each premise.'],
      question:['去年的时刻表写着末班车十点发车。今晚九点半到站，肯定赶得上吗？',
        'Last year’s timetable lists the last departure at ten. Does arriving at nine thirty tonight guarantee that you will catch it?'],
      answer:['先查今晚使用的时刻表。时间算得再准，也得确认计算用的是现在的班次。',
        'Check tonight’s timetable. The time calculation depends on the old departure time still being in effect.']
    },
    {
      key:'support', section:2, name:['举证责任与独立依据','Burden of proof and independent support'],
      body:['提出主张的人应给出可以独立检查的依据。试着暂时搁置结论，看看理由还能否站得住。对方一时找不到反例，本身也不能证成主张。',
        'A person making a claim should offer grounds that can be checked independently. Set the conclusion aside and see whether its reasons still stand. A failed challenge alone cannot establish the claim.'],
      question:['“这个网站可靠，因为上面的信息可信。”还缺什么？',
        '“This site is reliable because its information is trustworthy.” What is missing?'],
      answer:['两种说法互相依赖。抽查几篇文章的原始出处和更正记录，才有独立的判断依据。',
        'The two descriptions rely on each other. Check the original sources for several articles and look at the site’s correction record.']
    },
    {
      key:'relevance', section:2, name:['论据的相关性','Relevance of reasons'],
      body:['先写出真正需要回答的问题。假设某条理由完全属实，再问它会让结论更可信、更可疑，还是毫无变化。反驳还要针对对方实际提出的主张。',
        'Write down the exact question. Suppose the reason offered is true. Does it make the conclusion more plausible, less plausible, or leave it untouched? A rebuttal must address the claim actually made.'],
      question:['“餐厅服务特别好，所以这笔账肯定没算错。”哪条信息能帮你判断？',
        '“The restaurant gave us excellent service, so the bill must be right.” What information would settle the question?'],
      answer:['核对点过的菜、单价和收据。服务态度并没有核实任何一笔金额。',
        'Compare the order, menu prices and receipt. The staff’s courtesy leaves each amount unchecked.']
    },
    {
      key:'weight', section:2, name:['证据强度与结论分寸','Strength of evidence'],
      body:['证据可以让某种解释更可能，却未必让它成为唯一可能。结论要说到证据允许的程度。更大的问题没有解决，也可以先确认已经有把握的部分。',
        'Evidence can make one explanation more likely while leaving others possible. Match the strength of the conclusion to the evidence. A larger open question can still have parts we can settle now.'],
      question:['三个客户今天都反映网页打不开。现在能确认什么？',
        'Three customers reported today that the site would not load. What can you conclude already?'],
      answer:['能确认收到了三份报告。还要核对时间、网络和服务器记录，才能判断问题的范围和原因。',
        'We have three reports. Their timing, network conditions and server logs can help establish the extent and cause of the problem.']
    },
    {
      key:'fairness', section:2, name:['一致的证据标准','Consistent standards of evidence'],
      body:['筛选支持和反对材料时，用相同的相关性和可靠性标准。若要排除某条材料，应当说清楚理由，并对相似的材料作同样处理。',
        'Use the same tests of relevance and reliability for favorable and unfavorable evidence. Explain any exclusion and apply that reason to comparable cases.'],
      question:['比较两家店的准时率，只给自己喜欢的店剔除雨天的订单，公平吗？',
        'When comparing two stores’ on-time rates, is it fair to omit rainy days only for your favorite store?'],
      answer:['要么统一保留，要么用同一套天气标准分别统计。否则，比较的差距可能来自筛选方式。',
        'Keep all days for both stores or use the same weather criteria for each. The gap might otherwise reflect the selection process.']
    },
    {
      key:'whole', section:2, name:['分析与综合','Parts and wholes'],
      body:['分析让我们看清各部分。综合还要考察它们如何配合，以及是否漏掉了重要部分。从局部推到整体前，先检查那些会改变结果的相互作用。',
        'Analysis examines the parts. Synthesis checks which parts matter and how they work together. Before drawing a conclusion about the whole, test for interactions that could change the outcome.'],
      question:['每段航班都很准时，能保证这趟行程一定顺利吗？',
        'Every flight on the itinerary is punctual. Does that guarantee a smooth trip?'],
      answer:['还得看转机间隔、航站楼距离和行李安排。各段准时也可能来不及转机。',
        'Check connection times, terminal distances and baggage arrangements. Even punctual flights can leave you too little time to transfer.']
    },
    {
      key:'cause', section:2, name:['因果推断','Causal inference'],
      body:['事情先发生，只能提供因果线索。要判断它是否起了作用，先想如果没有它，结果会怎样，再找合适的比较，检查其他同时发生的变化。',
        'Timing suggests a possible cause. Ask what might have happened without the change, look for a useful comparison and check for other changes that could explain the result.'],
      question:['咖啡店换招牌后客流上涨，同一天附近学校也开学了。可以怎样检验招牌的影响？',
        'A café gets more customers after changing its sign. School reopened nearby that same day. How could you test the effect of the sign?'],
      answer:['看看往年开学时的客流变化，也可以对比附近没换招牌的同类店。比较条件越接近，越有助于区分两种解释。',
        'Compare earlier school openings and similar nearby cafés that kept their signs. Closer comparisons help separate the two explanations.']
    },
    {
      key:'value', section:2, name:['事实与价值判断','Facts and value judgments'],
      body:['从“发生了什么”走到“应该怎么做”时，要说清采用的价值标准。评估一种做法，既要看效果，也要看代价、责任和对他人的影响。',
        'To move from a fact to a claim about what should be done, state the value judgment that connects them. Assess the effects, costs, responsibilities and impact on others.'],
      question:['“取消休息时间能多做几件产品，所以应该取消休息。”这句话默认了什么？',
        '“Removing breaks would increase output, so we should remove them.” What assumption connects those claims?'],
      answer:['它默认多生产一些就足以决定这项安排。还要讨论员工的需要、工作质量和已经作出的承诺。',
        'It assumes extra output is enough to settle the decision. Staff needs, work quality and existing commitments also matter.']
    },
    {
      key:'criteria', section:2, name:['分类标准与衡量指标','Classification and measurement'],
      body:['给事物分类时，先说清入选条件。用数字评价时，还要确认指标测到的正是你想判断的属性，以及这个数能支持怎样的比较。',
        'State what qualifies something for a category. When using a number, check which property it measures and what comparisons that scale supports.'],
      question:['两本书分别有两百页和四百页。哪一项可以说是两倍？',
        'One book has 200 pages and another has 400. Which quantity can you say has doubled?'],
      answer:['页数。要比较阅读时间、难度或收获，还需要考虑字数、内容和读者。',
        'The page count. Reading time, difficulty and learning depend on the text and the reader as well.']
    }
  ];
  // Lesson links follow the argument made in each example. The first key
  // identifies the primary issue. Additional keys are cross-references.
  const diagnoses = {
    1: {keys:['conditional'], note:[
      '报班是入场的充分条件。要从“没报班”推出“不能入场”，还得有“只有报了班才能入场”这条必要条件。',
      'Signing up is sufficient for entry. To rule out entry for everyone who didn’t sign up, the pool would also have to require enrollment.']},
    2: {keys:['conditional'], note:[
      '由“静音会使来电不响”倒推“不响就是静音”，把充分条件当成了必要条件。即使没开静音，铃声音量也可能为零。',
      'The argument treats a sufficient condition as necessary. A phone can fail to ring with silent mode off if the ringer volume is set to zero.']},
    3: {keys:['syllogism'], note:[
      '三段论的中项至少要周延一次。这里两个前提都没谈到全部会识谱的人，小提琴手和合唱团员可能毫无重合。',
      'Neither premise covers everyone who can read music, so the middle term is undistributed. The violinists and the singers could be two entirely separate groups.']},
    4: {keys:['identity'], note:[
      '同一律提醒我们保持词义稳定。前一句的“便宜”以隔壁房价为参照，后一句却把参照换成了我的预算。',
      'Applying the law of identity means keeping the meaning of “cheap” stable. The comparison silently shifts from the price next door to what I can afford.']},
    5: {keys:['support'], note:[
      '要相信“名次可信”，得先相信“榜单权威”，恰好又回到待证的结论。整个论证缺少一条独立可查的依据。',
      'To accept that the results are trustworthy, we first have to accept the ranking’s authority, the very claim at issue. The argument gives us no independent grounds for accepting it.']},
    6: {keys:['premise'], note:[
      '订柜子要用的前提是“现在有四米净宽”。复测只得三米六，旧图上的数字已经不足以支持这个前提。',
      'The order assumes there are four meters of usable space today. With a new reading of 3.6 meters, the old plan alone can no longer justify that premise.']},
    7: {keys:['relevance','identity'], note:[
      '“少放盐”被换成了“不放盐”，反驳随之偏离原主张。即使无盐的菜真难吃，也没有回答少放一点会不会影响口味。',
      'A rebuttal has to address the proposal as made. Even if a salt-free dish tasted awful, that would leave open how a small reduction would taste.']},
    8: {keys:['premise','weight'], note:[
      '往年的用餐经验能否用在今年，取决于人数、口味等条件是否相近。光凭连续订了几年，还不足以评出今年的最佳选择。',
      'Past dinners are relevant only to the extent that this year’s needs are similar. The number of years we’ve booked there tells us little about how well it suits this year’s guests.']},
    9: {keys:['value'], note:[
      '从“他昨天插了队”到“我今天有权插队”，缺少一条能说明这项权利从何而来的规则。昨天受了委屈，今天的做法仍需独立的正当理由。',
      'The argument needs a rule that would give yesterday’s victim priority in today’s line. Cutting in today still calls for a justification of its own.']},
    10: {keys:['relevance','weight'], note:[
      '八成这个数字能回答“多少人相信免费”。要判断这个车位周末是否收费，还得有适用于这里的收费规定。',
      'The 80 percent figure answers a question about what the group believes. The claim about this parking space needs evidence of the weekend rules that apply here.']},
    11: {keys:['relevance'], note:[
      '发票编号可以直接核对。即便说话人确实小气，这个性格特点与两串号码是否相同也无关。',
      'The invoice numbers can be compared directly. Even if the speaker is stingy, that trait has no bearing on whether the two numbers match.']},
    12: {keys:['relevance'], note:[
      '威胁让人有理由闭口不言。拿这种沉默证明排班公平，漏掉了真正相关的依据，例如每个人分到几次晚班。',
      'The threat gives people a reason to stay quiet. Treating that silence as evidence of fairness skips relevant facts such as how many night shifts each person gets.']},
    13: {keys:['weight','relevance'], note:[
      '专家意见的分量取决于专长是否对口。建筑师的名气无法填补这家店在客流、租金和利润方面的证据空白。',
      'Expert testimony carries weight within the expert’s field. An architect’s reputation can’t fill the gaps in our evidence about foot traffic, rent and profit margins.']},
    14: {keys:['criteria'], note:[
      '计时能得出“两倍”，但这个倍数只适用于时长。要把它套到关系质量上，得先证明这个指标能按相同比例反映亲子关系。',
      'The two-to-one ratio measures time together. Applying it to relationship quality assumes that the quality of the bond rises in direct proportion to hours spent together.']},
    15: {keys:['weight'], note:[
      '店铺的历史记录足以提醒人检查椅子。把风险直接说成这把椅子必有缺陷，结论的强度超过了证据。',
      'The store’s record warrants inspecting the chair. Certainty that this particular chair is defective goes beyond what that record supports.']},
    16: {keys:['whole'], note:[
      '从各声部推到合唱效果，还缺少综合这一步。即使旋律都唱对了，声部之间仍可能进拍不齐、音量失衡。',
      'Predicting the choir’s sound requires putting the parts together. Every section could sing the right notes and still come in late or drown out another section.']},
    17: {keys:['whole'], note:[
      '把分派任务等同于全部管理，等于假定协调资源、处理分歧都不影响工作。只要有两个任务争用同一台设备，分派完就还得协调。',
      'Equating management with assigning tasks leaves out the relationships between tasks. If two assignments require the same machine at the same time, someone still has to coordinate its use.']},
    18: {keys:['criteria'], note:[
      '归入“待付款”的条件是确有款项尚需支付。标题里的“发票”只说明邮件主题，已作废的发票也会出现这个词。',
      'An item belongs under “Awaiting payment” only if money is still due. A notice about a voided invoice can have exactly the same word in its subject line.']},
    19: {keys:['relevance'], note:[
      '判断新话题是否相关，可以假设它已经解决。即便明天人人都按规定停车，维修费究竟扣了几次仍要查账。',
      'Test the relevance of the new issue by imagining it settled. Even if everyone parked correctly tomorrow, we’d still need the billing records to count the charges.']},
    20: {keys:['relevance'], note:[
      '拿写论文开玩笑，绕开了真正需要比较的两件事。查开放时间要花多久，能省下多少白跑一趟的麻烦？',
      'The dissertation joke sidesteps the relevant comparison. How much time would checking the hours take, and how much trouble could it save?']},
    21: {keys:['relevance'], note:[
      '熬夜的经历与是否需要休息有关。即使花了三个晚上，公式仍可能漏掉一行，核对总数还得检查计算过程。',
      'Three nights of work may show a need for rest. A formula could still skip a row, so checking the total requires examining the calculation.']},
    22: {keys:['support','excluded'], note:[
      '阁楼里有金币或没有金币，总有一种情况成立。但“不知道有没有”不能决定哪一种为真。主张有金币的人仍需举证。',
      'Either there are coins in the attic or there are none. Our uncertainty settles neither possibility. The person claiming there are coins still owes us evidence.']},
    23: {keys:['alternatives','excluded'], note:[
      '按排中律，“今天换电脑”的否定是“今天不换电脑”。把后者换成“永远忍受卡顿”就漏掉了维修等可能，两个选项没有穷尽。',
      'The law of excluded middle pairs “replace it today” with “don’t replace it today.” Substituting “put up with freezing forever” leaves out options such as repair.']},
    24: {keys:['cause','reason'], note:[
      '充足理由律没有指定原因。改字体早于收到邀请，却未必早于招聘方作出面试决定。至少要确认对方在决定前看过新版简历。',
      'The principle of sufficient reason does not identify the cause. The font change came before the invitation, but had the recruiter seen the new résumé before deciding?']},
    25: {keys:['fairness','contradiction'], note:[
      '因偏爱这家店而漏记两次错送，破坏了统一的取证标准。若又对同一年、同一批订单同时断言“错送两次”和“从未错送”，就直接违反了矛盾律。',
      'Omitting two errors out of loyalty applies a biased standard to the evidence. A direct contradiction would arise if the review asserted both two errors and zero errors for the same orders that year.']},
    26: {keys:['value'], note:[
      '从“能留住用户”推到“设计好”，暗中把留存率当成了唯一的评价标准。还得说明为何可以忽略用户自由退订的需要。',
      'Moving from “keeps people subscribed” to “good design” assumes that retention is the only criterion. That judgment needs a reason to disregard users’ ability to cancel freely.']},
    27: {keys:['weight','reason'], note:[
      '“为什么会重复”和“座号有没有重复”需要不同证据。即使还不知道原因，对照票面也足以确认两张票的座号相同。',
      'Explaining the duplication and establishing that it occurred require different evidence. We can see the matching seat numbers even if we cannot yet explain the error.']},
    28: {keys:['scope'], note:[
      '原承诺同时限定了会员身份和下单时段。删去这两个条件，就在没有新依据的情况下，把保证范围从一部分订单扩大到了所有订单。',
      'The promise covers orders that meet both a membership condition and a time limit. Dropping both restrictions extends the guarantee to every order without support.']}
  };
  window.logicRules = {sections, checklist, rules, diagnoses};
})();
