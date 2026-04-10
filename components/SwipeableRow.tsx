import { useRef } from 'react'
import { Animated, PanResponder, View, StyleSheet, Alert, Dimensions } from 'react-native'

const SCREEN_WIDTH    = Dimensions.get('window').width
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.38  // swipe 38% de l'écran → déclenche la suppression

interface Props {
  children:  React.ReactNode
  itemTitle?: string
  onDelete:  () => void
}

export function SwipeableRow({ children, itemTitle, onDelete }: Props) {
  const translateX  = useRef(new Animated.Value(0)).current
  const confirming  = useRef(false)

  const springBack = () => {
    confirming.current = false
    Animated.spring(translateX, {
      toValue:         0,
      useNativeDriver: true,
      speed:           20,
      bounciness:      8,
    }).start()
  }

  const slideOffAndConfirm = () => {
    if (confirming.current) return
    confirming.current = true

    // Glisse complètement hors écran vers la gauche
    Animated.timing(translateX, {
      toValue:         -SCREEN_WIDTH,
      duration:        220,
      useNativeDriver: true,
    }).start(() => {
      Alert.alert(
        'Supprimer de la bibliothèque',
        itemTitle
          ? `Retirer « ${itemTitle} » de ta bibliothèque ?`
          : 'Retirer ce contenu de ta bibliothèque ?',
        [
          {
            text:    'Annuler',
            style:   'cancel',
            onPress: springBack,
          },
          {
            text:    'Supprimer',
            style:   'destructive',
            onPress: onDelete,
          },
        ],
      )
    })
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gs) =>
        !confirming.current &&
        Math.abs(gs.dx) > 8 &&
        Math.abs(gs.dx) > Math.abs(gs.dy) * 1.5 &&
        gs.dx < 0,

      onPanResponderMove: (_, gs) => {
        // Suit le doigt vers la gauche uniquement, avec légère résistance au-delà du seuil
        if (gs.dx >= 0) return
        const resistance = Math.abs(gs.dx) > SWIPE_THRESHOLD ? 0.3 : 1
        translateX.setValue(gs.dx * resistance - (Math.abs(gs.dx) > SWIPE_THRESHOLD ? SWIPE_THRESHOLD * 0.7 : 0))
      },

      onPanResponderRelease: (_, gs) => {
        if (Math.abs(gs.dx) >= SWIPE_THRESHOLD || gs.vx < -0.6) {
          slideOffAndConfirm()
        } else {
          springBack()
        }
      },

      onPanResponderTerminate: () => {
        if (!confirming.current) springBack()
      },
    }),
  ).current

  return (
    <View style={styles.container}>
      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
})
