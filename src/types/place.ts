export interface Place {
  id: string
  circleId: string
  createdBy: string | null
  name: string
  latitude: number
  longitude: number
  radiusM: number
}

/** Someone's latest arrival or departure. The next one replaces it. */
export interface PlaceAlert {
  /** Different for every arrival, so each is announced once. */
  key: string
  circleId: string
  userId: string
  userName: string
  placeId: string
  placeName: string
  kind: 'arrived' | 'left'
  at: string
}
