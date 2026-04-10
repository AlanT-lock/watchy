import { useEffect, useRef } from 'react'
import { View, Image, StyleSheet, Animated, Dimensions } from 'react-native'

const { width } = Dimensions.get('window')
const LOGO_SIZE = Math.min(width * 0.62, 300)
const NODE_SIZE = 16

const NODES = [
  { top: 0.23, left: 0.20, color: '#f59a84', delay: 0 },
  { top: 0.21, left: 0.78, color: '#f59a84', delay: 180 },
  { top: 0.57, left: 0.18, color: '#f59a84', delay: 320 },
  { top: 0.71, left: 0.82, color: '#f59a84', delay: 460 },
  { top: 0.43, left: 0.28, color: '#f59a84', delay: 120 },
  { top: 0.39, left: 0.72, color: '#26d9df', delay: 240 },
]

interface Props {
  onFinish: () => void
}

export default function SplashAnimation({ onFinish }: Props) {
  // Logo entrance
  const scale = useRef(new Animated.Value(0.68)).current
  const opacity = useRef(new Animated.Value(0)).current

  // Logo float
  const floatY = useRef(new Animated.Value(0)).current

  // Pulse ring
  const ringScale = useRef(new Animated.Value(0.94)).current
  const ringOpacity = useRef(new Animated.Value(0.18)).current

  // Global fade out
  const fadeOut = useRef(new Animated.Value(1)).current

  // Nodes
  const nodeScales = NODES.map(() => useRef(new Animated.Value(1)).current)

  useEffect(() => {
    // 1. Logo bounce-in
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        tension: 60,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // 2. Start loops after entrance
      startLoops()
    })

    // 3. After 2.8s, fade out and call onFinish
    setTimeout(() => {
      Animated.timing(fadeOut, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(() => onFinish())
    }, 2800)
  }, [])

  const startLoops = () => {
    // Logo float
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatY, { toValue: -8, duration: 1100, useNativeDriver: true }),
        Animated.timing(floatY, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ])
    ).start()

    // Ring pulse
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(ringScale, { toValue: 1.1, duration: 950, useNativeDriver: true }),
          Animated.timing(ringScale, { toValue: 0.94, duration: 950, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(ringOpacity, { toValue: 0.35, duration: 950, useNativeDriver: true }),
          Animated.timing(ringOpacity, { toValue: 0.12, duration: 950, useNativeDriver: true }),
        ]),
      ])
    ).start()

    // Nodes pulse
    NODES.forEach((node, i) => {
      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(nodeScales[i], { toValue: 1.4, duration: 700, useNativeDriver: true }),
            Animated.timing(nodeScales[i], { toValue: 1, duration: 700, useNativeDriver: true }),
          ])
        ).start()
      }, node.delay)
    })
  }

  return (
    <Animated.View style={[styles.container, { opacity: fadeOut }]}>
      <View style={[styles.logoWrap, { width: LOGO_SIZE, height: LOGO_SIZE }]}>
        {/* Pulse ring */}
        <Animated.View
          style={[
            styles.ring,
            {
              inset: LOGO_SIZE * 0.15,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        />

        {/* Logo */}
        <Animated.Image
          source={require('../assets/images/splash-icon.png')}
          style={[
            styles.logo,
            { width: LOGO_SIZE, height: LOGO_SIZE, opacity, transform: [{ scale }, { translateY: floatY }] },
          ]}
          resizeMode="contain"
        />

        {/* Nodes */}
        {NODES.map((node, i) => (
          <Animated.View
            key={i}
            style={[
              styles.node,
              {
                backgroundColor: node.color,
                top: node.top * LOGO_SIZE - NODE_SIZE / 2,
                left: node.left * LOGO_SIZE - NODE_SIZE / 2,
                transform: [{ scale: nodeScales[i] }],
              },
            ]}
          />
        ))}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  logoWrap: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ring: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#26d9df',
  },
  logo: {
    position: 'absolute',
  },
  node: {
    position: 'absolute',
    width: NODE_SIZE,
    height: NODE_SIZE,
    borderRadius: NODE_SIZE / 2,
  },
})
