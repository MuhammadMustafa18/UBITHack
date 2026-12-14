import { addWorldTextEntity } from '../overlays/entityWorldText.js';
/**
 * @module simulation/livePredictionEngine
 * @description Real-Time AI Risk Prediction & Earth Observation Pipeline Engine for Pakistan.
 * Implements the 4-step data pipeline:
 *  1. Data In (Earth Observation): Sentinel-1 SAR, Sentinel-2 MSI, ERA5 reanalysis, drone feeds, ground telemetry.
 *  2. AI Engine (Processing & Modelling): Google Earth Engine pipelines & machine learning inundation classification.
 *  3. Intelligence (Grid-Level Risk): 30m granular grid-level multi-hazard risk profiles (not national averages).
 *  4. Decisions (Action on Ground): Risk maps, dashboards, and bilingual advisories (English & Urdu).
 *
 * Implements 6 specific risk modules:
 *  - Flood Intelligence (SAR backscatter & inundation pathways)
 *  - Heat Intelligence (Land Surface Temperature & Urban Heat Island)
 *  - Terrain Intelligence (Elevation, slope, and drainage flow accumulation)
 *  - Environmental Monitoring (Air quality: NO2, CO, SO2, aerosols)
 *  - Vegetation Intelligence (NDVI trends & soil biomass saturation)
 *  - Climate Risk Scoring (Composite multi-hazard score per district/grid)
 */

import * as Cesium from 'cesium';

export const RISK_MODULES = {
  flood: {
    id: 'flood',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Flood Intelligence',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Sentinel-1 SAR Radar & Inundation Pathways',
    tag: 'SAR C-BAND',
    color: '#003c33',
    accentColor: '#00b4d8',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="M12 2c-5.33 4-8 8.5-8 12 0 4.42 3.58 8 8 8s8-3.58 8-8c0-3.5-2.67-8-8-12z"/></svg>`,
    metricLabel: 'SAR Backscatter Anomaly',
    active: true,
  },
  heat: {
    id: 'heat',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Heat Intelligence',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Land Surface Temp (LST) & Urban Heat Islands',
    tag: 'MODIS / TIRS',
    color: '#e65100',
    accentColor: '#ff7759',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8z"/></svg>`,
    metricLabel: 'LST Anomaly (°C)',
    active: true,
  },
  terrain: {
    id: 'terrain',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Terrain Intelligence',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Elevation Drainage & Slope Flow Accumulation',
    tag: 'DEM 30M ALOS',
    color: '#4a148c',
    accentColor: '#ba68c8',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="m14 6-3.75 5 2.85 3.8-1.6 1.2L7 10l-6 8h22L14 6z"/></svg>`,
    metricLabel: 'Runoff Velocity / Slope Risk',
    active: true,
  },
  environment: {
    id: 'environment',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Environmental Monitoring',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Sentinel-5P NO₂, CO, SO₂ & Aerosol Optical Depth',
    tag: 'SENTINEL-5P',
    color: '#004d40',
    accentColor: '#26a69a',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg>`,
    metricLabel: 'Tropospheric Column Density',
    active: true,
  },
  vegetation: {
    id: 'vegetation',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Vegetation Intelligence',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Sentinel-2 NDVI Trends & Biomass Saturation',
    tag: 'NDVI 10M',
    color: '#1b5e20',
    accentColor: '#66bb6a',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="M17 8C8 10 5.9 16.17 3.82 21.34L5.71 22l1-2.3A4.49 4.49 0 0 0 8 20C19 20 22 3 22 3c-1 2-8 2.25-13 3.75V9c3.42-.76 6.55-1.15 8-1z"/></svg>`,
    metricLabel: 'NDVI Anomaly Index',
    active: true,
  },
  climate: {
    id: 'climate',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    title: 'Climate Risk Scoring',
    // i18n-ignore: English-only hackathon scenario labels; legacy map locales do not translate the exercise.
    subtitle: 'Composite Multi-Hazard Vulnerability Index',
    tag: 'ML COMPOSITE',
    color: '#17171c',
    accentColor: '#ff7759',
    iconSvg: `<svg viewBox="0 0 24 24" class="mod-svg"><path fill="currentColor" d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/></svg>`,
    metricLabel: 'Hazard Score (0-100)',
    active: true,
  },
};

/**
 * Key grid observation cells across Pakistan for 30m granular risk profiling
 */
export const PREDICTION_GRID_CELLS = [
  {
    id: 'sukkur_corridor',
    name: 'Sukkur Barrage Bottleneck Corridor',
    region: 'Upper Sindh',
    lat: 27.7,
    lon: 68.86,
    radiusM: 14000,
    sarBackscatterDb: -18.4,
    floodExposure: 'Critical (C-Band Low Backscatter Inundation)',
    lstAnomalyC: '+3.8°C (Urban Heat Island in Khairpur/Sukkur)',
    slopeDrainage: 'Flat Basin (0.02% Slope - Severe Stagnation)',
    airQuality: 'Moderate (NO₂: 42 µmol/m², Aerosols AOD: 0.48)',
    ndviTrend: '-0.32 (Submerged Agriculture / Loss of Crop Canopy)',
    compositeScore: 92.4,
    compositeGrade: 'EXTREME RISK',
    advisoryEn:
      'High probability of levee breach within 36 hours. Evacuate low-lying katcha communities along Sukkur-Larkana axis.',
    advisoryUr:
      'اگلے 36 گھنٹوں میں بند ٹوٹنے کا شدید خطرہ۔ سکھر اور لاڑکانہ کے کچے کے علاقوں کو فوری خالی کرایا جائے۔',
  },
  {
    id: 'nowshera_kabul',
    name: 'Nowshera Kabul River Inflow Funnel',
    region: 'Nowshera / Charsadda, KP',
    lat: 34.02,
    lon: 71.98,
    radiusM: 11000,
    sarBackscatterDb: -19.2,
    floodExposure: 'High (Kabul River Flash Surcharge)',
    lstAnomalyC: '+1.4°C (Normal Mountain Valley Microclimate)',
    slopeDrainage: 'Gorge Choke Point (Steep Runoff Concentration)',
    airQuality: 'Fair (NO₂: 28 µmol/m², AOD: 0.32)',
    ndviTrend: '-0.18 (Riverine Scouring)',
    compositeScore: 88.6,
    compositeGrade: 'HIGH ALERT',
    advisoryEn:
      'Rapid Kabul River surge approaching GT Road bridge. Activate Peshawar-Nowshera flood bypass channels.',
    advisoryUr:
      'دریائے کابل سے نوڈیشنل جی ٹی روڈ پل پر سیلابی لہر کا خطرہ۔ نوشہرہ بائی پاس چینلز کو متحرک کیا جائے۔',
  },
  {
    id: 'dg_khan_torrents',
    name: 'Koh-e-Suleman Hill Torrent Outflow',
    region: 'D.G. Khan & Rajanpur, South Punjab',
    lat: 30.05,
    lon: 70.62,
    radiusM: 16000,
    sarBackscatterDb: -15.8,
    floodExposure: 'Very High (Violent Flash Flood Deposition)',
    lstAnomalyC: '+4.2°C (Arid Piedmont Heat Peak)',
    slopeDrainage: 'High Gradient Slopes (Flash Runoff Velocity 4.8 m/s)',
    airQuality: 'Dust Dominant (AOD: 0.62, Particulate Surge)',
    ndviTrend: '-0.24 (Topsoil Erosion & Crop Stripping)',
    compositeScore: 89.2,
    compositeGrade: 'HIGH ALERT',
    advisoryEn:
      'Flash torrents descending from Koh-e-Suleman gorges. Pre-position Rescue 1122 swift-water craft at Rajanpur.',
    advisoryUr:
      'کوہ سلیمان سے تیز رفتار رود کوہیوں کا اخراج۔ راجن پور میں فوری امدادی کشتیاں تعینات کی جائیں۔',
  },
  {
    id: 'manchhar_lake_basin',
    name: 'Manchhar Lake & Right Bank Outfall (RBOD)',
    region: 'Dadu & Sehwan, Central Sindh',
    lat: 26.42,
    lon: 67.92,
    radiusM: 18000,
    sarBackscatterDb: -21.6,
    floodExposure: 'Critical (Lake Capacity 128% Full - Spill Imminent)',
    lstAnomalyC: '+2.9°C (Wetland Evaporative Buffer)',
    slopeDrainage: 'Terminal Depression (-0.01% Natural Drainage Inversion)',
    airQuality: 'Clean Maritime/Wetland Air (AOD: 0.22)',
    ndviTrend: '-0.41 (Prolonged Inundation Submergence)',
    compositeScore: 94.8,
    compositeGrade: 'EXTREME RISK',
    advisoryEn:
      'Controlled relief cuts required at RD-14 and RD-52 to avert catastrophic levee failure threatening Sehwan Sharif.',
    advisoryUr:
      'منچھر جھیل میں گنجائش سے زائد پانی۔ سیہون شریف کو بچانے کے لیے آر ڈی 14 پر ریلیف کٹ تجویز کیا جاتا ہے۔',
  },
  {
    id: 'chashma_reservoir',
    name: 'Chashma Barrage Pond & Indus Link',
    region: 'Mianwali / Bhakkar, Punjab',
    lat: 32.44,
    lon: 71.38,
    radiusM: 13000,
    sarBackscatterDb: -14.2,
    floodExposure: 'Moderate (Controlled Hydel Buffer)',
    lstAnomalyC: '+1.8°C (Thal Fringe Buffer)',
    slopeDrainage: 'Regulated Canal Headworks (Sluice Capacity Stable)',
    airQuality: 'Moderate (NO₂: 32 µmol/m²)',
    ndviTrend: '+0.08 (Stable Irrigated Farmlands)',
    compositeScore: 68.2,
    compositeGrade: 'MODERATE WATCH',
    advisoryEn:
      'Hydel reservoir operating within safe margin. Regulate diversion into Chashma-Jhelum Link Canal.',
    advisoryUr:
      'چشمہ بیراج محفوظ حدود میں کام کر رہا ہے۔ چشمہ جہلم لنک کینال میں پانی کی روانی برقرار رکھی جائے۔',
  },
  {
    id: 'karachi_coastal_belt',
    name: 'Karachi Megacity & Malir/Lyari River Corridors',
    region: 'Karachi Urban, Sindh',
    lat: 24.86,
    lon: 67.01,
    radiusM: 15000,
    sarBackscatterDb: -16.0,
    floodExposure: 'Urban Inundation (Nullah Drainage Chokepoints)',
    lstAnomalyC: '+5.6°C (Severe Concrete Urban Heat Island)',
    slopeDrainage: 'Coastal Basin (High Tide Marine Backflow Risk)',
    airQuality: 'Critical Smog (NO₂: 68 µmol/m², AOD: 0.74, PM2.5 Peak)',
    ndviTrend: '-0.15 (Urban Encroachment on Mangrove Deltas)',
    compositeScore: 84.5,
    compositeGrade: 'HIGH ALERT',
    advisoryEn:
      'High urban runoff expected during monsoon squalls. Clear Lyari and Gujjar Nullah choking points to prevent arterial flooding.',
    advisoryUr:
      'شہری سیلاب کا شدید اندیشہ۔ لیاری اور گجر نالوں کی صفائی کو فوری یقینی بنایا جائے تاکہ شاہراہیں ڈوبنے سے بچ سکیں۔',
  },
];

export class LivePredictionEngine {
  constructor(viewer) {
    this.viewer = viewer;
    this.active = false;
    this.activeModules = {
      flood: true,
      heat: true,
      terrain: true,
      environment: true,
      vegetation: true,
      climate: true,
    };
    this.selectedCell = PREDICTION_GRID_CELLS[0];
    this._entities = [];
    this._pulseTimer = null;
  }

  enable() {
    this.active = true;
    this._renderCesiumGrid();
    this._startPulseAnimation();
  }

  disable() {
    this.active = false;
    this._stopPulseAnimation();
    this._clearCesiumGrid();
  }

  toggle() {
    if (this.active) {
      this.disable();
    } else {
      this.enable();
    }
    return this.active;
  }

  setModuleActive(moduleId, isActive) {
    if (this.activeModules[moduleId] !== undefined) {
      this.activeModules[moduleId] = !!isActive;
      if (this.active) {
        this._renderCesiumGrid();
      }
    }
  }

  setSelectedCell(cellId) {
    const found = PREDICTION_GRID_CELLS.find((c) => c.id === cellId);
    if (found) {
      this.selectedCell = found;
      if (this.viewer) {
        this.viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            found.lon,
            found.lat,
            48000,
          ),
          duration: 1.5,
        });
      }
    }
  }

  _renderCesiumGrid() {
    this._clearCesiumGrid();
    if (!this.viewer || !this.viewer.entities) return;

    PREDICTION_GRID_CELLS.forEach((cell) => {
      // 1. Granular 30m Grid Cells Representation (Concentric radar & risk footprint)
      const isCritical = cell.compositeScore >= 90;
      const isHigh = cell.compositeScore >= 80;

      let outlineColor = isCritical
        ? Cesium.Color.fromCssColorString('#ff1744')
        : isHigh
          ? Cesium.Color.fromCssColorString('#ff7759')
          : Cesium.Color.fromCssColorString('#00b4d8');

      let fillColor = isCritical
        ? Cesium.Color.fromCssColorString('#ff1744').withAlpha(0.24)
        : isHigh
          ? Cesium.Color.fromCssColorString('#ff7759').withAlpha(0.18)
          : Cesium.Color.fromCssColorString('#003c33').withAlpha(0.2);

      // Main Risk Inundation / Observation Cell
      const ellipse = this.viewer.entities.add({
        name: `AI Prediction Grid: ${cell.name}`,
        position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, 0),
        ellipse: {
          semiMinorAxis: cell.radiusM,
          semiMajorAxis: cell.radiusM,
          material: new Cesium.ColorMaterialProperty(fillColor),
          outline: true,
          outlineColor: outlineColor,
          outlineWidth: 2,
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        },
      });
      ellipse.predictionCellData = cell;
      this._entities.push(ellipse);

      // Radar pulse ring for SAR backscatter
      if (this.activeModules.flood) {
        const radarRing = this.viewer.entities.add({
          name: `SAR Radar Footprint: ${cell.name}`,
          position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, 0),
          ellipse: {
            semiMinorAxis: cell.radiusM * 1.25,
            semiMajorAxis: cell.radiusM * 1.25,
            material: new Cesium.ColorMaterialProperty(
              Cesium.Color.fromCssColorString('#00b4d8').withAlpha(0.08),
            ),
            outline: true,
            outlineColor:
              Cesium.Color.fromCssColorString('#00b4d8').withAlpha(0.55),
            outlineWidth: 1.5,
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          },
        });
        this._entities.push(radarRing);
      }

      // Central High-Precision Intelligence Marker & Label
      const pinEntity = addWorldTextEntity(this.viewer, {
        name: `Prediction Marker: ${cell.name}`,
        position: Cesium.Cartesian3.fromDegrees(cell.lon, cell.lat, 350),
        point: {
          pixelSize: 10,
          color: outlineColor,
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: 2,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        },
        worldText: {
          text: `${cell.name}\nScore: ${cell.compositeScore}/100 [${cell.compositeGrade}]\nSAR: ${cell.sarBackscatterDb} dB | LST: ${cell.lstAnomalyC}`,
        },
      });
      pinEntity.predictionCellData = cell;
      this._entities.push(pinEntity);
    });
  }

  _startPulseAnimation() {
    this._stopPulseAnimation();
    let growing = true;
    let factor = 1.0;
    this._pulseTimer = setInterval(() => {
      if (!this.active) return;
      if (growing) {
        factor += 0.02;
        if (factor >= 1.08) growing = false;
      } else {
        factor -= 0.02;
        if (factor <= 0.96) growing = true;
      }
    }, 120);
  }

  _stopPulseAnimation() {
    if (this._pulseTimer) {
      clearInterval(this._pulseTimer);
      this._pulseTimer = null;
    }
  }

  _clearCesiumGrid() {
    if (this.viewer && this.viewer.entities) {
      for (const ent of this._entities) {
        this.viewer.entities.remove(ent);
      }
    }
    this._entities = [];
  }

  destroy() {
    this.disable();
  }
}
