import SwiftUI
import WidgetKit

@main
struct TimeTrackerWidgets: WidgetBundle {
    var body: some Widget {
        QuickTimerWidget()
        TimerLiveActivity()
    }
}
