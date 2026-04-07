import { View, TouchableOpacity, Text } from 'react-native'

interface Props {
  rating: number
  onRate: (rating: number) => void
  size?: number
  readonly?: boolean
}

export function StarRating({ rating, onRate, size = 32, readonly = false }: Props) {
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5].map((star) => (
        <TouchableOpacity
          key={star}
          onPress={() => !readonly && onRate(star)}
          disabled={readonly}
          activeOpacity={readonly ? 1 : 0.7}
        >
          <Text style={{ fontSize: size, color: star <= rating ? '#f59e0b' : '#334155' }}>
            ★
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  )
}
