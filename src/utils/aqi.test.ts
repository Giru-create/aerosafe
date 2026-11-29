import { describe, expect, it } from 'vitest'
import type { ForecastPoint } from '../types/airQuality'
import { calculateTrend, findOutdoorWindows, getAQICategory } from './aqi'

function point(index: number, pm25: number): ForecastPoint {
  return {
    time: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
    pm2_5: pm25,
    pm10: pm25 + 10,
    nitrogenDioxide: null,
    ozone: null,
    carbonMonoxide: null,
    sulphurDioxide: null,
    europeanAqi: pm25,
    usAqi: pm25,
    temperature: null,
    relativeHumidity: null,
    windSpeed: null,
    weatherCode: null,
  }
}

describe('AQI utilities', () => {
  it('maps US AQI values to categories', () => {
    expect(getAQICategory(50, 'us')).toBe('Good')
    expect(getAQICategory(100, 'us')).toBe('Moderate')
    expect(getAQICategory(150, 'us')).toBe('Unhealthy for Sensitive Groups')
    expect(getAQICategory(200, 'us')).toBe('Unhealthy')
    expect(getAQICategory(300, 'us')).toBe('Very Unhealthy')
    expect(getAQICategory(301, 'us')).toBe('Hazardous')
  })

  it('maps European AQI values to categories', () => {
    expect(getAQICategory(20, 'european')).toBe('Good')
    expect(getAQICategory(40, 'european')).toBe('Moderate')
    expect(getAQICategory(60, 'european')).toBe(
      'Unhealthy for Sensitive Groups',
    )
  })

  it('calculates improving and worsening trends', () => {
    expect(
      calculateTrend(
        Array.from({ length: 24 }, (_, index) => point(index, 100 - index * 3)),
      ),
    ).toBe('improving')
    expect(
      calculateTrend(
        Array.from({ length: 24 }, (_, index) => point(index, 20 + index * 3)),
      ),
    ).toBe('worsening')
  })

  it('identifies the lowest and highest PM2.5 outdoor windows', () => {
    const forecast = Array.from({ length: 24 }, (_, index) =>
      point(index, 30 + index * 2),
    )
    const windows = findOutdoorWindows(forecast)
    expect(windows.best?.pm2_5).toBe(30)
    expect(windows.worst?.pm2_5).toBe(76)
  })

  it('handles null, NaN and stable forecasts', () => {
    expect(getAQICategory(null)).toBe('Moderate')
    expect(getAQICategory(Number.NaN, 'european')).toBe('Moderate')
    expect(calculateTrend([])).toBe('stable')
    expect(calculateTrend(Array.from({ length: 24 }, (_, index) => point(index, 50)))).toBe('stable')
    expect(findOutdoorWindows([])).toEqual({ best: null, worst: null })
  })

  it('covers all European AQI thresholds', () => {
    expect(getAQICategory(80, 'european')).toBe('Unhealthy')
    expect(getAQICategory(100, 'european')).toBe('Very Unhealthy')
    expect(getAQICategory(101, 'european')).toBe('Hazardous')
  })
})
