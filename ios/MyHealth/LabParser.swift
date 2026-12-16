import Foundation

/// Extract complete table rows or explicitly labeled portal cards. A reference
/// interval is never evidence of the patient's result.
enum LabParser {
    private static func nameKey(_ name: String) -> String {
        name.lowercased().filter { $0.isLetter || $0.isNumber }
    }

    private enum UrineTest: String {
        case acidity = "Urine pH"
        case esterase = "WBC esterase (urine)"
        case ketones = "Ketones (urine)"
    }

    private static let aliases: [String: String] = {
        var names: [String: String] = [:]
        func add(_ canonical: String, _ alternatives: String...) {
            for name in [canonical] + alternatives { names[nameKey(name)] = canonical }
        }

        add("HbA1c", "Hemoglobin A1c", "Hemoglobin A1c (HbA1c)", "Hemoglobin A1c (Hgb A1c)",
            "Hgb A1c", "A1c", "Glycated hemoglobin")
        add("Hepatitis B surface antibody, quantitative", "Hepatitis B Surf Ab Quant", "Hep B Surface Ab Quant")
        add("Glucose", "Glucose, serum", "Glucose, blood", "Glucose, plasma")
        add("Fasting glucose", "Glucose fasting", "Fasting blood glucose", "Fasting plasma glucose", "FBS")
        add("Estimated average glucose", "eAG", "Average estimated glucose", "Est. Avg. Glucose")
        add("Total cholesterol", "Cholesterol, total", "Cholesterol", "Cholesterol, serum")
        add("Triglycerides", "Triglyceride", "Triglycerides, serum", "Trig")
        add("HDL cholesterol", "HDL", "HDL-C", "HDL Chol", "Cholesterol HDL")
        add("Non-HDL cholesterol", "Non HDL", "Non-HDL-C", "Non HDL Chol", "Cholesterol non HDL")
        add("LDL cholesterol", "LDL", "LDL-C", "LDL Chol", "Cholesterol LDL")
        add("LDL cholesterol (calculated)", "LDL Chol Calc (NIH)", "LDL Cholesterol Calc", "LDL Calc",
            "LDL Chol Calc", "LDL Calculated", "Calculated LDL", "LDL-C (calc)", "LDL-C Calculated",
            "LDL Cholesterol Calc (NIH)", "LDL Cholesterol, Calculated NIH")
        add("LDL cholesterol (direct)", "LDL direct", "Direct LDL", "LDL Chol Direct",
            "LDL-C Direct", "Direct LDL cholesterol", "LDL D")
        add("VLDL cholesterol", "VLDL", "VLDL-C")
        add("VLDL cholesterol (calculated)", "VLDL Cholesterol Cal", "VLDL Cholesterol Calc", "VLDL Calc")
        add("Total cholesterol/HDL ratio", "Chol/HDLC Ratio", "Chol/HDL Ratio", "Cholesterol/HDL Ratio",
            "T. Chol/HDL Ratio", "Chol/HDL", "Total Chol/HDL Ratio", "Cholesterol, Total/HDL Ratio",
            "Total cholesterol/HDL", "Cholesterol/HDL", "Cholesterol/HDLC Ratio", "Chol/HDLC")
        add("LDL/HDL ratio", "LDL/HDL", "LDL-C/HDL-C Ratio", "LDL-C/HDL ratio", "LDL cholesterol/HDL ratio")
        add("Apolipoprotein B", "ApoB")
        add("Lipoprotein (a)", "Lp(a)")

        add("BUN", "Urea nitrogen (BUN)", "Urea nitrogen", "Blood urea nitrogen")
        add("Creatinine", "Creatinine, serum", "Creatinine, blood", "Creatinine, ser")
        add("BUN/creatinine ratio", "BUN/Creat ratio", "BUN/Cr ratio")
        add("eGFR", "eGFR (CKD-EPI)", "eGFR CKD-EPI 2021", "eGFR (2021 CKD-EPI)", "Estimated GFR")
        add("Sodium", "Sodium, serum")
        add("Potassium", "Potassium, serum")
        add("Chloride", "Chloride, serum")
        add("Carbon dioxide", "Carbon dioxide, total", "CO2", "CO2, total", "Bicarbonate")
        add("Calcium", "Calcium, serum")
        add("Total protein", "Protein, total", "Protein, total, serum")
        add("Albumin", "Albumin, serum")
        add("Globulin", "Globulin, total")
        add("Albumin/globulin ratio", "A/G ratio")
        add("Total bilirubin", "Bilirubin, total")
        add("Direct bilirubin", "Bilirubin, direct")
        add("Alkaline phosphatase", "Alkaline Phos", "Alk Phos", "ALP")
        add("AST", "AST (SGOT)", "SGOT")
        add("ALT", "ALT (SGPT)", "SGPT")
        add("GGT", "Gamma GT")
        add("Uric acid", "Uric acid, serum")
        add("Magnesium")
        add("Phosphorus")
        add("TSH", "TSH, 3rd generation")
        add("Free T4", "T4, free", "T4, free (direct)", "Thyroxine (T4) free, direct")
        add("Vitamin D, 25-hydroxy", "Vitamin D, 25-OH, total", "25-Hydroxy Vitamin D", "Vitamin D 25OH")
        add("Vitamin B12", "B12")
        add("Ferritin")
        add("Iron", "Iron, total")

        add(UrineTest.acidity.rawValue, "pH", "pH, urine", "pH, UA", "UA pH")
        add(UrineTest.esterase.rawValue, "WBC Esterase", "WBC Esterase, UA", "Urine WBC Esterase",
            "Leukocyte esterase", "Urine leukocyte esterase", "Leukocyte esterase, urine",
            "Leukocyte esterase, UA", "UA leukocyte esterase")
        add(UrineTest.ketones.rawValue, "Ketones", "Urine ketones", "Ketones, UA", "UA ketones")
        add("WBC", "White blood cell count", "WBC count", "White blood cells")
        add("RBC", "Red blood cell count", "RBC count", "Red blood cells")
        add("Hemoglobin", "Hgb", "Hb")
        add("Hematocrit", "HCT")
        add("MCV")
        add("MCH")
        add("MCHC")
        add("RDW", "RDW-CV")
        add("Platelets", "Platelet count", "PLT")
        add("MPV", "Mean platelet volume")
        add("Neutrophils", "Neutrophils %")
        add("Lymphocytes", "Lymphs")
        add("Monocytes")
        add("Eosinophils", "Eos")
        add("Basophils", "Basos", "Baso")
        add("Immature granulocytes", "Immature Grans")
        for cell in ["Neutrophils", "Lymphocytes", "Monocytes", "Eosinophils", "Basophils", "Immature granulocytes"] {
            add("Absolute " + cell.lowercased(), cell + " (absolute)", cell + " Abs")
        }
        add("Absolute lymphocytes", "Lymphs (absolute)")
        add("Absolute eosinophils", "Eos (absolute)")
        add("Absolute basophils", "Baso (absolute)", "Basos (absolute)")
        add("Absolute immature granulocytes", "Immature Grans (Abs)")
        return names
    }()

    static func canonicalName(_ name: String) -> String {
        let label = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return recognizedName(label) ?? label
    }

    // Labcorp prints its performing-site code either beside the analyte or in
    // a separate column at the far right. Never discard a general numeric token.
    private static let siteCode = #"(?:0[1-9]|\(0[1-9]\)|\[0[1-9]\]|⁰[¹²³⁴⁵⁶⁷⁸⁹])"#
    private static let nameSite = regex(#"(?<=[\p{L}\p{N}\s)])"# + siteCode + "$")
    private static let terminalSite = regex("^" + siteCode + "$")

    private static func recognizedName(_ label: String) -> String? {
        // Never discard a comparator as punctuation in a label. Look for an
        // attached or separated site marker *before* folding punctuation so
        // a decimal value such as 0.1 or <0.2 cannot become a marker.
        guard !label.contains(where: { "<>≤≥↑↓▲▼".contains($0) }) else { return nil }
        if let name = aliases[nameKey(label)] { return name }
        guard let marker = nameSite.firstMatch(in: label, range: NSRange(label.startIndex..., in: label)),
              let range = Range(marker.range, in: label) else { return nil }
        return aliases[nameKey(String(label[..<range.lowerBound]))]
    }

    /// Keep case-sensitive prefixes and scales intact. In particular, mg, µg,
    /// mIU and µIU must remain separate even if the analyte name is identical.
    static func unitKey(_ unit: String) -> String {
        let text = unit.filter { !$0.isWhitespace }
            .replacingOccurrences(of: "μ", with: "u").replacingOccurrences(of: "µ", with: "u")
            .replacingOccurrences(of: "¹²", with: "^12").replacingOccurrences(of: "²", with: "^2")
            .replacingOccurrences(of: "³", with: "^3")
            .replacingOccurrences(of: "⁶", with: "^6").replacingOccurrences(of: "⁹", with: "^9")
            .replacingOccurrences(of: "×", with: "x")
        let key = text.replacingOccurrences(of: #"(^|/)([dmunpfc]?)l(?=$|/)"#, with: "$1$2L",
                                            options: .regularExpression)
        switch key {
        case "x10E3/uL", "x10^3/uL", "Thousand/uL", "thousand/uL", "K/uL": return "10^3/uL"
        case "x10E6/uL", "x10^6/uL", "Million/uL", "million/uL", "M/uL": return "10^6/uL"
        case "x10^9/L": return "10^9/L"
        case "x10^12/L": return "10^12/L"
        case "mcg/dL": return "ug/dL"
        case "mcg/mL": return "ug/mL"
        case "mL/min/1.73m2": return "mL/min/1.73m^2"
        case "unitless", "Unitless": return "Unitless"
        default: return key
        }
    }

    // Only decimal results. A comma could mean a thousands separator or a
    // decimal separator. Leave ambiguous values, fractions and exponents out.
    private static let number = #"[+\-−]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)"#
    private static let comparator = #"(?:[<>]=?|[≤≥])"#
    private static let result = #"(?:"# + comparator + #"\s*)?"# + number
    private static let decimal = regex(#"^(?:"# + comparator + #"\s*)?("# + number + #")$"#)

    static func numericValue(_ value: String) -> Double? {
        let text = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard text.utf8.count <= 48,
              let match = decimal.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
              let range = Range(match.range(at: 1), in: text),
              let number = Double(text[range].replacingOccurrences(of: "−", with: "-")),
              number.isFinite else { return nil }
        return number
    }

    private static func regex(_ pattern: String) -> NSRegularExpression {
        // All patterns are constants. Report text is never interpolated into one.
        try! NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
    }

    private static let valueField = regex("^" + result + #"(?![0-9.,/:\-])"#)
    // Keep the reported marker intact, including matched brackets. A lower-case
    // 'l' next to a digit is ambiguous in scanned reports. Never turn it into L.
    private static let flag = #"(?:High(?: Panic)?|Low(?: Panic)?|Critical (?:High|Low)|Abnormal|(?-i:HH?|LL?|AH|AL|AB?)|↑↑?|↓↓?|▲|▼|\*{1,2})"#
    private static let markedFlag = #"(?:\(\s*"# + flag + #"\s*\)|\[\s*"# + flag + #"\s*\]|"# + flag + ")"
    private static let prefixFlag = regex("^" + markedFlag + #"(?=\s|[<>≤≥0-9.])"#)
    private static let flagField = regex("^" + markedFlag + #"(?=\s|$|[%<>≤≥])"#)
    private static let fieldEnd = #"(?=\s|$|[\(\[↑↓▲▼*]|(?-i:HH?|LL?)\b)"#
    private static let priorDate = #"(?:[0-9]{1,2}/[0-9]{1,2}/(?:[0-9]{2}){1,2}|[0-9]{4}-[0-9]{2}-[0-9]{2})(?=\s|$)"#
    private static let previousField = regex("^" + result + #"\*?\s+"# + priorDate)
    private static let immunityLabel = regex(#"^Immunity(?=\s*[<>])"#)
    private static let previousHeading = regex(#"\bprevious\b"#)
    private static let marker = regex(#"^\(calc(?:ulated)?\)(?=\s|$)"#)
    private static let refHeading = regex(#"^(?:ref(?:erence|\.)?(?: (?:range|interval))?|normal range|range)\s+"#)
    private static let numericRef = "(?:" + number + #"\s*(?:[-–—−]|to)\s*"# + number
        + #"|(?:[<>]\s*(?:or\s*)?=|"# + comparator + #")\s*"# + number + ")"
    private static let refField = regex("^(?:" + numericRef + #"|\(\s*"# + numericRef
        + #"\s*\)|not estab\.?)"# + fieldEnd)
    private static let unitField = regex(#"^(?:%|ratio|fL|pg|mL\s*/\s*min\s*/\s*1\.73(?:\s*m\^?[²2])?"#
        + #"|(?:[munpµμ]?(?:g|mol|eq|IU|U)|mcg|cells|[KM]|thousand|million|[x×]?\s*10(?:E|\^|\*\*)?(?:12|¹²|[369³⁶⁹]))"#
        + #"\s*/\s*(?:[dmuµμ]?L|mol|g))"# + fieldEnd)

    /// Read only the next field. Skipping ahead could turn a prior measurement,
    /// footnote, or reference limit into the current result.
    private struct Fields {
        var text: String

        mutating func take(_ pattern: NSRegularExpression) -> String? {
            guard let match = pattern.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
                  let range = Range(match.range, in: text) else { return nil }
            let field = String(text[range])
            text = String(text[range.upperBound...]).trimmingCharacters(in: .whitespaces)
            return field
        }
    }

    // Labcorp's cervical screening report is a two-column narrative, not a
    // chemistry table. Match only the results section. Orders, reflex criteria
    // and explanatory footnotes can also contain the assay names and numbers.
    static func isScreening(_ text: String) -> Bool {
        text.range(of: #"(?im)^\s*INTERPRETATION\s+HPV\s+RESULTS\s*$"#, options: .regularExpression) != nil
    }

    private static func screeningRows(_ pageText: String, page: Int) -> [LabRow] {
        guard let heading = pageText.range(of: #"(?im)^\s*INTERPRETATION\s+HPV\s+RESULTS\s*$"#, options: .regularExpression) else { return [] }
        let lines = pageText[heading.upperBound...].split(whereSeparator: \.isNewline)
            .prefix(32).map { $0.split(whereSeparator: \.isWhitespace).joined(separator: " ") }
            .prefix { !$0.lowercased().hasPrefix("[a]") && !$0.lowercased().hasPrefix("previous result") }
        var rows: [LabRow] = []
        let pap = "Negative for intraepithelial lesion or malignancy"
        let labels = ["HPV Aptima", "HPV Genotype 16", "HPV Genotype 18,45"]
        for index in lines.indices {
            let line = lines[index]
            let next = lines.indices.contains(index + 1) ? lines[index + 1] : ""
            if let match = line.range(of: #"(?i)^(?:NILM?\s+)?negative for intraepithelial lesion or malignancy\.?(?=\s|$)"#, options: .regularExpression) {
                var result = LabRow(name: "Pap cytology", value: pap, unit: "Unitless", page: page,
                                    evidence: String(line[match]))
                if lines.contains(where: { $0.lowercased().hasPrefix("specimen adequacy") }),
                   let adequacy = lines.first(where: { $0.lowercased().hasPrefix("satisfactory for evaluation.") }) {
                    result.specimenNote = "Satisfactory for evaluation."
                    if adequacy.lowercased().contains("endocervical and/or squamous metaplastic cells (endocervical"),
                       lines.contains(where: { $0.lowercased().hasPrefix("component) are present.") }) {
                        result.specimenNote = "Satisfactory for evaluation. Endocervical and/or squamous metaplastic cells (endocervical component) are present."
                    }
                }
                rows.append(result)
            }
            // The left column and the Aptima heading can share one baseline.
            // Accept only an exact result on the same or immediately next line.
            let normalized = line.replacingOccurrences(of: #"(?i)(?<=18),\s+45"#, with: ",45", options: .regularExpression)
            guard let label = labels.first(where: { normalized.range(of: $0, options: .caseInsensitive) != nil }),
                  let range = normalized.range(of: label, options: .caseInsensitive) else { continue }
            let prefix = normalized[..<range.lowerBound].trimmingCharacters(in: .whitespaces)
            guard prefix.isEmpty || prefix == "A" || prefix == "+" ||
                    (label == "HPV Aptima" && prefix.lowercased().contains("negative for intraepithelial lesion or malignancy")) else { continue }
            func withoutNotes(_ text: String) -> String {
                text.replacingOccurrences(of: #"(?i)(?:\s*(?:\[[a-z]\],?|\(0\d\)))+\s*$"#,
                                          with: "", options: .regularExpression).trimmingCharacters(in: .whitespaces)
            }
            let tail = withoutNotes(String(normalized[range.upperBound...]))
            let token = tail.isEmpty ? withoutNotes(next) : tail
            guard ["positive", "negative"].contains(token.lowercased()) else { continue }
            rows.append(LabRow(name: label, value: token.capitalized, unit: "Unitless", page: page,
                               evidence: String(normalized[range.lowerBound...]) + (tail.isEmpty ? "\n" + next : "")))
        }
        return rows
    }


    static func rows(in pages: [String]) -> [LabRow] {
        var output: [LabRow] = []
        for (index, page) in pages.enumerated() {
            if isScreening(page) {
                output += screeningRows(page, page: index + 1)
                continue
            }
            // Keep blank and oversized lines as boundaries between cards.
            let lines = page.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline).map {
                $0.utf8.count <= 512 ? $0.trimmingCharacters(in: .whitespaces) : ""
            }
            var previousColumn = false
            var inUrine = false
            for position in lines.indices where !lines[position].isEmpty {
                let line = lines[position]
                if previousHeading.firstMatch(in: line, range: NSRange(line.startIndex..., in: line)) != nil {
                    previousColumn = true
                }
                let heading = nameKey(line)
                if heading.hasPrefix("urinalysis") || heading.hasPrefix("urinegross") {
                    inUrine = true
                } else if heading.contains("panel") || heading.hasPrefix("cbc") || heading.hasPrefix("hemoglobina1c") {
                    inUrine = false
                }
                if inUrine, let row = urinePanelRow(line, page: index + 1) {
                    output.append(row)
                    continue
                }
                if let row = parse(line, page: index + 1, previousColumn: previousColumn)
                    ?? portalCard(lines[position...], page: index + 1) {
                    output.append(row)
                }
            }
        }
        return output
    }

    private static let portalHeading = regex(#"(?<!\S)(?:view trends|current result|result|value|units?|normal value|normal range|standard range|ref(?:erence|\.)? (?:range|interval))(?=\s|$)"#)
    private static let trendsHeading = regex(#"^view trends\s+"#)
    private static let resultHeading = regex(#"^(?:current result|result|value)\s+"#)
    private static let unitHeading = regex(#"^units?\s+"#)
    private static let otherRangeHeading = regex(#"^(?:normal value|standard range)\s+"#)

    /// A card must start with a known test and have an explicit Value/Result
    /// field. Only its contiguous fields on the same page are admissible.
    private static func portalCard(_ lines: ArraySlice<String>, page: Int) -> LabRow? {
        func normalized(_ line: String) -> String {
            line.split { $0.isWhitespace || $0 == ":" || $0 == "|" }.joined(separator: " ")
        }
        guard let first = lines.first else { return nil }
        let header = normalized(first)
        let match = portalHeading.firstMatch(in: header, range: NSRange(header.startIndex..., in: header))
        let boundary = match.flatMap { Range($0.range, in: header)?.lowerBound } ?? header.endIndex
        guard let name = recognizedName(String(header[..<boundary]).trimmingCharacters(in: .whitespaces)),
              UrineTest(rawValue: name) == nil else {
            return nil
        }
        var text = String(header[boundary...])
        var evidence = first
        for line in lines.dropFirst().prefix(7) {
            let part = normalized(line)
            guard !part.isEmpty else { break }
            var probe = Fields(text: part)
            let captioned = portalHeading.firstMatch(in: part, options: .anchored,
                                                    range: NSRange(part.startIndex..., in: part)) != nil
            guard captioned || (!text.isEmpty && (probe.take(valueField) != nil || probe.take(unitField) != nil
                || probe.take(refField) != nil || probe.take(flagField) != nil)) else { break }
            text += (text.isEmpty ? "" : " ") + part
            evidence += "\n" + line
            guard evidence.utf8.count <= 512 else { return nil }
        }

        var fields = Fields(text: text)
        var reference: String?
        var rangeUnit: String?
        func readRange() -> Bool {
            guard fields.take(refHeading) != nil || fields.take(otherRangeHeading) != nil else { return true }
            guard reference == nil, let printed = fields.take(refField) else { return false }
            reference = printed
            rangeUnit = fields.take(unitField)
            return true
        }

        _ = fields.take(trendsHeading)
        guard readRange(), fields.take(resultHeading) != nil else { return nil }
        var flag = fields.take(prefixFlag)
        guard let value = fields.take(valueField), numericValue(value) != nil else { return nil }
        flag = flag ?? fields.take(flagField)
        let explicitUnit = fields.take(unitHeading)
        let resultUnit = fields.take(unitField)
        flag = flag ?? fields.take(flagField)
        guard readRange(), fields.text.isEmpty, explicitUnit == nil || resultUnit != nil,
              let unit = resultUnit ?? rangeUnit else { return nil }
        if let rangeUnit, unitKey(unit) != unitKey(rangeUnit) { return nil }
        return LabRow(name: name, value: value, unit: unit, reference: reference ?? "",
                      flag: flag ?? "", page: page, evidence: evidence)
    }

    private static func parse(_ source: String, page: Int, previousColumn: Bool) -> LabRow? {
        let triangle = source.first.map { "▲△▴▵▼▽".contains($0) } ?? false
        let tokens = source.dropFirst(triangle ? 1 : 0).split { $0.isWhitespace || $0 == "|" || $0 == ":" }
        guard tokens.count >= 2, tokens.first?.first?.isLetter == true || tokens.first == "25-Hydroxy" else { return nil }
        // Recognize the longest exact label, including tests containing digits.
        for count in (1...min(10, tokens.count - 1)).reversed() {
            let last = tokens[count - 1]
            guard last.contains(where: { $0.isLetter || $0.isNumber }) else { continue }
            let label = tokens.prefix(count).joined(separator: " ")
            // Vision can read a tiny raised site code as °1 or °s. Restrict
            // this repair to known test names with a complete printed result.
            let singleRaisedDigit = label.hasSuffix("¹") && !label.hasSuffix("⁰¹")
            let raisedSite = label.hasSuffix("°1") || label.hasSuffix("°s")
            let test = raisedSite || singleRaisedDigit
                ? String(label.dropLast(singleRaisedDigit ? 1 : 2)).trimmingCharacters(in: .whitespaces) : label
            guard let name = recognizedName(test) else { continue }
            var fields = Fields(text: tokens.dropFirst(count).joined(separator: " "))
            if let urine = UrineTest(rawValue: name) {
                return urineRow(fields, test: urine, source: source, page: page, previousColumn: previousColumn)
            }
            guard !triangle, !singleRaisedDigit else { continue }
            let row = readFields(&fields, name: name, source: source, page: page)
            return raisedSite && row?.unit == "Unitless" ? nil : row
        }
        return nil
    }

    // These labels are meaningful only inside the urine panel. In particular,
    // blood glucose, WBC and RBC must never share a series with urine results.
    private static let urineNames = [
        "specificgravity": "Specific gravity", "urinecolor": "Color", "color": "Color",
        "appearance": "Appearance", "protein": "Protein", "glucose": "Glucose",
        "occultblood": "Occult blood", "bilirubin": "Bilirubin",
        "urobilinogensemiqn": "Urobilinogen, semi-quantitative", "nitriteurine": "Nitrite",
        "nitrite": "Nitrite", "wbc": "WBC", "rbc": "RBC",
        "epithelialcellsnonrenal": "Epithelial cells (non-renal)", "casts": "Casts", "bacteria": "Bacteria"
    ]
    private static let urineField = regex(#"^(?:none seen|slightly cloudy|pale yellow|dark yellow|light yellow|yellow|straw|orange|amber|red|brown|colorless|clear|cloudy|turbid|hazy|few|rare|moderate|many|present|negative|positive|trace|[1-4]\s*\+|\d+\s*[-–]\s*\d+|[<>]?\d+(?:\.\d+)?)(?=\s|$)"#)
    private static let urineUnit = regex(#"^(?:/(?:hpf|lpf)|mg/dL|mmol/L|EU/dL)(?=\s|$)"#)
    private static let urineReference = regex(#"^(?:negative/trace|none seen/few)(?=\s|$)"#)
    private static func urinePanelRow(_ source: String, page: Int) -> LabRow? {
        let tokens = source.split(whereSeparator: \.isWhitespace)
        guard tokens.count >= 2 else { return nil }
        for n in (1...min(6, tokens.count - 1)).reversed() {
            let label = tokens.prefix(n).joined(separator: " ")
            let base = nameSite.stringByReplacingMatches(in: label, range: NSRange(label.startIndex..., in: label), withTemplate: "")
            guard let name = urineNames[nameKey(base)] else { continue }
            var fields = Fields(text: tokens.dropFirst(n).joined(separator: " "))
            guard let value = fields.take(urineField) else { return nil }
            let marker = fields.take(flagField) ?? ""
            var previous = fields
            if previous.take(urineField) != nil {
                _ = previous.take(flagField)
                if previous.take(previousDate) != nil { fields = previous }
            }
            let unit = fields.take(urineUnit) ?? "Unitless"
            guard let reference = fields.take(urineReference) ?? fields.take(refField) ?? fields.take(urineField),
                  fields.text.isEmpty else { return nil }
            return LabRow(name: name + " (urine)", value: value, unit: unit,
                          reference: reference, flag: marker, page: page, evidence: source)
        }
        return nil
    }

    private static let urinePHValue = regex(#"^(?:0|[1-9][0-9]?)(?:\.[0-9]+)?"# + fieldEnd)
    private static let stripValue = regex(#"^(?:[1-4]\s*\+|negative|trace)"# + fieldEnd)
    private static let negativeReference = regex(#"^negative(?=\s|$)"#)
    private static let previousDate = regex("^" + priorDate)
    private static let printedUnitless = regex(#"^unitless(?=\s|$)"#)
    private static let ketoneUnit = regex(#"^(?:mg/dL|mmol/L)(?=\s|$)"#)
    private static let esteraseUnit = regex(#"^(?:Leu|Leukocytes)/[uμµ]L(?=\s|$)"#)

    /// Labcorp prints current result and flag first, then optionally a previous
    /// result and date. A cropped report can stop anywhere between columns.
    private static func urineRow(_ input: Fields, test: UrineTest, source: String,
                                 page: Int, previousColumn: Bool) -> LabRow? {
        var fields = input
        _ = fields.take(resultHeading)
        let valuePattern = test == .acidity ? urinePHValue : stripValue
        guard let printedValue = fields.take(valuePattern) else { return nil }
        let value = printedValue.replacingOccurrences(of: " ", with: "")
        let currentFlag = fields.take(flagField) ?? ""

        func finish(_ remainder: Fields, prior: Bool) -> LabRow? {
            var tail = remainder
            var explicitUnit = tail.take(printedUnitless)
            if explicitUnit == nil && test == .ketones { explicitUnit = tail.take(ketoneUnit) }
            if explicitUnit == nil && test == .esterase { explicitUnit = tail.take(esteraseUnit) }
            let heading = tail.take(refHeading) ?? tail.take(otherRangeHeading)
            var reference = tail.take(test == .acidity ? refField : negativeReference)
            if heading != nil && reference == nil { return nil }
            _ = tail.take(terminalSite)
            guard tail.text.isEmpty else { return nil }
            // With a Previous column, a lone undated Negative could be the
            // prior result. Keep it in the evidence without inventing a range.
            if previousColumn && !prior && heading == nil && test != .acidity { reference = nil }
            return LabRow(name: test.rawValue, value: value, unit: explicitUnit ?? "Unitless",
                          reference: reference ?? "", flag: currentFlag, page: page, evidence: source)
        }

        if let row = finish(fields, prior: false) { return row }
        guard fields.take(valuePattern) != nil else { return nil }
        let priorFlag = fields.take(flagField)
        let date = fields.take(previousDate)
        guard let row = finish(fields, prior: true),
              previousColumn || !currentFlag.isEmpty || priorFlag != nil || date != nil || !row.reference.isEmpty
        else { return nil }
        return row
    }

    private static func readFields(_ fields: inout Fields, name: String, source: String, page: Int) -> LabRow? {
        var printedFlag = fields.take(prefixFlag)
        guard let value = fields.take(valueField), numericValue(value) != nil else { return nil }
        printedFlag = printedFlag ?? fields.take(flagField)
        _ = fields.take(previousField)
        let firstUnit = fields.take(unitField)
        let calc = fields.take(marker)
        // Tables put flags in different columns. Consume at most one, so a
        // conflicting second flag or any other unrecognized text rejects the row.
        if firstUnit != nil { printedFlag = printedFlag ?? fields.take(flagField) }
        let heading = fields.take(refHeading)
        let immunity = name == "Hepatitis B surface antibody, quantitative" ? fields.take(immunityLabel) : nil
        let reference = fields.take(refField).map { (immunity ?? "") + $0 }
        if immunity != nil && reference == nil { return nil }
        if heading != nil && reference == nil { return nil }
        if reference != nil { printedFlag = printedFlag ?? fields.take(flagField) }
        let unit = firstUnit ?? fields.take(unitField)
        let calculated = calc != nil || fields.take(marker) != nil
        let finalFlag = printedFlag ?? fields.take(flagField)
        // Only recognize a final site column after both printed fields were
        // consumed. An unlabeled second result stays ambiguous.
        if unit != nil && reference != nil { _ = fields.take(terminalSite) }

        guard fields.text.isEmpty, unit != nil || name.hasSuffix("ratio"),
              !(calculated && name == "LDL cholesterol (direct)") else { return nil }
        let label = calculated && ["LDL cholesterol", "VLDL cholesterol"].contains(name)
            ? name + " (calculated)" : name
        return LabRow(name: label, value: value, unit: unit ?? "Unitless", reference: reference ?? "",
                      flag: finalFlag ?? "", page: page, evidence: source)
    }

    private static let datePattern = #"[0-9]{4}-[0-9]{1,2}-[0-9]{1,2}|[0-9]{1,2}/[0-9]{1,2}/[0-9]{4}"#
        + #"|[a-z]{3,9}\s+[0-9]{1,2},?\s+[0-9]{4}"#
    private static let collection = regex(#"\b(?:date\s+(?:of\s+collection|collected)|collection\s+date|collected)"#
        + #"(?:\s*(?:/|&|and)\s*time)?\s*:?\s*(?:on\s+)?("# + datePattern + #")(?![0-9])"#)
    private static let dateList = regex(#"^\s*(?:,|;|and|or|to|[-–—])\s*(?:"# + datePattern + #")"#)

    /// Use only explicitly labeled dates. US-style reports print month/day/year.
    /// Multiple conflicting dates require user review rather than guessing a page.
    static func collectionDate(in pages: [String]) -> Date? {
        var found: Date?
        let calendar = Calendar(identifier: .gregorian)
        let months = ["january", "february", "march", "april", "may", "june",
                      "july", "august", "september", "october", "november", "december"]
        for page in pages {
            for line in page.split(whereSeparator: \.isNewline) where line.utf8.count <= 512 {
                let text = String(line)
                for match in collection.matches(in: text, range: NSRange(text.startIndex..., in: text)) {
                    guard let range = Range(match.range(at: 1), in: text) else { return nil }
                    var tail = Fields(text: String(text[range.upperBound...]))
                    guard tail.take(dateList) == nil else { return nil }
                    let tokens = text[range].split { !$0.isLetter && !$0.isNumber }
                    guard tokens.count == 3 else { return nil }
                    let parts: DateComponents
                    if tokens[0].count == 4 && tokens[0].first?.isNumber == true {
                        parts = DateComponents(year: Int(tokens[0]), month: Int(tokens[1]), day: Int(tokens[2]))
                    } else {
                        let token = tokens[0].lowercased()
                        let month = Int(token) ?? months.firstIndex { $0 == token || $0.prefix(3) == token }.map { $0 + 1 }
                        guard let month else { return nil }
                        parts = DateComponents(year: Int(tokens[2]), month: month, day: Int(tokens[1]))
                    }
                    guard parts.isValidDate(in: calendar), let date = calendar.date(from: parts),
                          found == nil || found == date else { return nil }
                    found = date
                }
            }
        }
        return found
    }
}
