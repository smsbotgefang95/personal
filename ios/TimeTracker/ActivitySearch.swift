extension TrackerStore {
    func rankedSearch(_ query: String) -> [TrackerTask] {
        Self.rankActivities(search(query), query: query)
    }

    static func rankActivities(_ candidates: [TrackerTask], query: String) -> [TrackerTask] {
        let search = ActivitySearchRank(query)
        let ranked = candidates.compactMap { task in
            search.rank(task: task.taskName, list: task.listName).map { ($0, task) }
        }
        return ranked.sorted { $0.0 < $1.0 }.map { $0.1 }
    }
}
