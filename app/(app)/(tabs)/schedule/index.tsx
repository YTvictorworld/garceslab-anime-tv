import { MobileScheduleScreen } from "@/components/features/schedule/mobile-schedule-screen"
import { TVScheduleScreen } from "@/features/schedule"
import { Platform } from "react-native"

/** The Schedule tab: the TV's own, remote-friendly screen (@/features/schedule), or the phone's. */
export default function ScheduleScreen() {
    // Garceslab Anime: the TV has its own, remote-friendly schedule.
    if (Platform.isTV) return <TVScheduleScreen />
    return <MobileScheduleScreen />
}
