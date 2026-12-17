import Foundation

/// Display translations only. Never change the source, grouping key or comparison inputs.
enum LabChinese {
    // Medical translations start enabled independently of the old bilingual interface setting.
    static let preference = "labs.showChineseMedicalTerms"
    static let names: [String: String] = [
        "Anion Gap": "阴离子间隙",
        "eGFR African Amer": "估算肾小球滤过率（原报告分组：非裔美国人）",
        "eGFR Non-African Amer": "估算肾小球滤过率（原报告分组：非裔美国人以外的人群）",
        "Urobilinogen (urine)": "尿胆原", "Mucus (urine)": "尿黏液",
        "Casts-Hyaline (urine)": "尿透明管型",
        "HBsAg Screen": "乙型肝炎表面抗原筛查", "Hep A Ab, Total": "甲型肝炎病毒总抗体",
        "Culture (urine)": "尿培养", "Mucus Threads (urine)": "尿黏液丝",
        "Hep B Surface Ab, Qual": "乙型肝炎病毒表面抗体定性",
        "HbA1c": "糖化血红蛋白", "Hepatitis B surface antibody, quantitative": "乙型肝炎病毒表面抗体定量",
        "Glucose": "血糖", "Fasting glucose": "空腹血糖", "Estimated average glucose": "估算平均血糖",
        "Total cholesterol": "总胆固醇", "Triglycerides": "甘油三酯",
        "HDL cholesterol": "高密度脂蛋白胆固醇", "Non-HDL cholesterol": "非高密度脂蛋白胆固醇",
        "LDL cholesterol": "低密度脂蛋白胆固醇", "LDL cholesterol (calculated)": "低密度脂蛋白胆固醇（计算值）",
        "LDL cholesterol (direct)": "低密度脂蛋白胆固醇（直接测定）",
        "VLDL cholesterol": "极低密度脂蛋白胆固醇", "VLDL cholesterol (calculated)": "极低密度脂蛋白胆固醇（计算值）",
        "Total cholesterol/HDL ratio": "总胆固醇与高密度脂蛋白胆固醇比值",
        "LDL/HDL ratio": "低密度与高密度脂蛋白胆固醇比值", "Apolipoprotein B": "载脂蛋白B",
        "Lipoprotein (a)": "脂蛋白(a)", "BUN": "血尿素氮", "Creatinine": "肌酐",
        "BUN/creatinine ratio": "血尿素氮与肌酐比值", "eGFR": "估算肾小球滤过率",
        "Sodium": "钠", "Potassium": "钾", "Chloride": "氯", "Carbon dioxide": "总二氧化碳",
        "Calcium": "钙", "Total protein": "总蛋白", "Albumin": "白蛋白", "Globulin": "球蛋白",
        "Albumin/globulin ratio": "白蛋白与球蛋白比值", "Total bilirubin": "总胆红素",
        "Direct bilirubin": "直接胆红素", "Alkaline phosphatase": "碱性磷酸酶",
        "AST": "天冬氨酸氨基转移酶（谷草转氨酶）", "ALT": "丙氨酸氨基转移酶（谷丙转氨酶）",
        "GGT": "γ-谷氨酰转移酶", "Uric acid": "尿酸", "Magnesium": "镁", "Phosphorus": "磷",
        "TSH": "促甲状腺激素", "Free T4": "游离甲状腺素", "Vitamin D, 25-hydroxy": "25-羟维生素D",
        "Vitamin B12": "维生素B12", "Ferritin": "铁蛋白", "Iron": "血清铁",
        "WBC": "白细胞计数", "RBC": "红细胞计数", "Hemoglobin": "血红蛋白", "Hematocrit": "红细胞压积",
        "MCV": "平均红细胞体积", "MCH": "平均红细胞血红蛋白含量", "MCHC": "平均红细胞血红蛋白浓度",
        "RDW": "红细胞分布宽度", "Platelets": "血小板计数", "MPV": "平均血小板体积",
        "Neutrophils": "中性粒细胞", "Lymphocytes": "淋巴细胞", "Monocytes": "单核细胞",
        "Eosinophils": "嗜酸性粒细胞", "Basophils": "嗜碱性粒细胞", "Immature granulocytes": "幼稚粒细胞",
        "Absolute neutrophils": "中性粒细胞绝对值", "Absolute lymphocytes": "淋巴细胞绝对值",
        "Absolute monocytes": "单核细胞绝对值", "Absolute eosinophils": "嗜酸性粒细胞绝对值",
        "Absolute basophils": "嗜碱性粒细胞绝对值", "Absolute immature granulocytes": "幼稚粒细胞绝对值",
        "Urine pH": "尿液酸碱度", "WBC esterase (urine)": "尿白细胞酯酶", "Ketones (urine)": "尿酮体",
        "Specific gravity (urine)": "尿比重", "Color (urine)": "尿液颜色", "Appearance (urine)": "尿液外观",
        "Protein (urine)": "尿蛋白", "Glucose (urine)": "尿糖", "Occult blood (urine)": "尿潜血",
        "Bilirubin (urine)": "尿胆红素", "Urobilinogen, semi-quantitative (urine)": "尿胆原（半定量）",
        "Nitrite (urine)": "尿亚硝酸盐", "WBC (urine)": "尿白细胞", "RBC (urine)": "尿红细胞",
        "Epithelial Cells (urine)": "尿上皮细胞",
        "Epithelial cells (non-renal) (urine)": "尿上皮细胞（非肾源性）", "Casts (urine)": "尿管型",
        "Bacteria (urine)": "尿细菌", "Pap cytology": "宫颈细胞学检查（巴氏涂片）",
        "HPV Aptima": "人乳头瘤病毒检测（Aptima）", "HPV Genotype 16": "HPV 16型",
        "HPV Genotype 18,45": "HPV 18型和45型（合并检测）"
    ]

    static let terms: [String: String] = [
        "<=few": "少量或更少", "≤few": "少量或更少",
        "<few": "少于少量", "no growth": "无生长", "non reactive": "无反应", "non-reactive": "无反应",
        "outside reference": "超出参考范围",
        "negative": "阴性", "positive": "阳性", "trace": "微量", "negative/trace": "阴性或微量",
        "none": "无", "none seen": "未见", "none seen/few": "未见或少量", "few": "少量", "rare": "偶见",
        "moderate": "中等量", "many": "大量", "present": "可见", "clear": "清澈", "cloudy": "浑浊",
        "slightly cloudy": "轻度浑浊", "turbid": "混浊", "hazy": "微浑", "yellow": "黄色",
        "pale yellow": "淡黄色", "light yellow": "浅黄色", "dark yellow": "深黄色", "straw": "麦秆色",
        "orange": "橙色", "amber": "琥珀色", "red": "红色", "brown": "棕色", "colorless": "无色",
        "not estab.": "未设定参考范围", "not estab": "未设定参考范围",
        "negative for intraepithelial lesion or malignancy": "未见上皮内病变或恶性肿瘤",
        "satisfactory for evaluation.": "标本符合评估要求。",
        "satisfactory for evaluation. endocervical and/or squamous metaplastic cells (endocervical component) are present.":
            "标本符合评估要求。可见宫颈管细胞和（或）鳞状化生细胞（宫颈管成分）。",
        "high": "偏高", "low": "偏低", "abnormal": "异常", "flagged": "已标记", "lab flag": "实验室标记",
        "lab marked normal": "实验室标为正常",
        "not assessed": "未评估", "cervical screening": "宫颈筛查", "lab report": "检验报告", "blood test": "血液检查"
    ]

    static func term(_ source: String) -> String? {
        let key = source.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if key.hasPrefix("immunity"), key.dropFirst(8).first == ">" {
            return "免疫参考值" + source.dropFirst(8)
        }
        return terms[key]
    }

    static func both(_ source: String, enabled: Bool) -> String {
        guard enabled, let translated = term(source) else { return source }
        return source + " · " + translated
    }

    static func matches(_ name: String, _ query: String) -> Bool {
        name.localizedCaseInsensitiveContains(query) || names[name]?.localizedCaseInsensitiveContains(query) == true
    }
}

extension LabRow {
    func resultText(_ chinese: Bool) -> String {
        guard chinese, let translated = LabChinese.term(value) else { return displayValue }
        return displayValue + " · " + translated
    }
}
