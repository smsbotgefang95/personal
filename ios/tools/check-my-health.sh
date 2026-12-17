#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
plutil -lint ios/MyHealth.xcodeproj/project.pbxproj ios/MyHealth/MyHealth.entitlements
work="$(mktemp -d "${TMPDIR:-/tmp}/my-health-check.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
for test in HealthData HealthProfile HealthArchive LabParser LabData LabAssessment; do
    swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
        ios/MyHealth/{HealthData,HealthProfile,HealthArchive,LabData,LabParser,LabChinese,LabAssessment,LabExtraction}.swift "ios/Tests/$test"Tests.swift -o "$work/$test"
    "$work/$test"
done

swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    ios/MyHealth/{LabDocument,LabData,LabParser,LabChinese,LabAssessment,LabExtraction}.swift ios/Tests/LabDocumentTests.swift -o "$work/LabDocument"
"$work/LabDocument"

daily=(ios/MyHealth/{DailyActivity,DailyMood,DailyTrendsData,DailyService,DailyStorage,DailyData,DailyLocal,DailyStore}.swift)
for test in DailyService DailyStore DailyTrends DailyLocal; do
    swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
        "${daily[@]}" ios/MyHealth/HealthData.swift "ios/Tests/$test"Tests.swift -o "$work/$test"
    "$work/$test"
done

swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    "${daily[@]}" ios/MyHealth/{HealthData,HealthProfile,HealthArchive,LabData,LabParser,LabChinese,LabAssessment,LabExtraction,HealthModel,SampleData}.swift \
    ios/Tests/HealthModelTests.swift -o "$work/HealthModel"
"$work/HealthModel"

swiftc -swift-version 5 -target "$(uname -m)-apple-macosx14.0" -module-cache-path "$work/cache" \
    "${daily[@]}" ios/MyHealth/{HealthData,HealthProfile,HealthArchive,LabData,LabParser,LabChinese,LabAssessment,LabExtraction,HealthBackup}.swift \
    ios/Tests/HealthBackupTests.swift -o "$work/HealthBackup"
"$work/HealthBackup"

if [[ "${1:-}" == "--models-only" ]]; then exit 0; fi
project=(-jobs 1 -project ios/MyHealth.xcodeproj -scheme MyHealth -configuration Debug -derivedDataPath "$work/build")
if [[ "${1:-}" == "--ui" ]]; then
    xcodebuild -quiet "${project[@]}" -destination "platform=iOS Simulator,id=$2" -parallel-testing-enabled NO test
else
    xcodebuild -quiet "${project[@]}" -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
fi
bundle="$work/build/Build/Products/Debug-iphonesimulator/MyHealth.app"
test -x "$bundle/MyHealth"
test -s "$bundle/Assets.car"
plutil -extract NSHealthShareUsageDescription raw "$bundle/Info.plist" >/dev/null
plutil -extract NSFaceIDUsageDescription raw "$bundle/Info.plist" >/dev/null
echo "My Health app checks passed"
