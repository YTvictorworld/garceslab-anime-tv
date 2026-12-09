import { useTVFocus } from "@/components/tv/tv-focus"
import { TV, tvSize } from "@/components/tv/tv-scale"
import {
    AUTOMATIC_TIME_ZONE,
    deviceTimeZone,
    resolveTimeZone,
    type TimeZoneChoice,
    timeZoneGroups,
    timeZoneOffsetLabel,
} from "@/lib/time-zone"
import { setTimeZoneSetting, useTimeZoneSetting } from "@/lib/use-app-time-zone"
import { toast } from "@/lib/utils/toast"
import Ionicons from "@expo/vector-icons/Ionicons"
import { router } from "expo-router"
import * as React from "react"
import { Animated, Pressable, ScrollView, Text, View } from "react-native"

const LILAC_TEXT = "#e6b0fd"

type RowProps = {
    title: string
    detail?: string
    trailing?: string
    selected: boolean
    preferred: boolean
    onPress: () => void
}

/** One choice; OK picks it. The selected one has a check and starts focused. */
const ZoneRow = React.memo(function ZoneRow({ title, detail, trailing, selected, preferred, onPress }: RowProps) {
    const focus = useTVFocus(1.01, title)
    const spoken = [title, detail, trailing, selected ? "selected" : null].filter(Boolean).join(", ")
    return (
        <Pressable
            onPress={onPress}
            onFocus={focus.focus}
            onBlur={focus.blur}
            hasTVPreferredFocus={preferred}
            accessibilityRole="button"
            accessibilityLabel={spoken}
            accessibilityState={{ selected }}
        >
            <Animated.View
                style={[
                    focus.style,
                    {
                        flexDirection: "row",
                        alignItems: "center",
                        paddingVertical: tvSize(14),
                        paddingHorizontal: tvSize(20),
                        borderRadius: tvSize(12),
                        backgroundColor: focus.focused ? "rgba(255,255,255,0.1)" : "transparent",
                    },
                ]}
            >
                <View style={{ width: tvSize(34) }}>
                    {selected ? <Ionicons name="checkmark" size={tvSize(24)} color={LILAC_TEXT} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                    <Text className="font-semibold text-white" style={{ fontSize: tvSize(21) }} numberOfLines={1}>
                        {title}
                    </Text>
                    {detail ? (
                        <Text className="text-white/40" style={{ fontSize: tvSize(16), marginTop: tvSize(2) }} numberOfLines={1}>
                            {detail}
                        </Text>
                    ) : null}
                </View>
                {trailing ? (
                    <Text className="text-white/55" style={{ fontSize: tvSize(18), marginLeft: tvSize(16) }}>
                        {trailing}
                    </Text>
                ) : null}
            </Animated.View>
        </Pressable>
    )
})

function GroupTitle({ title }: { title: string }) {
    return (
        <Text
            className="font-semibold uppercase text-white/30"
            style={{ fontSize: tvSize(14), letterSpacing: tvSize(2), marginTop: tvSize(26), marginBottom: tvSize(6), paddingHorizontal: tvSize(20) }}
        >
            {title}
        </Text>
    )
}

/**
 * Garceslab Anime: Settings → General → Time zone (docs/features/home-and-schedule.md#time-zone).
 * "Automatic" (the build's zone, else the TV's, shown with its offset), then
 * suggested zones and every zone by region. The choice follows the profile.
 */
export function TVTimeZoneScreen() {
    const setting = useTimeZoneSetting()
    // Once per visit: offsets only change at a daylight saving switch.
    const [now] = React.useState(Date.now)
    const automatic = React.useMemo(() => resolveTimeZone({ setting: AUTOMATIC_TIME_ZONE }), [])
    const current = React.useMemo(() => resolveTimeZone({ setting }), [setting])
    const groups = React.useMemo(() => timeZoneGroups({ now, current: current.source === "setting" ? current.zone : null }), [current, now])
    const isAutomatic = current.source !== "setting"

    const choose = React.useCallback((zone: string, label: string) => {
        setTimeZoneSetting(zone)
        toast.success(`Time zone: ${label}`)
        router.back()
    }, [])

    const automaticName = automatic.name ?? deviceTimeZone()
    const automaticOffset = timeZoneOffsetLabel(automatic.zone ?? automaticName ?? undefined, now)
    const automaticDetail = automatic.source === "build"
        ? `This build's time zone: ${automaticName} (${automaticOffset})`
        : automaticName ? `The TV's time zone: ${automaticName} (${automaticOffset})` : `The TV's time zone (${automaticOffset})`

    // Focus starts on the current choice (its first row when it is listed twice).
    const preferredKey = React.useMemo(() => {
        if (isAutomatic) return null
        const group = groups.find(item => item.zones.some(zone => zone.id === current.zone))
        return group ? `${group.title}:${current.zone}` : null
    }, [current, groups, isAutomatic])
    const rowFor = (group: string, zone: TimeZoneChoice) => {
        const selected = !isAutomatic && zone.id === current.zone
        const preferred = preferredKey === `${group}:${zone.id}`
        return (
            <ZoneRow
                key={`${group}:${zone.id}`}
                title={zone.city}
                detail={zone.id}
                trailing={zone.offsetLabel}
                selected={selected}
                preferred={preferred}
                onPress={() => choose(zone.id, `${zone.id} (${zone.offsetLabel})`)}
            />
        )
    }

    return (
        <View style={{ flex: 1, backgroundColor: "#0a0a0a" }}>
            <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingHorizontal: TV.gutter, paddingTop: tvSize(64), paddingBottom: tvSize(90) }}
                showsVerticalScrollIndicator={false}
            >
                <View style={{ maxWidth: tvSize(820), width: "100%", marginHorizontal: "auto" }}>
                    <Text className="font-bold text-white" style={{ fontSize: tvSize(34), paddingHorizontal: tvSize(20) }}>
                        Time zone
                    </Text>
                    <Text className="text-white/55" style={{ fontSize: tvSize(19), lineHeight: tvSize(27), marginTop: tvSize(8), paddingHorizontal: tvSize(20) }}>
                        For the Schedule, airing times and when the next episode airs. It follows your profile to other TVs.
                    </Text>

                    <View style={{ marginTop: tvSize(22) }}>
                        <ZoneRow
                            title="Automatic"
                            detail={automaticDetail}
                            selected={isAutomatic}
                            preferred={isAutomatic}
                            onPress={() => choose(AUTOMATIC_TIME_ZONE, `Automatic (${automaticName ? `${automaticName}, ` : ""}${automaticOffset})`)}
                        />
                    </View>

                    {groups.map(group => (
                        <View key={group.title}>
                            <GroupTitle title={group.title} />
                            {group.zones.map(zone => rowFor(group.title, zone))}
                        </View>
                    ))}
                </View>
            </ScrollView>
        </View>
    )
}
