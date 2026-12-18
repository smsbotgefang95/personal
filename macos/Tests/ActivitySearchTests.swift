@main
struct ActivitySearchTests {
    static func main() {
        let dishes = ActivitySearchRank("do d")
        for name in ["Do grocery shopping", "Do laundry", "Do skincare", "Annual checkup_Primary Doctor",
                     "Organize Mac docs", "See Doctor Zhu"] {
            precondition(dishes.rank(task: name, list: "Personal") == nil)
        }
        precondition(dishes.rank(task: "🧼 Do dishes", list: "Personal") == 1)
        precondition(ActivitySearchRank("d do").rank(task: "Do dishes", list: "Personal") == 1)
        precondition(ActivitySearchRank("do do").rank(task: "Do dishes", list: "Personal") == nil)
        precondition(dishes.rank(task: "Do laundry", list: "Daily") == 3)
        let search = ActivitySearchRank("eat")
        let names = ["Create a grocery list", "Create SOP_Track KPI", "Eat out",
                     "Treat a cavity", "🍔 Eat", "Eat at friend's house"]
        let results = names.compactMap { name in
            search.rank(task: name, list: "Personal").map { ($0, name) }
        }.sorted { $0.0 < $1.0 }.map { $0.1 }
        precondition(results == ["🍔 Eat", "Eat out", "Eat at friend's house"])
        precondition(ActivitySearchRank("wo bus").rank(task: "Run AI_Work", list: "On Business") == 3)
        precondition(ActivitySearchRank("cafe").rank(task: "Visit Café", list: "Personal") == 2)
        precondition(search.rank(task: "Walk", list: "Creative") == nil)
    }
}
