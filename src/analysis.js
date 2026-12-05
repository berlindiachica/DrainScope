
import 'ol/ol.css';
import Map from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import VectorLayer from 'ol/layer/Vector.js';
import VectorSource from 'ol/source/Vector.js';
import OSM from 'ol/source/OSM.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import { fromLonLat } from 'ol/proj.js';
import { createEmpty, extend } from 'ol/extent.js';
import { Fill, Stroke, Style, Circle as CircleStyle } from 'ol/style.js';
import { buffer } from '@turf/buffer';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { loadData, initLayout, showError } from './common.js';

initLayout();

const format = new GeoJSON();
const radiusSelect = document.querySelector('#radius');
const rankingList = document.querySelector('#ranking-list');
const runButton = document.querySelector('#run-analysis');
const exportButton = document.querySelector('#export-analysis');

const pointColors = {
  Rendah: '#22A06B',
  Sedang: '#F59E0B',
  Tinggi: '#E5484D'
};

function featuresFromGeoJSON(geojson) {
  return format.readFeatures(geojson, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857'
  });
}

function getPointId(feature) {
  return String(
    feature.id ??
    feature.properties?.OID ??
    feature.properties?.Name ??
    ''
  );
}

async function initAnalysis() {
  try {
    const data = await loadData();

    const allPoints = data.genangan.features;
    let exportData = null;

    const badLines = data.drainase.features.filter((feature) => {
      const kondisi = String(
        feature.properties?.Kondisi ??
        feature.properties?.kondisi ??
        ''
      ).trim().toLowerCase();

      return kondisi === 'buruk';
    });

    const bufferSource = new VectorSource();
    const selectedBufferSource = new VectorSource();

    let affectedIds = new Set();

    // Layer area survei
    const areaLayer = new VectorLayer({
      source: new VectorSource({
        features: featuresFromGeoJSON(data.wilayah)
      }),
      style: new Style({
        fill: new Fill({
          color: 'rgba(0, 150, 180, 0.15)'
        }),
        stroke: new Stroke({
          color: '#007C91',
          width: 2
        })
      })
    });

    // Layer hasil buffer
    const bufferLayer = new VectorLayer({
      source: bufferSource,
      style: new Style({
        fill: new Fill({
          color: 'rgba(231, 107, 115, 0.23)'
        }),
        stroke: new Stroke({
          color: '#CB4D58',
          width: 2
        })
      })
    });


    const selectedBufferLayer = new VectorLayer({
      source: selectedBufferSource,
      style: new Style({
        fill: new Fill({
          color: 'rgba(0, 153, 168, 0.28)'
        }),
        stroke: new Stroke({
          color: '#0099A8',
          width: 3
        })
      })
    });


    // Layer drainase buruk
    const badLineLayer = new VectorLayer({
      source: new VectorSource({
        features: featuresFromGeoJSON({
          type: 'FeatureCollection',
          features: badLines
        })
      }),
      style: new Style({
        stroke: new Stroke({
          color: '#E76C70',
          width: 5,
          lineCap: 'round',
          lineJoin: 'round'
        })
      })
    });

    // Layer titik genangan
    const pointLayer = new VectorLayer({
      source: new VectorSource({
        features: featuresFromGeoJSON(data.genangan)
      }),

      style: (feature) => {
        const kategori = String(
          feature.get('Kategori') ?? 'Rendah'
        ).trim();

        const tinggi = Number(
          feature.get('tinggi_genangan_cm') ?? 0
        );

        const id = String(
          feature.getId() ??
          feature.get('OID') ??
          feature.get('Name') ??
          ''
        );

        const isAffected = affectedIds.has(id);
        const radius = 6 + Math.min(
          Math.max(tinggi, 0) / 10,
          6
        );

        return new Style({
          image: new CircleStyle({
            radius: radius + (isAffected ? 2 : 0),
            fill: new Fill({
              color: pointColors[kategori] ?? '#138AC1'
            }),
            stroke: new Stroke({
              color: isAffected ? '#243746' : '#FFFFFF',
              width: isAffected ? 3 : 2
            })
          })
        });
      }
    });

    const map = new Map({
      target: 'analysis-map',
      layers: [
        new TileLayer({
          source: new OSM()
        }),
        areaLayer,
        bufferLayer,
        selectedBufferLayer,
        badLineLayer,
        pointLayer
      ],
      view: new View({
        center: fromLonLat([101.455, 0.52]),
        zoom: 12
      })
    });

    // Menampilkan seluruh lokasi survei
    const extent = createEmpty();
    let hasFeatures = false;

    [
      areaLayer.getSource(),
      badLineLayer.getSource(),
      pointLayer.getSource()
    ].forEach((source) => {
      if (source.getFeatures().length > 0) {
        extend(extent, source.getExtent());
        hasFeatures = true;
      }
    });

    if (hasFeatures) {
      map.getView().fit(extent, {
        padding: [40, 40, 40, 40],
        maxZoom: 15
      });
    }

    function calculate() {
      const meters = Number(radiusSelect.value);

      document.querySelector('#radius-caption').textContent =
        meters;

      // Membuat buffer setiap drainase buruk
      const bufferedLines = badLines.map((line) => {
        const zone = buffer(line, meters, {
          units: 'meters',
          steps: 24
        });

        if (!zone) {
          throw new Error(
            `Buffer gagal dibuat untuk ${line.properties?.Name ?? 'drainase'}`
          );
        }

        return { line, zone };
      });

      const bufferCollection = {
        type: 'FeatureCollection',
        features: bufferedLines.map((item) => item.zone)
      };

      bufferSource.clear();
      selectedBufferSource.clear();
      bufferSource.addFeatures(
        featuresFromGeoJSON(bufferCollection)
      );

      // Mengidentifikasi titik dalam minimal satu buffer
      const affected = allPoints.filter((point) =>
        bufferedLines.some((item) =>
          booleanPointInPolygon(point, item.zone)
        )
      );

      affectedIds = new Set(
        affected.map((point) => getPointId(point))
      );

      pointLayer.changed();

      // Menghitung titik di dalam dan di luar buffer
      const totalAffected = affected.length;
      const outsidePoints = allPoints.length - totalAffected;

      document.querySelector('#bad-drains').textContent =
        badLines.length;

      document.querySelector('#affected-points').textContent =
        totalAffected;

      document.querySelector('#affected-areas').textContent =
        outsidePoints;

      // Menghitung titik genangan untuk setiap saluran
      const results = bufferedLines.map(({ line, zone }) => {
        const nearbyPoints = allPoints.filter((point) =>
          booleanPointInPolygon(point, zone)
        );

        const kategoriCount = {
          Rendah: 0,
          Sedang: 0,
          Tinggi: 0
        };

        nearbyPoints.forEach((point) => {
          const kategori = String(
            point.properties?.Kategori ?? ''
          ).trim();

          if (kategori in kategoriCount) {
            kategoriCount[kategori]++;
          }
        });

        return {
          code: line.properties?.Name ?? '—',
          name: line.properties?.Lokasi ?? 'Lokasi tidak tersedia',
          count: nearbyPoints.length,
          rendah: kategoriCount.Rendah,
          sedang: kategoriCount.Sedang,
          tinggi: kategoriCount.Tinggi
        };
      });

      // Saluran dengan titik terbanyak ditempatkan di atas
      results.sort((a, b) =>
        b.count - a.count ||
        b.tinggi - a.tinggi ||
        b.sedang - a.sedang ||
        a.code.localeCompare(b.code)
      );

      exportData = {
        informasi: {
          project: 'DrainScope',
          metode: 'Buffer Analysis dan Spatial Overlay',
          radius_meter: meters,
          tanggal_ekspor: new Date().toISOString()
        },

        ringkasan: {
          jumlah_drainase_buruk: badLines.length,
          total_titik_genangan: allPoints.length,
          titik_dalam_buffer: totalAffected,
          titik_di_luar_buffer: outsidePoints
        },

        zona_buffer: bufferCollection,

        titik_teridentifikasi: {
          type: 'FeatureCollection',
          features: affected
        },

        prioritas_drainase: results
      };


      rankingList.replaceChildren();

      results.forEach((result, index) => {
        const row = document.createElement('div');
        row.className = 'ranking-item';

        const number = document.createElement('span');
        number.className = 'rank-number';
        number.textContent = String(index + 1).padStart(2, '0');

        const content = document.createElement('div');
        content.className = 'rank-content';

        const name = document.createElement('strong');
        name.textContent = result.name;

        const desc = document.createElement('p');

        desc.textContent = result.count > 0
          ? `${result.code} · Tinggi ${result.tinggi}, Sedang ${result.sedang}, Rendah ${result.rendah}`
          : `${result.code} · Tidak ada titik dalam radius ini`;

        content.append(name, desc);

        const count = document.createElement('span');
        count.className = 'rank-count';
        count.textContent = result.count;

        const small = document.createElement('small');
        small.textContent = ' titik';
        count.appendChild(small);


      row.append(number, content, count);


      const selected = bufferedLines.find(
        ({ line }) => line.properties?.Name === result.code
      );

      if (selected) {
        row.style.cursor = 'pointer';
        row.title = `Lihat area ${result.name}`;

        row.addEventListener('click', () => {
          selectedBufferSource.clear();

          selectedBufferSource.addFeatures(
            featuresFromGeoJSON(selected.zone)
          );

          map.getView().fit(selectedBufferSource.getExtent(), {
            padding: [80, 80, 80, 80],
            maxZoom: 14,
            duration: 600
          });

          rankingList.querySelectorAll('.ranking-item')
            .forEach(item => {
              item.style.background = '';
            });

          row.style.background = '#EAF8F8';
        });
      }

      rankingList.appendChild(row);

      });

      if (results.length === 0) {
        rankingList.textContent =
          'Tidak ditemukan saluran drainase buruk untuk dianalisis.';
      }
    }

    exportButton.addEventListener('click', () => {
      if (!exportData) {
        showError('Jalankan analisis terlebih dahulu');
        return;
      }

      const json = JSON.stringify(exportData, null, 2);

      const blob = new Blob([json], {
        type: 'application/json'
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download =
        `hasil_analisis_buffer_${exportData.informasi.radius_meter}m.json`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });


    runButton.addEventListener('click', () => {
      try {
        calculate();
      } catch (error) {
        showError(error.message);
        console.error('Analisis gagal:', error);
      }
    });

    calculate();

  } catch (error) {
    rankingList.textContent = 'Tidak dapat memproses data.';
    showError(error.message);
    console.error('Gagal memuat analisis:', error);
  }
}

initAnalysis();
