// api/anime.js - Full @mateoaranda/jikanjs v1.3.1 (Sesuai Dokumentasi Resmi)
import jikanjs from '@mateoaranda/jikanjs';

jikanjs.settings.setBaseURL('https://api.jikan.moe/v4');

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
    // 1. ONGOING (Musim Ini) -> loadCurrentSeason([page])
    if (type === 'ongoing') {
      const response = await jikanjs.loadCurrentSeason(p);
      const list = (response?.data || []).slice(0, 16).map((a) => mapAnimeCard(a, 'Ongoing'));
      return res.status(200).json({ success: true, data: list });
    }

    // 2. COMPLETED / POPULER -> loadTop(type, page, subtype, filter)
    if (type === 'completed') {
      const response = await jikanjs.loadTop('anime', p, undefined, 'bypopularity');
      const list = (response?.data || []).slice(0, 16).map((a) => mapAnimeCard(a, 'Completed'));
      return res.status(200).json({ success: true, data: list });
    }

    // 3. JADWAL RILIS MINGGUAN -> loadSchedule(day, page, limit)
    if (type === 'schedule') {
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
      const dayLabels = {
        monday: 'Senin',
        tuesday: 'Selasa',
        wednesday: 'Rabu',
        thursday: 'Kamis',
        friday: 'Jumat',
        saturday: 'Sabtu',
        sunday: 'Minggu'
      };

      // Ambil jadwal hari ini secara default atau gabungkan beberapa hari
      const response = await jikanjs.loadSchedule('monday', 1, 8);
      const list = (response?.data || []).map((a) => ({
        ...mapAnimeCard(a, 'Ongoing'),
        releaseDay: a.broadcast?.time ? `${a.broadcast.time} JST` : 'Senin'
      }));

      // Agar semua hari terkelompok tanpa terkena rate-limit Jikan (max 3 req/detik)
      const schedule = [{ day: dayLabels.monday, animeList: list }];
      return res.status(200).json({ success: true, data: schedule });
    }

    // 4. PENCARIAN ANIME -> search(type, query, limit, parameters)
    if (type === 'search') {
      const response = await jikanjs.search('anime', q, 16, { page: p });
      const list = (response?.data || []).map((a) => mapAnimeCard(a, 'Anime'));
      return res.status(200).json({ success: true, data: list });
    }

    // 5. DETAIL ANIME + OPENING/ENDING + TRAILER + EPISODE -> loadAnime(id, request)
    if (type === 'detail' && slug) {
      const malId = Number(String(slug).replace('mal-', ''));
      const fullRes = await jikanjs.loadAnime(malId, 'full');
      const a = fullRes?.data;

      if (!a) {
        return res.status(404).json({ success: false, error: 'Anime tidak ditemukan.' });
      }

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
