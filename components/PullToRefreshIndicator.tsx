import { useEffect } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  interpolate,
  interpolateColor,
  withRepeat,
  withTiming,
  cancelAnimation,
  Extrapolation,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { Circle } from 'react-native-svg'

// ─── Constants ────────────────────────────────────────────────────────────────
const SIZE = 44
const STROKE_BG = 2.5
const STROKE_FG = 3
const RADIUS = (SIZE - STROKE_FG * 2) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const AnimatedCircle = Animated.createAnimatedComponent(Circle)

// ─── Props ────────────────────────────────────────────────────────────────────
interface Props {
  /** Normalised pull progress [0, 1] */
  pullProgress: SharedValue<number>
  /** True while the refresh network call is pending */
  isRefreshing: boolean
}

export function PullToRefreshIndicator({ pullProgress, isRefreshing }: Props) {
  // Sync JS boolean → shared value so worklets can read it safely
  const refreshingShared = useSharedValue(0)
  const rotation         = useSharedValue(0)

  useEffect(() => {
    refreshingShared.value = isRefreshing ? 1 : 0
    if (isRefreshing) {
      rotation.value = withRepeat(
        withTiming(360, { duration: 900 }),
        -1,
        false,
      )
    } else {
      cancelAnimation(rotation)
      rotation.value = 0
    }
  }, [isRefreshing])

  // ── Container style ─────────────────────────────────────────────────────────
  // Slides in from above, fades in, scales up as you pull.
  // When refreshing → spin via rotation shared value.
  const containerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pullProgress.value, [0.05, 0.3], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        translateY: interpolate(
          pullProgress.value,
          [0, 1],
          [-SIZE * 0.6, 0],
          Extrapolation.CLAMP,
        ),
      },
      {
        scale: interpolate(
          pullProgress.value,
          [0, 0.6, 1],
          [0.5, 0.9, 1],
          Extrapolation.CLAMP,
        ),
      },
      // Only spin when refreshing — drive via the shared value
      { rotate: `${refreshingShared.value > 0 ? rotation.value : 0}deg` },
    ],
  }))

  // ── Card glow: indigo → green when threshold reached ───────────────────────
  const cardStyle = useAnimatedStyle(() => ({
    shadowColor: interpolateColor(
      pullProgress.value,
      [0, 0.7, 1],
      ['#6366f1', '#6366f1', '#22c55e'],
    ),
  }))

  // ── SVG arc: fills as pullProgress goes 0 → 1 ──────────────────────────────
  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: interpolate(
      pullProgress.value,
      [0, 1],
      [CIRCUMFERENCE, 0],
      Extrapolation.CLAMP,
    ),
  }))

  return (
    <Animated.View style={[styles.wrapper, containerStyle]}>
      <Animated.View style={[styles.card, cardStyle]}>
        <Svg width={SIZE} height={SIZE}>
          {/* Track ring */}
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke="rgba(148,163,184,0.15)"
            strokeWidth={STROKE_BG}
            fill="none"
          />
          {/* Animated progress arc */}
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            stroke="#6366f1"
            strokeWidth={STROKE_FG}
            fill="none"
            strokeDasharray={CIRCUMFERENCE}
            animatedProps={arcProps}
            strokeLinecap="round"
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    height: SIZE + 12,
  },
  card: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: '#1e293b',
    alignItems: 'center',
    justifyContent: 'center',
    // Glow effect — colour animated above
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
    elevation: 6,
  },
})
