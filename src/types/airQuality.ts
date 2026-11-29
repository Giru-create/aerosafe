export type GeoLocation = {
  name: string
  latitude: number
  longitude: number
  country: string
  admin1?: string
  timezone?: string
}

export type GeoCodingResult = {
  results: GeoLocation[]
}

export type PollutantReading = {
  value: number | null
  unit: string
}

export type ForecastPoint = {
  time: string
  pm2_5: number | null
  pm10: number | null
  nitrogenDioxide: number | null
  ozone: number | null
  carbonMonoxide: number | null
  sulphurDioxide: number | null
  europeanAqi: number | null
  usAqi: number | null
  temperature: number | null
  relativeHumidity: number | null
  windSpeed: number | null
  weatherCode: number | null
}

export type AQICategory =
  | 'Good'
  | 'Moderate'
  | 'Unhealthy for Sensitive Groups'
  | 'Unhealthy'
  | 'Very Unhealthy'
  | 'Hazardous'

export type OutdoorWindow = {
  start: string
  end: string
  label: string
  pm2_5: number | null
  aqi: number | null
  category: AQICategory
} | null

export type AirQualitySnapshot = {
  locationName: string
  latitude: number
  longitude: number
  country: string
  timezone: string
  retrievedAt: string
  pollutants: {
    pm2_5: PollutantReading
    pm10: PollutantReading
    nitrogenDioxide: PollutantReading
    ozone: PollutantReading
    carbonMonoxide: PollutantReading
    sulphurDioxide: PollutantReading
  }
  currentAqi: number | null
  category: AQICategory
  forecast: ForecastPoint[]
  trend: 'improving' | 'worsening' | 'stable'
  bestOutdoorWindow: OutdoorWindow
  worstOutdoorWindow: OutdoorWindow
  dataSource: 'Open-Meteo'
  isDemoData: boolean
  weather?:
    | {
        temperature: number | null
        relativeHumidity: number | null
        windSpeed: number | null
        weatherCode: number | null
      }
    | undefined
}

export type AirQualityApiResponse = {
  latitude: number
  longitude: number
  timezone?: string | undefined
  current?: Record<string, number | null | string> | undefined
  hourly?: Record<string, Array<number | null | string>> | undefined
  hourly_units?: Record<string, string> | undefined
  current_units?: Record<string, string> | undefined
}

export type WeatherApiResponse = {
  current?: Record<string, number | null | string> | undefined
  hourly?: Record<string, Array<number | null | string>> | undefined
  hourly_units?: Record<string, string> | undefined
  current_units?: Record<string, string> | undefined
}
