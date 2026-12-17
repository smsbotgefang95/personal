import Foundation

@main struct DailyTrendsTests {
    static func main() throws {
        let input = """
        [
          {"date":"undefined","sleepScore":45},{"date":null,"water":200},
          {"date":"2026-12-07","sleepScore":"82","minutesAwake":0,"nightUrination":0,"water":0,"stopWaterTime":"11:59 AM"},
          {"date":"2026-12-08","sleepScore":85,"minutesAwake":21,"nightUrination":2,"water":690,"stopWaterTime":"Sat Dec 30 1899 14:00:00 GMT-0500"},
          {"date":"2026-12-09","sleepScore":79,"minutesAwake":13,"nightUrination":3,"water":2.5,"stopWaterTime":"8:15 pm"},
          {"date":"2026-12-10","sleepScore":"","minutesAwake":99,"nightUrination":"","water":null},
          {"date":"2026-12-14","sleepScore":90,"nightUrination":1,"water":250}
        ]
        """
        let rows = try JSONDecoder().decode([TrendRow].self, from: Data(input.utf8))
        let events = [DailyEvent(date: "2026-12-08", time: "05:59", amountMl: 250),
                      DailyEvent(date: "2026-12-08", time: "06:00", amountMl: 300),
                      DailyEvent(date: "2026-12-08", time: "05:59", volumeMl: 200),
                      DailyEvent(date: "2026-12-08", time: "06:00", volumeMl: 150),
                      DailyEvent(date: "2026-12-14", time: "07:00", amountMl: 250)]
        let data = try DailyTrendsData(rows: rows.reversed(), flags: ["2026-12-09":"No"], events: events)
        let all = data.series(.website)
        precondition(all.sleep == [TrendPoint("2026-12-07", 84), TrendPoint("2026-12-14", 90)])
        precondition(all.awake == [TrendPoint("2026-12-07", 11)])
        precondition(all.meanWater == 470 && all.water.map(\.value) == [0,690,250])
        precondition(all.volumes == [TrendVolume(id:"2026-12-07", water:250, urine:200),
                                     TrendVolume(id:"2026-12-08", water:440, urine:150),
                                     TrendVolume(id:"2026-12-09", water:3),
                                     TrendVolume(id:"2026-12-14", water:250)])
        precondition(all.scoreByTrips.map(\.values) == [[82],[90],[85],[]])
        precondition(all.tripsByStop.map(\.values) == [[0],[],[2],[],[],[3]])
        precondition(all.nights.map(\.value) == [0,2,3,1] && all.nights.last?.second == 2)
        let week = data.series(.week, today: DailyDate.date("2026-12-14")!)
        precondition(week.sleep.map(\.value) == [85,90] && week.volumes.count == 3)
        precondition(week.nights.first?.second == 1)
        precondition(tryEmpty().meanScore == nil)
        do {
            _ = try DailyTrendsData(rows: rows + rows, flags: [:], events: [])
            fatalError("Duplicate dates accepted")
        } catch DailyError.invalidResponse {}
        try activityChecks()
        try moodChecks()
        print("Daily trends checks passed")
    }

    static func activityChecks() throws {
        let fixture = """
        [
          {"date":"2024-02-25","workout":"Yes","stretch":"NA","massage":"No"},
          {"date":"2024-02-26","workout":"No","badMood":"Yes","sleepOnTime":"No","water":0,"nightUrination":0},
          {"date":"2024-02-27","workout":"NA","stretch":"Yes","footbath":"NA","massage":"NA","badMood":"No","wakeOnTime":"No","water":0,"stopWaterTime":"17:00","nightUrination":0,"sleepOnTime":"No"},
          {"date":"2024-02-28"},
          {"date":"2024-02-29","workout":"Yes","stretch":"No","footbath":"NA","massage":"No","badMood":"No","wakeOnTime":"Yes","water":0,"stopWaterTime":"17:00","nightUrination":0,"sleepOnTime":"Yes","sleepScore":0,"minutesAwake":0},
          {"date":"2024-03-01","workout":"Yes"},
          {"date":"2024-03-02","workout":"NA"}
        ]
        """
        let rows = try JSONDecoder().decode([TrendRow].self, from: Data(fixture.utf8))
        let data = try DailyTrendsData(rows: rows, flags: ["2024-02-27":"No"], events: [])
        let history = CompletionHistory(rows: data.rows, today: DailyDate.date("2024-03-01")!)
        let feb = DailyDate.date("2024-02-20")!
        precondition(history.month(feb).count == 29 && history.month(feb).last == "2024-02-29")
        precondition(history.summary(month: feb) == "2 of 5 complete · 3 incomplete")
        precondition(history.elapsed.count == 5 && history.days["2024-02-28"]?.empty == true)
        precondition(history.days["2024-02-26"]?.missing.suffix(3) == ["Workout Reason", "Mood Reason", "Late Sleep Reason"])
        precondition(history.days["2024-02-27"]?.complete == true && history.days["2024-02-29"]?.complete == true)
        let habits = data.series(.website).habits
        precondition(habits.map(\.total.percent) == [75, 50, 0, 0])
        precondition(habits[0].weeks.map(\.id) == ["2024-02-19","2024-02-26"])
        precondition(habits[0].weeks.last?.count == HabitCount(yes:2, no:1))
        precondition(habits[2].weeks.isEmpty && habits[3].total.no == 2)
        let filtered = data.series(.week, today: DailyDate.date("2024-02-29")!)
        precondition(filtered.habits[0].total.percent == 67)
        print("Activity, range filters, leap month and completion rules passed")
    }

    static func moodChecks() throws {
        let fixture = """
        [
          {"date":"2026-10-01","sleepOnTime":"No","lateSleepReason":"Work","badMood":"Yes","moodReason":"First","workout":"No","workoutNotes":" Trip "},
          {"date":"2026-10-02","sleepOnTime":"No","lateSleepReason":"Work","badMood":"No","moodReason":"Stale","workout":"NA","workoutNotes":"Rest"},
          {"date":"2026-11-01","sleepOnTime":"No","badMood":"Yes","moodReason":"","workout":"No","workoutNotes":"  "},
          {"date":"2026-11-02","sleepOnTime":"No","lateSleepReason":"Work","workout":"No","workoutNotes":"Trip"},
          {"date":"2026-11-03","sleepOnTime":"Yes","lateSleepReason":"Stale","workout":"Yes","workoutNotes":"Stale","badMood":"No"},
          {"date":"2026-12-01","badMood":"No"},
          {"date":"2027-01-01"}
        ]
        """
        let rows = try JSONDecoder().decode([TrendRow].self, from: Data(fixture.utf8))
        let data = try DailyTrendsData(rows: rows.reversed(), flags: ["2026-10-02":"No"], events: [])
        let series = data.series(.website)
        precondition(series.mood.summary == "2 of 7 · 29%")
        precondition(series.mood.answers == HabitCount(yes: 2, no: 3))
        precondition(series.mood.notes.entries.map(\.reason) == ["First"])
        precondition(series.mood.periods.map(\.count.yes) == [1,1,0])
        precondition(series.lateNights.groups.map(\.id) == ["Work", "No reason noted"])
        precondition(series.lateNights.groups.map(\.percent) == [67,33])
        precondition(series.lateNights.groups.first?.dates == ["2026-10-01","2026-11-02"])
        precondition(series.skippedWorkouts.groups.map(\.id) == ["Trip","No reason noted"])
        precondition(series.skippedWorkouts.groups.first?.dates == ["2026-10-01","2026-11-02"])
        let month = data.series(.month, today: DailyDate.date("2026-11-03")!)
        precondition(month.mood.summary == "1 of 2 · 50%" && month.mood.interval == .week)
        precondition(month.skippedWorkouts.groups.map(\.id) == ["No reason noted","Trip"])
        precondition(month.mood.notes.entries.isEmpty)
        let week = data.series(.week, today: DailyDate.date("2026-12-02")!)
        precondition(week.mood.summary == "0 of 1 · 0%" && week.mood.interval == .day)
        precondition(week.lateNights.entries.isEmpty && week.skippedWorkouts.entries.isEmpty)
        precondition(tryEmpty().mood.periods.isEmpty)
        print("Mood denominators, notes, ranges, reason ranks, dates and missing responses passed")
    }

    static func tryEmpty() -> TrendSeries {
        try! DailyTrendsData(rows: [], flags: [:], events: []).series(.month)
    }
}
