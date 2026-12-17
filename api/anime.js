// api/anime.js - Full @mateoaranda/jikanjs (Tanpa OTAKU_DOMAINS & Consumet)
import jikanjs from '@mateoaranda/jikanjs';

const DAY_MAP = {
  Mondays: 'Senin',
  Tuesdays: 'Selasa',
  Wednesdays: 'Rabu',
  Thursdays: 'Kamis',
  Fridays: 'Jumat',
  Saturdays: 'Sabtu',
  Sundays: 'Minggu'
};

function mapAnimeCard(a, fallbackEp = 'Ongoing') {
  return {
    title: a.title,
    slug: String(a.mal_id),
    poster: a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '',
    episode: a.episodes ? `${a.episodes} Eps` : fallbackEp,
    releaseDay: DAY_MAP[a.broadcast?.day] || a.broadcast?.day || (a.year ? `Tahun ${a.year}` : a.status || 'Anime'),
    score: a.score || 'N/A'
  };
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const { type = 'ongoing', q = '', slug = '', page = '1' } = req.query;
  const p = Math.max(1, parseInt(page, 10) || 1);

  try {
    // 1. ONGOING (Musim Ini)
    if (type === 'ongoing') {
      const response = await jikanjs.loadCurrentSeason({ page: p, limit: 16 });
      const list = (response?.data || []).map((a) => mapAnimeCard(a, 'Ongoing'));
      return res.status(200).json({ success: true, data: list });
    }

    // 2. COMPLETED / POPULER
    if (type === 'completed') {
      const response = await jikanjs.loadTopAnime({ filter: 'bypopularity', page: p, limit: 16 });
      const list = (response?.data || []).map((a) => mapAnimeCard(a, 'Completed'));
      return res.status(200).json({ success: true, data: list });
    }

    // 3. JADWAL RILIS MINGGUAN
    if (type === 'schedule') {
      const response = await jikanjs.loadSchedule({ limit: 24 });
      const grouped = {};
      (response?.data || []).forEach((a) => {
        const dayName = DAY_MAP[a.broadcast?.day] || a.broadcast?.day || 'Lainnya';
        if (!grouped[dayName]) grouped[dayName] = [];
        grouped[dayName].push({
          ...mapAnimeCard(a, 'Ongoing'),
          releaseDay: a.broadcast?.time ? `${a.broadcast.time} JST` : dayName
        });
      });
      const schedule = Object.entries(grouped).map(([day, animeList]) => ({ day, animeList }));
      return res.status(200).json({ success: true, data: schedule });
    }

    // 4. PENCARIAN ANIME
    if (type === 'search') {
      const response = await jikanjs.searchAnime(q, 16, p);
      const list = (response?.data || []).map((a) => mapAnimeCard(a, 'Anime'));
      return res.status(200).json({ success: true, data: list });
    }

    // 5. DETAIL ANIME + OPENING/ENDING + TRAILER + DAFTAR EPISODE
    if (type === 'detail' && slug) {
      const malId = String(slug).replace('mal-', '');
      const fullRes = await jikanjs.loadAnime(malId, 'full');
      const a = fullRes?.data;

      if (!a) {
        return res.status(404).json({ success: false, error: 'Anime tidak ditemukan.' });
      }

      // Ambil daftar episode dari Jikan
      let episodes = [];
      try {
        const epRes = await jikanjs.loadAnime(malId, 'episodes');
        episodes = (epRes?.data || []).map((ep) => ({
          title: `Ep ${ep.mal_id}${ep.title ? ` — ${ep.title}` : ''}`,
          aired: ep.aired ? ep.aired.slice(0, 10) : '',
          filler: Boolean(ep.filler)
        }));
      } catch (_) {}

      return res.status(200).json({
        success: true,
        data: {
          title: a.title,
          slug: String(a.mal_id),
          poster: a.images?.jpg?.large_image_url || a.images?.jpg?.image_url || '',
          synopsis: a.synopsis || 'Sinopsis belum tersedia.',
          totalEpisodes: a.episodes ? `${a.episodes} Episode` : 'Ongoing',
          score: a.score || '-',
          status: a.status || 'Ongoing',
          genres: (a.genres || []).map((g) => g.name),
          studios: (a.studios || []).map((s) => s.name),
          trailerUrl: a.trailer?.embed_url || '',
          openings: a.theme?.openings || [],
          endings: a.theme?.endings || [],
          malUrl: a.url || '',
          episodes
        }
      });
    }

    return res.status(400).json({ success: false, error: 'Parameter tidak valid.' });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
}
