const express = require('express');
const cors = require('cors');
const session = require('express-session');
const FileStore = require('session-file-store')(session);
const bcrypt = require('bcryptjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const multer = require('multer');

require('dotenv').config({
  path: path.join(__dirname, '..', '.env')
});

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 3001;

if (!process.env.SESSION_SECRET || !process.env.ADMIN_PASSWORD_HASH) {
  throw new Error('Konfigurasi login pada file .env belum lengkap');
}

const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  process.env.RENDER_EXTERNAL_URL?.replace(/\/$/, '')
].filter(Boolean);

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));

app.use(express.json({ limit: '32kb' }));

app.use(session({
  name: 'drainscope.sid',
  secret: process.env.SESSION_SECRET,
  store: new FileStore({
    path: path.join(__dirname, '.sessions'),
    ttl: 7 * 24 * 60 * 60,
    retries: 1
  }),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

const files = {
  drainase: 'drainase.json',
  genangan: 'titik_genangan.json',
  wilayah: 'wilayah.json'
};

function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) {
    return next();
  }

  return res.status(401).json({
    message: 'Silakan login sebagai admin'
  });
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'DrainScope API aktif'
  });
});

app.get('/api/data/:jenis', async (req, res) => {
  const file = files[req.params.jenis];

  if (!file) {
    return res.status(404).json({
      message: 'Jenis data tidak ditemukan'
    });
  }

  try {
    const filePath = path.join(
      __dirname,
      '..',
      'public',
      'data',
      file
    );

    const content = await fs.readFile(filePath, 'utf8');
    const data = JSON.parse(content);

    res.json(data);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Gagal membaca data survei'
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body ?? {};

    if (
      typeof username !== 'string' ||
      typeof password !== 'string' ||
      password.length > 128
    ) {
      return res.status(400).json({
        message: 'Username atau password tidak valid'
      });
    }

    const adminUsername = process.env.ADMIN_USERNAME || 'admin';
    const userUsername = process.env.USER_USERNAME || 'user';
    let role = null;

    if (
      username === adminUsername &&
      await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH)
    ) {
      role = 'admin';
    } else if (
      userUsername !== adminUsername &&
      username === userUsername &&
      process.env.USER_PASSWORD_HASH &&
      await bcrypt.compare(password, process.env.USER_PASSWORD_HASH)
    ) {
      role = 'user';
    }

    if (!role) {
      return res.status(401).json({
        message: 'Username atau password salah'
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        return res.status(500).json({
          message: 'Gagal membuat sesi login'
        });
      }

      req.session.isAdmin = role === 'admin';
      req.session.role = role;
      req.session.username = username;

      req.session.save((saveError) => {
        if (saveError) {
          return res.status(500).json({
            message: 'Gagal menyimpan sesi login'
          });
        }

        return res.json({
          success: true,
          message: 'Login berhasil',
          username,
          role
        });
      });
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Terjadi kesalahan saat login'
    });
  }
});

app.get('/api/auth/me', (req, res) => {
  const role = req.session?.role || (req.session?.isAdmin ? 'admin' : null);
  if (!role) {
    return res.status(401).json({
      authenticated: false
    });
  }

  res.json({
    authenticated: true,
    username: req.session.username,
    role
  });
});

app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: 'Gagal logout'
      });
    }

    res.clearCookie('drainscope.sid');

    res.json({
      success: true,
      message: 'Logout berhasil'
    });
  });
});

app.get('/api/admin/check', requireAdmin, (req, res) => {
  res.json({
    success: true,
    message: 'Akses admin diizinkan'
  });
});

app.post('/api/admin/genangan', requireAdmin, async (req, res) => {
  try {
    const {
      Lokasi,
      Kategori,
      tinggi_genangan_cm,
      longitude,
      latitude
    } = req.body ?? {};

    const kategoriValid = ['Rendah', 'Sedang', 'Tinggi'];

    if (
      typeof Lokasi !== 'string' ||
      !Lokasi.trim() ||
      Lokasi.length > 200 ||
      !kategoriValid.includes(Kategori) ||
      typeof tinggi_genangan_cm !== 'number' ||
      !Number.isFinite(tinggi_genangan_cm) ||
      tinggi_genangan_cm < 0 ||
      typeof longitude !== 'number' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180 ||
      typeof latitude !== 'number' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      return res.status(400).json({
        message: 'Data titik genangan tidak valid'
      });
    }

    const filePath = path.join(
      __dirname,
      '..',
      'public',
      'data',
      'titik_genangan.json'
    );

    const content = await fs.readFile(filePath, 'utf8');
    const geojson = JSON.parse(content);

    if (
      geojson.type !== 'FeatureCollection' ||
      !Array.isArray(geojson.features)
    ) {
      return res.status(500).json({
        message: 'Format GeoJSON tidak valid'
      });
    }

const fotoDir = path.join(
  __dirname,
  '..',
  'public',
  'foto'
);

let nextId = 1;
let kode;

while (true) {
  kode = `P${String(nextId).padStart(2, '0')}`;

  const kodeDipakai = geojson.features.some(
    (feature) => feature.properties?.Name === kode
  );

  let fotoSudahAda = false;

  try {
    await fs.access(path.join(fotoDir, `${kode}.jpg`));
    fotoSudahAda = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (!kodeDipakai && !fotoSudahAda) {
    break;
  }

  nextId++;
}


    const newFeature = {
      type: 'Feature',
      id: nextId,
      geometry: {
        type: 'Point',
        coordinates: [longitude, latitude, 0]
      },
      properties: {
        OID: nextId,
        Name: kode,
        Lokasi: Lokasi.trim(),
        Kategori,
        tinggi_genangan_cm,
        tanggal_survei: Date.now(),
        Foto: null,
        FotoDummy: false
      }
    };

    geojson.features.push(newFeature);

    await fs.writeFile(
      filePath,
      JSON.stringify(geojson, null, 2),
      'utf8'
    );

    res.status(201).json({
      success: true,
      message: 'Titik genangan berhasil ditambahkan',
      data: newFeature
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Gagal menyimpan titik genangan'
    });
  }
});


app.patch('/api/admin/genangan/:kode', requireAdmin, async (req, res) => {
  try {
    if (!allowedOrigins.includes(req.get('origin'))) {
      return res.status(403).json({ message: 'Permintaan tidak diizinkan' });
    }

    const kode = req.params.kode;

    const {
      Lokasi,
      Kategori,
      tinggi_genangan_cm,
      longitude,
      latitude,
      tanggal_survei
    } = req.body ?? {};

    const kategoriValid = ['Rendah', 'Sedang', 'Tinggi'];
    
    const formatTanggalValid =
    typeof tanggal_survei === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(tanggal_survei);

    let timestampSurvei = NaN;

    if (formatTanggalValid) {
    const [tahun, bulan, hari] = tanggal_survei
        .split('-')
        .map(Number);

    const tanggalCek = new Date(
        Date.UTC(tahun, bulan - 1, hari)
    );

    const tanggalValid =
        tanggalCek.getUTCFullYear() === tahun &&
        tanggalCek.getUTCMonth() === bulan - 1 &&
        tanggalCek.getUTCDate() === hari;

    if (tanggalValid) {
        timestampSurvei = Date.parse(
        `${tanggal_survei}T12:00:00+07:00`
        );
    }
    }

    if (
      !/^P\d{2,}$/.test(kode) ||
      typeof Lokasi !== 'string' ||
      !Lokasi.trim() ||
      Lokasi.length > 200 ||
      !kategoriValid.includes(Kategori) ||
      typeof tinggi_genangan_cm !== 'number' ||
      !Number.isFinite(tinggi_genangan_cm) ||
      tinggi_genangan_cm < 0 ||
      typeof longitude !== 'number' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180 ||
      typeof latitude !== 'number' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90 || (
    tanggal_survei !== undefined &&
    !Number.isFinite(timestampSurvei)
    )
    ) {
      return res.status(400).json({
        message: 'Data yang dimasukkan tidak valid'
      });
    }

    const filePath = path.join(
      __dirname,
      '..',
      'public',
      'data',
      'titik_genangan.json'
    );

    const content = await fs.readFile(filePath, 'utf8');
    const geojson = JSON.parse(content);

    if (
      geojson.type !== 'FeatureCollection' ||
      !Array.isArray(geojson.features)
    ) {
      return res.status(500).json({
        message: 'Format data JSON tidak valid'
      });
    }

    const feature = geojson.features.find(
      item => item.properties?.Name === kode
    );

    if (!feature) {
      return res.status(404).json({
        message: 'Titik genangan tidak ditemukan'
      });
    }

    feature.properties.Lokasi = Lokasi.trim();
    if (tanggal_survei !== undefined) {
    feature.properties.tanggal_survei = timestampSurvei;
    }
    feature.properties.Kategori = Kategori;
    feature.properties.tinggi_genangan_cm = tinggi_genangan_cm;

    feature.geometry.coordinates = [
      longitude,
      latitude,
      0
    ];

    await fs.writeFile(
      filePath,
      JSON.stringify(geojson, null, 2),
      'utf8'
    );

    res.json({
      success: true,
      message: 'Data titik genangan berhasil diperbarui',
      data: feature
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Gagal memperbarui titik genangan'
    });
  }
});

const uploadJpg = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 0
  },
  fileFilter: (req, file, cb) => {
    const validName = /\.jpe?g$/i.test(file.originalname);
    const validType = file.mimetype === 'image/jpeg';

    if (!validName || !validType) {
      return cb(new Error('Foto harus berformat JPG/JPEG'));
    }

    cb(null, true);
  }
}).single('foto');

app.post(
  '/api/admin/genangan/:kode/foto',
  requireAdmin,
  (req, res, next) => {
    const origin = req.get('origin');

    if (!allowedOrigins.includes(origin)) {
      return res.status(403).json({
        message: 'Asal permintaan tidak diizinkan'
      });
    }

    uploadJpg(req, res, (error) => {
      if (error) {
        return res.status(
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
        ).json({
          message: error.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran foto maksimal 5 MB'
            : error.message
        });
      }

      next();
    });
  },
  async (req, res) => {
    try {
      const kode = req.params.kode;

      if (!/^P\d{2,}$/.test(kode)) {
        return res.status(400).json({
          message: 'Kode titik tidak valid'
        });
      }

      if (!req.file) {
        return res.status(400).json({
          message: 'Pilih foto terlebih dahulu'
        });
      }

      const bytes = req.file.buffer;

      const isJpg =
        bytes.length >= 4 &&
        bytes[0] === 0xFF &&
        bytes[1] === 0xD8 &&
        bytes[2] === 0xFF &&
        bytes[bytes.length - 2] === 0xFF &&
        bytes[bytes.length - 1] === 0xD9;

      if (!isJpg) {
        return res.status(400).json({
          message: 'Isi file bukan gambar JPG yang valid'
        });
      }

      const jsonPath = path.join(
        __dirname, '..', 'public', 'data',
        'titik_genangan.json'
      );

      const geojson = JSON.parse(
        await fs.readFile(jsonPath, 'utf8')
      );

      const feature = geojson.features.find(
        item => item.properties?.Name === kode
      );

      if (!feature) {
        return res.status(404).json({
          message: 'Titik genangan tidak ditemukan'
        });
      }

      const fotoDir = path.join(
        __dirname, '..', 'public', 'foto'
      );

      await fs.mkdir(fotoDir, { recursive: true });

      const filename = `${kode}.jpg`;
      const fotoPath = path.join(fotoDir, filename);

      await fs.writeFile(fotoPath, bytes);

      feature.properties.Foto = `/foto/${filename}`;
      feature.properties.FotoDummy = false;
      feature.properties.FotoVersi = Date.now();

      await fs.writeFile(
        jsonPath,
        JSON.stringify(geojson, null, 2),
        'utf8'
      );

      res.json({
        success: true,
        message: 'Foto berhasil disimpan',
        kode,
        foto: feature.properties.Foto
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: 'Gagal menyimpan foto'
      });
    }
  }
);

app.delete('/api/admin/genangan/:kode', requireAdmin, async (req, res) => {
  try {
    const origin = req.get('origin');

    if (!allowedOrigins.includes(origin)) {
      return res.status(403).json({
        message: 'Permintaan tidak diizinkan'
      });
    }

    const kode = req.params.kode;

    if (!/^P\d{2,}$/.test(kode)) {
      return res.status(400).json({
        message: 'Kode titik tidak valid'
      });
    }

    const filePath = path.join(
      __dirname,
      '..',
      'public',
      'data',
      'titik_genangan.json'
    );

    const content = await fs.readFile(filePath, 'utf8');
    const geojson = JSON.parse(content);

    if (
      geojson.type !== 'FeatureCollection' ||
      !Array.isArray(geojson.features)
    ) {
      return res.status(500).json({
        message: 'Format data tidak valid'
      });
    }

    const index = geojson.features.findIndex(
      (feature) => feature.properties?.Name === kode
    );

    if (index === -1) {
      return res.status(404).json({
        message: 'Titik genangan tidak ditemukan'
      });
    }

    geojson.features.splice(index, 1);

    const tempPath = `${filePath}.${process.pid}.tmp`;

    await fs.writeFile(
      tempPath,
      JSON.stringify(geojson, null, 2),
      'utf8'
    );

    await fs.rename(tempPath, filePath);

    const fotoPath = path.join(
      __dirname,
      '..',
      'public',
      'foto',
      `${kode}.jpg`
    );

    let photoWarning = null;

    try {
      await fs.rm(fotoPath, { force: true });
    } catch (error) {
      console.error('Gagal menghapus foto:', error);
      photoWarning = 'Data dihapus, tetapi file foto belum terhapus';
    }

    res.json({
      success: true,
      message: `Titik ${kode} berhasil dihapus`,
      kode,
      photoWarning
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: 'Gagal menghapus titik genangan'
    });
  }
});


const layerEditConfig = {
  drainase: {
    file: 'drainase.json',
    prefix: 'L'
  },
  wilayah: {
    file: 'wilayah.json',
    prefix: 'A'
  }
};

function getLayerEditConfig(jenis, kode) {
  const config = layerEditConfig[jenis];

  if (!config) return null;

  const kodeValid = new RegExp(
    `^${config.prefix}\\d{2,}$`
  ).test(kode);

  return kodeValid ? config : null;
}

function parseTanggalSurvei(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const [tahun, bulan, hari] = value.split('-').map(Number);

  if (tahun < 1900 || tahun > 2100) {
    return null;
  }

  const cek = new Date(Date.UTC(tahun, bulan - 1, hari));

  const valid =
    cek.getUTCFullYear() === tahun &&
    cek.getUTCMonth() === bulan - 1 &&
    cek.getUTCDate() === hari;

  if (!valid) return null;

  return Date.parse(`${value}T12:00:00+07:00`);
}

app.patch(
  '/api/admin/layer/:jenis/:kode',
  requireAdmin,
  async (req, res) => {
    try {
      if (!allowedOrigins.includes(req.get('origin'))) {
        return res.status(403).json({
          message: 'Permintaan tidak diizinkan'
        });
      }

      const { jenis, kode } = req.params;
      const config = getLayerEditConfig(jenis, kode);

      if (!config) {
        return res.status(400).json({
          message: 'Jenis data atau kode tidak valid'
        });
      }


    const { Nama, tanggal_survei } = req.body ?? {};

    const ubahNama = Nama !== undefined;
    const ubahTanggal = tanggal_survei !== undefined;

    const timestamp = ubahTanggal
    ? parseTanggalSurvei(tanggal_survei)
    : null;

    if (
    (ubahNama && (
        typeof Nama !== 'string' ||
        !Nama.trim() ||
        Nama.length > 200
    )) ||
    (ubahTanggal && timestamp === null)
    ) {
    return res.status(400).json({
        message: 'Nama atau tanggal survei tidak valid'
    });
    }

      const filePath = path.join(
        __dirname, '..', 'public', 'data', config.file
      );

      const geojson = JSON.parse(
        await fs.readFile(filePath, 'utf8')
      );

      if (
        geojson.type !== 'FeatureCollection' ||
        !Array.isArray(geojson.features)
      ) {
        return res.status(500).json({
          message: 'Format GeoJSON tidak valid'
        });
      }

      const feature = geojson.features.find(
        item => item.properties?.Name === kode
      );

      if (!feature) {
        return res.status(404).json({
          message: 'Data tidak ditemukan'
        });
      }

    if (ubahNama) {
    feature.properties.Nama = Nama.trim();
    }

    if (ubahTanggal) {
    feature.properties.tanggal_survei = timestamp;
    }
      feature.properties.Foto ??= null;
      feature.properties.FotoDummy ??= false;

      await fs.writeFile(
        filePath,
        JSON.stringify(geojson, null, 2),
        'utf8'
      );

      res.json({
        success: true,
        message: `${kode} berhasil diperbarui`,
        data: feature
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: 'Gagal memperbarui data'
      });
    }
  }
);

app.post(
  '/api/admin/layer/:jenis/:kode/foto',
  requireAdmin,
  (req, res, next) => {
    if (!allowedOrigins.includes(req.get('origin'))) {
      return res.status(403).json({
        message: 'Permintaan tidak diizinkan'
      });
    }

    const config = getLayerEditConfig(
      req.params.jenis,
      req.params.kode
    );

    if (!config) {
      return res.status(400).json({
        message: 'Jenis data atau kode tidak valid'
      });
    }

    uploadJpg(req, res, (error) => {
      if (error) {
        return res.status(
          error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
        ).json({
          message: error.code === 'LIMIT_FILE_SIZE'
            ? 'Ukuran foto maksimal 5 MB'
            : error.message
        });
      }

      next();
    });
  },
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: 'Pilih foto JPG terlebih dahulu'
        });
      }

      const bytes = req.file.buffer;

      const isJpg =
        bytes.length >= 4 &&
        bytes[0] === 0xFF &&
        bytes[1] === 0xD8 &&
        bytes[2] === 0xFF &&
        bytes[bytes.length - 2] === 0xFF &&
        bytes[bytes.length - 1] === 0xD9;

      if (!isJpg) {
        return res.status(400).json({
          message: 'Isi file bukan JPG yang valid'
        });
      }

      const { jenis, kode } = req.params;
      const config = getLayerEditConfig(jenis, kode);

      const jsonPath = path.join(
        __dirname, '..', 'public', 'data', config.file
      );

      const geojson = JSON.parse(
        await fs.readFile(jsonPath, 'utf8')
      );

      if (
        geojson.type !== 'FeatureCollection' ||
        !Array.isArray(geojson.features)
      ) {
        return res.status(500).json({
          message: 'Format GeoJSON tidak valid'
        });
      }

      const feature = geojson.features.find(
        item => item.properties?.Name === kode
      );

      if (!feature) {
        return res.status(404).json({
          message: 'Data tidak ditemukan'
        });
      }

      const fotoDir = path.join(
        __dirname, '..', 'public', 'foto'
      );

      await fs.mkdir(fotoDir, { recursive: true });

      const fotoPath = path.join(
        fotoDir,
        `${kode}.jpg`
      );

      await fs.writeFile(fotoPath, bytes);

      feature.properties.Foto = `/foto/${kode}.jpg`;
      feature.properties.FotoDummy = false;
      feature.properties.FotoVersi = Date.now();

      await fs.writeFile(
        jsonPath,
        JSON.stringify(geojson, null, 2),
        'utf8'
      );

      res.json({
        success: true,
        message: `Foto ${kode} berhasil disimpan`,
        foto: feature.properties.Foto
      });

    } catch (error) {
      console.error(error);

      res.status(500).json({
        message: 'Gagal menyimpan foto'
      });
    }
  }
);

// Sajikan file GeoJSON dan foto yang terbaru, lalu halaman hasil build Vite.
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.static(path.join(__dirname, '..', 'dist')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`DrainScope API berjalan di port ${PORT}`);
});
