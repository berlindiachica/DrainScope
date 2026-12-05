
import 'ol/ol.css';
import Map from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import VectorLayer from 'ol/layer/Vector.js';
import { booleanIntersects } from '@turf/boolean-intersects';
import OSM from 'ol/source/OSM.js';
import VectorSource from 'ol/source/Vector.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import Overlay from 'ol/Overlay.js';
import { fromLonLat } from 'ol/proj.js';
import { createEmpty, extend } from 'ol/extent.js';
import { Fill, Stroke, Style, Circle as CircleStyle } from 'ol/style.js';
import { loadData, initLayout, showError } from './common.js';

initLayout();

const conditionColors = {
  Baik: '#21ad8d',
  Sedang: '#f0a547',
  Buruk: '#e76c70'
};

const pointColors = {
  Rendah: '#22A06B',
  Sedang: '#F59E0B',
  Tinggi: '#E5484D'
};

const lineToggle = document.querySelector('#toggle-line');
const pointToggle = document.querySelector('#toggle-point');
const polygonToggle = document.querySelector('#toggle-polygon');
const pointFilter = document.querySelector('#point-filter');
const districtFilter = document.querySelector('#district-filter');
const villageFilter = document.querySelector('#village-filter');

const visibleLines = document.querySelector('#visible-lines');
const visiblePoints = document.querySelector('#visible-points');
const visibleAreas = document.querySelector('#visible-areas');
const mapStatus = document.querySelector('#map-status');

const popupElement = document.querySelector('#popup');
const popupType = document.querySelector('#popup-type');
const popupName = document.querySelector('#popup-name');
const popupDetail = document.querySelector('#popup-detail');

function toFeatures(collection) {
  return new GeoJSON().readFeatures(collection, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857'
  });
}

function makeStyle(color, width = 4) {
  return new Style({
    stroke: new Stroke({
      color,
      width,
      lineCap: 'round',
      lineJoin: 'round'
    })
  });
}

function getValue(value) {
  return value === undefined || value === null || value === ''
    ? '—'
    : value;
}

function formatDate(value) {
  if (value === undefined || value === null || value === '') {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

async function createMap() {
  try {
    const data = await loadData();

    const regionFormat = new GeoJSON();

    function normalize(value) {
      return String(value ?? '').trim().toLowerCase();
    }

    function selectedAreas() {
      return data.wilayah.features.filter((area) => {
        const props = area.properties ?? {};

        const districtMatch =
          districtFilter.value === 'Semua' ||
          normalize(props.Kecamatan) === normalize(districtFilter.value);

        const villageMatch =
          villageFilter.value === 'Semua' ||
          normalize(props.Kelurahan) === normalize(villageFilter.value);

        return districtMatch && villageMatch;
      });
    }

    function matchRegion(feature) {
      if (
        districtFilter.value === 'Semua' &&
        villageFilter.value === 'Semua'
      ) {
        return true;
      }

      const object = regionFormat.writeFeatureObject(feature, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857'
      });

      return selectedAreas().some((area) =>
        booleanIntersects(object, area)
      );
    }

    const districts = [...new Set(
      data.wilayah.features
        .map(area => area.properties?.Kecamatan)
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'id'));

    districts.forEach((name) => {
      districtFilter.add(new Option(name, name));
    });

    function updateVillages() {
      const previous = villageFilter.value;

      const villages = [...new Set(
        data.wilayah.features
          .filter((area) =>
            districtFilter.value === 'Semua' ||
            normalize(area.properties?.Kecamatan) ===
            normalize(districtFilter.value)
          )
          .map(area => area.properties?.Kelurahan)
          .filter(Boolean)
      )].sort((a, b) => a.localeCompare(b, 'id'));

      villageFilter.replaceChildren(
        new Option('Semua kelurahan', 'Semua')
      );

      villages.forEach((name) => {
        villageFilter.add(new Option(name, name));
      });

      villageFilter.value = villages.includes(previous)
        ? previous
        : 'Semua';
    }

    updateVillages();


    const polygonSource = new VectorSource({
      features: toFeatures(data.wilayah)
    });

    const lineSource = new VectorSource({
      features: toFeatures(data.drainase)
    });

    const pointSource = new VectorSource({
      features: toFeatures(data.genangan)
    });

    // Area survei
    const polygonStyle = new Style({
      fill: new Fill({
        color: 'rgba(0, 150, 180, 0.40)'
      }),
      stroke: new Stroke({
        color: '#007C91',
        width: 3
      })
    });

    const polygonLayer = new VectorLayer({
      source: polygonSource,
      style: (feature) =>
        matchRegion(feature) ? polygonStyle : null
    });


    // Jaringan drainase
    const lineLayer = new VectorLayer({
      source: lineSource,
      style: (feature) => {
        if (!matchRegion(feature)) return null;
        const kondisi = String(
          feature.get('Kondisi') ??
          feature.get('kondisi') ??
          ''
        ).trim();

        return makeStyle(
          conditionColors[kondisi] ?? '#8297a0',
          5
        );
      }
    });

    // Filter khusus titik genangan
    function matchPoint(feature) {
      const kategori = String(
        feature.get('Kategori') ??
        feature.get('kategori') ??
        ''
      ).trim().toLowerCase();

      const pilihan = pointFilter.value.trim().toLowerCase();

      return pilihan === 'semua' || kategori === pilihan;
    }

    // Titik genangan
    const pointLayer = new VectorLayer({
      source: pointSource,
      style: (feature) => {
      if (!matchRegion(feature) || !matchPoint(feature)) {
        return null;
      }
        const kategori = String(
          feature.get('Kategori') ??
          feature.get('kategori') ??
          ''
        ).trim();

        const tinggi = Number(
          feature.get('tinggi_genangan_cm') ?? 0
        );

        const radius = 6 + Math.min(
          Math.max(tinggi, 0) / 10,
          6
        );

        return new Style({
          image: new CircleStyle({
            radius,
            fill: new Fill({
              color: pointColors[kategori] ?? '#138AC1'
            }),
            stroke: new Stroke({
              color: '#FFFFFF',
              width: 2.5
            })
          })
        });
      }
    });

    const map = new Map({
      target: 'map',
      layers: [
        new TileLayer({ source: new OSM() }),
        polygonLayer,
        lineLayer,
        pointLayer
      ],
      view: new View({
        center: fromLonLat([101.455, 0.52]),
        zoom: 12
      })
    });

    function fitMap(duration = 0) {
      const extent = createEmpty();
      let hasFeatures = false;

      [polygonSource, lineSource, pointSource].forEach((source) => {
        if (source.getFeatures().length > 0) {
          extend(extent, source.getExtent());
          hasFeatures = true;
        }
      });

      if (hasFeatures) {
        map.getView().fit(extent, {
          padding: [45, 45, 45, 45],
          maxZoom: 15,
          duration
        });
      }
    }

    fitMap();

    // Popup informasi
    const popup = new Overlay({
      element: popupElement,
      positioning: 'bottom-center',
      stopEvent: true,
      offset: [0, -10],
      autoPan: {
        animation: { duration: 200 }
      }
    });

    map.addOverlay(popup);

    function hidePopup() {
      popup.setPosition(undefined);
      popupElement.hidden = true;
    }

    document.querySelector('#popup-close')
      .addEventListener('click', hidePopup);

    map.on('singleclick', (event) => {
      const feature = map.forEachFeatureAtPixel(
        event.pixel,
        (found) => found,
        { hitTolerance: 6 }
      );

      if (!feature) {
        hidePopup();
        return;
      }

      const attrs = feature.getProperties();
      const geoType = feature.getGeometry().getType();

      popupDetail.replaceChildren();

      let details = [];

      if (geoType === 'Point' || geoType === 'MultiPoint') {
        popupType.textContent = 'TITIK GENANGAN';
        popupName.textContent = getValue(
          attrs.Lokasi ?? attrs.Name
        );

        details = [
          ['Kode Titik', attrs.Name],
          ['Lokasi', attrs.Lokasi],
          ['Kategori', attrs.Kategori],
          [
            'Tinggi Genangan',
            attrs.tinggi_genangan_cm != null
              ? `${attrs.tinggi_genangan_cm} cm`
              : '—'
          ],
          ['Tanggal Survei', formatDate(attrs.tanggal_survei)]
        ];

      } else if (
        geoType === 'LineString' ||
        geoType === 'MultiLineString'
      ) {
        popupType.textContent = 'JARINGAN DRAINASE';
        popupName.textContent = getValue(
          attrs.Lokasi ?? attrs.Name
        );

        details = [
          ['Kode Drainase', attrs.Name],
          ['Lokasi', attrs.Lokasi],
          ['Kondisi', attrs.Kondisi ?? attrs.kondisi],
          ['Masalah', attrs.Masalah ?? attrs.masalah],
          [
            'Lebar Saluran',
            attrs.Lebar_m != null
              ? `${attrs.Lebar_m} m`
              : '—'
          ],
          [
            'Kedalaman Saluran',
            attrs.Kedalaman != null
              ? `${attrs.Kedalaman} m`
              : '—'
          ]
        ];

      } else if (
        geoType === 'Polygon' ||
        geoType === 'MultiPolygon'
      ) {
        popupType.textContent = 'AREA SURVEI';
        popupName.textContent = getValue(
          attrs.Kelurahan ?? attrs.Name
        );

        details = [
          ['Kode Area', attrs.Name],
          ['Kecamatan', attrs.Kecamatan],
          ['Kelurahan', attrs.Kelurahan],
          [
            'Luas Area',
            attrs.Luas_km2 != null
              ? `${attrs.Luas_km2} km²`
              : '—'
          ]
        ];

      } else {
        hidePopup();
        return;
      }

      details.forEach(([label, value]) => {
        const row = document.createElement('div');
        row.textContent = `${label}: ${getValue(value)}`;
        popupDetail.appendChild(row);
      });

      const foto = attrs.Foto;

      if (typeof foto === 'string' && foto.startsWith('/foto/')) {
        const img = document.createElement('img');


        img.src = attrs.FotoVersi
          ? `${foto}?v=${encodeURIComponent(attrs.FotoVersi)}`
          : foto;
        img.alt = `Foto survei ${attrs.Name ?? ''}`;
        img.className = 'popup-photo';
        img.loading = 'lazy';
        img.onload = () => {
          popup.panIntoView({
            margin: 20,
            animation: {
              duration: 250
            }
          });
        };
        img.onerror = () => img.remove();

        popupDetail.appendChild(img);
      }

      popupElement.hidden = false;

      const mapHeight = map.getSize()[1];
      const spaceAbove = event.pixel[1];
      const spaceBelow = mapHeight - event.pixel[1];

      const showBelow = spaceBelow > spaceAbove;

      popup.setPositioning(
        showBelow ? 'top-center' : 'bottom-center'
      );

      popup.setOffset(
        showBelow ? [0, 12] : [0, -12]
      );

      popup.setPosition(event.coordinate);

      popup.panIntoView({
        margin: 20,
        animation: {
          duration: 300
        }
      });

    });

    // Menghitung objek yang ditampilkan
    function updateCount() {
      const totalLines = lineSource.getFeatures()
        .filter(matchRegion).length;

      const totalPoints = pointSource.getFeatures()
        .filter(feature =>
          matchRegion(feature) && matchPoint(feature)
        ).length;

      const totalAreas = polygonSource.getFeatures()
        .filter(matchRegion).length;

      visibleLines.textContent = lineToggle.checked
        ? totalLines : 0;

      visiblePoints.textContent = pointToggle.checked
        ? totalPoints : 0;

      visibleAreas.textContent = polygonToggle.checked
        ? totalAreas : 0;
    }

    // Filter kategori titik genangan
    pointFilter.addEventListener('change', () => {
      pointLayer.changed();
      updateCount();
      hidePopup();
    });

    function refreshRegion() {
      lineLayer.changed();
      pointLayer.changed();
      polygonLayer.changed();

      updateCount();
      hidePopup();

      if (
        districtFilter.value === 'Semua' &&
        villageFilter.value === 'Semua'
      ) {
        fitMap(400);
        return;
      }

      const areaCodes = new Set(
        selectedAreas().map(area => area.properties?.Name)
      );

      const selectedFeatures = polygonSource.getFeatures()
        .filter(feature =>
          areaCodes.has(feature.get('Name'))
        );

      if (selectedFeatures.length === 0) return;

      const regionExtent = createEmpty();

      selectedFeatures.forEach(feature => {
        extend(
          regionExtent,
          feature.getGeometry().getExtent()
        );
      });

      map.getView().fit(regionExtent, {
        padding: [75, 75, 75, 75],
        maxZoom: 15,
        duration: 500
      });
    }

    districtFilter.addEventListener('change', () => {
      updateVillages();
      refreshRegion();
    });

    villageFilter.addEventListener('change', refreshRegion);


    // Checkbox layer
    lineToggle.addEventListener('change', () => {
      lineLayer.setVisible(lineToggle.checked);
      updateCount();
      hidePopup();
    });

    pointToggle.addEventListener('change', () => {
      pointLayer.setVisible(pointToggle.checked);
      updateCount();
      hidePopup();
    });

    polygonToggle.addEventListener('change', () => {
      polygonLayer.setVisible(polygonToggle.checked);
      updateCount();
      hidePopup();
    });

    // Reset tampilan peta
    document.querySelector('#reset-map')
      .addEventListener('click', () => {
        pointFilter.value = 'Semua';
        districtFilter.value = 'Semua';
        updateVillages();
        villageFilter.value = 'Semua';

        lineToggle.checked = true;
        pointToggle.checked = true;
        polygonToggle.checked = true;

        lineLayer.setVisible(true);
        pointLayer.setVisible(true);
        polygonLayer.setVisible(true);

        pointLayer.changed();
        lineLayer.changed();
        polygonLayer.changed();

        updateCount();
        hidePopup();
        fitMap(350);
      });

    updateCount();
    mapStatus.textContent = '3 layer siap';

  } catch (error) {
    mapStatus.textContent = 'Data gagal dimuat';
    showError(error.message);
    console.error('Gagal memuat peta:', error);
  }
}

createMap();
