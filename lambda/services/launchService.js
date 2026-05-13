/**
 * Launch data service - fetches SpaceX launch schedule from Launch Library 2 API
 * with fallback to scraping spacex.com
 */
const axios = require('axios');
const cheerio = require('cheerio');

const LL2_BASE_URL = 'https://ll.thespacedevs.com/2.2.0';
const SPACEX_URL = 'https://www.spacex.com/launches';
const SPACEX_PROVIDER_ID = 121; // SpaceX in Launch Library 2

/**
 * Fetch upcoming SpaceX launches from Launch Library 2 API (primary source).
 * Free tier: 15 requests/hour — sufficient for a 15-min polling interval.
 * Returns normalized launch objects.
 */
async function fetchFromLaunchLibrary(limit = 10) {
  const url = `${LL2_BASE_URL}/launch/upcoming/`;
  const resp = await axios.get(url, {
    params: {
      lsp__ids: SPACEX_PROVIDER_ID,
      limit,
      mode: 'detailed',
    },
    timeout: 10000,
  });

  return resp.data.results.map(normalizeLaunchLibraryResult);
}

function normalizeLaunchLibraryResult(launch) {
  return {
    id: launch.id,
    name: launch.name,
    mission: launch.mission?.name || launch.name,
    missionDescription: launch.mission?.description || '',
    vehicle: launch.rocket?.configuration?.full_name || launch.rocket?.configuration?.name || 'Unknown',
    launchSite: launch.pad?.location?.name || 'Unknown',
    pad: launch.pad?.name || '',
    netDate: launch.net, // ISO 8601 date string (NET = No Earlier Than)
    windowStart: launch.window_start,
    windowEnd: launch.window_end,
    status: launch.status?.name || 'Unknown',
    statusAbbrev: launch.status?.abbrev || 'UNK',
    webcastUrl: launch.vidURLs?.[0]?.url || null,
    imageUrl: launch.image || null,
    source: 'launch_library_2',
  };
}

/**
 * Fallback: scrape spacex.com/launches for upcoming launch data.
 * The page renders some data server-side in table format.
 * Dates are approximate (no exact times).
 */
async function fetchFromSpaceXSite() {
  const resp = await axios.get(SPACEX_URL, {
    timeout: 15000,
    headers: {
      'User-Agent': 'SpaceXLaunchTracker/1.0 (Alexa Skill)',
    },
  });

  const $ = cheerio.load(resp.data);
  const launches = [];

  // The page has tables with rows like:
  // MISSION NAME | VEHICLE | LAUNCH SITE | LANDING | DATE
  $('table').each((_, table) => {
    $(table).find('tr').each((_, row) => {
      const cells = $(row).find('td');
      if (cells.length >= 5) {
        const name = $(cells[0]).text().trim();
        const vehicle = $(cells[1]).text().trim();
        const site = $(cells[2]).text().trim();
        const landing = $(cells[3]).text().trim();
        const dateStr = $(cells[4]).text().trim();

        // Only include rows with future-looking dates
        if (name && dateStr && !dateStr.match(/^T[+-]/)) {
          launches.push({
            id: `spacex-${name.replace(/\s+/g, '-').toLowerCase()}-${dateStr.replace(/\s+/g, '-')}`,
            name,
            mission: name,
            missionDescription: '',
            vehicle,
            launchSite: site,
            pad: '',
            netDate: parseApproximateDate(dateStr),
            windowStart: null,
            windowEnd: null,
            status: 'Upcoming',
            statusAbbrev: 'UPC',
            webcastUrl: null,
            imageUrl: null,
            landing,
            source: 'spacex_website',
          });
        }
      }
    });
  });

  return launches;
}

/**
 * Parse approximate date strings like "MAY 15, 2026" into ISO strings.
 * Since spacex.com doesn't give exact times, we default to 12:00 UTC.
 */
function parseApproximateDate(dateStr) {
  const parsed = new Date(dateStr);
  if (isNaN(parsed.getTime())) {
    return null;
  }
  // Set to noon UTC as a best guess
  parsed.setUTCHours(12, 0, 0, 0);
  return parsed.toISOString();
}

/**
 * Get upcoming launches, trying Launch Library 2 first, falling back to scraping.
 */
async function getUpcomingLaunches(limit = 10) {
  try {
    const launches = await fetchFromLaunchLibrary(limit);
    if (launches.length > 0) {
      return launches;
    }
  } catch (err) {
    console.warn('Launch Library 2 API failed, falling back to SpaceX site:', err.message);
  }

  try {
    return await fetchFromSpaceXSite();
  } catch (err) {
    console.error('SpaceX site scraping also failed:', err.message);
    return [];
  }
}

/**
 * Get the next upcoming launch.
 */
async function getNextLaunch() {
  const launches = await getUpcomingLaunches(1);
  return launches[0] || null;
}

/**
 * Get launches happening within a given time window (in minutes from now).
 */
async function getLaunchesWithinWindow(windowMinutes) {
  const launches = await getUpcomingLaunches(20);
  const now = Date.now();
  const windowMs = windowMinutes * 60 * 1000;

  return launches.filter((launch) => {
    if (!launch.netDate) return false;
    const launchTime = new Date(launch.netDate).getTime();
    const timeUntilLaunch = launchTime - now;
    return timeUntilLaunch > 0 && timeUntilLaunch <= windowMs;
  });
}

module.exports = {
  getUpcomingLaunches,
  getNextLaunch,
  getLaunchesWithinWindow,
  fetchFromLaunchLibrary,
  fetchFromSpaceXSite,
};
