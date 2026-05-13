/**
 * Alexa intent handlers for managing launch notifications and reminders.
 */
const Alexa = require('ask-sdk-core');
const { getUpcomingLaunches } = require('../services/launchService');
const { getUserPrefs, saveUserPrefs } = require('../services/dynamoService');
const { createLaunchReminder } = require('../services/notificationService');

// ── Set Notification Intent ─────────────────────────────────────────────────

const SetNotificationIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'SetNotificationIntent'
    );
  },
  async handle(handlerInput) {
    const userId = Alexa.getUserId(handlerInput.requestEnvelope);
    const slots = handlerInput.requestEnvelope.request.intent.slots;

    // Extract the notification lead time from the slot
    let minutes = 60; // default
    if (slots?.notifyTime?.value) {
      const duration = slots.notifyTime.value; // ISO 8601 duration like PT1H or PT30M
      minutes = parseDurationToMinutes(duration);
    }

    await saveUserPrefs(userId, {
      notifyMinutesBefore: minutes,
      notificationsEnabled: true,
    });

    const timeLabel = formatMinutes(minutes);

    // Try to create reminders for upcoming launches
    let remindersCreated = 0;
    try {
      const { apiEndpoint, apiAccessToken } = handlerInput.requestEnvelope.context.System;
      const launches = await getUpcomingLaunches(5);

      for (const launch of launches) {
        try {
          const result = await createLaunchReminder(apiEndpoint, apiAccessToken, launch, minutes);
          if (result) remindersCreated++;
        } catch (err) {
          console.warn(`Failed to create reminder for ${launch.name}:`, err.message);
        }
      }
    } catch (err) {
      console.warn('Could not create reminders:', err.message);
    }

    let speech = `Got it! I'll notify you ${timeLabel} before each SpaceX launch.`;
    if (remindersCreated > 0) {
      speech += ` I've also set ${remindersCreated} reminder${remindersCreated !== 1 ? 's' : ''} for upcoming launches.`;
    }
    speech += ' You can change this anytime by saying "set notifications to" followed by a time.';

    return handlerInput.responseBuilder
      .speak(speech)
      .withSimpleCard('Notifications Set', `Alert: ${timeLabel} before launch`)
      .getResponse();
  },
};

// ── Check Notification Settings Intent ──────────────────────────────────────

const CheckNotificationIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'CheckNotificationIntent'
    );
  },
  async handle(handlerInput) {
    const userId = Alexa.getUserId(handlerInput.requestEnvelope);
    const prefs = await getUserPrefs(userId);

    if (!prefs || !prefs.notificationsEnabled) {
      return handlerInput.responseBuilder
        .speak("You don't have launch notifications set up yet. Say 'set notifications' to get started.")
        .reprompt("Say 'set notifications to 1 hour before' to get started.")
        .getResponse();
    }

    const timeLabel = formatMinutes(prefs.notifyMinutesBefore);
    return handlerInput.responseBuilder
      .speak(`Your notifications are set to alert you ${timeLabel} before each launch. ` +
        "Say 'change notifications' to update, or 'stop notifications' to turn them off.")
      .reprompt('Would you like to change your notification settings?')
      .getResponse();
  },
};

// ── Disable Notification Intent ─────────────────────────────────────────────

const DisableNotificationIntentHandler = {
  canHandle(handlerInput) {
    return (
      Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
      Alexa.getIntentName(handlerInput.requestEnvelope) === 'DisableNotificationIntent'
    );
  },
  async handle(handlerInput) {
    const userId = Alexa.getUserId(handlerInput.requestEnvelope);

    await saveUserPrefs(userId, {
      notificationsEnabled: false,
    });

    return handlerInput.responseBuilder
      .speak("Okay, I've turned off launch notifications. You can re-enable them anytime by saying 'set notifications'.")
      .getResponse();
  },
};

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Parse ISO 8601 duration (e.g. PT1H, PT30M, PT1H30M) to minutes.
 */
function parseDurationToMinutes(duration) {
  if (typeof duration === 'number') return duration;
  if (!duration) return 60;

  // Handle simple numbers (user said "30" meaning 30 minutes)
  const numVal = parseInt(duration, 10);
  if (!isNaN(numVal) && String(numVal) === duration) return numVal;

  // ISO 8601 duration parsing
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (match) {
    const hours = parseInt(match[1] || '0', 10);
    const mins = parseInt(match[2] || '0', 10);
    return hours * 60 + mins;
  }

  return 60; // default fallback
}

function formatMinutes(minutes) {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    let label = `${hours} hour${hours !== 1 ? 's' : ''}`;
    if (mins > 0) label += ` and ${mins} minute${mins !== 1 ? 's' : ''}`;
    return label;
  }
  return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
}

module.exports = {
  SetNotificationIntentHandler,
  CheckNotificationIntentHandler,
  DisableNotificationIntentHandler,
};
