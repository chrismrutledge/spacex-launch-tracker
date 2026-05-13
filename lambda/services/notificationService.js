/**
 * Notification service - handles Alexa Proactive Events API and Reminders API.
 *
 * Proactive Events: Send notifications to Echo devices even when the skill isn't active.
 * Reminders: Create on-device reminders during an active skill session.
 */
const axios = require('axios');

const ALEXA_API_BASE = 'https://api.amazonalexa.com';
const LWA_TOKEN_URL = 'https://api.amazon.com/auth/o2/token';

// ── Proactive Events API ────────────────────────────────────────────────────

/**
 * Get an access token for the Proactive Events API using client credentials.
 */
async function getProactiveApiToken() {
  const clientId = process.env.ALEXA_CLIENT_ID;
  const clientSecret = process.env.ALEXA_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error('ALEXA_CLIENT_ID and ALEXA_CLIENT_SECRET must be set');
  }

  const resp = await axios.post(
    LWA_TOKEN_URL,
    new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
      scope: 'alexa::proactive_events',
    }).toString(),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 10000,
    }
  );

  return resp.data.access_token;
}

/**
 * Send a proactive event notification to all subscribed users.
 * Uses the AMAZON.MessageAlert.Activated schema to notify about upcoming launches.
 *
 * @param {Object} launch - Normalized launch object
 * @param {number} minutesUntilLaunch - Minutes until the launch
 */
async function sendLaunchNotification(launch, minutesUntilLaunch) {
  const token = await getProactiveApiToken();

  const timeLabel = minutesUntilLaunch >= 60
    ? `${Math.round(minutesUntilLaunch / 60)} hour${Math.round(minutesUntilLaunch / 60) !== 1 ? 's' : ''}`
    : `${minutesUntilLaunch} minute${minutesUntilLaunch !== 1 ? 's' : ''}`;

  const event = {
    timestamp: new Date().toISOString(),
    referenceId: `launch-${launch.id}-${Date.now()}`,
    expiryTime: new Date(Date.now() + minutesUntilLaunch * 60 * 1000 + 3600000).toISOString(),
    event: {
      name: 'AMAZON.MessageAlert.Activated',
      payload: {
        state: {
          status: 'UNREAD',
          freshness: 'NEW',
        },
        messageGroup: {
          creator: {
            name: 'SpaceX Launch Tracker',
          },
          count: 1,
          urgency: 'URGENT',
        },
      },
    },
    localizedAttributes: [
      {
        locale: 'en-US',
        providerName: 'SpaceX Launch Tracker',
        contentBody: `${launch.mission || launch.name} launches in ${timeLabel}! Vehicle: ${launch.vehicle}. Launch site: ${launch.launchSite}.`,
      },
    ],
    relevantAudience: {
      type: 'Multicast',
      payload: {},
    },
  };

  await axios.post(`${ALEXA_API_BASE}/v1/proactiveEvents/stages/development`, event, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    timeout: 10000,
  });

  console.log(`Proactive event sent for launch: ${launch.name}`);
}

// ── Reminders API (used during active skill sessions) ───────────────────────

/**
 * Create a reminder on the user's Echo device for an upcoming launch.
 * This can only be called during an active skill session.
 *
 * @param {string} apiEndpoint - The Alexa API endpoint from the request
 * @param {string} apiAccessToken - The API access token from the request
 * @param {Object} launch - Normalized launch object
 * @param {number} minutesBefore - Minutes before launch to set the reminder
 */
async function createLaunchReminder(apiEndpoint, apiAccessToken, launch, minutesBefore) {
  if (!launch.netDate) {
    throw new Error('Launch has no scheduled date');
  }

  const launchTime = new Date(launch.netDate);
  const reminderTime = new Date(launchTime.getTime() - minutesBefore * 60 * 1000);

  // Don't create reminders in the past
  if (reminderTime <= new Date()) {
    return null;
  }

  const timeLabel = minutesBefore >= 60
    ? `${Math.round(minutesBefore / 60)} hour${Math.round(minutesBefore / 60) !== 1 ? 's' : ''}`
    : `${minutesBefore} minute${minutesBefore !== 1 ? 's' : ''}`;

  const reminder = {
    requestTime: new Date().toISOString(),
    trigger: {
      type: 'SCHEDULED_ABSOLUTE',
      scheduledTime: reminderTime.toISOString(),
      timeZoneId: 'America/New_York',
    },
    alertInfo: {
      spokenInfo: {
        content: [
          {
            locale: 'en-US',
            text: `SpaceX ${launch.mission || launch.name} launches in ${timeLabel}. Vehicle: ${launch.vehicle}. Launch site: ${launch.launchSite}.`,
          },
        ],
      },
    },
    pushNotification: {
      status: 'ENABLED',
    },
  };

  const resp = await axios.post(`${apiEndpoint}/v1/alerts/reminders`, reminder, {
    headers: {
      Authorization: `Bearer ${apiAccessToken}`,
      'Content-Type': 'application/json',
    },
    timeout: 10000,
  });

  console.log(`Reminder created for launch: ${launch.name}, alertToken: ${resp.data.alertToken}`);
  return resp.data;
}

module.exports = {
  sendLaunchNotification,
  createLaunchReminder,
  getProactiveApiToken,
};
